/**
 * A ball falls past the floor and out of its scene: the bar says so, and one
 * tap makes walls of the edges. How they hold is tested in session.test.ts.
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
  await draw("o", [380, 250], [440, 310]);
  await draw("r", [500, 560], [760, 570]);
  await page.keyboard.press("Control+a");
  await page.locator("[data-make-scene]").tap();
  const bar = page.locator("[data-scene]").first();
  await bar.waitFor();
  await page.waitForTimeout(800);
  await page.keyboard.press("Escape");
  const button = (name) => bar.getByRole("button", { name });
  const notice = button("Dışarı çıkan var");
  const walls = async () =>
    (await scene()).find(({ type }) => type === "frame").customData.scene.walls;
  if ((await bar.getAttribute("data-status")) !== "playing") {
    await button("Oynat").tap();
  }
  const isTold = await notice
    .waitFor({ timeout: 8000 })
    .then(() => true)
    .catch(() => false);
  await shot("walls-lost");
  check("it says that something has left", isTold);

  await notice.tap();
  await page.waitForTimeout(600);
  check(
    "one tap makes walls of the edges, and it is at the start",
    (await walls()) === true &&
      (await bar.getAttribute("data-status")) === "ready" &&
      (await notice.count()) === 0,
    await bar.getAttribute("data-status"),
  );
  await button("Oynat").tap();
  await page.waitForTimeout(3500);
  await shot("walls-kept");
  check("then nothing gets out", (await notice.count()) === 0);

  await button("Başa dön").tap();
  await button("Simülasyon ayarları").tap();
  const setting = bar.getByRole("switch", { name: "Sınır duvarları" });
  check(
    "it is among the settings, and can be undone there",
    (await setting.getAttribute("aria-checked")) === "true",
  );
  await shot("walls-settings");
  await setting.tap();
  await page.waitForTimeout(400);
  check("without them again", (await walls()) === false);

  // ---- seen from afar ----
  await page.keyboard.press("Escape");
  const shown = () => bar.locator(".mms-scene-bar > button:visible").count();
  const near = await shown();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Control+-");
  }
  await page.waitForTimeout(400);
  await shot("walls-afar");
  check(
    "a small scene has only one button",
    near > 1 && (await shown()) === 1,
    `${near}, ${await shown()}`,
  );
});
