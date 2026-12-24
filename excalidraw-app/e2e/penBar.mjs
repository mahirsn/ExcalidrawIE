/** The bar of the pens: nothing opens over it, and it stays where it is. */
import { TABLET, run } from "./run.mjs";

const apart = (a, b) =>
  a.x + a.width <= b.x ||
  b.x + b.width <= a.x ||
  a.y + a.height <= b.y ||
  b.y + b.height <= a.y;

await run(TABLET, async ({ page, check, open, shot }) => {
  await open();
  const bar = page.locator(".mms-pens");
  const pen = (name) => bar.locator(`button[title="${name}"]`);
  const choice = page.locator(".tool-popover-content");

  await page.locator('[data-testid="toolbar-freedraw"]').first().tap();
  await bar.waitFor();
  if (!(await choice.count())) {
    await page.locator('[data-testid="toolbar-freedraw"]').first().tap();
  }
  await page.waitForTimeout(400);
  await shot("pen-bar-choice");
  const boxes = [await bar.boundingBox(), await choice.boundingBox()];
  check(
    "the choice of drawing or shapes doesn't lie over the pens",
    apart(...boxes),
    JSON.stringify(boxes),
  );
  await pen("Tükenmez kalem").tap();
  await page.locator(".mms-pens__size").waitFor();
  check("nor over the size of a pen", !(await choice.isVisible()));
  await shot("pen-bar-size");
  await page.touchscreen.tap(600, 650);
  await page.waitForTimeout(300);
  check(
    "a tap elsewhere puts the size away",
    (await page.locator(".mms-pens__size").count()) === 0,
  );

  const before = await pen("Dolma kalem").boundingBox();
  await pen("Bu kalemi favorilere ekle").tap();
  await pen("Yalnızca düz çizgi").tap();
  await page.waitForTimeout(300);
  await shot("pen-bar-favorite");
  const after = await pen("Dolma kalem").boundingBox();
  check(
    "the pens stay where they are when one becomes a favourite",
    Math.abs(before.x - after.x) < 1 && Math.abs(before.y - after.y) < 1,
    JSON.stringify([before, after]),
  );
  const filled = await bar.evaluate((node) => {
    const clear = "rgba(0, 0, 0, 0)";
    return [...node.querySelectorAll('button[aria-pressed="true"]')]
      .filter((button) => getComputedStyle(button).backgroundColor !== clear)
      .map(({ title }) => title);
  });
  check(
    "one button is filled: the pen in hand",
    filled.join() === "Tükenmez kalem",
    filled.join(),
  );
});
