/** What somebody who knew nothing of the app stumbled over. */
import { TABLET, run } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  const there = async () => (await scene()).filter((el) => !el.isDeleted);
  const insert = async (choice, name) => {
    await page.locator(".App-toolbar__extra-tools-trigger").click();
    await page.getByRole("menuitem", { name: "Simülasyon ekle" }).click();
    await page
      .locator(".mms-sim-dialog .RadioGroup__choice")
      .nth(choice)
      .click();
    await page
      .locator(".mms-sim-dialog__samples button")
      .filter({ hasText: name })
      .first()
      .click();
    await page.waitForTimeout(1500);
  };
  const seen = () =>
    page.evaluate(() => {
      const canvas = document.querySelector(".mms-scene-stage");
      const { data } = canvas
        .getContext("2d")
        .getImageData(0, 0, canvas.width, canvas.height);
      return data.some((value, i) => i % 4 === 3 && value);
    });

  // ---- the button that plays stays where it is ----
  await insert(0, "Yüzen ve batan");
  const first = page.locator("[data-scene]").first();
  const placeOf = async (name) => {
    const { x } = await first.getByRole("button", { name }).boundingBox();
    return Math.round(x);
  };
  const play = await placeOf("Oynat");
  await first.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(600);
  check("pause is where play was", (await placeOf("Duraklat")) === play, play);
  await shot("visitor-bar");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await page.waitForTimeout(500);

  // ---- an edit that is cancelled ----
  await insert(0, "DNA eşlenmesi");
  const bar = page.locator("[data-scene]").first();
  const named = (name) => bar.getByRole("button", { name, exact: true });
  check("a scene stands at its start", await seen());
  await named("Simülasyon ayarları").tap();
  await named("Simülasyonu düzenle").tap();
  await page.waitForTimeout(500);
  await named("Vazgeç").tap();
  await page.waitForTimeout(1500);
  check("and again when its edit is cancelled", await seen());
  await shot("visitor-cancelled");

  // ---- a page of HTML beside what is there ----
  const before = await there();
  await insert(0, "Basit sarkaç");
  const added = (await there()).find(({ type }) => type === "embeddable");
  check(
    "HTML lies on nothing else",
    added &&
      before.every(
        (el) =>
          el.x + el.width <= added.x ||
          el.x >= added.x + added.width ||
          el.y + el.height <= added.y ||
          el.y >= added.y + added.height,
      ),
    added && JSON.stringify([added.x, added.y]),
  );
  await shot("visitor-beside");

  // ---- what a shape is made of, on a phone ----
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await page.setViewportSize({ width: 390, height: 800 });
  await page.waitForTimeout(800);
  await page.keyboard.press("r");
  await page.mouse.move(120, 200);
  await page.mouse.down();
  await page.mouse.move(260, 280, { steps: 5 });
  await page.mouse.up();
  for (const title of ["Madde", "Fizik"]) {
    await page.locator(`.mms-setup button[title="${title}"]`).first().tap();
    await page.waitForTimeout(500);
    const box = await page.locator(".mms-behaviors").first().boundingBox();
    check(
      `all of "${title}" is seen on a phone`,
      box && box.x >= 0 && box.x + box.width <= 390,
      JSON.stringify(box),
    );
    await shot(`visitor-phone-${title}`);
  }
});
