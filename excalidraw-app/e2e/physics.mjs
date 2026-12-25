/** A drawn line and ball swing, and the document stays as it was. */
import { TABLET, run } from "./run.mjs";
import { drawnPdf, samplePdf } from "./start.mjs";

const PIVOT = [600, 200];
const LONG = 220;
const ring = (x, y) =>
  Array.from({ length: 25 }, (_, i) => [
    x + Math.sin((i / 24) * 2 * Math.PI) * 30,
    y - Math.cos((i / 24) * 2 * Math.PI) * 30,
  ]);
const ball = ring(600, 450);

await run(TABLET, async ({ page, check, open, shot, scene, hold, fingers }) => {
  await open();
  await page.keyboard.press("p");
  await page.waitForTimeout(300);
  await hold([PIVOT, [600, 300], [600, 200 + LONG]]);
  await hold(ball);
  let drawn = await scene();
  check(
    "a line and a ball are drawn",
    drawn.map(({ type }) => type).join() === "line,ellipse",
    drawn.map(({ type }) => type).join(),
  );
  /** The line becomes a rod that is fixed at its upper end. */
  const hang = async () => {
    const rows = page.locator(".mms-physics__rules");
    await page.locator('.mms-physics button[title="Duraklat"]').tap();
    await page.locator('.mms-physics button[title="Başa dön"]').tap();
    await page.mouse.click(600, 300);
    await rows.getByText("Çubuk", { exact: true }).tap();
    await rows.getByText("Üst", { exact: true }).tap();
    await page.waitForTimeout(400);
    await page.mouse.click(300, 600);
  };

  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.waitForTimeout(300);
  await shot("physics-offer");
  await page.locator(".mms-physics button").first().tap();
  const stage = page.locator("canvas.mms-physics-stage");
  await stage.waitFor();
  await hang();
  drawn = await scene();
  check(
    "a line that is made a rod is fixed where one says",
    drawn[0].customData?.physics?.behaves === "rod" &&
      drawn[0].customData.physics.fixed.join() === "0",
    JSON.stringify(drawn[0].customData),
  );
  await page.waitForTimeout(500);

  /** The middle of what is painted from the ball's height down. */
  const painted = (selector) =>
    page.evaluate((selector) => {
      const canvas = document.querySelector(selector);
      const { width, height } = canvas;
      const { data } = canvas
        .getContext("2d")
        .getImageData(0, 0, width, height);
      const ratio = width / canvas.getBoundingClientRect().width;
      let [x1, y1, x2, y2, count] = [Infinity, Infinity, -1, -1, 0];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const at = (y * width + x) * 4;
          if (data[at + 3] > 100 && data[at] < 128) {
            count++;
            x1 = Math.min(x1, x / ratio);
            y1 = Math.min(y1, y / ratio);
            x2 = Math.max(x2, x / ratio);
            y2 = Math.max(y2, y / ratio);
          }
        }
      }
      return { x1, y1, x2, y2, count };
    }, selector);
  const STAGE = "canvas.mms-physics-stage";
  const still = await painted(STAGE);
  check(
    "it hangs where it was drawn",
    Math.abs((still.x1 + still.x2) / 2 - 600) < 4 &&
      Math.abs(still.y1 - 200) < 5 &&
      Math.abs(still.y2 - 480) < 6,
    JSON.stringify(still),
  );
  check(
    "and only there, not in the editor too",
    (await painted("canvas.static")).count === 0,
  );

  // pulled to the right by the mouse, to about 45 degrees
  await page.mouse.move(600, 450);
  await page.mouse.down();
  await page.mouse.move(777, 377, { steps: 10 });
  await page.waitForTimeout(300);
  const pulled = await painted(STAGE);
  await shot("physics-pulled");
  check("the ball is pulled", pulled.x2 > 780, JSON.stringify(pulled));
  await page.mouse.up();
  // half a swing of 2.5 m takes 1.6 s
  let left = Infinity;
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(80);
    left = Math.min(left, (await painted(STAGE)).x1);
  }
  check("and swings as far to the other side", left > 385 && left < 420, left);

  // how steady it is, with nothing else going on
  const frames = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const times = [];
        let last = performance.now();
        const next = (now) => {
          times.push(now - last);
          last = now;
          if (times.length < 180) {
            requestAnimationFrame(next);
          } else {
            times.sort((a, b) => a - b);
            resolve({ half: times[90], most: times[171] });
          }
        };
        requestAnimationFrame(next);
      }),
  );
  // eslint-disable-next-line no-console
  console.log(
    `MEASURED frames of ${frames.half.toFixed(
      1,
    )} ms, 95 % below ${frames.most.toFixed(1)} ms`,
  );

  await page.locator('.mms-physics button[title="Duraklat"]').tap();
  await page.waitForTimeout(200);
  const paused = await painted(STAGE);
  await page.waitForTimeout(400);
  check(
    "paused it stays",
    JSON.stringify(await painted(STAGE)) === JSON.stringify(paused),
  );
  await page.locator('.mms-physics button[title="Başa dön"]').tap();
  await page.waitForTimeout(200);
  check(
    "and goes back to the start",
    Math.abs((await painted(STAGE)).x1 - still.x1) < 1,
  );
  check(
    "nothing of its motion is in the document",
    JSON.stringify(await scene()) === JSON.stringify(drawn),
  );

  await page.locator('.mms-physics button[title="Kapat"]').tap();
  await page.waitForTimeout(300);
  check(
    "closed, the drawing is the editor's again",
    (await stage.count()) === 0 && (await painted("canvas.static")).count > 0,
  );
  // the rules are steps of their own, and what was selected may be one too
  const hasBall = async () =>
    (await scene()).some(({ type }) => type === "ellipse");
  let undone = 0;
  while (undone < 6 && (await hasBall())) {
    await page.keyboard.press("Control+z");
    undone++;
  }
  check(
    "undo takes back the drawing, not the swinging",
    (await scene()).filter(({ type }) => type === "ellipse").length === 0,
  );
  for (let i = 0; i < undone; i++) {
    await page.keyboard.press("Control+Shift+z");
  }

  // deleted while it swings
  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.locator(".mms-physics button").first().tap();
  await stage.waitFor();
  for (let i = 0; i < 4 && (await stage.count()); i++) {
    await page.keyboard.press("Control+z");
    await page.waitForTimeout(300);
  }
  check(
    "it ends when its drawing changes",
    // what was selected is again, so that it can be started anew
    (await stage.count()) === 0 &&
      (await page.locator('.mms-physics button[title="Kapat"]').count()) === 0,
    await page
      .locator(".mms-physics button")
      .evaluateAll((all) => all.map(({ title }) => title).join()),
  );

  // ---- a ball on a slope, with its trail and speed ----
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await page.keyboard.press("p");
  await page.waitForTimeout(300);
  await hold([
    [350, 250],
    [575, 335],
    [800, 420],
  ]);
  await hold(ring(431, 244));
  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.locator(".mms-physics button").first().tap();
  await stage.waitFor();
  await page.locator('.mms-physics button[title="Yörüngeler"]').tap();
  await page.locator('.mms-physics button[title="Hız vektörleri"]').tap();
  await page.waitForTimeout(900);
  await page.locator('.mms-physics button[title="Duraklat"]').tap();
  await page.waitForTimeout(200);
  const rolled = await painted(STAGE);
  await shot("physics-slope");
  check(
    "a ball rolls down a slope that stays",
    rolled.x2 > 500 &&
      rolled.y2 > 300 &&
      (await painted("canvas.static")).count > 0,
    JSON.stringify(rolled),
  );

  // a tap on the slope, and on a ball that stands still, sets them up
  await page.mouse.click(700, 382);
  const rules = page.locator(".mms-physics__rules");
  await rules.waitFor();
  check(
    "a tap on the slope shows how it behaves",
    (await rules.locator('[data-rule="friction"]').count()) === 1 &&
      (await rules.locator('[data-rule="weight"]').count()) === 0,
  );
  await page.locator('.mms-physics button[title="Başa dön"]').tap();
  await page.mouse.click(431, 244);
  await rules.locator('[data-rule="weight"]').waitFor();
  await rules.getByText("Ağır", { exact: true }).tap();
  await page.waitForTimeout(500);
  await shot("physics-rules");
  const ruled = await scene();
  check(
    "a rule is kept with the ball",
    ruled.at(-1).customData?.physics?.weight === 5,
    JSON.stringify(ruled.at(-1).customData),
  );
  check(
    "it goes on with it, still paused",
    (await stage.count()) === 1 &&
      (await page.locator('.mms-physics button[title="Oynat"]').count()) ===
        1 &&
      (await rules
        .locator('button[aria-pressed="true"]', { hasText: "Ağır" })
        .count()) === 1,
  );
  const rulesOfBall = async () => (await scene()).at(-1).customData?.physics;
  const friction = rules.locator('[data-rule="friction"]');
  await friction.locator('input[type="text"]').fill("0,35");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  check(
    "a number is as exact as it is written",
    (await rulesOfBall()).friction === 0.35,
    JSON.stringify(await rulesOfBall()),
  );
  const rail = await friction.locator('input[type="range"]').boundingBox();
  await page.mouse.move(rail.x + rail.width * 0.2, rail.y + rail.height / 2);
  await page.mouse.down();
  await page.mouse.move(rail.x + rail.width / 2, rail.y + rail.height / 2, {
    steps: 6,
  });
  check(
    "a slider changes nothing until it is let go",
    (await rulesOfBall()).friction === 0.35,
  );
  await page.mouse.up();
  await page.waitForTimeout(400);
  check(
    "and then the drawing has its number",
    Math.abs((await rulesOfBall()).friction - 1) < 0.1,
    (await rulesOfBall()).friction,
  );
  await shot("physics-numbers");
  check(
    "electric things are put away until they are asked for",
    (await rules.locator('[data-rule="charge"]').count()) === 0,
  );
  await page.getByRole("button", { name: "Elektrik ve manyetik" }).tap();
  check(
    "and are there with their unit",
    /µC/.test(await rules.locator('[data-rule="charge"]').textContent()),
  );
  await page.getByRole("button", { name: "Daralt" }).tap();
  check("the panel folds", (await rules.count()) === 0);
  await page.getByRole("button", { name: "Genişlet" }).tap();
  await rules.getByText("Sabit", { exact: true }).tap();
  await page.waitForTimeout(400);
  check(
    "something has to move",
    (await scene()).at(-1).customData.physics.behaves === undefined &&
      (await stage.count()) === 1,
  );
  await page.locator('.mms-physics button[title="Yerçekimi"]').tap();
  await rules.getByText("Yok", { exact: true }).tap();
  await page.waitForTimeout(400);
  check(
    "gravity is set for what moves, not for the slope",
    (await scene()).map((el) => el.customData?.physics?.gravity).join() ===
      ",0",
  );
  await page.locator('.mms-physics button[title="Kapat"]').tap();
  // the weight, the friction twice and gravity
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Control+z");
  }
  check(
    "a rule is one step to undo",
    (await scene()).length === 2 &&
      (await scene()).at(-1).customData?.physics === undefined,
  );
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");

  // ---- a box on water ----
  const box = async ([x1, y1], [x2, y2]) => {
    await page.keyboard.press("r");
    await page.mouse.move(x1, y1);
    await page.mouse.down();
    await page.mouse.move(x2, y2, { steps: 5 });
    await page.mouse.up();
  };
  await box([350, 380], [850, 620]);
  await box([350, 630], [850, 640]);
  await box([560, 300], [640, 360]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+a");
  await page.locator(".mms-physics button").first().tap();
  await stage.waitFor();
  await page.locator('.mms-physics button[title="Duraklat"]').tap();
  await page.locator('.mms-physics button[title="Başa dön"]').tap();
  await page.mouse.click(450, 550);
  await rules.getByText("Sıvı", { exact: true }).tap();
  await page.waitForTimeout(400);
  check(
    "a box becomes water",
    (await scene())[0].customData?.physics?.behaves === "fluid" &&
      (await scene())[0].backgroundColor === "#a5d8ff" &&
      (
        await rules.locator('[aria-pressed="true"]').allTextContents()
      ).join() === "Sıvı,Su",
    JSON.stringify((await scene())[0].customData),
  );
  await page.mouse.click(600, 330);
  await rules.getByText("Buz", { exact: true }).tap();
  await page.waitForTimeout(300);
  await shot("physics-water");
  const above = await painted(STAGE);
  await page.locator('.mms-physics button[title="Oynat"]').tap();
  await page.waitForTimeout(6000);
  const floats = await painted(STAGE);
  await shot("physics-floats");
  // 0.917 of 60 units are under the surface at 380: its top goes from 300 to 375
  check(
    "ice floats with 8 % above the water",
    Math.abs(floats.y1 - above.y1 - 75) < 1.5 &&
      Math.abs(floats.y2 - above.y2 - 75) < 1.5,
    JSON.stringify([above, floats]),
  );
  await page.locator('.mms-physics button[title="Kapat"]').tap();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  // ---- two boxes on a rope over a wheel, the rope by hand ----
  await page.keyboard.press("o");
  await page.mouse.move(570, 170);
  await page.mouse.down();
  await page.mouse.move(630, 230, { steps: 5 });
  await page.mouse.up();
  await box([545, 350], [595, 400]);
  await box([590, 350], [670, 430]);
  await page.keyboard.press("p");
  const rope = [
    ...Array.from({ length: 18 }, (_, i) => [570 + (i % 2), 365 - i * 9]),
    ...Array.from({ length: 13 }, (_, i) => [
      600 - Math.cos((i / 12) * Math.PI) * 31,
      200 - Math.sin((i / 12) * Math.PI) * 31,
    ]),
    ...Array.from({ length: 18 }, (_, i) => [630 - (i % 2), 206 + i * 9]),
  ];
  await page.mouse.move(...rope[0]);
  await page.mouse.down();
  for (const point of rope) {
    await page.mouse.move(...point);
  }
  await page.mouse.up();
  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.locator(".mms-physics button").first().tap();
  await stage.waitFor();
  await page.locator('.mms-physics button[title="Duraklat"]').tap();
  await page.locator('.mms-physics button[title="Başa dön"]').tap();
  await page.waitForTimeout(200);
  const hangs = await painted(STAGE);
  await page.locator('.mms-physics button[title="Oynat"]').tap();
  let sinks = hangs;
  for (let i = 0; i < 40 && sinks.y2 < hangs.y2 + 60; i++) {
    await page.waitForTimeout(40);
    sinks = await painted(STAGE);
  }
  await page.locator('.mms-physics button[title="Duraklat"]').tap();
  await shot("physics-pulley");
  check(
    "the bigger box sinks, the smaller goes up, and the wheel holds them",
    sinks.y2 >= hangs.y2 + 60 && Math.abs(sinks.x1 - hangs.x1) < 6,
    JSON.stringify([hangs, sinks]),
  );
  await page.locator('.mms-physics button[title="Kapat"]').tap();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  // ---- on a page of a PDF ----
  await page.locator(".main-menu-trigger").tap();
  await page.getByText("Sayfalar ve PDF").tap();
  await page.locator(".mms-pages-dialog input[data-open-pdf]").setInputFiles({
    name: "sample.pdf",
    mimeType: "application/pdf",
    buffer: samplePdf(),
  });
  await page.locator(".mms-pages-dialog").waitFor({ state: "detached" });
  await page.waitForTimeout(1000);
  await drawnPdf(page, 1);
  await page.keyboard.press("p");
  await page.waitForTimeout(300);
  await hold([PIVOT, [600, 300], [600, 200 + LONG]]);
  await hold(ball);
  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.locator(".mms-physics button").first().tap();
  await stage.waitFor();
  await hang();
  const onPage = await scene();
  await page.mouse.move(600, 450);
  await page.mouse.down();
  await page.mouse.move(777, 377, { steps: 10 });
  await page.waitForTimeout(300);
  const overPdf = await painted(STAGE);
  await shot("physics-pdf");
  check(
    "it is pulled on a PDF's page too",
    overPdf.x2 > 780,
    JSON.stringify(overPdf),
  );
  await page.mouse.up();
  await page.waitForTimeout(1600);
  const across = await painted(STAGE);
  check("and swings there", across.x1 < 480, across.x1);

  // a finger pulls the ball, and the page stays: beside it two move the page
  const paper = () => page.locator('[data-page="1"]').boundingBox();
  await page.locator('.mms-physics button[title="Başa dön"]').tap();
  const lies = await paper();
  await fingers(
    Array.from({ length: 12 }, (_, i) => {
      const angle = (i / 11) * (Math.PI / 4);
      return [[600 + 250 * Math.sin(angle), 200 + 250 * Math.cos(angle)]];
    }),
    { rest: 400 },
  );
  const byFinger = await painted(STAGE);
  check("a finger pulls it", byFinger.x2 > 700, JSON.stringify(byFinger));
  const after = await paper();
  check(
    "and the page stays where it is",
    after.x === lies.x && after.y === lies.y,
    `${lies.x},${lies.y} → ${after.x},${after.y}`,
  );
  await fingers(
    Array.from({ length: 10 }, (_, i) => [
      [800, 600 - i * 20],
      [880, 600 - i * 20],
    ]),
  );
  const moved = await paper();
  check(
    "two fingers beside it still move the page",
    moved.y < after.y - 50,
    moved.y,
  );
  await page.locator('.mms-physics button[title="Kapat"]').tap();
  check(
    "the page keeps what was drawn",
    JSON.stringify(await scene()) === JSON.stringify(onPage),
  );
});
