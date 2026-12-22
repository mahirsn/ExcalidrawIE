/** Holding the pen still at the end of a stroke makes it a clean shape. */
import { TABLET, run } from "./run.mjs";

const ring = (x, y, rx, ry) =>
  Array.from({ length: 25 }, (_, i) => [
    x + Math.cos((i / 24) * 2 * Math.PI) * rx,
    y + Math.sin((i / 24) * 2 * Math.PI) * ry,
  ]);

await run(TABLET, async ({ page, check, open, shot, scene, stroke, hold }) => {
  await open();
  await page.keyboard.press("p");
  await page.waitForTimeout(300);

  await stroke([300, 200], [500, 208]);
  check(
    "a stroke without a rest stays one",
    (await scene()).map((el) => el.type).join() === "freedraw",
  );

  await hold([
    [300, 260],
    [400, 266],
    [500, 262],
  ]);
  let elements = await scene();
  const line = elements.at(-1);
  check(
    "a line, level",
    elements.length === 2 &&
      line.type === "line" &&
      line.points.length === 2 &&
      Math.abs(line.points[1][1]) < 0.01,
    JSON.stringify(line.points),
  );
  check(
    "as thick and dark as the pen",
    line.strokeColor === elements[0].strokeColor &&
      Math.abs(line.strokeWidth - elements[0].strokeWidth * 2.8) < 0.01 &&
      line.roughness === 0,
  );

  await hold([
    [300, 320],
    [460, 322],
    [458, 420],
    [302, 418],
    [303, 324],
  ]);
  const box = (await scene()).at(-1);
  check(
    "a rectangle",
    box.type === "rectangle" &&
      box.angle === 0 &&
      Math.abs(box.width - 158) < 10,
    `${box.type} ${box.width}`,
  );
  await hold(ring(600, 370, 60, 56));
  const circle = (await scene()).at(-1);
  check(
    "a circle",
    circle.type === "ellipse" && circle.width === circle.height,
    `${circle.type} ${circle.width} ${circle.height}`,
  );
  await hold([
    [760, 310],
    [840, 420],
    [690, 424],
    [758, 314],
  ]);
  const triangle = (await scene()).at(-1);
  check(
    "a triangle",
    triangle.type === "line" &&
      triangle.polygon &&
      triangle.points.length === 4,
    `${triangle.type} ${triangle.points?.length}`,
  );
  await hold(
    [
      [300, 500],
      [400, 500],
    ],
    [400, 600],
  );
  const sized = (await scene()).at(-1);
  check(
    "moving on before letting go turns the line",
    sized.type === "line" && sized.points[1][1] > 70,
    JSON.stringify(sized.points),
  );
  await hold([
    [500, 500],
    [540, 560],
    [580, 500],
    [620, 560],
    [660, 500],
  ]);
  check("a zigzag stays", (await scene()).at(-1).type === "freedraw");
  await shot("shapes");

  const { length } = await scene();
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  elements = await scene();
  check(
    "one step takes a shape back, with its stroke",
    elements.length === length - 2 && elements.at(-1).id === triangle.id,
    elements.map((el) => el.type).join(),
  );
  await page.keyboard.press("Control+Shift+z");
  check(
    "and redo brings the shape",
    (await scene()).length === length - 1 &&
      (await scene()).at(-1).type === "line",
  );
  // a pen with pressure: as thick as the ink that was there
  const inkAt = (x, y) =>
    page.evaluate(
      ([left, top]) => {
        const canvas = document.querySelector("canvas.static");
        const { data } = canvas
          .getContext("2d")
          .getImageData(left, top - 15, 1, 30);
        return data.filter((value, i) => i % 4 === 0 && value < 128).length;
      },
      [x, y],
    );
  await page.getByTitle("Dolma kalem").click();
  await stroke([750, 200], [950, 200]);
  await hold([
    [750, 260],
    [850, 260],
    [950, 260],
  ]);
  await page.waitForTimeout(300);
  const [drawn, made] = [await inkAt(850, 200), await inkAt(850, 260)];
  check(
    "a fountain pen's line is as thick as its stroke",
    drawn > 2 && Math.abs(drawn - made) <= 1,
    `${drawn} and ${made} px`,
  );
  await page.getByTitle("Tükenmez kalem").click();
  // the pen goes on drawing as before
  await stroke([700, 600], [800, 640]);
  check("the next stroke is one", (await scene()).at(-1).type === "freedraw");
});
