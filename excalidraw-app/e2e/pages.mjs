/** The page view: layout, limits, opening a PDF, writing on it, saving. */
import { readFile } from "node:fs/promises";

import { PHONE, TABLET, run } from "./run.mjs";

const phone = process.argv[4] !== "tablet";

/** A PDF with an A4 page and a landscape one, with text in a font it lacks. */
const samplePdf = () => {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 2 /Kids [3 0 R 5 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F 7 0 R >> >> >>",
    "BT /F 48 Tf 60 700 Td (First page) Tj ET 1 0 0 rg 60 300 200 200 re f",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Contents 6 0 R /Resources << /Font << /F 7 0 R >> >> >>",
    "BT /F 48 Tf 60 400 Td (Second page) Tj ET",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let text = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const at = text.length;
    const stream = body.startsWith("BT");
    text += `${i + 1} 0 obj\n${
      stream ? `<< /Length ${body.length} >>\nstream\n${body}\nendstream` : body
    }\nendobj\n`;
    return at;
  });
  const xref = text.length;
  text += `xref\n0 8\n0000000000 65535 f \n${offsets
    .map((at) => `${String(at).padStart(10, "0")} 00000 n \n`)
    .join("")}trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(text, "latin1");
};

await run(
  phone ? PHONE : TABLET,
  async ({ page, check, open, shot, scene, stroke }) => {
    const prefix = phone ? "pages-phone" : "pages-tablet";
    await open();
    const openDialog = async () => {
      await page.locator(".main-menu-trigger").tap();
      await page.getByText("Sayfalar ve PDF").tap();
      await page.locator(".mms-pages-dialog").waitFor();
    };
    const choose = (label) =>
      page
        .locator(".mms-pages-dialog .RadioGroup__choice", { hasText: label })
        .tap();
    const close = () => page.keyboard.press("Escape");
    const sheets = () => page.locator(".mms-page").count();
    const count = async () =>
      (await page.locator(".mms-page-pill button").nth(1).textContent()).trim();
    const sheet = (i) => page.locator(".mms-page").nth(i).boundingBox();

    await openDialog();
    await choose("Sayfalar");
    await choose("Çizgili");
    await shot(`${prefix}-dialog`);
    await close();
    await page.waitForTimeout(400);
    const first = await sheet(0);
    const { width } = page.viewportSize();
    check("one empty page to begin with", (await sheets()) === 1);
    check(
      "it fits the screen, in the middle",
      first.x >= 0 &&
        first.x + first.width <= width + 1 &&
        Math.abs(first.x * 2 + first.width - width) < 3,
      JSON.stringify(first),
    );

    await page.keyboard.press("p");
    await page.waitForTimeout(300);
    const middle = width / 2;
    await stroke([middle - 80, 300], [middle + 80, 340]);
    await page.waitForTimeout(500);
    check("writing on it adds the next page", (await sheets()) === 2);
    check("the page number shows", (await count()) === "1 / 2", await count());
    const pens = await page.locator(".mms-pens").boundingBox();
    check(
      "the pens are in the middle, clear of the toolbar",
      Math.abs(pens.x * 2 + pens.width - width) < 40 &&
        (phone ? pens.y + pens.height < 640 : pens.y > 60),
      JSON.stringify(pens),
    );
    await shot(`${prefix}-ink`);

    await page.mouse.move(middle, 300);
    await page.mouse.wheel(0, -4000);
    await page.waitForTimeout(700);
    const top = await sheet(0);
    check("no scrolling above the pages", top.y < 200, `${top.y}`);
    await page.mouse.wheel(4000, 0);
    await page.waitForTimeout(700);
    const side = await sheet(0);
    check("nor away to the side", Math.abs(side.x - first.x) < 60, `${side.x}`);
    await page.locator(".mms-page-pill button").nth(2).tap();
    await page.waitForTimeout(400);
    check(
      "Next goes to the next page",
      (await count()) === "2 / 2",
      await count(),
    );

    await openDialog();
    await page.locator('.mms-pages-dialog input[type="file"]').setInputFiles({
      name: "sample.pdf",
      mimeType: "application/pdf",
      buffer: samplePdf(),
    });
    await page.locator(".mms-pages-dialog").waitFor({ state: "detached" });
    await page.waitForTimeout(1000);
    let elements = await scene();
    const pdf = elements.filter((el) => el.customData?.mmsPage);
    check(
      "the PDF's pages are locked, behind everything, in their own shape",
      pdf.length === 2 &&
        pdf.every((el) => el.locked && el.width === 794) &&
        elements.indexOf(pdf[1]) === 1 &&
        pdf[0].height === 1124 &&
        pdf[1].height === 561,
      JSON.stringify(pdf.map((el) => [el.y, el.height])),
    );
    check(
      "they come after the page in use",
      (await count()) === "2 / 4",
      await count(),
    );
    await shot(`${prefix}-pdf`);

    await page.keyboard.press("p");
    await page.waitForTimeout(300);
    await stroke([middle - 60, 250], [middle + 60, 250]);
    await stroke([middle - 60, 290], [middle + 60, 290]);
    await page.keyboard.press("e");
    await page.waitForTimeout(300);
    await stroke([middle, 270], [middle, 310]);
    elements = await scene();
    check(
      "the eraser leaves the PDF",
      elements.filter((el) => el.type === "freedraw").length === 2 &&
        elements.filter((el) => el.type === "image").length === 2,
    );
    await page.keyboard.press("v");
    await page.waitForTimeout(300);
    await page.touchscreen.tap(middle, 400);
    await page.waitForTimeout(500);
    check(
      "tapping a PDF page doesn't offer to unlock it",
      (await page.locator(".UnlockPopup").count()) === 0,
    );

    const saved = page.waitForEvent("download");
    await openDialog();
    await page.getByText("PDF olarak kaydet").tap();
    const file = await saved;
    const bytes = await readFile(await file.path());
    const text = bytes.toString("latin1");
    check(
      "saves a PDF with the pages in use",
      file.suggestedFilename().endsWith(".pdf") &&
        text.startsWith("%PDF-1.4") &&
        text.includes("/Count 3"),
      `${file.suggestedFilename()}, ${bytes.length} bytes`,
    );

    // the saved file opens again, in its turn
    await page.waitForTimeout(500);
    await openDialog();
    await page.locator('.mms-pages-dialog input[type="file"]').setInputFiles({
      name: "again.pdf",
      mimeType: "application/pdf",
      buffer: bytes,
    });
    await page.locator(".mms-pages-dialog").waitFor({ state: "detached" });
    await page.waitForTimeout(1500);
    check(
      "and it opens again",
      (await scene()).filter((el) => el.type === "image").length === 5,
    );
    await shot(`${prefix}-again`);

    await open();
    await page.waitForTimeout(700);
    check(
      "the view is remembered",
      (await sheets()) === 7,
      `${await sheets()}`,
    );

    await openDialog();
    await page.getByText("PDF sayfalarını kaldır").tap();
    check(
      "the PDF can be removed, ink stays",
      (await scene()).map((el) => el.type).join() === "freedraw,freedraw",
    );
    await openDialog();
    await choose("Sonsuz tuval");
    await close();
    await page.waitForTimeout(300);
    check("the infinite canvas comes back", (await sheets()) === 0);
  },
);
