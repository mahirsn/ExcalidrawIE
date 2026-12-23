/**
 * Straight lines end where the pen was lifted, without a hook. The browser
 * may tell of the last move and of the lift before the next picture: what
 * the editor still holds back then must not get into the line.
 */
import { run, TABLET } from "./run.mjs";

const ratio = Number(process.argv[4] ?? 1);

/** Drawn with an S Pen on a Tab S9, which kept A, B, C and B again. */
const RECORDED = [
  [0, 0, 0.12403309168821852],
  [0, 167.9927891709948, 0.12403309168821852],
  [5.730752188438601, 180.76808308093683, 0.00024420025874860585],
  [5.730752188438601, 180.76808308093683, 0],
];

await run(
  { ...TABLET, deviceScaleFactor: ratio },
  async ({ page, check, open, shot, scene }) => {
    await open();
    await page.keyboard.press("p");
    await page.locator(".mms-pens").waitFor();
    const pen = (name) => page.locator(`.mms-pens button[title="${name}"]`);
    const straight = pen("Yalnızca düz çizgi");

    /**
     * `places` are [x, y, pressure] on the screen, from `from` on. A picture
     * is shown after each but the last two: those and the lift come at once.
     */
    const draw = (from, places, options = {}) =>
      page.evaluate(
        async ({ from, places, type, how, palm }) => {
          const canvas = document.querySelector("canvas.interactive");
          // the browser knows no pointer of these events, and would throw
          canvas.setPointerCapture = () => {};
          canvas.releasePointerCapture = () => {};
          const send = (name, [x, y, pressure], id = 7, kind = type) =>
            canvas.dispatchEvent(
              new PointerEvent(name, {
                bubbles: true,
                cancelable: true,
                composed: true,
                pointerId: id,
                isPrimary: id === 7,
                pointerType: kind,
                pressure,
                button: 0,
                buttons: name === "pointerup" ? 0 : 1,
                clientX: from[0] + x,
                clientY: from[1] + y,
              }),
            );
          const picture = () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            );
          const [first, ...others] = places;
          const last = others.pop();
          const before = others.pop();
          send("pointerdown", first);
          await picture();
          for (const place of others) {
            send("pointermove", place);
            await picture();
          }
          if (palm) {
            // a hand that lies on the screen is lifted meanwhile
            for (const name of ["pointermove", "pointerup"]) {
              canvas.dispatchEvent(
                new PointerEvent(name, {
                  bubbles: true,
                  composed: true,
                  pointerId: 9,
                  pointerType: "touch",
                  clientX: 900,
                  clientY: 700,
                }),
              );
            }
            await picture();
          }
          if (how === "slow") {
            send("pointermove", before);
            await new Promise((resolve) => setTimeout(resolve, 700));
          } else {
            send("pointermove", before);
          }
          send(how === "cancel" ? "pointercancel" : "pointerup", last);
          await picture();
        },
        { from, places, type: "pen", how: "quick", palm: false, ...options },
      );

    /** How far a line goes astray, or back, in units of the drawing. */
    const faults = ({ points }) => {
      const [x, y] = points[points.length - 1];
      const long = Math.hypot(x, y);
      let [astray, back, gone] = [0, 0, 0];
      for (const [px, py] of points) {
        const along = (px * x + py * y) / long;
        astray = Math.max(astray, Math.abs(px * y - py * x) / long);
        back = Math.max(back, gone - along);
        gone = Math.max(gone, along);
      }
      return { astray, back, long };
    };
    const lastStroke = async () =>
      (await scene()).findLast((el) => el.type === "freedraw" && !el.isDeleted);
    let lastId = null;
    const checkLine = async (name, { to, zoom = 1, pressure }) => {
      const line = await lastStroke();
      if (!line || line.id === lastId) {
        check(`no hook: ${name}`, false, "nothing was drawn");
        return line;
      }
      lastId = line.id;
      const { astray, back, long } = faults(line);
      const [x, y] = line.points.at(-1);
      check(
        `no hook: ${name}`,
        astray < 0.01 &&
          back < 0.01 &&
          line.points.length <= 3 &&
          // the zoom is told in whole per cent
          Math.hypot(x - to[0] / zoom, y - to[1] / zoom) <
            (zoom === 1 ? 0.1 : 0.7 + 0.01 * long) &&
          (pressure === undefined ||
            line.pressures.every((own) => Math.abs(own - pressure) < 0.03)),
        `${astray.toFixed(3)} astray, ${back.toFixed(3)} back, ${long.toFixed(
          1,
        )} long, ${JSON.stringify([line.points, line.pressures])}`,
      );
      return line;
    };

    const zoomTo = async (wanted) => {
      if (wanted === 100) {
        await page.keyboard.press("Control+0");
        await page.waitForTimeout(300);
        return 1;
      }
      const now = () =>
        page
          .locator(".zoom-menu-trigger")
          .textContent()
          .then((text) => parseInt(text, 10));
      for (let i = 0; i < 400 && (await now()) !== wanted; i++) {
        await page.evaluate(
          (delta) =>
            document.querySelector("canvas.interactive").dispatchEvent(
              new WheelEvent("wheel", {
                bubbles: true,
                cancelable: true,
                ctrlKey: true,
                deltaY: delta,
                clientX: 600,
                clientY: 400,
              }),
            ),
          (await now()) > wanted ? 1 : -1,
        );
        await page.waitForTimeout(20);
      }
      return (await now()) / 100;
    };
    const wayOf = ([x, y], pressure = 0.4) => [
      [0, 0, pressure],
      [x * 0.3, y * 0.3, pressure],
      [x * 0.7, y * 0.7, pressure],
      [x * 0.95 + 1, y * 0.95 - 1, pressure],
      [x, y, 0.001],
      [x, y, 0],
    ];

    await straight.tap();
    // fingers first: once a pen was there, they don't draw
    await draw([300, 300], wayOf([240, 5]), { type: "touch" });
    await shot(`straight-finger-${ratio}`);
    await checkLine("a finger", { to: [240, 0] });

    // ---- as it was recorded ----
    const zoom = await zoomTo(85);
    check("the zoom is that of the recording", zoom === 0.85, zoom);
    await draw(
      [200, 200],
      RECORDED.map(([x, y, pressure]) => [x * zoom, y * zoom, pressure]),
    );
    const recorded = await checkLine("the recorded stroke", {
      to: [0, 180.768 * zoom],
      zoom,
      pressure: 0.124,
    });
    await shot(`straight-recorded-${ratio}`);

    // ---- directions, sizes, ways to end ----
    for (const percent of [85, 100, 210]) {
      const zoom = await zoomTo(percent);
      for (const [name, to] of [
        ["down", [6, 180]],
        ["up", [-5, -160]],
        ["to the right", [220, 7]],
        ["to the left", [-180, -4]],
        ["across", [170, 120]],
        ["across and back up", [-150, -140]],
      ]) {
        const [x, y] = to;
        const level = Math.abs(y) < Math.abs(x) * 0.07;
        const upright = Math.abs(x) < Math.abs(y) * 0.07;
        await draw([600, 400], wayOf(to));
        await checkLine(`${name}, ${percent} %`, {
          to: [upright ? 0 : x, level ? 0 : y],
          zoom,
          pressure: 0.4,
        });
      }
    }
    await zoomTo(100);
    await draw([300, 500], wayOf([200, 90]), { how: "slow" });
    await checkLine("held before it is lifted", { to: [200, 90] });
    await draw([300, 500], wayOf([200, 90]), { palm: true });
    await checkLine("a palm is lifted meanwhile", { to: [200, 90] });
    await draw(
      [300, 500],
      [
        [0, 0, 0.4],
        [200, 90, 0.4],
        [200, 90, 0],
      ],
    );
    await checkLine("no picture between landing and lifting", {
      to: [200, 90],
    });
    // the browser takes the pen away, and says so at 0, 0
    await draw(
      [300, 500],
      [...wayOf([200, 90]).slice(0, -1), [-300, -500, 0]],
      {
        how: "cancel",
      },
    );
    await checkLine("cancelled", { to: [200, 90] });
    await page.mouse.wheel(130, 270);
    await page.waitForTimeout(200);
    await draw([300, 300], wayOf([160, 130]));
    await checkLine("after scrolling", { to: [160, 130] });

    // ---- one step of the history, the same after opening again ----
    const count = (await scene()).filter((el) => !el.isDeleted).length;
    await page.keyboard.press("Control+z");
    const less = (await scene()).filter((el) => !el.isDeleted).length;
    await page.keyboard.press("Control+Shift+z");
    const again = await lastStroke();
    check(
      "a line is one step to undo",
      less === count - 1 && faults(again).astray < 0.01,
      `${count} → ${less}`,
    );
    await open();
    const kept = (await scene()).find(({ id }) => id === recorded.id);
    check(
      "opened again, it is the same",
      JSON.stringify(kept?.points) === JSON.stringify(recorded.points),
    );

    // ---- what is drawn freely stays as it was drawn ----
    await zoomTo(100);
    await page.keyboard.press("p");
    await page.locator(".mms-pens").waitFor();
    if ((await straight.getAttribute("aria-pressed")) === "true") {
      await straight.tap();
    }
    const corner = [
      [0, 0, 0.5],
      [0, 60, 0.41],
      [0, 120, 0.42],
      [9, 134, 0.43],
      [0, 118, 0.44],
      [0, 118, 0],
    ];
    await draw([700, 300], corner);
    const free = await lastStroke();
    await draw([700, 300], corner, { palm: true });
    const beside = await lastStroke();
    check(
      "nor does a hand on the screen get into it",
      beside.id !== free.id &&
        JSON.stringify(beside.points) === JSON.stringify(free.points),
      JSON.stringify(beside.points),
    );
    check(
      "a corner and the way back stay in a free stroke",
      free.points.some(
        ([x, y]) => Math.abs(x - 9) < 0.6 && Math.abs(y - 134) < 0.6,
      ) && Math.abs(free.points.at(-1)[1] - 118) < 0.6,
      JSON.stringify(free.points),
    );

    // ---- on a page ----
    await page.locator(".mms-home-button").click();
    await page.locator("[data-create]").click();
    await page.locator("[data-new=paged]").click();
    await page.waitForSelector("canvas.interactive");
    await page.waitForTimeout(1000);
    await page.keyboard.press("p");
    await page.locator(".mms-pens").waitFor();
    await straight.tap();
    await draw([600, 350], wayOf([7, 180]));
    const onPage = await lastStroke();
    const { astray, back } = faults(onPage);
    check(
      "no hook: on a page",
      astray < 0.01 && back < 0.01,
      JSON.stringify(onPage.points),
    );
    await shot(`straight-page-${ratio}`);
  },
);
