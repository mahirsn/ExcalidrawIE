/**
 * Light as a person draws it: a line shines, a mirror gives it back, glass
 * bends it, and it follows when things are dragged with the editor's own
 * tools. That the angles are right is tested in optics.test.ts and by the
 * experiments; here they are measured once more, on the screen.
 */
import { TABLET, openPhysics, run } from "./run.mjs";

const SAMPLES = ["Mercekte görüntü", "Kırılma", "Prizmada"];

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  const drag = async (from, to) => {
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(250);
  };
  const draw = async (key, from, to) => {
    await page.keyboard.press(key);
    await drag(from, to);
  };
  const LIGHT = ".mms-light-stage";
  /** Where light is in a column of the screen, top to bottom. */
  const lit = (x, [top, bottom], stage = LIGHT) =>
    page.evaluate(
      ({ x, top, bottom, stage }) => {
        const canvas = document.querySelector(stage);
        if (!canvas) {
          return [];
        }
        const ratio = devicePixelRatio;
        const high = Math.round((bottom - top) * ratio);
        const { data } = canvas
          .getContext("2d")
          .getImageData(
            Math.round(x * ratio),
            Math.round(top * ratio),
            1,
            high,
          );
        const spots = [];
        let begun = -1;
        for (let y = 0; y <= high; y++) {
          const isLit = y < high && data[4 * y + 3] > 60;
          if (isLit && begun < 0) {
            begun = y;
          } else if (!isLit && begun >= 0) {
            spots.push(top + (begun + y - 1) / 2 / ratio);
            begun = -1;
          }
        }
        return spots;
      },
      { x, top, bottom, stage },
    );

  // ---- a line shines ----
  await draw("l", [150, 250], [250, 300]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  const choose = async (name) => {
    // Escape and the empty canvas have closed it
    await openPhysics(page, "Işık");
    await panel.getByRole("button", { name, exact: true }).tap();
  };
  const turnOn = async (name) => {
    await openPhysics(page, "Işık");
    await panel.getByRole("switch", { name, exact: true }).tap();
  };
  const pick = async (...place) => {
    await page.keyboard.press("Escape");
    await page.mouse.click(...place);
    await page.waitForTimeout(100);
  };
  await pick(200, 275);
  const panel = await openPhysics(page, "Işık");
  await choose("Kaynak");
  await page.waitForTimeout(300);
  await shot("optics-source");
  const [free] = await lit(450, [320, 600]);
  check("light goes on where the line points", Math.abs(free - 400) < 2, free);

  check(
    "each kind of light has its picture",
    (await panel
      .getByRole("group", { name: "Demet" })
      .locator("button svg")
      .count()) === 4,
  );
  const place = async (locator) => locator.boundingBox();
  const [own, name, number, slider] = [
    await place(panel),
    await place(
      panel.getByRole("group", { name: "Yön açısı" }).locator("> span"),
    ),
    await place(
      panel.getByRole("group", { name: "Yön açısı" }).locator("label"),
    ),
    await place(
      panel.getByRole("group", { name: "Yön açısı" }).locator('[type="range"]'),
    ),
  ];
  // the source ends at 250: it would be under a panel at the button
  check(
    "the panel is beside what it sets up, and on the screen",
    own.x >= 250 && own.x < 300 && own.y > 50 && own.y + own.height < 740,
    JSON.stringify(own),
  );
  check(
    "a number is beside its name, its slider below both",
    number.y < name.y + name.height &&
      slider.y >= number.y + number.height - 1 &&
      slider.width > 0.8 * own.width,
    JSON.stringify([own, name, number, slider]),
  );
  const cells = await panel
    .locator('[role="group"] > button, [role="switch"]')
    .evaluateAll((all) =>
      all.map((one) => {
        const { width, height } = one.getBoundingClientRect();
        return [width, height, one.scrollWidth - one.clientWidth];
      }),
    );
  check(
    "everything in it can be hit, and is read whole",
    cells.every(([w, h, over]) => w >= 44 && h >= 43.5 && over <= 1),
    JSON.stringify(cells),
  );
  await turnOn("Işık");
  await page.waitForTimeout(300);
  check("a source can be off", (await lit(450, [320, 600])).length === 0);
  await shot("optics-off");
  await turnOn("Işık");
  await choose("Ters çevir");
  await page.waitForTimeout(300);
  // the line goes up to the left by one in two
  const [turned] = await lit(110, [180, 300]);
  check("and shine the other way", Math.abs(turned - 230) < 2, turned);
  await choose("Ters çevir");
  await choose("Paralel");
  await page.waitForTimeout(300);
  await shot("optics-beam");
  check(
    "a beam is many rays side by side",
    (await lit(450, [300, 600])).length === 7,
  );
  await choose("Tek ışın");
  await page.waitForTimeout(200);

  // ---- glass bends it ----
  await draw("r", [400, 200], [600, 600]);
  await page.keyboard.press("v");
  await choose("Cam");
  await page.waitForTimeout(300);
  await shot("optics-glass");
  // in at (400, 375) with tan = ½; then sin β = sin α / 1.5
  const within = Math.asin(Math.sin(Math.atan(0.5)) / 1.5);
  const inside = (await lit(550, [380, 520]))[0];
  check(
    "glass bends it by Snell's law",
    Math.abs(inside - (375 + 150 * Math.tan(within))) < 2,
    [inside, 375 + 150 * Math.tan(within)],
  );
  const [out] = await lit(700, [380, 600]);
  const wanted = 375 + 200 * Math.tan(within) + 50;
  check("and lets it out as it came in", Math.abs(out - wanted) < 2, [
    out,
    wanted,
  ]);

  await pick(200, 275);
  await turnOn("Açılar");
  await page.waitForTimeout(300);
  await shot("optics-angles");
  await turnOn("Açılar");

  // ---- with the editor's own hand ----
  await pick(500, 250);
  await drag([500, 250], [500, 650]);
  const [again] = await lit(550, [400, 520]);
  check("moved away, the way is straight again", Math.abs(again - 450) < 2, [
    again,
  ]);
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(300);
  check(
    "and undo bends it as before",
    Math.abs((await lit(550, [380, 520]))[0] - inside) < 1,
  );

  // ---- a mirror ----
  await draw("l", [850, 620], [1100, 620]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  await pick(1050, 620);
  await openPhysics(page, "Işık");
  check(
    "a line can't be glass",
    (await panel.getByRole("button", { name: "Cam", exact: true }).count()) ===
      0,
  );
  await choose("Ayna");
  await page.waitForTimeout(300);
  await shot("optics-mirror");
  // it falls and rises by half a pixel for each
  const back = await lit(1090, [450, 610]);
  const meets = 700 + (620 - out) * 2;
  check(
    "a mirror gives it back at the same angle",
    back.some((y) => Math.abs(y - (620 - (1090 - meets) / 2)) < 3),
    [back, 620 - (1090 - meets) / 2],
  );
  check(
    "only what things are is kept, and no ray",
    (await scene()).filter((el) => !el.isDeleted).length === 3,
  );
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  // ---- an arrow as an object, and what a lens makes of it ----
  await draw("l", [450, 200], [450, 600]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  await pick(450, 300);
  await choose("Mercek");
  await draw("a", [150, 400], [150, 340]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  await pick(150, 370);
  await choose("Cisim");
  await page.waitForTimeout(300);
  await shot("optics-object");
  /** Violet dots between these places. */
  const violet = ([left, top], [right, bottom]) =>
    page.evaluate(
      ([x, y, width, height]) => {
        const ratio = devicePixelRatio;
        const { data } = document
          .querySelector(".mms-light-stage")
          .getContext("2d")
          .getImageData(x * ratio, y * ratio, width * ratio, height * ratio);
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const [r, g, b, a] = data.slice(i, i + 4);
          count += a > 200 && r > 130 && r < 180 && g < 90 && b > 150 ? 1 : 0;
        }
        return count;
      },
      [left, top, right - left, bottom - top],
    );
  // f = 150, 300 before it: 300 behind it, as large and upside down
  check(
    "its image is where the formula says",
    (await violet([745, 410], [755, 450])) > 30 &&
      (await violet([745, 340], [755, 390])) === 0,
  );
  await choose("Yok");
  await page.waitForTimeout(200);
  check(
    "which stays when its rays are hidden",
    (await violet([745, 410], [755, 450])) > 30,
  );
  await choose("Çok");
  await page.waitForTimeout(200);
  await shot("optics-object-many");
  await choose("Özel ışınlar");
  // pulled to 100 before it, within the focus
  // not selected, as its middle would bend it: first the panel, then it
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await drag([150, 380], [350, 380]);
  await page.waitForTimeout(300);
  await shot("optics-object-near");
  check(
    "within the focus it is upright, larger and on the same side",
    (await violet([145, 225], [155, 390])) > 30,
  );
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await page.waitForTimeout(300);
  check(
    "without a source there is no light",
    (await page.locator(LIGHT).count()) === 0,
  );
  check("nor a panel", (await panel.count()) === 0);

  // ---- the samples ----
  for (const [number, name] of SAMPLES.entries()) {
    await page.locator(".App-toolbar__extra-tools-trigger").click();
    await page.getByRole("menuitem", { name: "Simülasyon ekle" }).click();
    await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).click();
    await page
      .locator(".mms-sim-dialog__samples button")
      .filter({ hasText: name })
      .click();
    await page.locator("[data-scene]").first().waitFor();
    await page.waitForTimeout(1200);
    await shot(`optics-sample-${number + 1}`);
    const all = (await scene()).filter((el) => !el.isDeleted);
    const frame = all.find((el) => el.type === "frame");
    const view = await page.evaluate(() => {
      const { scrollX, scrollY, zoom } = JSON.parse(
        localStorage.getItem("excalidraw-state"),
      );
      return { scrollX, scrollY, zoom: zoom.value };
    });
    const at = (x, y) => [
      (frame.x + x + view.scrollX) * view.zoom,
      (frame.y + y + view.scrollY) * view.zoom,
    ];
    if (!number) {
      const document = JSON.stringify(all);
      /** the violet spot of the image, on the scene's own canvas */
      const image = () =>
        page.evaluate(() => {
          const canvas = window.document.querySelector(".mms-scene-stage");
          const { data, width } = canvas
            .getContext("2d")
            .getImageData(0, 0, canvas.width, canvas.height);
          let [found, x, y] = [0, 0, 0];
          for (let i = 0; i < data.length; i += 4) {
            if (
              data[i + 3] > 240 &&
              Math.abs(data[i] - 156) < 8 &&
              Math.abs(data[i + 1] - 54) < 8 &&
              Math.abs(data[i + 2] - 181) < 8
            ) {
              found++;
              x += (i / 4) % width;
              y += Math.floor(i / 4 / width);
            }
          }
          const ratio = devicePixelRatio;
          return [x / found / ratio, y / found / ratio];
        });
      const near = ([x, y], [px, py]) => Math.hypot(x - px, y - py) < 3;
      // 1/120 = 1/300 + 1/b: b = 200, and −2/3 as high
      const first = await image();
      check("the image is where the formula says", near(first, at(650, 300)), [
        first,
        at(650, 300),
      ]);
      // the lens is dragged by 60 to the left: a = 240 = b
      await drag(at(450, 350), at(390, 350));
      const second = await image();
      check("it moves with the lens", near(second, at(630, 320)), [
        second,
        at(630, 320),
      ]);
      await shot("optics-lens-moved");
      check(
        "the document hears nothing of it",
        JSON.stringify((await scene()).filter((el) => !el.isDeleted)) ===
          document,
      );
    }
    await page.keyboard.press("Control+z");
    await page.waitForTimeout(400);
  }
});
