/**
 * A circuit as a person draws it: two boxes and two lines, said to be a
 * battery and a lamp, and a switch that is tapped. That the numbers are right
 * is told by the experiments.
 */
import { TABLET, closePanel, openPhysics, run } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  const drag = async (key, from, to) => {
    await closePanel(page);
    await page.keyboard.press(key);
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(250);
  };
  const line = async (from, to) => {
    await drag("l", from, to);
    await page.keyboard.press("Escape");
  };
  await drag("r", [150, 180], [270, 230]);
  const panel = await openPhysics(page, "Devre");
  const choose = async (name) => {
    // Escape and the empty canvas have closed it
    await openPhysics(page, "Devre");
    await panel.getByRole("button", { name, exact: true }).tap();
  };
  await choose("Pil");
  await choose("12 V");
  const state = panel.locator(".mms-circuit__state");
  check(
    "a battery alone says that nothing is connected",
    (await state.textContent()) === "İki ucu da boşta",
    await state.textContent(),
  );
  await shot("circuit-panel");
  await drag("r", [600, 180], [720, 230]);
  await choose("Lamba");
  // one wire above, and five around: each ends where the next begins
  const around = [
    [148, 205],
    [90, 205],
    [90, 120],
    [740, 120],
    [740, 205],
    [722, 205],
  ];
  /** the marks at an end while nothing is played: a red ring, a dark dot */
  const marks = async (x, y) => {
    await page.waitForTimeout(250);
    return page.evaluate(
      ([x, y]) => {
        const canvas = document.querySelector(".mms-circuit-stage");
        const unit = devicePixelRatio;
        const { data } = canvas
          ? canvas
              .getContext("2d")
              .getImageData(
                (x - 12) * unit,
                (y - 12) * unit,
                24 * unit,
                24 * unit,
              )
          : { data: [] };
        const count = { red: 0, dark: 0 };
        for (let i = 0; i < data.length; i += 4) {
          const [r, g, b, a] = data.slice(i, i + 4);
          count.red += a > 150 && r > 180 && g < 90 && b < 90 ? 1 : 0;
          count.dark += a > 150 && r < 60 && g < 60 && b < 60 ? 1 : 0;
        }
        return count;
      },
      [x, y],
    );
  };
  // a wire that is on its way: the lamp's end is loose until it is there
  await closePanel(page);
  await page.keyboard.press("l");
  await page.mouse.move(272, 205);
  await page.mouse.down();
  await page.mouse.move(500, 205, { steps: 6 });
  const [begun, far] = [await marks(270, 205), await marks(600, 205)];
  await shot("circuit-ends");
  check(
    "while a wire is drawn, its end is marked and the other one is loose",
    begun.dark > 20 && !begun.red && far.red > 60,
    JSON.stringify({ begun, far }),
  );
  await page.mouse.move(598, 205, { steps: 6 });
  const near = await marks(600, 205);
  check(
    "and is marked as touched as soon as it would hold",
    near.dark > 20 && !near.red,
    JSON.stringify(near),
  );
  await page.mouse.up();
  await page.waitForTimeout(250);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check(
    "a drawing nobody works on has no marks",
    (await page.locator(".mms-circuit-stage").count()) === 0,
  );
  for (const [i, to] of around.slice(1).entries()) {
    await line(around[i], to);
  }
  const all = (await scene()).filter((el) => !el.isDeleted);
  const kinds = all.map((el) => el.customData?.circuit?.is ?? el.type);
  check(
    "a battery, a lamp and six lines are drawn",
    kinds.join() === `battery,lamp${",line".repeat(6)}`,
    kinds.join(),
  );
  await page.keyboard.press("v");
  await page.mouse.click(152, 200);
  await page.waitForTimeout(300);
  await openPhysics(page, "Devre");
  check(
    "connected, it says what flows",
    /^Çalışıyor · [\d.,]+ m?A$/.test(await state.textContent()),
    await state.textContent(),
  );
  await choose("Sahne yap");
  const bar = page.locator("[data-scene]");
  await bar.waitFor();
  await page.waitForTimeout(600);
  const document = JSON.stringify(await scene());

  /** how many pixels of a color are painted over the whole scene */
  const painted = (color) =>
    page.evaluate((color) => {
      const canvas = document.querySelector(".mms-scene-stage");
      const { data } = canvas
        .getContext("2d")
        .getImageData(0, 0, canvas.width, canvas.height);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        count += [0, 1, 2].every((k) => Math.abs(data[i + k] - color[k]) < 6)
          ? 1
          : 0;
      }
      return count;
    }, color);
  const DOTS = [240, 140, 0];
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(1200);
  await shot("circuit-flows");
  const dots = await painted(DOTS);
  check("current flows through what was drawn", dots > 500, dots);
  check(
    "the document hears nothing of it",
    JSON.stringify(await scene()) === document,
  );
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  // ---- two plates of copper instead of wires ----
  await page.keyboard.press("Escape");
  await drag("r", [400, 480], [520, 530]);
  await openPhysics(page, "Devre");
  await choose("Pil");
  await choose("12 V");
  await drag("r", [400, 200], [520, 250]);
  await choose("Lamba");
  for (const x of [370, 520]) {
    await drag("r", [x, 205], [x + 30, 525]);
    const copper = page
      .locator(".mms-behaviors")
      .getByRole("button", { name: "Bakır", exact: true });
    // what is open stays so for the next shape
    if (!(await copper.isVisible())) {
      await page.locator('.mms-setup button[title="Madde"]').tap();
    }
    await copper.tap();
    await page.waitForTimeout(200);
  }
  await page.keyboard.press("v");
  // the battery isn't filled: it is taken by its edge
  await page.mouse.click(460, 530);
  await page.waitForTimeout(300);
  await openPhysics(page, "Devre");
  await choose("Sahne yap");
  await bar.waitFor();
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(1500);
  await shot("circuit-copper");
  const taken = (await scene()).filter((el) => !el.isDeleted && el.frameId);
  check("the plates are in the scene too", taken.length === 4, taken.length);
  const through = await painted(DOTS);
  check("current flows through plates of copper", through > 300, through);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  // ---- the sample, and a finger on its switch ----
  await page.locator(".App-toolbar__extra-tools-trigger").click();
  await page.getByRole("menuitem", { name: "Simülasyon ekle" }).click();
  await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).click();
  await page
    .locator(".mms-sim-dialog__samples button")
    .filter({ hasText: "iki lamba" })
    .click();
  await bar.first().waitFor();
  await page.waitForTimeout(1200);
  await bar.first().getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(1200);
  await shot("circuit-sample");
  const before = await painted(DOTS);
  const { from, to } = await page.evaluate(() => {
    const { scrollX, scrollY, zoom } = JSON.parse(
      localStorage.getItem("excalidraw-state"),
    );
    return { from: [scrollX, scrollY], to: zoom.value };
  });
  const own = (await scene()).filter((el) => !el.isDeleted);
  const tapOn = async (switches) => {
    const { x, y, width, height } = switches;
    await page.touchscreen.tap(
      (x + width / 2 + from[0]) * to,
      (y + height / 2 + from[1]) * to,
    );
    await page.waitForTimeout(500);
  };
  const [first, second] = own.filter(
    (el) => el.customData?.circuit?.is === "switch",
  );
  const lamps = own.filter((el) => el.customData?.circuit?.is === "lamp");
  /** which lamps shine: yellow beside the middle, where no dots go by */
  const shining = () =>
    page.evaluate(
      (spots) => {
        const painter = document
          .querySelector(".mms-scene-stage")
          .getContext("2d");
        return spots.map((spot) => {
          const [x, y] = spot.map((v) => Math.round(v * devicePixelRatio));
          const [red, , blue, seen] = painter.getImageData(x, y, 1, 1).data;
          return seen > 100 && red - blue > 60;
        });
      },
      lamps.map(({ x, y, width, height }) => [
        (x + width / 2 + 12 + from[0]) * to,
        (y + height / 2 + from[1]) * to,
      ]),
    );
  const one = await shining();
  await tapOn(second);
  await shot("circuit-both");
  const two = await shining();
  check(
    "a tapped switch lights the second lamp, too",
    one.join() === "true,false" && two.join() === "true,true",
    [one, two],
  );
  await tapOn(first);
  const none = await painted(DOTS);
  const dark = await shining();
  check(
    "the first one stops all of it",
    before > 100 && none === 0 && dark.join() === "false,false",
    [before, none, dark],
  );
});
