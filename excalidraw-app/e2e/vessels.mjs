/**
 * Two drawn circles and a line: the line becomes a pipe with a valve, one
 * circle is full of air, and a tap on the valve halves the pressure. That the
 * numbers are right is tested by the experiments and by vessels.test.ts.
 */
import { TABLET, closePanel, openPhysics, run } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  const draw = async (key, from, to) => {
    await closePanel(page);
    await page.keyboard.press(key);
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(250);
  };
  const panel = page.locator(".mms-behaviors");
  const choose = (name) =>
    panel.getByRole("button", { name, exact: true }).tap();
  await draw("o", [300, 250], [500, 450]);
  await page.locator('.mms-setup button[title="Madde"]').tap();
  await choose("Hava");
  await draw("o", [650, 250], [850, 450]);
  await draw("l", [495, 350], [655, 350]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  await page.mouse.click(575, 350);
  await openPhysics(page, "Gaz");
  await choose("Vanalı boru");
  await shot("vessels-panel");
  const line = (await scene()).find((el) => el.type === "line");
  check(
    "the line is a pipe",
    line.customData?.vessel?.is === "pipe",
    JSON.stringify(line.customData),
  );
  await choose("Sahne yap");
  const bar = page.locator("[data-scene]").first();
  await bar.waitFor();
  await page.waitForTimeout(600);
  const parts = (await scene()).filter(
    (el) => !el.isDeleted && el.customData?.scenePart,
  );
  check("all three are in the scene", parts.length === 3, parts.length);
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(1200);
  await shot("vessels-shut");
  /** how much of a circle is dots and letters */
  const inkIn = (x) =>
    page.evaluate((x) => {
      const canvas = document.querySelector(".mms-scene-stage");
      const ratio = canvas.width / canvas.getBoundingClientRect().width;
      const { data } = canvas
        .getContext("2d")
        .getImageData((x - 70) * ratio, 280 * ratio, 140 * ratio, 50 * ratio);
      let count = 0;
      for (let i = 3; i < data.length; i += 4) {
        count += data[i] > 100 ? 1 : 0;
      }
      return count;
    }, x);
  const before = [await inkIn(400), await inkIn(750)];
  await page.touchscreen.tap(575, 350);
  await page.waitForTimeout(6000);
  await shot("vessels-open");
  const after = [await inkIn(400), await inkIn(750)];
  check(
    "the gas went over by a tap on the valve",
    before[1] === 0 && after[1] > 0 && after[0] < before[0],
    JSON.stringify([before, after]),
  );
});
