/**
 * Heat as a person makes it: two boxes, and a few taps. That the numbers are
 * right is tested by the experiments and by heat.test.ts.
 */
import { TABLET, openPhysics, run } from "./run.mjs";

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
  await draw("r", [120, 200], [420, 360]);
  const panel = await openPhysics(page, "Isı");
  const choose = (name) =>
    panel.getByRole("button", { name, exact: true }).tap();
  await choose("Cisim");
  await choose("-20 °C");
  const chosen = await panel.boundingBox();
  check(
    "the panel doesn't cover what it sets up",
    chosen.x > 420 || chosen.y > 360,
    JSON.stringify(chosen),
  );
  await draw("r", [120, 364], [420, 394]);
  await choose("Isıtıcı");
  await choose("2000 W");
  await shot("heat-panel");
  check(
    "it says what it heats",
    /Isıtılan cisim\s+Su \(2000 W\)/.test(await panel.innerText()),
  );
  const heater = panel.getByRole("switch", { name: "Isıtıcı" });
  await heater.tap();
  await heater.tap();
  const kinds = (await scene())
    .filter((el) => !el.isDeleted)
    .map((el) => el.customData?.heat);
  check(
    "ice and a heater are drawn",
    kinds.length === 2 &&
      Math.abs(kinds[0].warmth - 253.15) < 0.01 &&
      kinds[1].watts === 2000,
    JSON.stringify(kinds),
  );
  await choose("Sahne yap");
  const bar = page.locator("[data-scene]").first();
  await bar.waitFor();
  await page.waitForTimeout(600);
  check(
    "both are in the scene",
    (await scene()).filter((el) => !el.isDeleted && el.customData?.scenePart)
      .length === 2,
  );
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
  await sample("Buzdan buhara");
  const document = JSON.stringify(await scene());
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(3500);
  await shot("heat-melts");
  await page.waitForTimeout(9000);
  await shot("heat-boils");
  check(
    "the document hears nothing of it",
    JSON.stringify(await scene()) === document,
  );
  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  await sample("Buhar ve yoğuşma");
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(14000);
  await shot("heat-steam");
  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  await sample("Suda soğuyan metal");
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(2500);
  await shot("heat-mixes");
  check("it plays", (await bar.getAttribute("data-status")) === "playing");
});
