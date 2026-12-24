/**
 * A drawn line becomes a string: chosen in the panel, played, and seen to
 * swing. That it swings rightly is told by the experiments.
 */
import { TABLET, run } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  await page.keyboard.press("l");
  await page.mouse.move(250, 380);
  await page.mouse.down();
  await page.mouse.move(850, 380, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.waitForTimeout(250);
  await page.locator(".App-toolbar__extra-tools-trigger").tap();
  await page.getByText("Davranışlar").tap();
  const panel = page.locator(".mms-behaviors");
  await panel.getByText("Dalga", { exact: true }).tap();
  const choose = (name) =>
    panel.getByRole("button", { name, exact: true }).tap();
  await choose("Tel");
  await choose("30 cm");
  await choose("Serbest");
  await shot("string-panel");
  const line = (await scene()).find((el) => el.type === "line");
  check(
    "the line is a string",
    JSON.stringify(line.customData.wave) ===
      JSON.stringify({ is: "string", swing: 30, end: "loose" }),
    line.customData.wave,
  );
  await choose("Sahne yap");
  const bar = page.locator("[data-scene]");
  await bar.waitFor();
  const document = JSON.stringify(await scene());

  /** how far above and below the line something is drawn, in pixels */
  const reach = () =>
    page.evaluate(() => {
      const [x, y, width, height] = [260, 280, 560, 200].map((v) =>
        Math.round(v * devicePixelRatio),
      );
      const { data } = document
        .querySelector(".mms-scene-stage")
        .getContext("2d")
        .getImageData(x, y, width, height);
      let [top, bottom] = [height, 0];
      for (let row = 0; row < height; row++) {
        for (let column = 0; column < width; column++) {
          if (data[(row * width + column) * 4 + 3] > 128) {
            const i = (row * width + column) * 4;
            if (data[i] < 120) {
              top = Math.min(top, row);
              bottom = Math.max(bottom, row);
            }
          }
        }
      }
      return [100 - top / devicePixelRatio, bottom / devicePixelRatio - 100];
    });
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(3500);
  await bar.getByRole("button", { name: "Duraklat" }).tap();
  await shot("string-swings");
  const [up, down] = await reach();
  check("it swings to both sides", up > 15 && down > 15, [up, down]);
  check(
    "the document hears nothing of it",
    JSON.stringify(await scene()) === document,
  );
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  // ---- the sample ----
  await page.locator(".App-toolbar__extra-tools-trigger").click();
  await page.getByRole("menuitem", { name: "Simülasyon ekle" }).click();
  await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).click();
  await page
    .locator(".mms-sim-dialog__samples button")
    .filter({ hasText: "Telde dalga" })
    .click();
  await bar.first().waitFor();
  await page.waitForTimeout(1200);
  await bar.first().getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(6000);
  await shot("string-sample");
});
