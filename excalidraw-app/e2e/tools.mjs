/**
 * A ruler as a person uses it: it is added like any control, its end is
 * dragged onto a ball, and it goes along as the ball falls. That its numbers
 * are right is tested in session.test.ts.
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
  await draw("o", [380, 200], [440, 260]);
  await draw("r", [300, 640], [560, 650]);
  await page.keyboard.press("Control+a");
  await page.locator("[data-make-scene]").tap();
  const bar = page.locator("[data-scene]").first();
  await bar.waitFor();
  await page.waitForTimeout(800);
  await bar.locator("button").last().tap();
  await bar.getByRole("button", { name: "Simülasyonu düzenle" }).tap();
  const size = (await scene()).find((el) => el.type === "frame");
  for (const kind of ["Cetvel", "Açıölçer"]) {
    await bar.getByRole("button", { name: "Kontrol ekle" }).tap();
    await bar.getByRole("button", { name: kind, exact: true }).tap();
    await page.waitForTimeout(500);
  }
  await shot("tools-added");
  await bar.getByRole("button", { name: "Düzenlemeyi kaydet" }).tap();
  await page.waitForTimeout(600);

  const all = (await scene()).filter((el) => !el.isDeleted);
  const ruler = all.find((el) => el.customData?.control?.kind === "ruler");
  const ball = all.find(
    (el) => el.type === "ellipse" && !ruler.groupIds.includes(el.groupIds[0]),
  );
  check(
    "a ruler and a protractor are in the scene",
    !!ruler && all.some((el) => el.customData?.control?.kind === "protractor"),
  );
  const frame = all.find((el) => el.type === "frame");
  check(
    "they lie in it, and it is as large as before",
    frame.width === size.width &&
      frame.height === size.height &&
      ruler.x > frame.x &&
      ruler.x + ruler.width < frame.x + frame.width,
    [size.width, frame.width, ruler.x],
  );
  const before = JSON.stringify(await scene());
  const at = await page.evaluate(() => {
    const { scrollX, scrollY, zoom } = JSON.parse(
      localStorage.getItem("excalidraw-state"),
    );
    return { scrollX, scrollY, zoom: zoom.value };
  });
  const on = (x, y) => [(x + at.scrollX) * at.zoom, (y + at.scrollY) * at.zoom];
  const middle = on(ball.x + ball.width / 2, ball.y + ball.height / 2);
  const end = on(ruler.x + 14, ruler.y + ruler.height - 14);

  /** how much of the color of the tools is there: a handle is filled */
  const blueAt = ([x, y]) =>
    page.evaluate(
      ([x, y]) => {
        const { data } = document
          .querySelector(".mms-scene-stage")
          .getContext("2d")
          .getImageData(
            ...[x - 3, y - 3, 6, 6].map((v) =>
              Math.round(v * devicePixelRatio),
            ),
          );
        let blue = 0;
        for (let i = 0; i < data.length; i += 4) {
          blue += data[i + 2] > 180 && data[i] < 130 && data[i + 3] > 200;
        }
        return blue / (data.length / 4);
      },
      [x, y],
    );
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(300);
  await bar.getByRole("button", { name: "Duraklat" }).tap();
  await bar.getByRole("button", { name: "Başa dön" }).tap();
  await page.waitForTimeout(300);
  await page.mouse.move(...end);
  await page.mouse.down();
  await page.mouse.move(middle[0] + 4, middle[1] + 3, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  await shot("tools-on-ball");
  const stuck = await blueAt(middle);
  check("its end stays on the middle of the ball", stuck > 0.8, stuck);

  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(1800);
  await shot("tools-fallen");
  const left = await blueAt(middle);
  check("it goes along as the ball falls", left < 0.2, left);
  check("the document is as it was", JSON.stringify(await scene()) === before);

  // ---- axes and a table, in a sample ----
  await page.keyboard.press("v");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await page.locator(".App-toolbar__extra-tools-trigger").tap();
  await page.getByRole("menuitem", { name: "Simülasyon ekle" }).tap();
  await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).tap();
  await page
    .locator(".mms-sim-dialog__samples button")
    .filter({ hasText: "Atılan top" })
    .tap();
  await bar.waitFor();
  await page.waitForTimeout(1200);
  await shot("tools-throw");
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(900);
  await bar.getByRole("button", { name: "Duraklat" }).tap();
  await shot("tools-table");
  check(
    "the throw is measured",
    (await bar.getAttribute("data-status")) === "paused",
  );
});
