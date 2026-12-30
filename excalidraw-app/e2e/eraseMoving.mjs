/**
 * Both erasers in a scene that plays: a ball that swings is taken where it is
 * seen, as a whole, also when it runs into an eraser that rests. Where it was
 * drawn there is nothing to erase, and what stands is erased as ever.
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
const PARTS = [
  thing("rod", [400, 40, 90, 250], {
    ...{ type: "line", customData: { physics: { behaves: "rod" } } },
    points: [
      [0, 0],
      [90, 250],
    ],
  }),
  thing("ball", [470, 285, 50, 50], {
    ...{ type: "ellipse", backgroundColor: "#ff00ff" },
  }),
  thing("plate", [40, 200, 60, 60], {
    ...{ backgroundColor: "#a5d8ff" },
    customData: { physics: { behaves: "stays" } },
  }),
  thing("frame", [0, 0, 700, 400], {
    ...{ type: "frame", name: "Sarkaç", frameId: null },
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
  }, PARTS);
  const bar = page.locator("[data-scene]").first();
  await bar.waitFor();
  await page.waitForTimeout(800);
  const all = async () => (await scene()).filter((el) => !el.isDeleted);
  const frame = (await all()).find((el) => el.type === "frame");
  const { scrollX, scrollY, zoom } = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("excalidraw-state")),
  );
  const at = (x, y) => [
    (frame.x + x + scrollX) * zoom.value,
    (frame.y + y + scrollY) * zoom.value,
  ];
  const told = async () =>
    (await all())
      .filter((el) => el.type !== "frame")
      .map((el) => `${el.type} ${el.x.toFixed(1)} ${el.y.toFixed(1)}`)
      .sort()
      .join();
  /** the middle of the ball on the screen */
  const ball = () =>
    page.evaluate(() => {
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
      return [x / count / devicePixelRatio, y / count / devicePixelRatio];
    });
  const drag = async (...spots) => {
    await page.mouse.move(...spots[0]);
    await page.mouse.down();
    for (const spot of spots.slice(1)) {
      await page.mouse.move(...spot, { steps: 12 });
    }
    await page.mouse.up();
    await page.waitForTimeout(500);
  };
  const press = (name) => bar.getByRole("button", { name }).tap();
  /** plays until the ball is left of where it hangs */
  const swing = async () => {
    for (let i = 0; i < 200; i++) {
      const [x] = await ball();
      if (x < at(340, 0)[0]) {
        return;
      }
      await page.waitForTimeout(16);
    }
  };
  const drawn = await told();
  const [startX, startY] = at(495, 310);

  for (const [kind, title] of [
    ["whole", "Çizgiyi ve şekli bütün sil"],
    ["part", "Yalnızca dokunduğu yeri sil"],
  ]) {
    const back = async () => {
      await page.keyboard.press("Control+z");
      await page.waitForTimeout(600);
      check(`${kind}: one undo brings it back`, (await told()) === drawn);
    };
    await press("Oynat");
    await swing();
    await press("Duraklat");
    await page.keyboard.press("e");
    await page.locator(`.mms-eraser button[title="${title}"]`).tap();
    await page.waitForTimeout(300);

    // ---- stopped on its way ----
    await drag([startX + 70, startY + 50], [startX - 15, startY - 10]);
    check(
      `${kind}: where it was drawn there is nothing to erase`,
      (await told()) === drawn,
      await told(),
    );
    await drag([startX, startY], [startX + 2, startY]);
    check(`${kind}: nor for a tap there`, (await told()) === drawn);
    const [x, y] = await ball();
    await drag([x, y + 70], [x, y + 5]);
    await shot(`erase-moving-${kind}`);
    check(
      `${kind}: it is taken where it is seen, as a whole`,
      (await told()) === drawn.replace(/ellipse [^,]*,?/, ""),
      await told(),
    );
    await back();

    // ---- what stands ----
    await drag(at(20, 230), at(120, 230));
    const left = await told();
    check(
      `${kind}: what stands is erased as ever`,
      left.includes("ellipse") &&
        !left.includes("rectangle") &&
        left.split(",").length === (kind === "whole" ? 2 : 4),
      left,
    );
    await back();

    // ---- it runs into an eraser that rests ----
    await press("Başa dön");
    await press("Oynat");
    await page.keyboard.press("e");
    await swing();
    // below the nail, where it comes by again
    const [restX, restY] = at(400, 40 + Math.hypot(95, 270));
    await page.mouse.move(restX, restY);
    await page.mouse.down();
    const [comesX] = await ball();
    await page.waitForTimeout(1800);
    const after = await told();
    await page.mouse.up();
    await page.waitForTimeout(500);
    check(
      `${kind}: it is taken when it runs into an eraser that rests`,
      restX - comesX > 40 && !after.includes("ellipse"),
      `${Math.round(restX - comesX)} px away | ${after}`,
    );
    check(
      `${kind}: and the scene goes on`,
      await bar.getByRole("button", { name: "Duraklat" }).isVisible(),
    );
    await back();
    await press("Başa dön");
    await page.waitForTimeout(400);
  }
});
