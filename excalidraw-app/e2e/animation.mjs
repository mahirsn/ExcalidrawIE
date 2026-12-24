/** Animations as a person plays them: the bar, its parts, and what is seen. */
import { TABLET, run } from "./run.mjs";

const NAMES = ["DNA eşlenmesi", "Transkripsiyon", "Translasyon"];

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  for (const [number, name] of NAMES.entries()) {
    await page.locator(".App-toolbar__extra-tools-trigger").click();
    await page.getByRole("menuitem", { name: "Simülasyon ekle" }).click();
    await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(2).click();
    await page
      .locator(".mms-sim-dialog__samples button")
      .filter({ hasText: name })
      .click();
    const bar = page.locator("[data-scene]").first();
    await bar.waitFor();
    await page.waitForTimeout(1200);
    const drawn = JSON.stringify(await scene());
    const range = bar.locator('input[type="range"]');
    const now = async () => Number(await range.inputValue());
    const length = Number(await range.getAttribute("max"));
    const shotOf = (what) => shot(`animation-${number + 1}-${what}`);
    check(`${name}: its bar knows how long it is`, length >= 15, length);
    if (!number) {
      const box = await bar.boundingBox();
      check(
        "the bar fits the screen, and what is on it a finger",
        box.x >= 0 &&
          box.x + box.width <= 1200 &&
          (await bar.locator("button").evaluateAll((buttons) =>
            buttons.every((button) => {
              const { width, height } = button.getBoundingClientRect();
              return width >= 32 && height >= 32;
            }),
          )),
        JSON.stringify(box),
      );
      await bar.locator('button[title="Oynat"]').tap();
      await page.waitForTimeout(1500);
      const played = await now();
      check("it plays, and the slider goes along", played > 0.7, played);
      await bar.locator('button[title="Duraklat"]').tap();
      const paused = await now();
      await page.waitForTimeout(400);
      check("paused, it stays", (await now()) === paused);
      await bar.locator('button[title="Sonraki bölüm"]').tap();
      await page.waitForTimeout(400);
      check(
        "the next part begins and plays",
        (await now()) >= 5 && (await now()) < 7,
        await now(),
      );
      check(
        "and the bar says which it is",
        (await bar.locator("label span").textContent()) ===
          "Birinci Okazaki parçası",
      );
      await bar.locator('button[title="Önceki bölüm"]').tap();
      await page.waitForTimeout(200);
      check("back to the one before", (await now()) < 5.2, await now());
    }
    for (const share of [0.3, 0.6]) {
      await range.fill(String(Math.round(length * share * 100) / 100));
      await page.waitForTimeout(300);
      await shotOf(`at-${share * 100}`);
    }
    await range.fill(String(Math.round(length * 100 - 50) / 100));
    await bar.locator('button[title="Oynat"]').tap();
    await bar.locator('button[title="Oynat"]').waitFor();
    check(`${name}: at its end it stops`, (await now()) >= length - 0.05);
    await page.waitForTimeout(300);
    await shotOf("end");
    await bar.locator('button[title="Başa dön"]').tap();
    await page.waitForTimeout(300);
    check(
      `${name}: nothing of it is in the document`,
      JSON.stringify(await scene()) === drawn,
    );
    await page.keyboard.press("v");
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Delete");
    await page.waitForTimeout(300);
  }
});
