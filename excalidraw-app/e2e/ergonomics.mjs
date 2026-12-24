/** The tools at the bottom, and for a left hand: all of it stays in reach. */
import { TABLET, run } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  const { width, height } = page.viewportSize();
  const toggle = async (name) => {
    await page.locator(".main-menu-trigger").click();
    await page.getByText("Tercihler", { exact: true }).click();
    await page.getByText(name, { exact: true }).click();
    await shot(`ergonomics-menu-${name.split(" ")[0].toLowerCase()}`);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    if (await page.locator(".dropdown-menu").count()) {
      await page.locator(".main-menu-trigger").click();
    }
    await page.waitForTimeout(300);
  };
  const box = (selector) => page.locator(selector).first().boundingBox();
  const isWithin = ({ x, y, width: w, height: h }) =>
    x >= 0 && y >= 0 && x + w <= width && y + h <= height;
  const apart = (a, b) =>
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y;

  await page.keyboard.press("p");
  await toggle("Araç çubuğu altta");
  await page.keyboard.press("p");
  const tools = await box(".App-toolbar");
  const pens = await box(".mms-pens");
  check("the tools are at the bottom", tools.y > height / 2, tools.y);
  check(
    "the pens are above them, and nothing lies over the other",
    pens.y + pens.height <= tools.y &&
      apart(tools, await box(".undo-redo-buttons")) &&
      apart(tools, await box(".mms-full-screen-enter")),
    JSON.stringify([pens, tools]),
  );
  await page.locator('.mms-pens button[title="Tükenmez kalem"]').tap();
  const size = await box(".mms-pens__size");
  check(
    "the size opens upwards, all of it on the screen",
    isWithin(size) && size.y + size.height <= pens.y,
    JSON.stringify(size),
  );
  await shot("ergonomics-low");
  await page.keyboard.press("Escape");

  await toggle("Sol elle yazıyorum");
  await page.keyboard.press("p");
  const properties = await box(".compact-shape-actions");
  check(
    "for a left hand the properties are at the right",
    isWithin(properties) && properties.x > width / 2,
    JSON.stringify(properties),
  );
  check(
    "not over what is there",
    apart(properties, await box(".mms-full-screen-enter")) &&
      properties.y >= 60,
  );
  await page.mouse.move(200, 300);
  await page.mouse.down();
  await page.mouse.move(400, 360, { steps: 8 });
  await page.mouse.up();
  check("one can write where they were", (await scene()).length === 1);
  await shot("ergonomics-left");

  await page.reload();
  await page.waitForSelector("canvas.interactive", { timeout: 60000 });
  await page.waitForTimeout(800);
  check(
    "it is kept for the next time",
    (await box(".App-toolbar")).y > height / 2,
  );
});
