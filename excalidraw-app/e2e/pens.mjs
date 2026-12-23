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
      straight.points.every(([, y]) => y === 0) &&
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
  const slider = page.locator('.mms-pens__size input[title="Kalınlık"]');
  if (!(await slider.count())) {
    await pen("Tükenmez kalem").tap();
  }
  await slider.fill("10");
  await shot("pens-size");
  await stroke([300, 200], [350, 260]);
  const thick = (await scene()).at(-1);
  check(
    "the slider sets how thick it writes",
    Math.abs(thick.strokeWidth / width_ - 2) < 0.02,
    `${width_} → ${thick.strokeWidth}`,
  );
  await page.keyboard.press("Control+z");
  await slider.fill("0");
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
  await page.locator('.mms-pens__size button[title="Düz"]').tap();
  await pen("Tükenmez kalem").tap();
  check("and goes when tapped again", (await slider.count()) === 0);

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
  await page.locator(".main-menu-trigger").tap();
  await page.getByText("Tercihler", { exact: true }).tap();
  await page.getByText("Kalemleri düzenle", { exact: true }).tap();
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
});
