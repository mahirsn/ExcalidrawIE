/**
 * Two scenes play at once. In one of them a mirror is drawn into a ray,
 * erased, brought back and taken again; the other one hears nothing of it.
 * Where both balls are is read from every picture.
 */
import { TABLET, openPhysics, run } from "./run.mjs";

const thing = (id, frame, [x, y, width, height], more) => ({
  ...{ id, type: "rectangle", x, y, width, height, angle: 0, seed: 1 },
  ...{ strokeColor: "#1e1e1e", backgroundColor: "transparent" },
  ...{ fillStyle: "solid", strokeWidth: 2, strokeStyle: "solid" },
  ...{ roughness: 0, opacity: 100, groupIds: [], roundness: null },
  ...{ version: 1, versionNonce: 1, isDeleted: false, boundElements: null },
  ...{ updated: 1, link: null, locked: false, frameId: frame },
  ...more,
  customData: {
    ...more?.customData,
    ...(frame ? { scenePart: id } : { scene: { v: 1, frame: id } }),
  },
});
const pendulum = (frame, [x, y], [dx, dy], color) => [
  thing(`rod ${frame}`, frame, [x, y, dx, dy], {
    ...{ type: "line", customData: { physics: { behaves: "rod" } } },
    points: [
      [0, 0],
      [dx, dy],
    ],
  }),
  thing(`ball ${frame}`, frame, [x + dx - 15, y + dy - 5, 30, 30], {
    ...{ type: "ellipse", backgroundColor: color },
  }),
];
const frameOf = (id, [x, y], name) =>
  thing(id, null, [x, y, 380, 460], { type: "frame", name });
