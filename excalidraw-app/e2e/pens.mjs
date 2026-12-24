/** Pen types and favourites, on the screen of a phone. */
import { PHONE, run } from "./run.mjs";

await run(PHONE, async ({ page, check, open, shot, scene, stroke, hold }) => {
  await open();
  const pen = (name) => page.locator(`.mms-pens button[title="${name}"]`);
  check(
    "no pens before drawing",
    (await page.locator(".mms-pens").count()) === 0,
  );
  await page.keyboard.press("p");
  await page.locator(".mms-pens").waitFor();
  const bar = await page.locator(".mms-pens").boundingBox();
  check(
    "the pens fit above the toolbar",
    bar.x >= 0 && bar.x + bar.width <= 384 && bar.y > 450,
    JSON.stringify(bar),
  );

  await stroke([60, 150], [200, 150]);
  await pen("Dolma kalem").tap();
  await stroke([60, 190], [200, 190]);
  await pen("Fosforlu kalem").tap();
  await stroke([60, 230], [200, 230]);
  await pen("Tükenmez kalem").tap();
  await stroke([60, 270], [200, 270]);
  const look = (el) =>
    [
      el.strokeWidth,
      el.opacity,
      el.strokeColor,
      el.strokeOptions.variability,
    ].join();
  const [first, fountain, highlighter, ballpoint] = (await scene()).map(look);
  const plain = "1,100,#1e1e1e,constant";
  check("the first stroke keeps its pen", first === plain, first);
  check("fountain", fountain === "1,100,#1e1e1e,variable", fountain);
  check("highlighter", highlighter === "8,45,#ffd43b,constant", highlighter);
  check("back to the ballpoint", ballpoint === plain, ballpoint);

  await pen("Fosforlu kalem").tap();
  await pen("Bu kalemi favorilere ekle").tap();
  await pen("Kurşun kalem").tap();
  await pen("Bu kalemi favorilere ekle").tap();
  await shot("pens-phone");
  await pen("Tükenmez kalem").tap();
  const favorite = pen("Favori: Fosforlu kalem");
  await favorite.tap();
  check(
    "a favourite is taken with one tap",
    (await favorite.getAttribute("aria-pressed")) === "true" &&
      (await pen("Fosforlu kalem").getAttribute("aria-pressed")) === "true",
  );

  // another tool gets none of the pen, and the pen comes back as it was
  await page.keyboard.press("r");
  await page.waitForTimeout(300);
  await stroke([60, 320], [160, 380]);
  const rect = (await scene()).find((el) => el.type === "rectangle");
  check(
    "a rectangle isn't drawn with the highlighter",
    rect?.opacity === 100 && rect?.strokeColor === "#1e1e1e",
    `${rect?.opacity} ${rect?.strokeColor}`,
  );
  await page.keyboard.press("p");
  await page.waitForTimeout(300);
  await stroke([60, 420], [200, 420], "right");
  await stroke([220, 150], [320, 150]);
  const last = look((await scene()).findLast((el) => el.type === "freedraw"));
  check("the pen comes back", last === highlighter, last);

  await open();
  if (!(await page.locator(".mms-pens").count())) {
    await page.keyboard.press("p");
  }
  await page.waitForTimeout(300);
  check(
    "pens and favourites are remembered",
    (await page.locator(".mms-pens__favorites button").count()) === 2 &&
      (await pen("Fosforlu kalem").getAttribute("aria-pressed")) === "true",
  );
  await pen("Bu kalemi favorilerden çıkar").tap();
  check(
    "the star removes a favourite",
    (await page.locator(".mms-pens__favorites button").count()) === 1,
  );
  await page.keyboard.press("v");
  await page.waitForTimeout(300);
  await page.keyboard.press("r");
  await stroke([220, 320], [300, 380]);
  const other = (await scene()).findLast((el) => el.type === "rectangle");
  check("other tools are right after a reload", other?.opacity === 100);

  // only straight lines, for one pen
  await page.keyboard.press("p");
  await page.waitForTimeout(300);
  await pen("Fosforlu kalem").tap();
  await pen("Yalnızca düz çizgi").tap();
  await hold([
    [60, 480],
    [130, 440],
    [260, 484],
  ]);
  const straight = (await scene()).findLast((el) => !el.isDeleted);
  const [end] = straight.points.slice(-1);
  check(
    "a straight stroke is level, and stays ink when the pen rests",
    straight.type === "freedraw" &&
      straight.points.length <= 3 &&
      straight.points.every(([, y]) => Math.abs(y) < 1e-6) &&
      Math.abs(end[0] - 200) < 3,
    JSON.stringify([straight.type, straight.points]),
  );
  await pen("Tükenmez kalem").tap();
  check(
    "the other pens draw as before",
    (await pen("Yalnızca düz çizgi").getAttribute("aria-pressed")) === "false",
  );

  // the pen in hand, tapped again, shows how thick it is
  const width_ = (await scene()).findLast(
    (el) => el.customData?.mmsPen === "ballpoint" && !el.isDeleted,
  ).strokeWidth;
  await pen("Tükenmez kalem").tap();
  const sizeBox = page.locator(".mms-pens__size");
  if (!(await sizeBox.count())) {
    await pen("Tükenmez kalem").tap();
  }
  const slider = page.locator('.mms-width input[title="Kalınlık"]');
  const panel = async (open) => {
    if ((await slider.isVisible()) !== open) {
      await page
        .locator(
          ".mobile-shape-actions .compact-action-button.properties-trigger",
        )
        .first()
        .tap();
      await page.waitForTimeout(200);
    }
  };
  await panel(true);
  check(
    "a slider is in place of the three widths",
    !(await page.locator('[data-testid="strokeWidth-thin"]').isVisible()),
  );
  await slider.fill("20");
  // a real finger along it: the panel stays open
  const rail = await slider.boundingBox();
  await page.touchscreen.tap(rail.x + rail.width / 2, rail.y + rail.height / 2);
  check("a touch on it leaves the panel open", await slider.isVisible());
  await slider.fill("20");
  await shot("pens-size");
  await panel(false);
  await stroke([300, 200], [350, 260]);
  const thick = (await scene()).at(-1);
  check(
    "the slider sets how thick it writes",
    Math.abs(thick.strokeWidth / width_ - 2) < 0.02,
    `${width_} → ${thick.strokeWidth}`,
  );
  await page.keyboard.press("Control+z");

  // shapes have it too, before they are drawn and when they are selected
  await page.keyboard.press("r");
  await panel(true);
  await slider.fill("-12");
  await panel(false);
  await stroke([300, 200], [350, 260]);
  const shapeOf = async () =>
    (await scene()).findLast((el) => el.type === "rectangle" && !el.isDeleted);
  const thin = (await shapeOf()).strokeWidth;
  await panel(true);
  const shown = await slider.inputValue();
  await slider.fill("28");
  await shot("shape-width");
  const wide = (await shapeOf()).strokeWidth;
  check(
    "a shape is as thick as the slider says",
    Math.abs(thin - 1.32) < 0.01 &&
      shown === "-12" &&
      Math.abs(wide - 5.28) < 0.01,
    `${thin}, shown as ${shown}, then ${wide}`,
  );
  await panel(false);
  await page.keyboard.press("Delete");
  await page.keyboard.press("p");
  await panel(true);
  await slider.fill("0");
  await panel(false);
  if (!(await sizeBox.count())) {
    await pen("Tükenmez kalem").tap();
  }
  const inkIds = (await scene()).map((el) => el.id);
  await page.locator('.mms-pens__size button[title="Kesik"]').tap();
  await page.mouse.move(290, 180);
  await page.mouse.down();
  await page.mouse.move(370, 180, { steps: 10 });
  await page.waitForTimeout(100);
  const seen = await page.evaluate(() => {
    const canvas = document.querySelector(".mms-dash-preview");
    if (!canvas) {
      return null;
    }
    const ratio = window.devicePixelRatio;
    const { top } = canvas.getBoundingClientRect();
    const row = canvas
      .getContext("2d")
      .getImageData(0, Math.round((180 - top) * ratio), canvas.width, 1).data;
    let starts = 0;
    for (let i = 7; i < row.length; i += 4) {
      starts += row[i] > 128 && row[i - 4] <= 128 ? 1 : 0;
    }
    const own = document.querySelector(
      ".excalidraw__canvas:not(.interactive):not(.static)",
    );
    return [starts, own && getComputedStyle(own).opacity];
  });
  await shot("pens-dashing");
  await page.mouse.up();
  const dashes = (await scene()).filter((el) => !inkIds.includes(el.id));
  check(
    "dashes belong together",
    dashes.length > 3 &&
      new Set(dashes.map((el) => el.groupIds[0])).size === 1 &&
      dashes.every((el) => el.type === "freedraw" && el.width < 15),
    dashes.map((el) => Math.round(el.width)).join(),
  );
  check(
    "they are seen while they are drawn, as many",
    seen && Math.abs(seen[0] - dashes.length) <= 1 && seen[1] === "0",
    `${seen} for ${dashes.length}`,
  );
  check(
    "and the preview goes",
    (await page.locator(".mms-dash-preview").count()) === 0,
  );
  await shot("pens-dashed");
  await page.keyboard.press("Control+z");
  check(
    "and are one step to undo",
    (await scene()).filter((el) => !el.isDeleted).length === inkIds.length,
    `${(await scene()).length} of ${inkIds.length}`,
  );
  check("drawing puts the size away", (await sizeBox.count()) === 0);
  await pen("Tükenmez kalem").tap();
  await page.locator('.mms-pens__size button[title="Düz"]').tap();
  await pen("Tükenmez kalem").tap();
  check("and goes when tapped again", (await sizeBox.count()) === 0);

  // tape: a finger lifts it while the pen is in hand
  await pen("Bant: altını görmek için üstüne dokun").tap();
  await stroke([60, 380], [260, 384]);
  const tape = async () =>
    (await scene()).findLast((el) => el.customData?.mmsPen === "tape");
  let strip = await tape();
  check(
    "tape is a straight, opaque strip",
    strip?.points.length <= 3 && strip.opacity === 100 && strip.height === 0,
    JSON.stringify([strip?.points, strip?.opacity]),
  );
  check(
    "tape has no pressure to choose",
    !(await page
      .locator('.compact-action-item button[title="Basınç"]')
      .isVisible()) && strip.strokeOptions.variability === "constant",
    strip.strokeOptions.variability,
  );
  await shot("tape");
  const pieces = (await scene()).length;
  await page.touchscreen.tap(160, 384);
  strip = await tape();
  check("a finger lifts it", strip.opacity === 15, strip.opacity);
  await page.touchscreen.tap(160, 384);
  strip = await tape();
  check("and puts it back", strip.opacity === 100, strip.opacity);
  await pen("Bütün bantları kaldır veya geri koy").tap();
  strip = await tape();
  check("all of it is lifted at once", strip.opacity === 15, strip.opacity);
  check("tapping draws nothing", (await scene()).length === pieces);
  await page.keyboard.press("Control+z");
  check(
    "undo takes the tape, not the tap",
    !(await tape()) || (await tape()).isDeleted,
  );
  await pen("Tükenmez kalem").tap();

  // the eraser for the highlighter only
  const ink = async (kind) =>
    (await scene()).filter(
      (el) => !el.isDeleted && el.customData?.mmsPen === kind,
    ).length;
  await stroke([150, 455], [150, 510]);
  const [pens, marks] = [await ink("ballpoint"), await ink("highlighter")];
  await page.keyboard.press("e");
  const only = page.locator(
    '.mms-eraser button[title="Yalnızca fosforluyu sil"]',
  );
  await only.tap();
  await stroke([100, 482], [200, 482]);
  check(
    "only the highlighter is erased",
    (await ink("ballpoint")) === pens && (await ink("highlighter")) < marks,
    `${await ink("ballpoint")} of ${pens}, ${await ink(
      "highlighter",
    )} of ${marks}`,
  );
  await shot("eraser-phone");
  await only.tap();

  // ---- how the laser looks ----
  const drawn = (await scene()).length;
  await page.keyboard.press("k");
  await page.locator(".mms-laser-bar").waitFor();
  const laser = async (type, color) => {
    await page.locator(`[data-laser="${type}"]`).tap();
    await page.locator(`[data-laser-color="${color}"]`).tap();
    await page.mouse.move(80, 200);
    await page.mouse.down();
    await page.mouse.move(280, 260, { steps: 12 });
    const beam = await page.evaluate(() => {
      const trail = document.querySelector('.SVGLayer path[fill="red"]');
      const { fill, stroke, visibility } = getComputedStyle(trail);
      const dot = document.querySelector(".mms-laser-point.is-shown");
      const { x, y, width } = dot?.getBoundingClientRect() ?? {};
      return {
        long: trail.getAttribute("d").length > 100,
        fill,
        stroke,
        visibility,
        dot: dot && [Math.round(x + width / 2), Math.round(y + width / 2)],
      };
    });
    await shot(`laser-${type}-phone`);
    await page.mouse.up();
    return beam;
  };
  let beam = await laser("line", "rainbow");
  check(
    "a laser in all colours",
    beam.long && beam.fill.includes("#mms-laser-rainbow") && !beam.dot,
    JSON.stringify(beam),
  );
  beam = await laser("outlined", "#1971c2");
  check(
    "a white one with an edge",
    beam.fill === "rgb(255, 255, 255)" && beam.stroke === "rgb(25, 113, 194)",
    JSON.stringify(beam),
  );
  beam = await laser("dot", "#2f9e44");
  check(
    "a dot where the pointer is, without a trail",
    beam.visibility === "hidden" && beam.dot?.join() === "280,260",
    JSON.stringify(beam),
  );
  check("the laser leaves nothing", (await scene()).length === drawn);
  await page.keyboard.press("v");
  await page.locator(".mms-laser-bar").waitFor({ state: "detached" });

  // ---- which pens are in the bar ----
  const inBar = () =>
    page
      .locator(".mms-pens > button:not([class])")
      .evaluateAll((buttons) => buttons.map(({ title }) => title));
  await page.keyboard.press("p");
  await pen("Tükenmez kalem").tap();
  if (!(await page.locator(".mms-pens__arrange").count())) {
    await pen("Tükenmez kalem").tap();
  }
  await page.locator(".mms-pens__arrange").tap();
  const edit = page.locator(".mms-pens__edit");
  await edit.waitFor();
  const all = await inBar();
  const row = (type) => edit.locator(`[data-pen="${type}"]`);
  await row("pencil").locator('[title="Çubuktan kaldır"]').tap();
  await row("fountain").locator('[title="Yukarı taşı"]').tap();
  await shot("pens-arranged-phone");
  const box = await edit.boundingBox();
  check(
    "the list of pens fits",
    box.x >= 0 && box.x + box.width <= 384 && box.y >= 0,
    JSON.stringify(box),
  );
  const arranged = await inBar();
  check(
    "a pen is put away, and another comes first",
    all.length === 6 &&
      arranged.length === 5 &&
      arranged[0] === "Dolma kalem" &&
      !arranged.includes("Kurşun kalem"),
    arranged.join(),
  );
  await edit.locator('[title="Bitti"]').tap();
  await open();
  await page.keyboard.press("p");
  await page.locator(".mms-pens").waitFor();
  check(
    "and it stays so",
    (await inBar()).join() === arranged.join(),
    (await inBar()).join(),
  );

  // ---- quick curves: more places than pictures on the screen ----
  await (async () => {
    await page.keyboard.press("p");
    const count = (await scene()).length;
    const circle = { x: 190, y: 300, radius: 60 };
    await page.evaluate(async ({ x, y, radius }) => {
      const canvas = document.querySelector("canvas.interactive");
      const place = (turn) => ({
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: 1,
        isPrimary: true,
        pointerType: "pen",
        pressure: 0.6,
        button: 0,
        buttons: 1,
        clientX: x + radius * Math.cos(turn * 2 * Math.PI),
        clientY: y + radius * Math.sin(turn * 2 * Math.PI),
      });
      const tell = (type, turn, more) =>
        canvas.dispatchEvent(
          new PointerEvent(type, { ...place(turn), ...more }),
        );
      const picture = () => new Promise(requestAnimationFrame);
      tell("pointerdown", 0);
      await picture();
      // round in eight pictures, with six places in each
      for (let i = 1; i <= 8; i++) {
        tell("pointermove", i / 8, {
          coalescedEvents: Array.from(
            { length: 6 },
            (_, k) =>
              new PointerEvent("pointermove", place((i - 1 + (k + 1) / 6) / 8)),
          ),
        });
        await picture();
        await picture();
      }
      tell("pointerup", 1, { buttons: 0, pressure: 0 });
    }, circle);
    const strokes = await scene();
    const quick = strokes.at(-1);
    const [first] = quick.points;
    // seen from the middle, half way between two points: how far inside
    const inside = quick.points.slice(1).map(([px, py], i) => {
      const [qx, qy] = quick.points[i];
      const middle = [
        (px + qx) / 2 - first[0] + circle.radius,
        (py + qy) / 2 - first[1],
      ];
      return circle.radius - Math.hypot(...middle);
    });
    check(
      "a quick circle has no corners",
      strokes.length === count + 1 &&
        quick.type === "freedraw" &&
        Math.max(...inside) < 1.2 &&
        quick.points.length < 60 &&
        quick.pressures.length === quick.points.length,
      `${quick.points.length} points, ${Math.max(...inside).toFixed(2)} px off`,
    );
    await shot("pens-circle-phone");
  })();

  // ---- quick writing: the ink on the screen, not the points ----
  for (const [name, y] of [
    ["Tükenmez kalem", 425],
    ["Dolma kalem", 470],
  ]) {
    await page.keyboard.press("p");
    await pen(name).tap();
    const { missed, stray, points } = await page.evaluate(
      async ({ x0, y0 }) => {
        const canvas = document.querySelector("canvas.interactive");
        const paper = document.querySelector("canvas.static");
        const box = paper.getBoundingClientRect();
        const scale = paper.width / box.width;
        const dark = () => {
          const { data, width } = paper
            .getContext("2d")
            .getImageData(0, 0, paper.width, paper.height);
          return (x, y) =>
            data[(Math.round(y * scale) * width + Math.round(x * scale)) * 4] <
            140;
        };
        const before = dark();
        // loops as in "eel", four a second, with small letters among them
        const at = (t) => [
          x0 + 95 * t - 7 * Math.sin(8 * Math.PI * t),
          y0 + (t % 0.75 > 0.5 ? 16 : 9) * Math.cos(8 * Math.PI * t),
        ];
        const place = (t) => ({
          bubbles: true,
          cancelable: true,
          composed: true,
          pointerId: 1,
          isPrimary: true,
          pointerType: "pen",
          pressure: 0.6,
          button: 0,
          buttons: 1,
          clientX: at(t)[0],
          clientY: at(t)[1],
        });
        const STEP = 1 / 240;
        const END = 1.2;
        canvas.dispatchEvent(new PointerEvent("pointerdown", place(0)));
        // moves come when they come, not once for each picture
        const start = performance.now();
        let told = 0;
        while (told < END) {
          const pause = [3, 11, 19, 7, 26][Math.round(told * 97) % 5];
          await new Promise((done) => setTimeout(done, pause));
          const now = Math.min(END, (performance.now() - start) / 1000);
          const coalescedEvents = [];
          while (told + STEP <= now) {
            told += STEP;
            coalescedEvents.push(new PointerEvent("pointermove", place(told)));
          }
          if (now >= END) {
            told = END;
            coalescedEvents.push(new PointerEvent("pointermove", place(END)));
          }
          if (coalescedEvents.length) {
            canvas.dispatchEvent(
              new PointerEvent("pointermove", {
                ...place(told),
                coalescedEvents,
              }),
            );
          }
        }
        canvas.dispatchEvent(
          new PointerEvent("pointerup", {
            ...place(END),
            buttons: 0,
            pressure: 0,
          }),
        );
        await new Promise((done) => setTimeout(done, 400));
        const after = dark();
        const path = Array.from({ length: 1200 }, (_, i) =>
          at((i / 1199) * END),
        );
        // the pen's way has ink on it, but for as much as a pixel
        const near = (x, y, far) => {
          for (let dx = -far; dx <= far; dx += 0.5) {
            for (let dy = -far; dy <= far; dy += 0.5) {
              if (Math.hypot(dx, dy) <= far && after(x + dx, y + dy)) {
                return true;
              }
            }
          }
          return false;
        };
        const missed = path.filter(([x, y]) => !near(x, y, 1)).length;
        // and there is none away from it
        let stray = 0;
        for (let x = x0 - 25; x < x0 + 150; x++) {
          for (let y = y0 - 24; y < y0 + 24; y++) {
            if (after(x, y) && !before(x, y)) {
              const away = Math.min(
                ...path.map(([px, py]) => Math.hypot(px - x, py - y)),
              );
              stray = Math.max(stray, away);
            }
          }
        }
        return { missed, stray, points: path.length };
      },
      { x0: 190, y0: y },
    );
    const written = (await scene()).at(-1);
    check(
      `quick writing is where the pen was: ${name}`,
      missed === 0 && stray < written.strokeWidth * 4.25 * 0.5 + 2.5,
      `${missed} of ${points} without ink, ink up to ${stray.toFixed(
        1,
      )} px away, ${written.points.length} points`,
    );
  }
  await shot("pens-writing-phone");

  // ---- a straight line reaches the pen while it is drawn ----
  for (const [name, y] of [
    ["Tükenmez kalem", 560],
    ["Fosforlu kalem", 600],
  ]) {
    await page.keyboard.press("p");
    await pen(name).tap();
    if (
      (await pen("Yalnızca düz çizgi").getAttribute("aria-pressed")) !== "true"
    ) {
      await pen("Yalnızca düz çizgi").tap();
    }
    const from = { x: 90, y: y - 330 };
    const to = { x: 290, y: y - 270 };
    /** how far the ink on the screen is from the pen */
    const gap = (selector) =>
      page.evaluate(
        ({ selector, to }) => {
          const canvas = document.querySelector(selector);
          const box = canvas.getBoundingClientRect();
          const scale = canvas.width / box.width;
          const { data, width } = canvas
            .getContext("2d")
            .getImageData(0, 0, canvas.width, canvas.height);
          let best = Infinity;
          for (let i = 3; i < data.length; i += 4) {
            if (data[i] > 20) {
              const px = ((i - 3) / 4) % width;
              const py = Math.floor((i - 3) / 4 / width);
              best = Math.min(
                best,
                Math.hypot(px / scale - to.x, py / scale - to.y),
              );
            }
          }
          return best;
        },
        { selector, to },
      );
    const send = (type, { x, y }, buttons = 1) =>
      page.evaluate(
        ({ type, x, y, buttons }) => {
          document.querySelector("canvas.interactive").dispatchEvent(
            new PointerEvent(type, {
              bubbles: true,
              cancelable: true,
              composed: true,
              pointerId: 1,
              isPrimary: true,
              pointerType: "pen",
              pressure: buttons ? 0.6 : 0,
              button: 0,
              buttons,
              clientX: x,
              clientY: y,
            }),
          );
        },
        { type, x, y, buttons },
      );
    await send("pointerdown", from);
    await page.waitForTimeout(50);
    await send("pointermove", { x: 190, y: (from.y + to.y) / 2 });
    await page.waitForTimeout(50);
    await send("pointermove", to);
    await page.waitForTimeout(100);
    const held = await gap(
      "canvas.excalidraw__canvas:not(.interactive):not(.static)",
    );
    if (y === 560) {
      await shot("pens-straight-held-phone");
    }
    await send("pointerup", to, 0);
    await page.waitForTimeout(100);
    const line = (await scene()).at(-1);
    const [endX, endY] = line.points.at(-1);
    check(
      `a straight line reaches the pen while it is down: ${name}`,
      held < 1.5,
      `${held.toFixed(1)} px away`,
    );
    check(
      `and ends there: ${name}`,
      line.strokeOptions.streamline === 0 &&
        Math.hypot(endX - 200, endY - 60) < 1,
      JSON.stringify([line.strokeOptions, line.points]),
    );
  }

  // ---- selected ink and dashes on a phone ----
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await page.keyboard.press("p");
  await pen("Tükenmez kalem").tap();
  if (!(await sizeBox.count())) {
    await pen("Tükenmez kalem").tap();
  }
  await page.locator('.mms-pens__size button[title="Kesik"]').tap();
  await pen("Tükenmez kalem").tap();
  await page.mouse.move(40, 250);
  await page.mouse.down();
  await page.mouse.move(340, 250, { steps: 20 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  /** lengths of ink and of gaps on the screen, along the line */
  const line = () =>
    page.evaluate(() => {
      const canvas = document.querySelector("canvas.static");
      const ratio = canvas.width / canvas.getBoundingClientRect().width;
      const row = canvas
        .getContext("2d")
        .getImageData(0, Math.round(250 * ratio), canvas.width, 1).data;
      const runs = [];
      for (let x = 0; x < canvas.width; x++) {
        const dark = row[x * 4] < 140;
        if (runs.at(-1)?.dark === dark) {
          runs.at(-1).length += 1 / ratio;
        } else {
          runs.push({ dark, at: x / ratio, length: 1 / ratio });
        }
      }
      const inside = runs.slice(1, -1);
      const gaps = inside.filter((run) => !run.dark).map((run) => run.length);
      return {
        gap: gaps.reduce((sum, length) => sum + length, 0) / gaps.length,
        from: inside[0].at,
        to: inside.at(-1).at + inside.at(-1).length,
        count: gaps.length + 1,
      };
    });
  const thinLine = await line();
  await page.keyboard.press("v");
  await page.touchscreen.tap(44, 250);
  const inkMenu = page.locator(".mms-ink-menu");
  await inkMenu.waitFor();
  const inkBox = await inkMenu.boundingBox();
  const tools = await page.locator(".App-bottom-bar").boundingBox();
  check(
    "selected writing has its menu on a phone too, clear of the tools",
    inkBox.x >= 0 &&
      inkBox.x + inkBox.width <= 384 &&
      inkBox.y > 50 &&
      inkBox.y + inkBox.height <= tools.y &&
      (await inkMenu.locator("button").count()) === 3,
    JSON.stringify([inkBox, tools]),
  );
  await shot("ink-menu-phone");
  await panel(true);
  await slider.fill("20");
  await panel(false);
  await page.waitForTimeout(300);
  const thickLine = await line();
  await shot("pens-dashed-thick");
  check(
    "dashes made twice as thick are twice as far apart",
    Math.abs(thickLine.gap / thinLine.gap - 2) < 0.4 &&
      thickLine.count < thinLine.count &&
      Math.abs(thickLine.to - 340) < 6 &&
      Math.abs(thickLine.from - 40) < 6,
    JSON.stringify([thinLine, thickLine]),
  );
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(300);
  const undoneLine = await line();
  check(
    "and one step brings them back",
    undoneLine.count === thinLine.count &&
      Math.abs(undoneLine.gap - thinLine.gap) < 0.3,
    JSON.stringify(undoneLine),
  );
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  // ---- the tool that makes a shape of a sketch ----
  await page.keyboard.press("Shift+X");
  await panel(true);
  check(
    "the sketching tool has the slider",
    (await slider.isVisible()) &&
      !(await page.locator('[data-testid="strokeWidth-thin"]').isVisible()),
  );
  await slider.fill("16");
  await panel(false);
  const sketch = [
    [100, 200],
    [260, 202],
    [262, 320],
    [101, 318],
    [100, 203],
  ];
  await page.mouse.move(...sketch[0]);
  await page.mouse.down();
  for (const corner of sketch.slice(1)) {
    await page.mouse.move(...corner, { steps: 12 });
  }
  await page.mouse.up();
  const sketched = async () => {
    const [shape, ...others] = (await scene()).filter((el) => !el.isDeleted);
    return others.length ? null : shape;
  };
  const shape = await sketched();
  await shot("sketched-shape");
  await page.keyboard.press("Control+z");
  const without = await sketched();
  await page.keyboard.press("Control+Shift+z");
  const again = await sketched();
  check(
    "its shape is as thick as the slider says, also after undo and redo",
    shape?.type === "rectangle" &&
      Math.abs(shape.strokeWidth - 3.48) < 0.02 &&
      !without &&
      again?.strokeWidth === shape.strokeWidth,
    [shape?.type, shape?.strokeWidth, again?.strokeWidth].join(),
  );
});
