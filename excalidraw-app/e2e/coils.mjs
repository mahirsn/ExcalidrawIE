/**
 * Coils as a person meets them: a box that is made one, a generator that
 * lights a lamp, and a magnet that is slowed until the switch is opened. That
 * the numbers are right is tested by the experiments.
 */
import { TABLET, run } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  const bar = page.locator("[data-scene]").first();
  await page.keyboard.press("r");
  await page.mouse.move(400, 300);
  await page.mouse.down();
  await page.mouse.move(560, 400, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  await page.keyboard.press("v");
  await page.locator(".App-toolbar__extra-tools-trigger").tap();
  await page.getByText("Davranışlar").tap();
  const panel = page.locator(".mms-behaviors");
  await panel.getByText("Devre", { exact: true }).tap();
  await panel.getByRole("button", { name: "Bobin", exact: true }).tap();
  await panel.getByRole("button", { name: "2000", exact: true }).tap();
  await shot("coils-panel");
  const { circuit } = (await scene()).find(
    (el) => !el.isDeleted && el.type === "rectangle",
  ).customData;
  check(
    "a box is a coil of so many turns",
    circuit.is === "coil" && circuit.turns === 2000,
    JSON.stringify(circuit),
  );
  const clear = async () => {
    await page.keyboard.press("Escape");
    await page.keyboard.press("v");
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Delete");
  };
  await clear();

  const sample = async (name) => {
    await page.locator(".App-toolbar__extra-tools-trigger").tap();
    await page.getByRole("menuitem", { name: "Simülasyon ekle" }).tap();
    await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(2).tap();
    await page
      .locator(".mms-sim-dialog__samples button")
      .filter({ hasText: name })
      .tap();
    await bar.waitFor();
    await page.waitForTimeout(1500);
  };
  /** how much of the light of a lamp is seen on the canvas */
  const glow = () =>
    page.evaluate(() => {
      const canvas = document.querySelector(".mms-scene-stage");
      const { data } = canvas
        .getContext("2d")
        .getImageData(0, 0, canvas.width, canvas.height);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b, a] = data.slice(i, i + 4);
        count += r > 220 && g > 180 && b < 215 && a > 20 && r - b > 40 ? 1 : 0;
      }
      return count;
    });
  /** the most of some moments: it flickers */
  const brightest = async () => {
    let most = 0;
    for (let i = 0; i < 12; i++) {
      most = Math.max(most, await glow());
      await page.waitForTimeout(70);
    }
    return most;
  };
  await sample("Jeneratör");
  const dark = await glow();
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(2500);
  const light = await brightest();
  await shot("coils-generator");
  check("the lamp of a generator shines", light > dark + 300, [dark, light]);
  await clear();

  await sample("Bobinin içinde salınan mıknatıs");
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(700);
  await shot("coils-swing");
  const { x, y, width, height } = (await scene()).find(
    (el) => !el.isDeleted && el.customData?.circuit?.is === "switch",
  );
  const view = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("excalidraw-state")),
  );
  await page.touchscreen.tap(
    (x + width / 2 + view.scrollX) * view.zoom.value,
    (y + height / 2 + view.scrollY) * view.zoom.value,
  );
  await page.waitForTimeout(500);
  const without = await brightest();
  await shot("coils-open");
  check("with the switch open no lamp shines", without < 300, without);
  check("it plays on", (await bar.getAttribute("data-status")) === "playing");
});
