/**
 * A drawing becomes a simulation that stays: it is played, stepped, put back,
 * copied, edited, opened again, and the document hears of none of it.
 */
import { run, TABLET } from "./run.mjs";

const base = {
  angle: 0,
  strokeColor: "#1e1e1e",
  backgroundColor: "transparent",
  fillStyle: "solid",
  strokeWidth: 2,
  strokeStyle: "solid",
  roughness: 0,
  opacity: 100,
  groupIds: [],
  frameId: null,
  roundness: null,
  seed: 1,
  version: 1,
  versionNonce: 1,
  isDeleted: false,
  boundElements: null,
  updated: 1,
  link: null,
  locked: false,
};
/** A pendulum of 2 m from the side, above a floor. */
const DRAWN = [
  {
    ...base,
    id: "rod",
    type: "line",
    customData: { physics: { behaves: "rod" } },
    x: 0,
    y: 0,
    width: 141,
    height: 141,
    points: [
      [0, 0],
      [141, 141],
    ],
    startBinding: null,
    endBinding: null,
    startArrowhead: null,
    endArrowhead: null,
    lastCommittedPoint: null,
  },
  {
    ...base,
    id: "ball",
    type: "ellipse",
    x: 121,
    y: 121,
    width: 40,
    height: 40,
    backgroundColor: "#ffa94d",
    customData: { physics: { mass: 1 } },
  },
  {
    ...base,
    id: "floor",
    type: "rectangle",
    x: -200,
    y: 260,
    width: 400,
    height: 12,
  },
];

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  const paste = async (elements, at) => {
    await page.mouse.move(...at);
    await page.evaluate((text) => {
      const data = new DataTransfer();
      data.setData("text/plain", text);
      document.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
      );
    }, JSON.stringify({ type: "excalidraw/clipboard", elements }));
    await page.waitForTimeout(500);
  };
  const there = async () => (await scene()).filter((el) => !el.isDeleted);
  const bars = page.locator("[data-scene]");
  const bar = bars.first();
  const button = (title, of = bar) => of.locator(`button[title="${title}"]`);
  const named = (name, of = bar) => of.getByRole("button", { name });
  const undoes = () => page.keyboard.press("Control+z");

  // beside the words of an empty note, which would take it
  await paste(DRAWN, [600, 270]);
  await shot("scenes-offer");
  const before = await there();
  check("three things are drawn", before.length === 3, before.length);

  // ---- into a simulation ----
  await page.locator("[data-make-scene]").tap();
  await bar.waitFor();
  const made = await there();
  const frame = made.find(({ type }) => type === "frame");
  const ballOf = (all, own = frame.id) =>
    all.find((el) => el.type === "ellipse" && el.frameId === own);
  check(
    "it is in a frame of its own",
    frame?.customData?.scene?.v === 1 &&
      made.filter(
        (el) => el.frameId === frame.id && el.customData?.scenePart === el.id,
      ).length === 3,
    JSON.stringify(made.map(({ type, customData }) => [type, customData])),
  );
  check(
    "it is ready, and doesn't play by itself",
    (await bar.getAttribute("data-status")) === "ready",
  );
  const place = await bar.boundingBox();
  await shot("scenes-ready");
  check("its bar is on the screen", place.x > 0 && place.y > 60, place);
  await page.keyboard.press("Escape");
  await undoes();
  check(
    "making it is one step to undo",
    (await there()).length === 3 && (await bars.count()) === 0,
  );
  await page.keyboard.press("Control+Shift+z");
  await bar.waitFor();

  // ---- played ----
  /** The middle of the orange ball on the canvas of the scenes. */
  const seen = () =>
    page.evaluate(() => {
      const canvas = document.querySelector("canvas.mms-scene-stage");
      const { width, height } = canvas;
      if (!width) {
        return null;
      }
      const { data } = canvas
        .getContext("2d")
        .getImageData(0, 0, width, height);
      const ratio = width / canvas.getBoundingClientRect().width;
      let [sumX, sumY, count] = [0, 0, 0];
      for (let y = 0; y < height; y += 2) {
        for (let x = 0; x < width; x += 2) {
          const at = (y * width + x) * 4;
          if (data[at + 3] > 200 && data[at] > 230 && data[at + 2] < 120) {
            count++;
            sumX += x / ratio;
            sumY += y / ratio;
          }
        }
      }
      return count ? [sumX / count, sumY / count] : null;
    });
  const saved = JSON.stringify(await scene());
  await button("Oynat").tap();
  await page.waitForTimeout(700);
  const first = await seen();
  await page.waitForTimeout(500);
  const second = await seen();
  await shot("scenes-playing");
  check(
    "it swings",
    first && second && Math.hypot(first[0] - second[0]) > 20,
    JSON.stringify([first, second]),
  );
  check(
    "the document hears nothing of it",
    JSON.stringify(await scene()) === saved,
  );

  // ---- stopped, one step, on ----
  await button("Duraklat").tap();
  await page.waitForTimeout(100);
  const paused = await seen();
  await page.waitForTimeout(400);
  check(
    "paused, it stays",
    JSON.stringify(await seen()) === JSON.stringify(paused),
  );
  await button("Bir adım").tap();
  await page.waitForTimeout(100);
  const stepped = await seen();
  const way = Math.hypot(stepped[0] - paused[0], stepped[1] - paused[1]);
  check("a step moves it a little", way > 0.01 && way < 8, way);

  // ---- taken by a finger ----
  await button("Başa dön").tap();
  await page.waitForTimeout(500);
  check(
    "back at the start, it is ready again",
    (await bar.getAttribute("data-status")) === "ready",
  );
  const start = await seen();
  await page.mouse.move(...start);
  await page.mouse.down();
  await page.mouse.move(start[0] - 60, start[1] + 40, { steps: 8 });
  await page.waitForTimeout(400);
  const pulled = await seen();
  await page.mouse.up();
  check(
    "it follows a finger",
    pulled && pulled[0] < start[0] - 25,
    JSON.stringify([start, pulled]),
  );
  await button("Başa dön").tap();

  // ---- how fast its time goes stays with it ----
  await button("Simülasyon ayarları").tap();
  await shot("scenes-settings");
  await named("0.5×").tap();
  await bar.getByRole("switch", { name: "Yörüngeler" }).tap();
  check(
    "speed and trails are kept in the document",
    await scene().then((all) => {
      const { speed, trails } = all.find(({ id }) => id === frame.id).customData
        .scene;
      return speed === 0.5 && trails === true;
    }),
  );

  // ---- another start ----
  await named("Simülasyonu düzenle").tap();
  const old = ballOf(await there());
  const spot = await page.evaluate(
    ({ x, y }) => ({ x, y }),
    await bar.boundingBox(),
  );
  await shot("scenes-editing");
  await page.mouse.click(...start);
  await page.waitForTimeout(200);
  await shot("scenes-rules");
  check(
    "a tap takes one of its parts, to be changed",
    await page
      .locator(".mms-physics button")
      .filter({ hasText: "Ağır" })
      .count(),
  );
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("ArrowRight");
  }
  await named("Düzenlemeyi kaydet").tap();
  const moved = ballOf(await there());
  check(
    "the start can be changed",
    moved.x > old.x && moved.customData.scenePart === moved.id,
    JSON.stringify([old.x, moved.x, spot]),
  );
  await button("Simülasyon ayarları").tap();
  await named("Simülasyonu düzenle").tap();
  await page.mouse.click(...start);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  const lower = ballOf(await there()).y;
  await named("Vazgeç").tap();
  check(
    "or left as it was",
    lower > moved.y && ballOf(await there()).y === moved.y,
    `${moved.y} ${lower} ${ballOf(await there()).y}`,
  );

  // ---- notes on it ----
  await page.keyboard.press("p");
  await page.mouse.move(520, 330);
  await page.mouse.down();
  await page.mouse.move(580, 350, { steps: 5 });
  await page.mouse.up();
  const noted = await there();
  check(
    "what is written on it is a note, no part",
    noted.some(
      ({ type, customData }) => type === "freedraw" && !customData?.scenePart,
    ),
  );

  // ---- opened again ----
  await open();
  await bar.waitFor();
  check(
    "opened again, it is still a simulation, and waits",
    (await bar.getAttribute("data-status")) === "ready" &&
      (await scene()).find(({ id }) => id === frame.id)?.customData.scene
        .frame === frame.id,
  );
  await button("Oynat").tap();
  await page.waitForTimeout(600);
  check("and plays", (await bar.getAttribute("data-status")) === "playing");
  await button("Başa dön").tap();

  // ---- a copy ----
  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+d");
  await page.waitForTimeout(500);
  const all = await there();
  const other = all.find(({ type, id }) => type === "frame" && id !== frame.id);
  check(
    "a copy is a simulation of its own",
    other?.customData.scene.frame === other.id &&
      all
        .filter((el) => el.frameId === other.id && el.customData?.scenePart)
        .every((el) => el.customData.scenePart === el.id) &&
      (await bars.count()) === 2,
    JSON.stringify(other?.customData),
  );
  await page.keyboard.press("Delete");

  // ---- a drawing again ----
  await page.keyboard.press("Escape");
  await button("Simülasyon ayarları").tap();
  await named("Normal çizime dönüştür").tap();
  const plain = await there();
  check(
    "it can be a drawing again, that knows how things weigh",
    (await bars.count()) === 0 &&
      ballOf(plain).customData.physics.mass === 1 &&
      !plain.some((el) => el.frameId && el.customData?.scenePart),
    JSON.stringify([
      await bars.count(),
      plain.map(({ type, frameId, customData }) => [type, frameId, customData]),
    ]),
  );
  await undoes();
  check("in one step", (await bars.count()) === 1);
});
