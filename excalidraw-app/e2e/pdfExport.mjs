/** A saved PDF looks as the pages did: it is opened again and compared. */
import { readFile } from "node:fs/promises";

import { TABLET, run } from "./run.mjs";
import { linkedPdf, newCanvas } from "./start.mjs";

const openPdf = async (page, buffer) => {
  await page.locator(".main-menu-trigger").tap();
  await page.getByText("Sayfalar ve PDF").tap();
  await page.locator(".mms-pages-dialog input[data-open-pdf]").setInputFiles({
    name: "sample.pdf",
    mimeType: "application/pdf",
    buffer,
  });
  await page.locator(".mms-pages-dialog").waitFor({ state: "detached" });
  await page.waitForTimeout(2000);
};

/** The part of the first page in view, without what lies over it. */
const picture = async (page) => {
  await page.keyboard.press("Escape");
  await page.mouse.move(5, 400);
  await page.addStyleTag({
    content:
      ".layer-ui__wrapper, .layer-ui__wrapper * { visibility: hidden !important; }",
  });
  await page.waitForTimeout(700);
  const sheet = await page.locator('[data-page="0"]').boundingBox();
  const image = await page.screenshot({
    // a page may be shown larger than the other: the same part of both
    clip: { ...sheet, height: sheet.width * 0.55 },
  });
  return { sheet, image: image.toString("base64") };
};

await run(TABLET, async ({ page, check, open, shot, scene, stroke }) => {
  await open();
  await openPdf(page, linkedPdf());
  // a turned page is the hardest to write on
  await page.locator(".mms-page-pill button").nth(1).click();
  const panel = page.locator(".mms-pages-panel");
  await panel.locator('[data-page-action="turn"]').first().click();
  await page.waitForTimeout(800);
  await page.locator(".mms-page-pill button").nth(1).click();
  await page.waitForTimeout(1200);
  const sheet = await page.locator('[data-page="0"]').boundingBox();
  const at = (x, y) => [sheet.x + sheet.width * x, sheet.y + sheet.height * y];

  await page.keyboard.press("p");
  await stroke(at(0.15, 0.3), at(0.4, 0.45));
  await page.locator('.mms-pens button[title="Fosforlu kalem"]').tap();
  await stroke(at(0.5, 0.35), at(0.85, 0.35));
  await page.keyboard.press("r");
  await page.mouse.move(...at(0.55, 0.45));
  await page.mouse.down();
  await page.mouse.move(...at(0.8, 0.6), { steps: 5 });
  await page.mouse.up();
  await page.keyboard.press("Escape");
  const drawn = (await scene()).filter(({ type }) => type !== "line");
  check(
    "ink, a highlighter and a shape are on a turned page",
    drawn.map(({ type }) => type).join() === "freedraw,freedraw,rectangle",
    drawn.map(({ type }) => type).join(),
  );

  const saved = page.waitForEvent("download");
  await page.locator(".main-menu-trigger").tap();
  await page.getByText("Sayfalar ve PDF").tap();
  await page.getByText("PDF olarak kaydet").tap();
  const bytes = await readFile(await (await saved).path());
  const text = bytes.toString("latin1");
  check(
    "the text of the page is still text, only the shape is a picture",
    text.includes("(First page) Tj") &&
      text.split("/Subtype /Image").length - 1 === 2 &&
      // and its links lead where they did
      text.includes("https://example.com/kitap"),
    `${bytes.length} bytes, ${
      text.split("/Subtype /Image").length - 1
    } pictures with masks`,
  );
  if (await page.locator(".mms-pages-dialog").count()) {
    await page.keyboard.press("Escape");
  }
  await page.waitForTimeout(500);
  const before = await picture(page);

  const context = await page
    .context()
    .browser()
    .newContext({
      locale: "tr-TR",
      ...TABLET,
    });
  const other = await context.newPage();
  other.setDefaultTimeout(15000);
  await other.goto(page.url(), { waitUntil: "commit" });
  await newCanvas(other);
  await other.waitForTimeout(800);
  await openPdf(other, bytes);
  const after = await picture(other);
  await shot("pdf-before");
  if (process.argv[3]) {
    await other.screenshot({ path: `${process.argv[3]}/pdf-after.png` });
  }
  const result = await page.evaluate(
    async (images) => {
      const read = async (image) => {
        const bitmap = await createImageBitmap(
          await (await fetch(`data:image/png;base64,${image}`)).blob(),
        );
        // small enough for edges not to count
        const canvas = new OffscreenCanvas(300, 200);
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(bitmap, 0, 0, 300, 200);
        return ctx.getImageData(0, 0, 300, 200).data;
      };
      const [a, b] = await Promise.all(images.map(read));
      let different = 0;
      let marked = 0;
      for (let i = 0; i < a.length; i += 4) {
        const off = Math.max(
          ...[0, 1, 2].map((part) => Math.abs(a[i + part] - b[i + part])),
        );
        different += off > 70 ? 1 : 0;
        marked += Math.min(a[i], a[i + 1], a[i + 2]) < 185 ? 1 : 0;
      }
      return { different, marked };
    },
    [before.image, after.image],
  );
  check(
    "opened again, it looks the same",
    result.marked > 500 && result.different < result.marked * 0.05,
    JSON.stringify([result, before.sheet, after.sheet]),
  );
  await context.close();
});
