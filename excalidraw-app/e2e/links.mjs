/** Links in a PDF: to another page and back, to the web, and to nowhere. */
import { PHONE, TABLET, run } from "./run.mjs";
import { drawnPdf, linkedPdf } from "./start.mjs";

const phone = process.argv[4] === "phone";
const suffix = phone ? "-phone" : "";

await run(
  phone ? PHONE : TABLET,
  async ({ page, check, open, shot, scene, stroke }) => {
    await open();
    await page.locator(".main-menu-trigger").tap();
    await page.getByText("Sayfalar ve PDF").tap();
    await page.locator(".mms-pages-dialog input[data-open-pdf]").setInputFiles({
      name: "links.pdf",
      mimeType: "application/pdf",
      buffer: linkedPdf(),
    });
    await page.locator(".mms-pages-dialog").waitFor({ state: "detached" });
    await drawnPdf(page, 1);
    await page.waitForTimeout(700);
    await page.keyboard.press("h");
    const box = (i) => page.locator(`[data-page="${i}"]`).boundingBox();
    /** y in points from the bottom of the first page */
    const tap = async (y) => {
      const sheet = await box(0);
      await page.touchscreen.tap(
        sheet.x + (sheet.width * 180) / 595,
        sheet.y + (sheet.height * (842 - y)) / 842,
      );
      await page.waitForTimeout(700);
    };
    const web = page.locator("a.mms-link");
    const back = page.locator(".mms-link--back");

    await tap(560 - 25);
    check(
      "a script is no link",
      (await page.locator(".mms-link").count()) === 0 &&
        (await page.evaluate(() => window.hacked)) === undefined,
    );
    await tap(625);
    check(
      "a link to the web says where it leads, and waits",
      (await web.getAttribute("href")) === "https://example.com/kitap" &&
        (await web.getAttribute("rel")).includes("noopener") &&
        (await web.textContent()).includes("example.com/kitap"),
      await web.textContent(),
    );
    const { x, width } = await web.boundingBox();
    check(
      "it is on the screen",
      x >= 0 && x + width <= page.viewportSize().width,
      `${x} ${width}`,
    );
    await shot(`links-web${suffix}`);
    await tap(200);
    check("a tap elsewhere closes it", (await web.count()) === 0);

    const before = await box(0);
    await tap(715);
    await back.waitFor();
    await page.waitForTimeout(600);
    const second = await box(1);
    // the text on it is 440 points high of 595
    const goal = second.y + (second.height * (595 - 440)) / 595;
    check(
      "a link to a page brings the place into view",
      goal > 50 && goal < page.viewportSize().height * 0.8,
      `${goal}`,
    );
    await shot(`links-page${suffix}`);
    await back.tap();
    await page.waitForTimeout(600);
    const after = await box(0);
    check(
      "and back",
      Math.abs(after.y - before.y) < 2 && (await back.count()) === 0,
      `${before.y} ${after.y}`,
    );

    // with a pen in hand, the finger still follows links
    await page.keyboard.press("p");
    const sheet = await box(0);
    await stroke(
      [sheet.x + sheet.width * 0.6, sheet.y + sheet.height * 0.4],
      [sheet.x + sheet.width * 0.8, sheet.y + sheet.height * 0.45],
    );
    const ink = async () =>
      (await scene()).filter(({ type }) => type === "freedraw").length;
    const drawn = await ink();
    await tap(625);
    check(
      "a finger follows links while the pen writes",
      drawn === 1 && (await web.count()) === 1 && (await ink()) === 1,
      `${drawn} ${await web.count()} ${await ink()}`,
    );

    // an address that was typed
    await tap(200);
    await page.keyboard.press("t");
    const [left, top] = [
      sheet.x + sheet.width * 0.3,
      sheet.y + sheet.height * 0.3,
    ];
    await page.mouse.click(left, top);
    await page.keyboard.type("Bak example.com/ders");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    await page.keyboard.press("Escape");
    await page.keyboard.press("h");
    const [text] = (await scene()).filter(({ type }) => type === "text");
    const lines = (await scene()).filter(({ type }) => type === "line");
    const paper = lines.sort((a, b) => a.y - b.y)[0];
    const now = await box(0);
    const zoom = now.width / paper.width;
    const at = async (part) => {
      await page.touchscreen.tap(
        now.x + (text.x + text.width * part - paper.x) * zoom,
        now.y + (text.y + text.height / 2 - paper.y) * zoom,
      );
      await page.waitForTimeout(400);
    };
    await at(0.05);
    check("a word is no link", (await web.count()) === 0);
    await at(0.7);
    check(
      "an address in typed text is",
      (await web.count()) === 1 &&
        (await web.getAttribute("href")) === "https://example.com/ders",
      `${await web.count()}`,
    );
    await shot(`links-text${suffix}`);
  },
);
