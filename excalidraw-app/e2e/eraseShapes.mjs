/**
 * The area eraser on shapes: two circles are opened toward each other, a
 * filled box is parted, an arrow is shortened. What is left are ordinary
 * elements, and a press is one step to undo.
 */
import { run, TABLET } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot, scene, stroke }) => {
  await open();
  const all = async () => (await scene()).filter((el) => !el.isDeleted);
  const draw = async (key, from, to) => {
    await page.keyboard.press(key);
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(200);
  };
  const zoomOf = () =>
    page
      .locator(".zoom-actions, .layer-ui__wrapper")
      .getByText(/^\d+%$/)
      .first()
      .textContent();
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Control+-");
  }
  const zoom = parseInt(await zoomOf(), 10) / 100;
  check("the drawing is seen smaller", zoom > 0.5 && zoom < 0.75, zoom);

  // ---- two circles and a channel between them ----
  await draw("o", [200, 200], [400, 400]);
  await draw("o", [400, 200], [600, 400]);
  await page.keyboard.press("e");
  await page
    .locator('.mms-eraser button[title="Yalnızca dokunduğu yeri sil"]')
    .tap();
  await page.locator(".mms-eraser input[type=range]").fill("40");
  await stroke([370, 300], [430, 300]);
  let left = await all();
  check(
    "both circles are open where they met",
    left.length === 2 && left.every(({ type }) => type === "line"),
    JSON.stringify(left.map(({ type, points }) => [type, points?.length])),
  );
  const gapOf = (el) => {
    const [a, b] = [el.points[0], el.points[el.points.length - 1]];
    return Math.hypot(a[0] - b[0], a[1] - b[1]) * zoom;
  };
  check(
    "as wide as the eraser",
    left.every((el) => gapOf(el) > 38 && gapOf(el) < 46),
    left.map(gapOf).map(Math.round).join(),
  );
  const span = left.map((el) => Math.round(el.height * zoom));
  check(
    "and the rest is where it was",
    span.every((high) => Math.abs(high - 200) < 4),
    span.join(),
  );
  await shot("erase-circles");
  await page.keyboard.press("Control+z");
  left = await all();
  check(
    "one undo closes them",
    left.length === 2 && left.every(({ type }) => type === "ellipse"),
    left.map(({ type }) => type).join(),
  );
  await page.keyboard.press("Control+Shift+z");
  left = await all();
  check(
    "redo opens them",
    left.length === 2 && left.every(({ type }) => type === "line"),
  );

  // ---- what is filled ----
  await draw("r", [700, 200], [1000, 400]);
  await page.locator('.mms-setup button[title="Madde"]').tap();
  await page
    .locator(".mms-behaviors")
    .getByRole("button", { name: "Su", exact: true })
    .tap();
  await page
    .locator(".mms-behaviors")
    .getByRole("button", { name: "Kapat" })
    .tap();
  await page.keyboard.press("e");
  await stroke([850, 150], [850, 450]);
  left = (await all()).filter((el) => el.backgroundColor === "#a5d8ff");
  check(
    "a box of water is two, and both are water",
    left.length === 2 &&
      left.every(
        (el) => el.type === "line" && el.customData?.matter?.of === "water",
      ),
    JSON.stringify(left.map(({ type, customData }) => [type, customData])),
  );
  await shot("erase-filled");

  // ---- an arrow ----
  await draw("a", [300, 600], [700, 600]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("e");
  await stroke([500, 550], [500, 650]);
  left = (await all()).filter(({ type }) => type === "arrow");
  check(
    "an arrow in two has one head",
    left.length === 2 &&
      left.filter(({ endArrowhead }) => endArrowhead).length === 1,
    JSON.stringify(left.map(({ endArrowhead }) => endArrowhead)),
  );

  // ---- it is still so later, and can be moved ----
  const before = await all();
  await open();
  const again = await all();
  check(
    "opened again, all of it is there",
    again.length === before.length,
    `${before.length}, ${again.length}`,
  );
  await page.keyboard.press("v");
  await page.mouse.click(200, 300);
  await page.waitForTimeout(200);
  await shot("erase-selected");
  await page.keyboard.press("Delete");
  check(
    "a piece is selected by itself",
    (await all()).length === before.length - 1,
  );
});
