/**
 * What a pen writes on a PDF covers it, whatever is there; only the
 * highlighter lets it through. Told by single pixels: on the screen, in both
 * themes, in a saved PDF and in a saved picture.
 */
import { readFile } from "node:fs/promises";

import { TABLET, run } from "./run.mjs";
import { newCanvas, samplePdf } from "./start.mjs";

/** a white, a black, a red and a blue part beside each other */
const PARTS = { white: 0.12, black: 0.37, red: 0.62, blue: 0.87 };
const PDF = samplePdf(
  "",
  "BT /F 12 Tf 60 800 Td (x) Tj ET 0 0 0 rg 149 0 149 842 re f 1 0 0 rg 298 0 149 842 re f 0 0 1 rg 447 0 148 842 re f",
);
const PURPLE = [156, 54, 181];
/** what 45 % of the yellow leaves of white */
const YELLOW = [255, 236, 167];
const COLORS = {
  white: [255, 255, 255],
  black: [0, 0, 0],
  red: [255, 0, 0],
  blue: [0, 0, 255],
};
const mixed = (a, b) => a.map((part, i) => Math.round((part * b[i]) / 255));

const pen = (color, opacity) => ({
  color,
  width: "bold",
  opacity,
  variability: "constant",
  scale: 2,
});

const openPdf = async (page, buffer) => {
  await page.locator(".main-menu-trigger").tap();
  await page.getByText("Sayfalar ve PDF").tap();
  await page.locator(".mms-pages-dialog input[data-open-pdf]").setInputFiles({
    name: "colors.pdf",
    mimeType: "application/pdf",
    buffer,
  });
  await page.locator(".mms-pages-dialog").waitFor({ state: "detached" });
  await page.waitForTimeout(2000);
};

