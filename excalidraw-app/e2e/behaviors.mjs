/** A drawing that can be used: set up in the panel, then dragged and tapped. */
import { TABLET, openPhysics, run } from "./run.mjs";

// between the editor's panel on the left and the one below
const PIECE = [300, 150];
const PLACE = [600, 150];
const BUTTON = [300, 320];
const SECRET = [530, 320];
const END = [530, 460];

await run(TABLET, async ({ page, check, open, shot, scene, fingers }) => {
  await open();
  for (const [x, y] of [PLACE, PIECE, BUTTON, SECRET, END]) {
    await page.keyboard.press("r");
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 120, y + 60, { steps: 4 });
    await page.mouse.up();
  }
  const [place, piece, button, secret, end] = (await scene()).map(
    ({ id }) => id,
  );
  const behaviors = async () =>
    Object.fromEntries(
      (await scene()).map((el) => [el.id, el.customData?.behavior]),
    );
  const edge = ([x, y]) => page.mouse.click(x, y + 30);
  const panel = page.locator(".mms-behaviors");
  const row = (name) => panel.locator(`[data-behavior="${name}"]`);

  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  await page.keyboard.press("Escape");
  check(
    "nothing to set up without a selection",
    (await page.locator(".mms-setup button").count()) === 0,
  );

  // ---- a piece that belongs somewhere ----
  await edge(PIECE);
  await openPhysics(page, "Etkileşim");
  await row("drag").getByText("Evet").tap();
  await row("target").getByText("Seç…").tap();
  // people look for it first: the panel waits for them
  await page.waitForTimeout(700);
  await edge(PLACE);
  await row("step").waitFor();
  await shot("behaviors-panel");
  check(
    "a piece gets its place",
    JSON.stringify((await behaviors())[piece]) ===
      JSON.stringify({ drag: true, step: 1, target: place }),
    JSON.stringify((await behaviors())[piece]),
  );
  // ---- a button that shows something ----
  await edge(BUTTON);
  await row("click").locator("select").selectOption({ label: "Göster" });
  await edge(SECRET);
  await row("what").waitFor();
  let all = await behaviors();
  check(
    "a button shows what was hidden",
    JSON.stringify(all[button]) ===
      JSON.stringify({ click: [{ do: "show", ids: [secret] }] }) &&
      all[secret]?.hidden === true,
    JSON.stringify([all[button], all[secret]]),
  );
  // ---- what comes when the step is done ----
  await edge(END);
  await row("shown")
    .locator("select")
    .selectOption({ label: "1. aşamadan sonra" });
  all = await behaviors();
  check("and one comes after the step", all[end]?.after === 1);

  // ---- in use ----
  /** how much is painted in the box of a thing */
  const inkAt = ([x, y]) =>
    page.evaluate(
      ([x, y]) => {
        const canvas = document.querySelector("canvas.static");
        const ratio = canvas.width / canvas.getBoundingClientRect().width;
        const { data } = canvas
          .getContext("2d")
          .getImageData(
            (x - 5) * ratio,
            (y - 5) * ratio,
            130 * ratio,
            70 * ratio,
          );
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          count += data[i + 3] > 100 && data[i] < 128 ? 1 : 0;
        }
        return count;
      },
      [x, y],
    );
  const drawn = await scene();
  await panel.getByText("Dene").tap();
  await page.waitForTimeout(400);
  await shot("behaviors-start");
  check(
    "what is hidden isn't seen",
    (await inkAt(SECRET)) === 0 && (await inkAt(END)) === 0,
    `${await inkAt(SECRET)}, ${await inkAt(END)}`,
  );
  await page.touchscreen.tap(BUTTON[0] + 60, BUTTON[1] + 30);
  await page.waitForTimeout(700);
  check("a tap on the button shows it", (await inkAt(SECRET)) > 100);

  const pull = (to, options) =>
    fingers(
      Array.from({ length: 10 }, (_, i) => [
        [360 + ((to[0] - 360) * i) / 9, 180 + ((to[1] - 180) * i) / 9],
      ]),
      options,
    );
  const alone = await inkAt(PLACE);
  await pull([645, 195], { rest: 50 });
  const mark = page.locator(".mms-behavior-mark");
  check("it says that it is right", (await mark.textContent()) === "✓");
  await shot("behaviors-right");
  await page.waitForTimeout(1200);
  check(
    "the piece is in its place, and the end is there",
    (await inkAt(PIECE)) === 0 &&
      (await inkAt(PLACE)) >= alone &&
      (await inkAt(END)) > 100,
    `${await inkAt(PIECE)}, ${await inkAt(PLACE)}, ${await inkAt(END)}`,
  );
  check(
    "the step is done",
    (await panel.textContent()).includes("1/1 aşama bitti"),
    await panel.textContent(),
  );
  check(
    "nothing of it is in the document",
    JSON.stringify(await scene()) === JSON.stringify(drawn),
  );
  await panel.locator('button[title="Baştan başla"]').tap();
  await page.waitForTimeout(800);
  check(
    "it starts over",
    (await inkAt(PIECE)) > 100 &&
      (await inkAt(END)) === 0 &&
      (await inkAt(SECRET)) === 0,
  );
  await page.keyboard.press("v");
  await page.waitForTimeout(400);
  check(
    "and everything is there to draw on",
    (await inkAt(END)) > 100 && (await inkAt(SECRET)) > 100,
  );
  await page.keyboard.press("Control+z");
  check(
    "undo takes back what was set up",
    (await behaviors())[end] === undefined,
  );

  // ---- the panel on a phone ----
  await edge(PIECE);
  await openPhysics(page, "Etkileşim");
  await row("click").waitFor();
  await page.setViewportSize({ width: 384, height: 682 });
  await page.waitForTimeout(600);
  await shot("behaviors-phone");
  const sides = await panel.evaluate((element) =>
    [element, ...element.querySelectorAll("button, span")].map((part) => {
      const { left, right } = part.getBoundingClientRect();
      return [left, right];
    }),
  );
  const [left, right] = [
    Math.min(...sides.map((side) => side[0])),
    Math.max(...sides.map((side) => side[1])),
  ];
  check(
    "the panel fits on a phone",
    sides.length > 15 && left >= 0 && right <= 384,
    `${left} … ${right}`,
  );
  const bottom = await panel.evaluate(
    (element) => element.getBoundingClientRect().bottom,
  );
  const below = await page
    .locator(".mobile-shape-actions, .mobile-toolbar")
    .evaluateAll((bars) => bars.map((bar) => bar.getBoundingClientRect().top));
  check(
    "and covers none of the editor's buttons",
    below.length === 2 && below.every((top) => top >= bottom),
    `${bottom} / ${below}`,
  );
});
