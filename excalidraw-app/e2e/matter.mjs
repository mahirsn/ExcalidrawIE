/**
 * What things are made of, as a person says it: water by a tap, iron from the
 * periodic table, a matter of one's own by its numbers. Then too much salt is
 * put into water. That the numbers are right is tested by the experiments and
 * by solutions.test.ts.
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
  const last = async () => (await scene()).filter((el) => !el.isDeleted).pop();
  const panel = page.locator(".mms-behaviors");
  const opener = page.locator('.mms-setup button[title="Madde"]');
  const choose = (name) =>
    panel.getByRole("button", { name, exact: true }).tap();

  await draw("r", [480, 200], [780, 420]);
  await shot("matter-buttons");
  check(
    "the buttons stand with the other properties",
    await opener.evaluate((one) => !!one.closest(".compact-shape-actions")),
  );
  await opener.tap();
  await choose("Su");
  let now = await last();
  check(
    "it is water, and looks like it",
    now.customData.matter.of === "water" && now.backgroundColor === "#a5d8ff",
    JSON.stringify([now.customData, now.backgroundColor]),
  );
  await panel.getByRole("button", { name: "Işık" }).tap();
  const index = panel.locator('[data-quantity="index"] input[type="text"]');
  check(
    "it knows its refractive index",
    (await index.inputValue()) === "1.33",
    await index.inputValue(),
  );
  await index.fill("1,4");
  await index.press("Enter");
  now = await last();
  check(
    "which can be another",
    now.customData.matter.index === 1.4 && now.customData.matter.of === "water",
    JSON.stringify(now.customData.matter),
  );
  await shot("matter-panel");
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(200);
  check(
    "one step takes it back",
    (await last()).customData.matter.index === undefined,
  );

  // ---- a matter that nobody knows ----
  await draw("r", [820, 440], [900, 500]);
  await choose("Özel madde");
  await panel.getByLabel("Ad", { exact: true }).fill("Bizimki");
  await panel.getByLabel("Ad", { exact: true }).press("Enter");
  now = await last();
  check(
    "a matter of one's own has a name and its numbers",
    now.customData.matter.name === "Bizimki" &&
      now.customData.matter.of === undefined,
    JSON.stringify(now.customData.matter),
  );

  // ---- the periodic table ----
  await panel.getByRole("button", { name: /Periyodik tablo/ }).tap();
  const cells = panel.locator(".mms-elements button");
  check("118 elements", (await cells.count()) === 118);
  const cell = await cells.first().boundingBox();
  check(
    "each large enough for a finger",
    cell.width >= 32 && cell.height >= 32,
    JSON.stringify(cell),
  );
  await shot("matter-elements");
  await panel.getByRole("button", { name: "26 Demir" }).tap();
  now = await last();
  check("iron from the table", now.customData.matter.of === "Fe");
  await page.keyboard.press("Delete");

  // ---- salt in the water ----
  await page.waitForTimeout(500);
  await draw("r", [600, 230], [660, 250]);
  await opener.tap();
  await panel.getByRole("button", { name: /^Tuz/ }).tap();
  await choose("Sahne yap");
  const bar = page.locator("[data-scene]").first();
  await bar.waitFor();
  await page.waitForTimeout(600);
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(2500);
  await shot("matter-salt");
  check("it plays", (await bar.getAttribute("data-status")) === "playing");
  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  // ---- the sample ----
  await page.locator(".App-toolbar__extra-tools-trigger").tap();
  await page.getByRole("menuitem", { name: "Simülasyon ekle" }).tap();
  await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).tap();
  await page
    .locator(".mms-sim-dialog__samples button")
    .filter({ hasText: "Doygun çözelti" })
    .tap();
  await bar.waitFor();
  await page.waitForTimeout(1500);
  const document = JSON.stringify(await scene());
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(1200);
  await shot("solution-falls");
  await page.waitForTimeout(9000);
  await shot("solution-saturated");
  check(
    "the document hears nothing of it",
    JSON.stringify(await scene()) === document,
  );
});
