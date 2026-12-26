/**
 * Menus that are open go: with a second tap, a tap beside them, Escape, the
 * back button of Android, another menu, another tool, and with what they were
 * for. Each is done twice, and what is left on the screen is counted.
 */
import { TABLET, run } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot }) => {
  await open();
  const draw = async (from, to) => {
    await page.keyboard.press("r");
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(300);
  };
  await draw([520, 200], [660, 300]);
  await draw([520, 420], [660, 520]);
  const panels = page.locator(".mms-behaviors");
  const opener = (name) =>
    page.locator(`.mms-setup button[title="${name}"]`).first();
  const isOpen = async () => {
    // long enough for a late click to open it again
    await page.waitForTimeout(450);
    return panels.count();
  };
  const choose = async (y = 200) => {
    await page.keyboard.press("v");
    await page.mouse.click(560, y);
    await page.waitForTimeout(250);
  };
  const twice = async (name, act, after = () => true) => {
    const left = [];
    for (let i = 0; i < 2; i++) {
      await choose();
      if (!(await panels.count())) {
        await opener("Madde").tap();
      }
      const before = await isOpen();
      await act();
      left.push(before, await isOpen(), await after());
    }
    check(name, left.join() === "1,0,true,1,0,true", left.join());
  };
  const tool = () =>
    page
      .locator(
        ".App-toolbar [aria-pressed=true]:not([data-testid=toolbar-lock])",
      )
      .first()
      .getAttribute("data-testid");

  await twice("a second tap closes it", () => opener("Madde").tap());
  await twice("a tap on the empty canvas closes it", () =>
    page.touchscreen.tap(900, 650),
  );
  await twice(
    "Escape closes it, and the shape stays chosen",
    () => page.keyboard.press("Escape"),
    () => opener("Madde").isVisible(),
  );
  await twice("the back button closes it", () =>
    page.evaluate(() => window.mmsBack()),
  );
  await twice(
    "a tool closes it, and is taken with one tap",
    () => page.locator('.App-toolbar [data-testid="toolbar-ellipse"]').tap(),
    async () => (await tool()) === "toolbar-ellipse",
  );
  await twice(
    "another menu closes it, and opens with one tap",
    () => page.locator(".App-toolbar__extra-tools-trigger").tap(),
    async () => {
      const there = await page
        .locator(".App-toolbar__extra-tools-dropdown")
        .isVisible();
      await page.keyboard.press("Escape");
      return there;
    },
  );
  await twice("it goes with what it was for", async () => {
    await page.keyboard.press("Delete");
    await page.waitForTimeout(200);
    const left = await isOpen();
    await page.keyboard.press("Control+z");
    if (left) {
      throw new Error("it stays after its shape was deleted");
    }
  });

  for (let i = 0; i < 2; i++) {
    await choose();
    await opener("Madde").tap();
    await opener("Fizik").tap();
    check("the other panel takes its place", (await isOpen()) === 1);
    await choose(420);
    check("another shape keeps one panel", (await isOpen()) === 1);
    await page.keyboard.press("Escape");
  }

  // the settings of a scene
  await page.locator(".App-toolbar__extra-tools-trigger").tap();
  await page.getByRole("menuitem", { name: "Simülasyon ekle" }).tap();
  await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).tap();
  await page.locator(".mms-sim-dialog__samples button").first().tap();
  const more = page.locator(".mms-scene-bar__more");
  const settings = page.locator("[data-scene] button[aria-expanded]").first();
  await settings.waitFor();
  await page.waitForTimeout(1000);
  for (const [name, act] of [
    ["a second tap", () => settings.tap()],
    ["Escape", () => page.keyboard.press("Escape")],
    ["the back button", () => page.evaluate(() => window.mmsBack())],
    ["a tap beside it", () => page.touchscreen.tap(900, 770)],
    [
      "a tool",
      () => page.locator('.App-toolbar [data-testid="toolbar-ellipse"]').tap(),
    ],
  ]) {
    const left = [];
    for (let i = 0; i < 2; i++) {
      await settings.tap();
      await page.waitForTimeout(250);
      left.push(await more.count());
      await act();
      await page.waitForTimeout(450);
      left.push(await more.count());
    }
    check(
      `${name} closes the settings`,
      left.join() === "1,0,1,0",
      left.join(),
    );
  }

  // and nothing is left behind
  await page.keyboard.press("v");
  const nodes = () =>
    page.evaluate(() => document.querySelectorAll("*").length);
  await settings.tap();
  await settings.tap();
  await page.waitForTimeout(300);
  const before = await nodes();
  for (let i = 0; i < 50; i++) {
    await settings.tap();
    await settings.tap();
  }
  await page.waitForTimeout(500);
  const after = await nodes();
  check(
    "after fifty times nothing is left",
    (await more.count()) === 0 && Math.abs(after - before) < 5,
    [before, after],
  );
  await shot("menus-after");
});