const FIRST = [
  ...pendulum("a", [160, 40], [70, 200], "#ff00ff"),
  // what it once set isn't there any more
  thing("slider", "a", [40, 380, 200, 50], {
    customData: {
      control: {
        ...{ name: "k", label: "k", kind: "slider", min: 0, max: 10, value: 5 },
        bindings: [{ to: [{ of: "deleted", property: "mass" }], way: "write" }],
      },
    },
  }),
  frameOf("a", [0, 0], "Bir"),
  ...pendulum("b", [740, 30], [25, 80], "#00ff00"),
  thing("source", "b", [440, 330, 40, 0], {
    type: "line",
    points: [
      [0, 0],
      [40, 0],
    ],
    customData: { optics: { is: "source", rays: 1, wavelength: 650 } },
  }),
  frameOf("b", [420, 0], "İki"),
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
  const bars = page.locator("[data-scene]");
  await bars.nth(1).waitFor();
  await page.waitForTimeout(800);
  const all = async () => (await scene()).filter((el) => !el.isDeleted);
  const frames = (await all()).filter((el) => el.type === "frame");
  check("there are two scenes", frames.length === 2, frames.length);
  const frame = (name) => frames.find((one) => one.name === name);
  const barOf = (name) => page.locator(`[data-scene="${frame(name).id}"]`);
  const parts = async (name) =>
    (await all()).filter(
      (el) =>
        el.frameId === frame(name).id && el.customData?.scenePart === el.id,
    );
  const { scrollX, scrollY, zoom } = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("excalidraw-state")),
  );
  // as they were drawn: the first frame begins at 0, 0
  const at = (x, y) => [
    (frame("Bir").x + x + scrollX) * zoom.value,
    (frame("Bir").y + y + scrollY) * zoom.value,
  ];

  await page.keyboard.press("Escape");
  for (const name of ["Bir", "İki"]) {
    await barOf(name).getByRole("button", { name: "Oynat" }).tap();
  }
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const canvas = document.querySelector(".mms-scene-stage");
    window.seen = [];
    const look = (now) => {
      const { width, height } = canvas;
      const { data } = canvas
        .getContext("2d")
        .getImageData(0, 0, width, height);
      const balls = [
        [0, 0, 0],
        [0, 0, 0],
      ];
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
        const which =
          r > 240 && g < 20 && b > 240
            ? 0
            : r < 20 && g > 240 && b < 20 && data[i + 3] > 240
            ? 1
            : -1;
        if (which >= 0) {
          balls[which][0] += (i / 4) % width;
          balls[which][1] += Math.floor(i / 4 / width);
          balls[which][2]++;
        }
      }
      window.seen.push([now, ...balls.map(([x, y, n]) => [x / n, y / n])]);
      window.looking = requestAnimationFrame(look);
    };
    window.looking = requestAnimationFrame(look);
  });

  const scale = await page.evaluate(() => devicePixelRatio);
  /** how much of a box in the drawing is red light */
  const red = async (from, to) => {
    const [[x1, y1], [x2, y2]] = [at(...from), at(...to)];
    return page.evaluate(
      (box) => {
        const canvas = document.querySelector(".mms-scene-stage");
        const { data } = canvas
          .getContext("2d")
          .getImageData(...box.map((v) => Math.round(v * devicePixelRatio)));
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const isRed = data[i] > 150 && data[i + 1] < 90 && data[i + 2] < 90;
          count += isRed && data[i + 3] > 60 ? 1 : 0;
        }
        return count;
      },
      [x1, y1, x2 - x1, y2 - y1],
    );
  };
  const goes = async (name, isUp) => {
    await page.waitForTimeout(900);
    const [on, up] = [
      await red([680, 320], [780, 340]),
      await red([620, 180], [640, 280]),
    ];
    check(name, isUp ? up > 40 && !on : on > 40 && !up, `${on}, ${up}`);
  };

  const others = (await parts("Bir")).length;
  const mark = await red([225, 365], [255, 395]);
  check("a slider that sets nothing any more is marked", mark > 60, mark);
  await goes("the ray goes straight on", false);
  await page.keyboard.press("l");
  await page.mouse.move(...at(600, 360));
  await page.mouse.down();
  await page.mouse.move(...at(660, 300), { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const panel = await openPhysics(page, "Işık");
  await panel.getByRole("button", { name: "Ayna", exact: true }).tap();
  await goes("a mirror drawn while it plays turns the ray up", true);
  check("it is in its own scene", (await parts("İki")).length === 4);
  check("and not in the other", (await parts("Bir")).length === others);
  await shot("two-scenes-mirror");
  // the editor's blue edge of the frame that something is drawn into
  const [ex, ey] = at(610, 0);
  const edge = await page.evaluate(
    ([x, y]) =>
      [...document.querySelectorAll("canvas.excalidraw__canvas")].some(
        (canvas) => {
          const { data } = canvas
            .getContext("2d")
            .getImageData(x - 3, y - 3, 6, 6);
          return Array.from({ length: 36 }, (_, i) => data.slice(4 * i)).some(
            ([r, , b, a]) => a > 100 && b > 180 && r < 80,
          );
        },
      ),
    [ex, ey].map((v) => Math.round(v * scale)),
  );
  check("its frame isn't marked any more when it is drawn", !edge);

  await page.keyboard.press("Escape");
  await page.keyboard.press("Delete");
  await goes("without it the ray goes on", false);
  await page.keyboard.press("Control+z");
  await goes("to undo that turns it up", true);
  await page.keyboard.press("Control+Shift+z");
  await goes("to redo it lets it go on", false);
  check("nothing is there twice", (await parts("İki")).length === 3);

  // one stands, the other one goes on
  await barOf("İki").getByRole("button", { name: "Duraklat" }).tap();
  await page.waitForTimeout(700);
  const seen = await page.evaluate(() => {
    cancelAnimationFrame(window.looking);
    return window.seen;
  });
  check(
    "one is paused alone",
    await barOf("Bir").getByRole("button", { name: "Duraklat" }).isVisible(),
  );
  for (const [i, name] of ["Bir", "İki"].entries()) {
    const spots = seen.map(([, ...balls]) => balls[i]);
    const xs = spots.map(([x]) => x);
    let worst = 0;
    // farther than what it had been going at, and more than a picture late
    const paces = spots.slice(1).map(([x, y], k) => {
      const [a, b] = spots[k];
      return (
        Math.hypot(x - a, y - b) / Math.max(1, seen[k + 1][0] - seen[k][0])
      );
    });
    const usual = [...paces].sort((a, b) => a - b)[
      Math.floor(paces.length * 0.9)
    ];
    worst = Math.max(...paces) / usual;
    check(
      `the ball of ${name} swings, is always there and never jumps`,
      xs.every(Number.isFinite) &&
        Math.max(...xs) - Math.min(...xs) > 15 &&
        worst < 6,
      `${seen.length} pictures, ${worst.toFixed(1)} times the usual pace`,
    );
  }

  // ---- how smooth it is, for a minute, while things come and go ----
  await barOf("İki").getByRole("button", { name: "Oynat" }).tap();
  const paced = async (ms, act) => {
    await page.evaluate(() => {
      window.times = [];
      const next = (now) => {
        window.times.push(now);
        window.looking = requestAnimationFrame(next);
      };
      window.looking = requestAnimationFrame(next);
    });
    const end = Date.now() + ms;
    while (Date.now() < end) {
      await act();
    }
    const times = await page.evaluate(() => {
      cancelAnimationFrame(window.looking);
      return window.times;
    });
    const gaps = times
      .slice(1)
      .map((now, i) => now - times[i])
      .sort((a, b) => a - b);
    const share = (part) => Math.round(gaps[Math.floor(gaps.length * part)]);
    return { p50: share(0.5), p95: share(0.95), worst: share(0.9999) };
  };
  const still = await paced(20_000, () => page.waitForTimeout(500));
  const edited = await paced(60_000, async () => {
    await page.keyboard.press("Control+z");
    await page.waitForTimeout(1000);
    await page.keyboard.press("Control+Shift+z");
    await page.waitForTimeout(1000);
  });
  check(
    "a change takes no more than a moment",
    edited.worst < 1000,
    `ms: alone ${JSON.stringify(still)}, edited ${JSON.stringify(edited)}`,
  );
  check("and leaves nothing behind", (await parts("İki")).length === 3);

  // ---- fifty times there and gone ----
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const kept = async () => {
    await page.waitForTimeout(500);
    await cdp.send("HeapProfiler.collectGarbage");
    const { metrics } = await cdp.send("Performance.getMetrics");
    const of = (name) => metrics.find((one) => one.name === name).value;
    return { listeners: of("JSEventListeners"), nodes: of("Nodes") };
  };
  const times = async (count) => {
    for (let i = 0; i < count; i++) {
      await page.keyboard.press("Control+z");
      await page.waitForTimeout(120);
      await page.keyboard.press("Control+Shift+z");
      await page.waitForTimeout(120);
    }
    return kept();
  };
  const left = async () => {
    const [first, last] = [await times(3), await times(50)];
    return {
      listeners: (last.listeners - first.listeners) / 50,
      nodes: (last.nodes - first.nodes) / 50,
    };
  };
  const inScene = await left();
  check(
    "nor things in the scenes, which both play on",
    (await parts("İki")).length === 3 &&
      (await parts("Bir")).length === others &&
      (await page.getByRole("button", { name: "Duraklat" }).count()) === 2,
  );

  // the editor itself keeps some of its panels, each time that it shows them
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await page.waitForTimeout(500);
  await page.keyboard.press("l");
  await page.mouse.move(500, 300);
  await page.mouse.down();
  await page.mouse.move(700, 400, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  await page.keyboard.press("Escape");
  await page.mouse.click(600, 350);
  await page.waitForTimeout(300);
  await page.keyboard.press("Delete");
  await page.waitForTimeout(300);
  const plain = await left();
  check(
    "fifty changes leave no more in memory than those of a plain line",
    inScene.listeners <= plain.listeners + 1 &&
      inScene.nodes <= plain.nodes * 1.2 + 5,
    JSON.stringify({ inScene, plain }),
  );
});
