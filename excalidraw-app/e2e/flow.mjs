/**
 * Liquids that flow, as a person makes them: water is let go in the panel, and
 * a cup of oil is poured over water. How long a frame takes is measured, for
 * nothing else in a scene reckons as much.
 */
import { TABLET, run } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  await page.keyboard.press("r");
  await page.mouse.move(480, 200);
  await page.mouse.down();
  await page.mouse.move(780, 420, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  await page.locator('.mms-setup button[title="Madde"]').tap();
  const panel = page.locator(".mms-behaviors");
  const choose = (name) =>
    panel.getByRole("button", { name, exact: true }).tap();
  const last = async () => (await scene()).filter((el) => !el.isDeleted).pop();
  await choose("Su");
  await choose("Serbest, akar");
  check(
    "water is let go",
    (await last()).customData.physics?.flows === true,
    JSON.stringify((await last()).customData),
  );
  await shot("flow-panel");
  await choose("Sabit");
  check(
    "and held again",
    (await last()).customData.physics?.flows === undefined,
  );
  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  const bar = page.locator(".mms-scene-bar");
  await page.locator(".App-toolbar__extra-tools-trigger").tap();
  await page.getByRole("menuitem", { name: "Simülasyon ekle" }).tap();
  await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).tap();
  await page
    .locator(".mms-sim-dialog__samples button")
    .filter({ hasText: "Suya yağ dökme" })
    .tap();
  await bar.waitFor();
  await page.waitForTimeout(1500);
  await shot("flow-ready");
  const document = JSON.stringify(await scene());
  await bar.getByRole("button", { name: "Oynat" }).tap();
  /** how much of a place on the stage is as yellow as the oil */
  const yellow = (left, top, width, height) =>
    page.evaluate(
      ([x, y, w, h]) => {
        const { data } = document
          .querySelector(".mms-scene-stage")
          .getContext("2d")
          .getImageData(
            ...[x, y, w, h].map((v) => Math.round(v * devicePixelRatio)),
          );
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          count +=
            data[i] > 230 && data[i + 1] > 150 && data[i + 2] < 60 ? 1 : 0;
        }
        return (4 * count) / data.length;
      },
      [left, top, width, height],
    );
  // where the oil was, and the upper part of the water
  const spots = [
    [320, 305, 100, 90],
    [220, 440, 460, 100],
  ];
  for (const second of [2, 4, 7]) {
    await page.waitForTimeout(second === 7 ? 3000 : 2000);
    await shot(`flow-${second}s`);
  }
  const frames = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const times = [];
        let before = performance.now();
        const next = (now) => {
          times.push(now - before);
          before = now;
          if (times.length < 180) {
            requestAnimationFrame(next);
          } else {
            times.sort((a, b) => a - b);
            resolve({ half: times[90], most: times[171] });
          }
        };
        requestAnimationFrame(next);
      }),
  );
  check(
    "it goes on while it is poured",
    frames.half < 60,
    `a frame in ${frames.half.toFixed(1)} ms, 95 % in ${frames.most.toFixed(
      1,
    )} ms`,
  );
  await page.waitForTimeout(8000);
  await shot("flow-rests");
  const [inCup, onWater] = [
    await yellow(...spots[0]),
    await yellow(...spots[1]),
  ];
  check(
    "the oil is seen on the water, not in the cup",
    inCup < 0.1 && onWater > 0.08,
    [inCup, onWater],
  );
  check(
    "it plays",
    (await page.locator("[data-scene]").first().getAttribute("data-status")) ===
      "playing",
  );
  check(
    "the document hears nothing of it",
    JSON.stringify(await scene()) === document,
  );

  // ---- its settings lie beside it, so that what they do is seen ----
  await bar.getByRole("button", { name: "Duraklat" }).tap();
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Control+Minus");
  }
  await page.waitForTimeout(800);
  await bar.getByRole("button", { name: "Simülasyon ayarları" }).tap();
  await page.waitForTimeout(300);
  await shot("flow-settings");
  const view = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("excalidraw-state")),
  );
  const zoom = view.zoom.value;
  const frame = (await scene()).find(
    (el) => !el.isDeleted && el.type === "frame",
  );
  const [left, top] = [
    (frame.x + view.scrollX) * zoom,
    (frame.y + view.scrollY) * zoom,
  ];
  const menu = await page.locator(".mms-scene-bar__more").boundingBox();
  const isClear =
    menu.x >= left + frame.width * zoom ||
    menu.x + menu.width <= left ||
    menu.y >= top + frame.height * zoom;
  check("its settings don't cover it", zoom < 0.7 && isClear, [
    zoom,
    left,
    menu.x,
  ]);
});
