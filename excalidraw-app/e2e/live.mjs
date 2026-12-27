/**
 * A scene that is changed while it plays: a pendulum swings, and beside it a
 * lamp is lit by drawing a plate of copper, put out by erasing it, and so on.
 * The ball is watched on the screen from picture to picture: it never jumps.
 */
import { TABLET, run } from "./run.mjs";

const thing = (id, [x, y, width, height], more) => ({
  ...{ id, type: "rectangle", x, y, width, height, angle: 0, seed: 1 },
  ...{ strokeColor: "#1e1e1e", backgroundColor: "transparent" },
  ...{ fillStyle: "solid", strokeWidth: 2, strokeStyle: "solid" },
  ...{ roughness: 0, opacity: 100, groupIds: [], roundness: null },
  ...{ version: 1, versionNonce: 1, isDeleted: false, boundElements: null },
  ...{ updated: 1, link: null, locked: false, frameId: "frame" },
  ...more,
  ...(id !== "frame" && {
    customData: { ...more?.customData, scenePart: id },
  }),
});
const FIRST = [
  thing("rod", [560, 40, 90, 250], {
    ...{ type: "line", customData: { physics: { behaves: "rod" } } },
    points: [
      [0, 0],
      [90, 250],
    ],
  }),
  thing("ball", [630, 285, 50, 50], {
    ...{ type: "ellipse", backgroundColor: "#ff00ff" },
  }),
  thing("battery", [100, 330, 120, 50], {
    customData: { circuit: { is: "battery", volts: 6 } },
  }),
  thing("lamp", [100, 60, 120, 50], {
    customData: { circuit: { is: "lamp", ohms: 12 } },
  }),
  thing("left", [70, 65, 30, 310], {
    ...{ backgroundColor: "#e8a87c" },
    customData: { matter: { of: "copper" } },
  }),
  thing("frame", [0, 0, 800, 460], {
    ...{ type: "frame", name: "Canlı", frameId: null },
    customData: { scene: { v: 1, frame: "frame" } },
  }),
];

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  await page.mouse.move(600, 420);
  await page.evaluate((elements) => {
    const data = new DataTransfer();
    data.setData(
      "text/plain",
      JSON.stringify({ type: "excalidraw/clipboard", elements }),
    );
    document.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
    );
  }, FIRST);
  const bar = page.locator("[data-scene]").first();
  await bar.waitFor();
  await page.waitForTimeout(800);
  const all = async () => (await scene()).filter((el) => !el.isDeleted);
  const parts = async () =>
    (await all()).filter((el) => el.customData?.scenePart === el.id);
  check("the scene is there", (await parts()).length === 5);
  const frame = (await all()).find((el) => el.type === "frame");
  const view = await page.evaluate(
    () => document.querySelector(".mms-scene-stage").getBoundingClientRect().x,
  );
  check("the stage is there", Number.isFinite(view), view);
  /** where the frame is on the screen: its bar tells the right end of it */
  const { scrollX, scrollY, zoom } = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("excalidraw-state")),
  );
  const at = (x, y) => [
    (frame.x + x + scrollX) * zoom.value,
    (frame.y + y + scrollY) * zoom.value,
  ];

  await page.keyboard.press("Escape");
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(700);
  // from now on, where the ball is in every picture
  await page.evaluate(() => {
    const canvas = document.querySelector(".mms-scene-stage");
    window.seen = [];
    const look = (now) => {
      const { width, height } = canvas;
      const { data } = canvas
        .getContext("2d")
        .getImageData(0, 0, width, height);
      let [x, y, count] = [0, 0, 0];
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 240 && data[i + 1] < 20 && data[i + 2] > 240) {
          x += (i / 4) % width;
          y += Math.floor(i / 4 / width);
          count++;
        }
      }
      window.seen.push([now, x / count, y / count, count]);
      window.looking = requestAnimationFrame(look);
    };
    window.looking = requestAnimationFrame(look);
  });

  /** pixels of the color of what flows */
  const dots = () =>
    page.evaluate(() => {
      const canvas = document.querySelector(".mms-scene-stage");
      const { data } = canvas
        .getContext("2d")
        .getImageData(0, 0, canvas.width, canvas.height);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        count += [240, 140, 0].every((v, k) => Math.abs(data[i + k] - v) < 6)
          ? 1
          : 0;
      }
      return count;
    });
  const lit = async (name, isOn) => {
    await page.waitForTimeout(1200);
    const count = await dots();
    check(name, isOn ? count > 200 : count === 0, count);
    check(
      `it still plays then: ${name}`,
      await bar.getByRole("button", { name: "Duraklat" }).isVisible(),
    );
  };

  await lit("no current flows yet", false);
  await page.keyboard.press("r");
  await page.mouse.move(...at(220, 65));
  await page.mouse.down();
  await page.mouse.move(...at(235, 200), { steps: 5 });
  await page.waitForTimeout(400);
  await shot("live-drawing");
  await page.mouse.move(...at(250, 375), { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  check("what is drawn is taken in", (await parts()).length === 6);
  await page.locator('.mms-setup button[title="Madde"]').tap();
  await page
    .locator(".mms-behaviors")
    .getByRole("button", { name: "Bakır", exact: true })
    .tap();
  await lit("a plate drawn while it plays lights the lamp", true);
  await shot("live-lit");

  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  await page.mouse.click(...at(235, 220));
  await page.keyboard.press("Delete");
  await lit("without it the lamp is out", false);
  check("it is gone", (await parts()).length === 5);
  await page.keyboard.press("Control+z");
  await lit("to undo that lights it again", true);
  await page.keyboard.press("Control+Shift+z");
  await lit("to redo it puts it out", false);
  await page.keyboard.press("Control+z");
  await lit("and once more", true);

  // what swings is taken where it is seen, not where it was drawn
  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  const [, x, y] = await page.evaluate(() => window.seen.at(-1));
  const scale = await page.evaluate(() => devicePixelRatio);
  await page.mouse.click(x / scale, y / scale);
  await page.waitForTimeout(300);
  check(
    "a tap on what swings selects it",
    await page.locator('.mms-setup button[title="Fizik"]').isVisible(),
  );
  await shot("live-selected");
  await page.keyboard.press("Escape");

  // a note stays a note
  const before = (await parts()).length;
  await page.keyboard.press("p");
  await page.mouse.move(...at(320, 380));
  await page.mouse.down();
  for (let i = 1; i <= 30; i++) {
    await page.mouse.move(...at(320 + i * 4, 380 + 14 * Math.sin(i * 0.9)));
  }
  await page.mouse.up();
  await page.waitForTimeout(500);
  check("handwriting is no part of it", (await parts()).length === before);
  await shot("live-after");

  const seen = await page.evaluate(() => {
    cancelAnimationFrame(window.looking);
    return window.seen;
  });

  // the settings hear of a tap that the scene takes for itself
  const settings = page.locator(".mms-scene-bar__more");
  const ball = async () => {
    const [px, py] = await page.evaluate(() => {
      const canvas = document.querySelector(".mms-scene-stage");
      const { width, height } = canvas;
      const { data } = canvas
        .getContext("2d")
        .getImageData(0, 0, width, height);
      let [x, y, count] = [0, 0, 0];
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 240 && data[i + 1] < 20 && data[i + 2] > 240) {
          x += (i / 4) % width;
          y += Math.floor(i / 4 / width);
          count++;
        }
      }
      return [x / count, y / count];
    });
    return [px / scale, py / scale];
  };
  await page.keyboard.press("v");
  await bar.getByRole("button", { name: "Simülasyon ayarları" }).tap();
  check("the settings are open", (await settings.count()) === 1);
  await shot("live-settings");
  // it swings under them and out again
  const menu = await settings.boundingBox();
  let place = await ball();
  for (let i = 0; i < 80 && place[0] > menu.x - 10; i++) {
    await page.waitForTimeout(40);
    place = await ball();
  }
  await page.mouse.click(...place);
  await page.waitForTimeout(300);
  check(
    "a tap on what swings closes them",
    (await settings.count()) === 0,
    JSON.stringify([place, menu]),
  );

  // what swings is erased where it is seen
  const count = (await parts()).length;
  await page.keyboard.press("e");
  await page.mouse.click(...(await ball()));
  await page.waitForTimeout(800);
  check("the eraser takes what swings", (await parts()).length === count - 1);
  check(
    "and nothing else stops for that",
    await bar.getByRole("button", { name: "Duraklat" }).isVisible(),
  );
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(500);
  check("to undo that brings it back once", (await parts()).length === count);
  const missing = seen.filter(([, , , count]) => !count).length;
  let fastest = 0;
  let worst = 0;
  for (let i = 1; i < seen.length; i++) {
    const [t, x, y] = seen[i];
    const [s, a, b] = seen[i - 1];
    const far = Math.hypot(x - a, y - b);
    // a pendulum of 2.8 m let go at 20° goes 1.8 m/s at the most; after a
    // long pause of the screen the clock makes up for 50 ms only
    const most = 1.8 * 100 * zoom.value * Math.min(0.05, (t - s) / 1000);
    worst = Math.max(worst, far - most);
    fastest = Math.max(fastest, far);
  }
  const xs = seen.map(([, x]) => x);
  check("the ball is in every picture", missing === 0, missing);
  check("it swings", Math.max(...xs) - Math.min(...xs) > 60, xs.length);
  check(
    "and never jumps, whatever was changed",
    worst < 4,
    `${worst.toFixed(1)} px too far, ${fastest.toFixed(1)} px at the most`,
  );

  // ---- where it is by now becomes where it begins ----
  const middles = async () => {
    const own = await parts();
    const round = own.find((el) => el.type === "ellipse");
    const rod = own.find((el) => el.type === "line");
    const [px, py] = rod.points[rod.points.length - 1];
    return {
      ball: [round.x + round.width / 2, round.y + round.height / 2],
      nail: [rod.x, rod.y],
      end: [rod.x + px, rod.y + py],
    };
  };
  const far = ([a, b], [c, d]) => Math.hypot(a - c, b - d);
  const begun = await middles();
  await page.keyboard.press("v");
  // near the lowest place it is far from where it was let go
  for (let i = 0; i < 200; i++) {
    const [x] = await ball();
    if (Math.abs(x - at(560, 0)[0]) < 25) {
      break;
    }
    await page.waitForTimeout(16);
  }
  await bar.getByRole("button", { name: "Duraklat" }).tap();
  await page.waitForTimeout(400);
  const shown = await ball();
  await bar.getByRole("button", { name: "Simülasyon ayarları" }).tap();
  await shot("live-begin-here");
  await settings.getByRole("button", { name: "Bu anı başlangıç yap" }).tap();
  await page.waitForTimeout(800);
  const now = await middles();
  const drawn = [
    (now.ball[0] + scrollX) * zoom.value,
    (now.ball[1] + scrollY) * zoom.value,
  ];
  check(
    "the drawing has the ball where it was seen",
    far(drawn, shown) < 2 && far(now.ball, begun.ball) > 20,
    JSON.stringify({ drawn, shown, moved: far(now.ball, begun.ball) }),
  );
  check(
    "it hangs from the same nail by the same rod",
    far(now.nail, begun.nail) < 1 &&
      Math.abs(far(now.end, now.ball) - far(begun.end, begun.ball)) < 1,
    JSON.stringify({ begun, now }),
  );
  check(
    "it waits there to be played",
    await bar.getByRole("button", { name: "Oynat" }).isVisible(),
  );
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(600);
  const back = await middles();
  check(
    "one undo brings the old start back",
    far(back.ball, begun.ball) < 0.01 && far(back.end, begun.end) < 0.01,
    JSON.stringify(back),
  );
});
