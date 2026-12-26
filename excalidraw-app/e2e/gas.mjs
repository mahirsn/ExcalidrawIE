/**
 * A gas as a person makes it: a box in a box, and two taps. Then the wall of
 * the sample is tapped. That the numbers are right is tested by the
 * experiments and by gas.test.ts.
 */
import { TABLET, openPhysics, run } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  const draw = async (key, from, to) => {
    await page.keyboard.press(key);
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(250);
  };
  await draw("r", [300, 130], [900, 400]);
  const panel = await openPhysics(page, "Gaz");
  const choose = async (name) => {
    // Escape and the empty canvas have closed it
    await openPhysics(page, "Gaz");
    await panel.getByRole("button", { name, exact: true }).tap();
  };
  await choose("Kutu");
  await page.keyboard.press("Escape");
  await draw("r", [340, 170], [560, 360]);
  await openPhysics(page, "Gaz");
  await panel
    .locator(".mms-gas")
    .getByRole("button", { name: "Gaz", exact: true })
    .tap();
  await choose("200");
  await shot("gas-panel");
  const kinds = (await scene())
    .filter((el) => !el.isDeleted)
    .map((el) => el.customData?.gas);
  check(
    "a box and a gas in it are drawn",
    kinds.length === 2 && kinds[0].is === "box" && kinds[1].count === 200,
    JSON.stringify(kinds),
  );
  await page.keyboard.press("v");
  await page.mouse.click(301, 260);
  await page.waitForTimeout(300);
  await choose("Sahne yap");
  const bar = page.locator("[data-scene]").first();
  await bar.waitFor();
  await page.waitForTimeout(600);
  const document = JSON.stringify(await scene());
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(3000);
  await shot("gas-flies");
  check("it plays", (await bar.getAttribute("data-status")) === "playing");
  check(
    "the document hears nothing of it",
    JSON.stringify(await scene()) === document,
  );
  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  const sample = async (name) => {
    await page.locator(".App-toolbar__extra-tools-trigger").tap();
    await page.getByRole("menuitem", { name: "Simülasyon ekle" }).tap();
    await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).tap();
    await page
      .locator(".mms-sim-dialog__samples button")
      .filter({ hasText: name })
      .tap();
    await bar.waitFor();
    await page.waitForTimeout(1500);
  };
  await sample("Pistonlu gaz");
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(1500);
  await shot("gas-piston");
  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  await sample("İki gazın");
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(1500);
  await shot("gas-apart");
  const wall = (await scene()).find(
    (el) => !el.isDeleted && el.customData?.gas?.is === "wall",
  );
  const view = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("excalidraw-state")),
  );
  const zoom = view.zoom.value;
  const at = (x, y) => [(x + view.scrollX) * zoom, (y + view.scrollY) * zoom];
  /** how much of a color is on the right half of the box */
  const red = () =>
    page.evaluate(
      ([x, y, width, height]) => {
        const { data } = document
          .querySelector(".mms-scene-stage")
          .getContext("2d")
          .getImageData(
            ...[x, y, width, height].map((v) =>
              Math.round(v * devicePixelRatio),
            ),
          );
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const isRed = data[i] > 180 && data[i + 1] < 90 && data[i + 2] < 90;
          count += isRed && data[i + 3] > 100 ? 1 : 0;
        }
        return count;
      },
      [...at(wall.x + 8, wall.y + 8), 240 * zoom, 320 * zoom],
    );
  /** how much of the wall is seen, along a piece of it */
  const dark = () =>
    page.evaluate(
      ([x, y, width, height]) => {
        const { data } = document
          .querySelector(".mms-scene-stage")
          .getContext("2d")
          .getImageData(
            ...[x, y, width, height].map((v) =>
              Math.round(v * devicePixelRatio),
            ),
          );
        return data.filter((value, i) => i % 4 === 3 && value > 200).length;
      },
      [...at(wall.x - 1, wall.y + 100), 2, 100],
    );
  const shut = await dark();
  const before = await red();
  await page.touchscreen.tap(...at(wall.x, wall.y + 100));
  await page.waitForTimeout(3500);
  await shot("gas-mixed");
  const after = await red();
  check(
    "a tapped wall lets the red ones through",
    before === 0 && after > 200,
    [before, after],
  );
  const opened = await dark();
  check("it is faint then", shut > 80 && opened < shut / 2, [shut, opened]);

  // two chambers: nothing of one gets into the other before both ends open
  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await page.locator(".App-toolbar__extra-tools-trigger").tap();
  await page.getByRole("menuitem", { name: "Simülasyon ekle" }).tap();
  await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).tap();
  await page
    .locator(".mms-sim-dialog__samples button")
    .filter({ hasText: "İki hazne ve kanal" })
    .tap();
  const other = page.locator("[data-scene]").first();
  await other.waitFor();
  await page.waitForTimeout(1200);
  await other.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(1500);
  await shot("chambers-shut");
  const gates = (await scene()).filter(
    (el) => !el.isDeleted && el.customData?.gas?.is === "wall",
  );
  const seen = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("excalidraw-state")),
  );
  for (const { x, y, height } of gates) {
    await page.touchscreen.tap(
      (x + seen.scrollX) * seen.zoom.value,
      (y + height / 2 + seen.scrollY) * seen.zoom.value,
    );
    await page.waitForTimeout(200);
  }
  await page.waitForTimeout(9000);
  await shot("chambers-open");
  check("two chambers have two gates", gates.length === 2, gates.length);
});