/** The colours of a PNG at places given as shares of a part of it. */
const readPixels = (page, png, places, box) =>
  page.evaluate(
    async ([data, places, box]) => {
      const bitmap = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${data}`)).blob(),
      );
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(bitmap, 0, 0);
      const { x, y, width, height } = box ?? {
        ...{ x: 0, y: 0, width: bitmap.width, height: bitmap.height },
      };
      return places.map(([px, py]) => [
        ...ctx
          .getImageData(
            Math.round(x + px * width),
            Math.round(y + py * height),
            1,
            1,
          )
          .data.slice(0, 3),
      ]);
    },
    [png.toString("base64"), places, box],
  );

const near = (a, b, most = 8) =>
  a.every((part, i) => Math.abs(part - b[i]) <= most);

await run(TABLET, async ({ page, check, open, shot, stroke }) => {
  await page.addInitScript(
    (pens) => {
      if (!localStorage.getItem("mms-pens")) {
        localStorage.setItem("mms-pens", JSON.stringify(pens));
      }
    },
    {
      fit: false,
      pens: {
        ballpoint: pen("#9c36b5", 100),
        highlighter: pen("#ffd43b", 45),
      },
    },
  );
  await open();
  await openPdf(page, PDF);
  const sheetOf = (page) => page.locator('[data-page="0"]').boundingBox();
  const sheet = await sheetOf(page);
  const wide = sheet.width;
  /** as shares of the page's width, both of them */
  const at = (x, y) => [sheet.x + wide * x, sheet.y + wide * y];
  const [INK, MARK, OVER] = [0.2, 0.3, 0.35];
  const pens = (name) => page.locator(`.mms-pens button[title="${name}"]`);

  await page.keyboard.press("p");
  await pens("Tükenmez kalem").tap();
  await stroke(at(0.03, INK), at(0.97, INK));
  await pens("Fosforlu kalem").tap();
  await stroke(at(0.03, MARK), at(0.97, MARK));
  // the highlighter over ink, and ink over what the highlighter marked
  await stroke(at(0.2, INK - 0.06), at(0.2, INK + 0.06));
  await pens("Tükenmez kalem").tap();
  await stroke(at(0.2, MARK - 0.06), at(0.2, MARK + 0.06));

  const see = async (page) => {
    await page.keyboard.press("Escape");
    await page.mouse.move(5, 400);
    await page.waitForTimeout(700);
    return page.screenshot();
  };
  const names = Object.keys(PARTS);
  const row = (y, scale = 1) => names.map((name) => [PARTS[name], y * scale]);
  /** checks a picture whose first page is in `box`, twice as high as told */
  const compare = async (where, png, box) => {
    const width = box ? box.width : null;
    const size = box && { ...box, height: width };
    const pixels = (places) => readPixels(page, png, places, size);
    const ink = await pixels(row(INK));
    check(
      `${where}: a pen covers white, black, red and blue alike`,
      ink.every((color) => near(color, PURPLE)),
      JSON.stringify(ink),
    );
    const marks = await pixels(row(MARK));
    check(
      `${where}: the highlighter lets each of them through`,
      marks.every((color, i) => near(color, mixed(COLORS[names[i]], YELLOW))),
      JSON.stringify(marks),
    );
    const [under, over, bare] = await pixels([
      [0.2, INK],
      [0.2, MARK],
      [0.2, 0.5],
    ]);
    check(
      `${where}: it marks ink too, and ink on top of it covers it`,
      near(under, mixed(PURPLE, YELLOW)) && near(over, PURPLE),
      JSON.stringify([under, over]),
    );
    check(
      `${where}: the page beside them is as it was`,
      near(bare, COLORS.white),
      JSON.stringify(bare),
    );
  };
  await compare("on the screen", await see(page), sheet);
  await shot("ink-on-colors");

  // ---- rubbing out ----
  await page.keyboard.press("p");
  await stroke(at(0.03, OVER + 0.05), at(0.97, OVER + 0.05));
  await page.keyboard.press("Control+z");
  const empty = await readPixels(page, await see(page), row(OVER + 0.05), {
    ...sheet,
    height: wide,
  });
  check(
    "ink that is taken back leaves the page as it was",
    empty.every((color, i) => near(color, COLORS[names[i]])),
    JSON.stringify(empty),
  );

  // ---- saved ----
  const saved = page.waitForEvent("download");
  await page.locator(".main-menu-trigger").tap();
  await page.getByText("Sayfalar ve PDF").tap();
  await page.getByText("PDF olarak kaydet").tap();
  const bytes = await readFile(await (await saved).path());
  if (await page.locator(".mms-pages-dialog").count()) {
    await page.keyboard.press("Escape");
  }
  const context = await page
    .context()
    .browser()
    .newContext({ locale: "tr-TR", ...TABLET });
  const other = await context.newPage();
  other.setDefaultTimeout(15000);
  await other.goto(page.url(), { waitUntil: "commit" });
  await newCanvas(other);
  await other.waitForTimeout(800);
  await openPdf(other, bytes);
  await compare("in a saved PDF", await see(other), await sheetOf(other));
  await context.close();

  const panel = page.locator(".mms-pages-panel");
  if (!(await panel.isVisible())) {
    await page.locator(".mms-page-pill button").nth(1).click();
  }
  await panel.locator('[data-page-action="select"]').click();
  await panel.locator('[data-thumbnail="1"]').click();
  await panel.locator('[data-page-action="save"]').click();
  const pictured = page.waitForEvent("download");
  await panel.locator("[data-as=picture]").click();
  const picture = await readFile(await (await pictured).path());
  const pictureWidth = picture.readUInt32BE(16);
  await compare("in a saved picture", picture, {
    ...{ x: 0, y: 0, width: pictureWidth, height: pictureWidth },
  });
  await page.locator(".mms-page-pill button").nth(1).click();
  await page.waitForTimeout(1200);
  const again = await sheetOf(page);

  // ---- the dark theme: all is turned around, and covered as well ----
  await page.keyboard.press("Alt+Shift+D");
  await page.waitForTimeout(800);
  const dark = await see(page);
  await shot("ink-on-colors-dark");
  const size = { ...again, height: again.width };
  const ink = await readPixels(page, dark, row(INK), size);
  check(
    "in the dark a pen covers all alike, too",
    ink.every((color) => near(color, ink[0])) &&
      !near(ink[0], [0, 0, 0], 40) &&
      !near(ink[0], [255, 255, 255], 40),
    JSON.stringify(ink),
  );
  const [onWhite, onBlack] = await readPixels(page, dark, row(MARK), size);
  check(
    "and the highlighter leaves black letters, which are light there",
    Math.min(...onBlack) > 200 && Math.max(...onWhite) < 150,
    JSON.stringify([onWhite, onBlack]),
  );
});
