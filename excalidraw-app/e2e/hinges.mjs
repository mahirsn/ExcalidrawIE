/**
 * A hinge with a motor as a person makes it: a box, a small circle on it,
 * and two taps. That the numbers are right is tested by the experiments.
 */
import { TABLET, run } from "./run.mjs";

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
  await draw("r", [500, 270], [700, 330]);
  await draw("o", [592, 292], [608, 308]);
  await page.keyboard.press("Control+a");
  await page.locator("[data-make-scene]").tap();
  const bar = page.locator("[data-scene]").first();
  await bar.waitFor();
  await page.waitForTimeout(800);

  await bar.locator("button").last().tap();
  await bar.getByRole("button", { name: "Simülasyonu düzenle" }).tap();
  await page.waitForTimeout(400);
  // the scene may have been brought into view: where the circle is now
  const place = async () => {
    const pin = (await scene()).find(
      (el) => !el.isDeleted && el.type === "ellipse",
    );
    const view = await page.evaluate(() => {
      const { scrollX, scrollY, zoom } = JSON.parse(
        localStorage.getItem("excalidraw-state"),
      );
      return { scrollX, scrollY, zoom: zoom.value };
    });
    return [
      (pin.x + view.scrollX) * view.zoom,
      (pin.y + pin.height / 2 + view.scrollY) * view.zoom,
      view.zoom,
    ];
  };
  const [x, y, zoom] = await place();
  await page.mouse.click(x, y);
  await page.waitForTimeout(300);
  const row = (name) => page.locator(`[data-rule="${name}"]`);
  await row("behaves").getByText("Menteşe").tap();
  await row("motorSpeed").getByText("Hızlı").tap();
  await shot("hinges-panel");
  const rules = (await scene()).find(
    (el) => !el.isDeleted && el.type === "ellipse",
  ).customData.physics;
  check(
    "the circle is a hinge with a motor",
    rules.behaves === "hinge" && rules.motorSpeed === 5,
    JSON.stringify(rules),
  );
  await bar.getByRole("button", { name: "Düzenlemeyi kaydet" }).tap();
  await page.waitForTimeout(300);

  /** in each frame: is something above the middle, where only an end gets */
  const watch = (ms) =>
    page.evaluate(
      ([ms, ...box]) => {
        const canvas = document.querySelector(".mms-scene-stage");
        const place = box.map((v) => Math.round(v * devicePixelRatio));
        const start = performance.now();
        const seen = [];
        return new Promise((resolve) => {
          const look = () => {
            const { data } = canvas.getContext("2d").getImageData(...place);
            seen.push(data.some((value, i) => i % 4 === 3 && value > 100));
            if (performance.now() - start < ms) {
              requestAnimationFrame(look);
            } else {
              resolve(seen);
            }
          };
          look();
        });
      },
      [ms, x - 37 * zoom, y - 62 * zoom, 90 * zoom, 24 * zoom],
    );
  await bar.getByRole("button", { name: "Oynat" }).tap();
  const seen = await watch(4000);
  await shot("hinges-turning");
  const turns = seen.filter((now, i) => i && now !== seen[i - 1]).length;
  check(
    "the box turns around it, and doesn't fall",
    turns >= 4,
    seen.map((now) => (now ? "|" : "-")).join(""),
  );

  // ---- the sample with two gears ----
  await bar.getByRole("button", { name: "Duraklat" }).tap();
  await page.keyboard.press("v");
  await page.locator(".App-toolbar__extra-tools-trigger").tap();
  await page.getByRole("menuitem", { name: "Simülasyon ekle" }).tap();
  await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).tap();
  await page
    .locator(".mms-sim-dialog__samples button")
    .filter({ hasText: "Motor ve dişliler" })
    .tap();
  await page.waitForTimeout(1500);
  await shot("hinges-gears");
  const gears = page.locator("[data-scene]").last();
  await gears.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(2500);
  await shot("hinges-gears-turning");
  check(
    "the gears turn",
    (await gears.getAttribute("data-status")) === "playing",
  );
});
