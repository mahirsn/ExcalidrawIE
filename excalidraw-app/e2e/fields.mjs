/**
 * Fields as a person makes them: a box that is one, a circle with a charge,
 * and the lines around two charges. That the numbers are right is tested by
 * the experiments.
 */
import { TABLET, run } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  const draw = async (key, from, to) => {
    await page.keyboard.press(key);
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(250);
  };
  await draw("r", [350, 200], [850, 560]);
  await draw("o", [560, 260], [600, 300]);
  await page.keyboard.press("Control+a");
  await page.locator("[data-make-scene]").tap();
  const bar = page.locator("[data-scene]").first();
  await bar.waitFor();
  await page.waitForTimeout(800);
  await bar.locator("button").last().tap();
  await bar.getByRole("button", { name: "Simülasyonu düzenle" }).tap();
  await page.waitForTimeout(400);
  /** a tap on the left edge of the one of this type */
  const choose = async (type) => {
    const own = (await scene()).find((el) => !el.isDeleted && el.type === type);
    const view = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("excalidraw-state")),
    );
    await page.mouse.click(
      (own.x + view.scrollX) * view.zoom.value,
      (own.y + own.height / 2 + view.scrollY) * view.zoom.value,
    );
    await page.waitForTimeout(300);
  };
  const rulesOf = async (type) =>
    (await scene()).find((el) => !el.isDeleted && el.type === type).customData
      .physics;
  const row = (name) => page.locator(`[data-rule="${name}"]`);
  await choose("rectangle");
  await row("behaves").getByText("Alan", { exact: true }).tap();
  await shot("fields-zone");
  const zone = await rulesOf("rectangle");
  check(
    "a box is a field that does something at once",
    zone.behaves === "field" && zone.magnetic > 0,
    JSON.stringify(zone),
  );
  await choose("ellipse");
  await page.getByRole("button", { name: "Elektrik ve manyetik" }).tap();
  await row("charge").getByText("+").tap();
  await shot("fields-charge");
  check("a circle has a charge", (await rulesOf("ellipse")).charge > 0);
  await bar.getByRole("button", { name: "Düzenlemeyi kaydet" }).tap();
  await page.waitForTimeout(300);
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(700);
  await shot("fields-falls");
  await bar.getByRole("button", { name: "Duraklat" }).tap();
  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  const sample = async (name) => {
    await page.locator(".App-toolbar__extra-tools-trigger").tap();
    await page.getByRole("menuitem", { name: "Simülasyon ekle" }).tap();
    await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).tap();
    await page
      .locator(".mms-sim-dialog__samples button")
      .filter({ hasText: name })
      .tap();
    await bar.waitFor();
    await page.waitForTimeout(1500);
  };
  await sample("Manyetik alanda yük");
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(2500);
  await shot("fields-circle");
  check("it plays", (await bar.getAttribute("data-status")) === "playing");
  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  await sample("İki yükün elektrik alanı");
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(800);
  await shot("fields-lines");
  /** how much of the scene is in about this color */
  const painted = (color) =>
    page.evaluate((color) => {
      const canvas = document.querySelector(".mms-scene-stage");
      const { data } = canvas
        .getContext("2d")
        .getImageData(0, 0, canvas.width, canvas.height);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        const isIt = [0, 1, 2].every(
          (k) => Math.abs(data[i + k] - color[k]) < 24,
        );
        count += isIt && data[i + 3] > 100 ? 1 : 0;
      }
      return count;
    }, color);
  // what #7048e8 is at three quarters on nothing
  const VIOLET = [112, 72, 232];
  const drawnLines = await painted(VIOLET);
  check("lines are drawn", drawnLines > 1000, drawnLines);
  await bar.getByRole("button", { name: "Simülasyon ayarları" }).tap();
  await shot("fields-settings");
  await bar.getByRole("button", { name: "Alan çizgileri" }).tap();
  await page.waitForTimeout(600);
  await shot("fields-without");
  const without = await painted(VIOLET);
  check("one tap takes them away", without < drawnLines / 4, without);
});
