/**
 * Waves as a person makes them: a box becomes water, a circle in it sends
 * waves, and they run when the scene is played. That they are right is
 * tested in tank.test.ts and by the experiments.
 */
import { TABLET, closePanel, openPhysics, run } from "./run.mjs";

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
    await closePanel(page);
    await page.keyboard.press(key);
    await drag(from, to);
  };
  /** What part of it is darker and lighter than still water, and not blue. */
  const colors = (x, y, width, height) =>
    page.evaluate(([x, y, width, height]) => {
      const canvas = document.querySelector(".mms-scene-stage");
      const { data } = canvas
        .getContext("2d")
        .getImageData(
          ...[x, y, width, height].map((v) => v * devicePixelRatio),
        );
      let [low, high, other] = [0, 0, 0];
      for (let i = 0; i < data.length; i += 4) {
        // still water is #a5d8ff
        low += data[i] < 0xa5 - 12 ? 1 : 0;
        high += data[i] > 0xa5 + 8 ? 1 : 0;
        other += data[i] > data[i + 2] + 5 ? 1 : 0;
      }
      return [low, high, other].map((n) => n / (data.length / 4));
    }, [x, y, width, height].map(Math.round));

  // ---- a box and a circle ----
  await draw("r", [250, 150], [850, 420]);
  await page.keyboard.press("v");
  const panel = await openPhysics(page, "Dalga");
  const choose = async (name) => {
    // Escape and the empty canvas have closed it
    await openPhysics(page, "Dalga");
    await panel.getByRole("button", { name, exact: true }).tap();
  };
  await choose("Su");
  await draw("o", [340, 270], [360, 290]);
  await page.keyboard.press("v");
  await choose("Kaynak");
  await choose("4 Hz");
  await shot("waves-panel");
  const wave = (type) =>
    scene().then(
      (all) =>
        all.find((el) => !el.isDeleted && el.type === type)?.customData?.wave,
    );
  check("the box is water", (await wave("rectangle"))?.is === "tank");
  check(
    "and looks like it",
    (await scene()).find((el) => !el.isDeleted && el.type === "rectangle")
      .backgroundColor === "#a5d8ff",
  );
  check(
    "the circle sends waves",
    JSON.stringify(await wave("ellipse")) ===
      JSON.stringify({ is: "source", frequency: 4 }),
    await wave("ellipse"),
  );
  await page.mouse.click(250, 200);
  await page.waitForTimeout(200);
  await choose("Sahne yap");
  const bar = page.locator("[data-scene]");
  await bar.waitFor();
  const inside = (await scene()).filter((el) => !el.isDeleted && el.frameId);
  check("both are in the scene", inside.length === 2, inside.length);
  const document = JSON.stringify(await scene());
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(3500);
  await bar.getByRole("button", { name: "Duraklat" }).tap();
  await shot("waves-run");
  const [low, high, other] = await colors(450, 200, 300, 180);
  check("waves came to the other side", low > 0.03 && high > 0.03, [low, high]);
  check("they have the color of the water", other === 0, other);
  check(
    "the document hears nothing of it",
    JSON.stringify(await scene()) === document,
  );
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  // ---- the sample ----
  await page.locator(".App-toolbar__extra-tools-trigger").click();
  await page.getByRole("menuitem", { name: "Simülasyon ekle" }).click();
  await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).click();
  await page
    .locator(".mms-sim-dialog__samples button")
    .filter({ hasText: "çift yarıkta" })
    .click();
  await bar.first().waitFor();
  await page.waitForTimeout(1200);
  await shot("waves-sample");
  await bar.first().getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(6000);
  await shot("waves-two-slits");
});
