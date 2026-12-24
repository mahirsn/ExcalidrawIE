/**
 * Every width a window can have, with and without the panel of the pages. The
 * bars give way to one another by what they measure; if that goes round in
 * circles at some width, the whole editor ends there.
 */
import { run } from "./run.mjs";
import { samplePdf } from "./start.mjs";

await run(
  { viewport: { width: 1500, height: 700 }, locale: "tr-TR" },
  async ({ page, check, open }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await open();
    await page.locator(".mms-home-button").click();
    await page.locator("[data-create]").click();
    const chooser = page.waitForEvent("filechooser");
    await page.locator("[data-new=pdf]").click();
    await (
      await chooser
    ).setFiles({
      name: "Ders.pdf",
      mimeType: "application/pdf",
      buffer: samplePdf(),
    });
    await page.locator(".mms-page__pdf canvas").first().waitFor();
    for (const open of [false, true]) {
      await page.setViewportSize({ width: 1500, height: 700 });
      if (open) {
        await page.locator(".mms-page-pill button").nth(1).click();
        await page.locator(".mms-pages-panel").waitFor();
      }
      let failed = null;
      for (let width = 1500; width >= 760 && !failed; width -= 5) {
        await page.setViewportSize({ width, height: 700 });
        await page.waitForTimeout(80);
        if (errors.length || !(await page.locator(".mms-page-pill").count())) {
          failed = `${width}: ${errors[0]}`;
        }
      }
      check(
        `the editor stands at every width, panel ${open ? "open" : "closed"}`,
        !failed,
        failed,
      );
      if (failed) {
        break;
      }
    }
  },
);
