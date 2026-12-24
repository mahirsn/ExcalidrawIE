/** A group is one thing; a rope hangs, is pulled straight, and can be fixed. */
import { TABLET, run } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot, scene, hold }) => {
  await open();
  const box = async (key, [x1, y1], [x2, y2]) => {
    await page.keyboard.press(key);
    await page.mouse.move(x1, y1);
    await page.mouse.down();
    await page.mouse.move(x2, y2, { steps: 5 });
    await page.mouse.up();
  };
  const button = (title) =>
    page.locator(`.mms-physics button[title="${title}"]`);
  const rules = page.locator(".mms-physics__rules");
  const choose = async (label) => {
    await rules.getByText(label, { exact: true }).tap();
    await page.waitForTimeout(400);
  };
  const begin = async () => {
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+a");
    await page.locator(".mms-physics button").first().tap();
    await page.locator("canvas.mms-physics-stage").waitFor();
    await button("Duraklat").tap();
    await button("Başa dön").tap();
  };
  /** Whether something dark is painted in a box of the screen. */
  const isPainted = (x, y, width, height) =>
    page.evaluate(
      ([x, y, width, height]) => {
        const canvas = document.querySelector("canvas.mms-physics-stage");
        const ratio = canvas.width / canvas.getBoundingClientRect().width;
        const { data } = canvas
          .getContext("2d")
          .getImageData(x * ratio, y * ratio, width * ratio, height * ratio);
        return data.some((value, i) => i % 4 === 3 && value > 100);
      },
      [x, y, width, height],
    );

  // ---- a hammer of two boxes, by hand: a wide head on a handle ----
  await box("r", [520, 200], [680, 260]);
  await box("r", [560, 260], [590, 420]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+g");
  await box("r", [300, 640], [1000, 650]);
  await begin();
  await page.mouse.click(575, 400);
  check(
    "a tap on a part of a group shows the whole as one that moves",
    (await rules.locator('[data-rule="weight"]').count()) === 1,
  );
  await shot("group-panel");
  await page.mouse.click(200, 400);
  await button("Oynat").tap();
  await page.waitForTimeout(4000);
  await shot("group-falls");
  check(
    "it lies on the floor as one, on its side",
    !(await isPainted(400, 180, 500, 250)) &&
      (await isPainted(400, 560, 500, 75)),
  );
  await button("Başa dön").tap();
  await button("Duraklat").tap();
  await button("Başa dön").tap();
  await button("Kapat").tap();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  // ---- a line between a ball and nothing ----
  await box("o", [570, 380], [630, 440]);
  await page.keyboard.press("p");
  await page.waitForTimeout(300);
  await hold([
    [360, 200],
    [470, 300],
    [580, 390],
  ]);
  await begin();
  await button("Oynat").tap();
  await page.waitForTimeout(1500);
  check(
    "a line that nobody fixed holds nothing",
    !(await isPainted(560, 370, 90, 80)),
  );
  await button("Duraklat").tap();
  await button("Başa dön").tap();
  await page.mouse.click(470, 300);
  await choose("İp");
  await choose("Sol");
  const rope = (await scene()).find(({ type }) => type !== "ellipse");
  check(
    "it is a rope, fixed at its left end",
    rope.customData.physics.behaves === "rope" &&
      rope.customData.physics.fixed.length === 1,
    JSON.stringify(rope.customData),
  );
  await shot("rope-panel");
  check(
    "its panel stands beside it",
    (await page.locator(".mms-physics.is-right").boundingBox()).x > 600,
  );
  await button("Oynat").tap();
  await page.waitForTimeout(600);
  await shot("rope-swings");
  await page.waitForTimeout(3000);
  check("the ball stays on it", await isPainted(60, 190, 620, 400));
  await button("Duraklat").tap();
  await button("Başa dön").tap();
  await page.mouse.click(470, 300);
  await choose("Orta");
  await button("Oynat").tap();
  await page.waitForTimeout(2500);
  await shot("rope-middle");
  await button("Kapat").tap();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  // ---- a slack one, by hand, between two places ----
  await box("o", [800, 200], [840, 240]);
  await page.keyboard.press("p");
  await page.waitForTimeout(300);
  await hold([
    [350, 200],
    [400, 340],
    [480, 420],
    [560, 340],
    [610, 200],
  ]);
  await begin();
  await page.mouse.click(480, 420);
  await choose("İp");
  await choose("Sol");
  await choose("Sağ");
  await button("Oynat").tap();
  await page.waitForTimeout(3000);
  await shot("rope-hangs");
  check(
    "a slack rope hangs between two nails",
    (await isPainted(340, 190, 25, 25)) &&
      (await isPainted(600, 190, 25, 25)) &&
      (await isPainted(450, 380, 60, 80)),
  );
});
