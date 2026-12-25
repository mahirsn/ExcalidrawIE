/**
 * Magnets as a person has them: a box that is made one, compasses that follow
 * a magnet turned by hand, and needles around a wire. That the numbers are
 * right is tested by the experiments.
 */
import { TABLET, run } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  const bar = page.locator("[data-scene]").first();
  const draw = async (key, from, to) => {
    await page.keyboard.press(key);
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(250);
  };
  const clear = async () => {
    await page.keyboard.press("v");
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Delete");
  };
  await draw("r", [400, 300], [560, 345]);
  await draw("r", [350, 600], [800, 612]);
  await page.keyboard.press("Control+a");
  await page.locator("[data-make-scene]").tap();
  await bar.waitFor();
  await page.waitForTimeout(800);
  await bar.locator("button").last().tap();
  await bar.getByRole("button", { name: "Simülasyonu düzenle" }).tap();
  await page.waitForTimeout(400);
  const view = () =>
    page.evaluate(() => {
      const { scrollX, scrollY, zoom } = JSON.parse(
        localStorage.getItem("excalidraw-state"),
      );
      return { scrollX, scrollY, zoom: zoom.value };
    });
  const box = async () =>
    (await scene()).find(
      (el) => !el.isDeleted && el.type === "rectangle" && el.height > 30,
    );
  {
    const [own, { scrollX, scrollY, zoom }] = [await box(), await view()];
    await page.mouse.click(
      (own.x + scrollX) * zoom,
      (own.y + own.height / 2 + scrollY) * zoom,
    );
  }
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Elektrik ve manyetik" }).tap();
  await page.locator('[data-rule="magnet"]').getByText("N–S").tap();
  await shot("magnets-panel");
  const { magnet } = (await box()).customData.physics;
  check(
    "a tap makes a box a magnet, its north on the left",
    magnet < 0,
    magnet,
  );
  await bar.getByRole("button", { name: "Düzenlemeyi kaydet" }).tap();
  await page.waitForTimeout(300);
  await clear();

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
  await sample("Mıknatıs ve pusulalar");
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(3500);
  await shot("magnets-compasses");
  const all = (await scene()).filter((el) => !el.isDeleted);
  const { scrollX, scrollY, zoom } = await view();
  const on = (x, y) => [(x + scrollX) * zoom, (y + scrollY) * zoom];
  const bars = all.filter((el) => el.customData?.physics?.magnet);
  const large = bars.find((el) => el.width === 160);
  const upper = bars.filter((el) => el !== large).sort((a, b) => a.y - b.y)[0];
  /** how red it is around a place: where the north of a needle is */
  const redAt = ([x, y]) =>
    page.evaluate(
      ([x, y]) => {
        const { data } = document
          .querySelector(".mms-scene-stage")
          .getContext("2d")
          .getImageData(
            ...[x - 8, y - 8, 16, 16].map((v) =>
              Math.round(v * devicePixelRatio),
            ),
          );
        let red = 0;
        for (let i = 0; i < data.length; i += 4) {
          red += data[i] > 190 && data[i + 1] < 90 && data[i + 3] > 200 ? 1 : 0;
        }
        return red;
      },
      [x, y],
    );
  const middle = [upper.x + upper.width / 2, upper.y + upper.height / 2];
  const sides = async () => [
    await redAt(on(middle[0] - 18, middle[1])),
    await redAt(on(middle[0] + 18, middle[1])),
  ];
  // beside a magnet the field goes back, from its north to its south
  const before = await sides();
  check("a compass above it points back", before[0] > before[1] + 20, before);

  const [x, y] = [large.x + large.width / 2, large.y + large.height / 2];
  const turned = (degrees) => {
    const angle = (degrees * Math.PI) / 180;
    return on(x + 60 * Math.cos(angle), y + 60 * Math.sin(angle));
  };
  await page.mouse.move(...turned(0));
  await page.mouse.down();
  for (let degrees = 5; degrees <= 180; degrees += 5) {
    await page.mouse.move(...turned(degrees));
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(400);
  await page.mouse.up();
  await page.waitForTimeout(3500);
  await shot("magnets-turned");
  const after = await sides();
  check(
    "turned by hand, it turns the compass",
    after[1] > after[0] + 20,
    after,
  );

  const stage = () =>
    page.evaluate(() => {
      const canvas = document.querySelector(".mms-scene-stage");
      const { data } = canvas
        .getContext("2d")
        .getImageData(0, 0, canvas.width, canvas.height);
      let count = 0;
      for (let i = 3; i < data.length; i += 4) {
        count += data[i] > 25 ? 1 : 0;
      }
      return count;
    });
  const drawn = await stage();
  await bar.getByRole("button", { name: "Simülasyon ayarları" }).tap();
  await bar.getByRole("switch", { name: "Alan çizgileri" }).tap();
  await page.waitForTimeout(600);
  await shot("magnets-without");
  const without = await stage();
  check("one tap takes the needles away", without < drawn - 3000, [
    drawn,
    without,
  ]);
  await clear();

  await sample("Telin çevresinde pusulalar");
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(3500);
  await shot("magnets-wire");
  check("it plays", (await bar.getAttribute("data-status")) === "playing");
});
