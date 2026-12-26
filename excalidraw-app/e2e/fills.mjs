/**
 * A shape that is given a color has it, whatever of ours is there: on an
 * endless canvas, on a page, beside a simulation and in one, at rest and while
 * that plays. What is seen is measured, not what the document says.
 */
import { TABLET, run } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  /** the share of a place on the screen that is colored, on any canvas */
  const filled = ([x, y, width, height]) =>
    page.evaluate(
      ([x, y, width, height]) => {
        let most = 0;
        for (const canvas of document.querySelectorAll(
          ".excalidraw canvas.static, .mms-scene-stage",
        )) {
          const { left, top, width: wide } = canvas.getBoundingClientRect();
          const scale = canvas.width / wide;
          const { data } = canvas
            .getContext("2d")
            .getImageData(
              ...[x - left, y - top, width, height].map((v) =>
                Math.round(v * scale),
              ),
            );
          let count = 0;
          for (let i = 0; i < data.length; i += 4) {
            const [red, green, blue] = [data[i], data[i + 1], data[i + 2]];
            count +=
              data[i + 3] > 60 && red - Math.min(green, blue) > 25 ? 1 : 0;
          }
          most = Math.max(most, (4 * count) / data.length);
        }
        return +most.toFixed(2);
      },
      [x, y, width, height],
    );
  const drag = async (key, from, to) => {
    await page.keyboard.press("Escape");
    await page.keyboard.press(key);
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(400);
  };
  const last = async () => (await scene()).filter((el) => !el.isDeleted).pop();
  /** as a person does it: the button of the panel, then a color */
  const paint = async () => {
    await page.getByRole("button", { name: "Arka plan" }).first().tap();
    await page.locator('[data-testid="color-red"]').first().tap();
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  };
  const place = async (where, x, y) => {
    for (const [i, [key, name]] of [
      ["r", "rectangle"],
      ["d", "diamond"],
      ["o", "ellipse"],
    ].entries()) {
      const at = x + i * 130;
      await drag(key, [at, y], [at + 100, y + 80]);
      if (!i) {
        await paint();
      }
      const share = await filled([at + 35, y + 25, 30, 30]);
      check(`${where}: a ${name} has its color`, share > 0.2, [
        share,
        (await last()).backgroundColor,
        (await last()).fillStyle,
      ]);
    }
  };

  await open();
  await place("canvas", 300, 560);
  await shot("fills-canvas");

  // ---- beside a simulation, and in it ----
  await page.keyboard.press("Escape");
  await page.locator(".App-toolbar__extra-tools-trigger").tap();
  await page.getByRole("menuitem", { name: "Simülasyon ekle" }).tap();
  await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).tap();
  await page
    .locator(".mms-sim-dialog__samples button")
    .filter({ hasText: "İki gazın" })
    .tap();
  const bar = page.locator("[data-scene]").first();
  await bar.waitFor();
  await page.waitForTimeout(1000);
  const frame = (await scene()).find((el) => el.type === "frame");
  const view = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("excalidraw-state")),
  );
  const zoom = view.zoom.value;
  const [left, top] = [
    (frame.x + view.scrollX) * zoom,
    (frame.y + view.scrollY) * zoom,
  ];
  // the empty lower right of it
  const spot = [left + 610 * zoom, top + 270 * zoom];
  await drag("r", spot, [spot[0] + 90, spot[1] + 70]);
  const inside = [spot[0] + 30, spot[1] + 20, 30, 30];
  const made = (await scene())
    .filter((el) => !el.isDeleted && el.type === "rectangle")
    .sort((a, b) => b.updated - a.updated)[0];
  check("one is drawn in the simulation", made.frameId === frame.id, [
    made.frameId,
    made.backgroundColor,
  ]);
  check("it has its color at rest", (await filled(inside)) > 0.2, [
    await filled(inside),
  ]);
  await shot("fills-scene");
  await page.keyboard.press("Escape");
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(1200);
  check("and while it plays", (await filled(inside)) > 0.2, [
    await filled(inside),
  ]);
  await shot("fills-plays");

  // ---- on a page ----
  await bar.getByRole("button", { name: "Duraklat" }).tap();
  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await page.locator(".main-menu-trigger").tap();
  await page.getByText("Sayfalar ve PDF").tap();
  await page
    .locator(".mms-pages-dialog .RadioGroup__choice", { hasText: "Sayfalar" })
    .tap();
  await page.keyboard.press("Escape");
  await page.locator(".mms-page").first().waitFor();
  await page.waitForTimeout(800);
  await place("page", 420, 300);
  await shot("fills-page");
});
