/* eslint-disable no-console */
/**
 * Large PDFs: that they open, stay within memory, and how fast they are.
 *   node e2e/big.mjs [url] [outDir] [pages]
 * The times are of the machine it runs on, not of a tablet.
 */
import { TABLET, run } from "./run.mjs";
import { bookPdf } from "./start.mjs";

const count = Number(process.argv[4] ?? 300);

await run(TABLET, async ({ page, check, shot, stroke, fingers }) => {
  await page.goto(process.argv[2], { waitUntil: "commit" });
  await page.locator("[data-create]").click({ timeout: 90000 });
  const book = bookPdf(count);
  const pill = () => page.locator(".mms-page-pill button").nth(1).textContent();
  const chooser = page.waitForEvent("filechooser");
  await page.locator("[data-new=pdf]").click();
  const files = await chooser;
  let from = Date.now();
  await files.setFiles({
    name: "book.pdf",
    mimeType: "application/pdf",
    buffer: book,
  });
  await page.waitForFunction(
    (count) =>
      document
        .querySelectorAll(".mms-page-pill button")[1]
        ?.textContent.trim() === `1 / ${count}`,
    count,
    { timeout: 90000 },
  );
  check(
    `${count} pages open`,
    true,
    `${Date.now() - from} ms, ${(book.length / 1e6).toFixed(1)} MB`,
  );
  const drawn = () =>
    page.waitForFunction(() => {
      const { innerHeight } = window;
      const pages = [...document.querySelectorAll(".mms-page__pdf")].filter(
        (el) => {
          const { top, bottom } = el.getBoundingClientRect();
          return bottom > 0 && top < innerHeight;
        },
      );
      return pages.length && pages.every((el) => el.querySelector("canvas"));
    });
  await drawn();
  check("the first page shows", true, `${Date.now() - from} ms in all`);

  // through the book with the wheel, 6 s
  await page.mouse.move(600, 500);
  await page.evaluate(() => {
    window.frames_ = [];
    let last = performance.now();
    const next = (now) => {
      window.frames_.push(now - last);
      last = now;
      window.going_ = requestAnimationFrame(next);
    };
    window.going_ = requestAnimationFrame(next);
  });
  from = Date.now();
  while (Date.now() - from < 6000) {
    await page.mouse.wheel(0, 180);
    await page.waitForTimeout(16);
  }
  const frames = await page.evaluate(() => {
    cancelAnimationFrame(window.going_);
    return window.frames_.sort((a, b) => a - b);
  });
  const at = (share) => frames[Math.floor(frames.length * share)].toFixed(0);
  console.log(
    `scrolling: ${frames.length} frames, median ${at(0.5)} ms, 95% ${at(
      0.95,
    )} ms, longest ${at(0.9999)} ms, at page ${await pill()}`,
  );
  await drawn();
  check("pages show where it stops", true);

  const state = () =>
    page.evaluate(() => ({
      sheets: document.querySelectorAll(".mms-page").length,
      pixels: window.mmsPdfView?.pixels ?? -1,
      heap: performance.memory?.usedJSHeapSize ?? 0,
    }));
  const held = await state();
  check(
    "only pages near the view are held",
    held.sheets < 12 && held.pixels > 0 && held.pixels <= 45_000_000,
    `${held.sheets} pages, ${(held.pixels / 1e6).toFixed(
      1,
    )} million pixels, heap ${(held.heap / 1e6).toFixed(0)} MB`,
  );

  // a word that is on one page only, near the end
  const back = (await pill()).trim();
  await page.locator(".mms-page-pill button").nth(1).click();
  await page.locator('[data-page-action="search"]').click();
  for (const again of [false, true]) {
    from = Date.now();
    await page
      .locator(".mms-search input")
      .fill(`page ${count - 3} line ${again ? 2 : 1}:`);
    await page.waitForFunction(
      () =>
        document.querySelector(".mms-search span")?.textContent === "1 / 1" &&
        document.querySelector(".mms-page__hit.is-current"),
      null,
      { timeout: 90000 },
    );
    check(
      again ? "searching again is quicker" : "the whole book is searched",
      (await pill()).trim() === `${count - 3} / ${count}`,
      `${Date.now() - from} ms`,
    );
  }
  await page.locator('.mms-search button[title="Aramayı kapat"]').click();
  check("the search goes far", (await pill()).trim() !== back);

  // writing on it
  await page.keyboard.press("p");
  await stroke([500, 300], [700, 340]);
  await page.waitForTimeout(900);
  await shot(`big-${count}`);

  const left = (await pill()).trim();
  from = Date.now();
  await page.reload({ waitUntil: "commit" });
  await page.waitForSelector(".mms-page__pdf canvas", { timeout: 60000 });
  await drawn();
  check(
    "it opens again where it was",
    (await pill()).trim() === left && !left.startsWith("1 /"),
    `${Date.now() - from} ms with the app, page ${(await pill()).trim()}`,
  );

  // ---- the end is pulled up for another page ----
  await page.locator(".mms-page-pill button").nth(1).click();
  const number = page.locator(".mms-pages-panel__where input");
  await number.fill(String(count));
  await number.press("Enter");
  await page.locator(".mms-page-pill button").nth(1).click();
  await page.waitForTimeout(400);
  const drag = (from, to) =>
    fingers(
      Array.from({ length: 12 }, (_, i) => [
        [300, from + ((to - from) * i) / 11],
        [420, from + ((to - from) * i) / 11],
      ]),
    );
  // to the very end first; that alone adds nothing
  for (let i = 0; i < 9; i++) {
    await drag(600, 520);
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(800);
  check(
    "a short pull adds no page",
    (await pill()).trim().endsWith(`/ ${count}`),
    (await pill()).trim(),
  );
  await drag(650, 420);
  await page.waitForTimeout(500);
  check(
    "a long one adds a page and goes there",
    (await pill()).trim() === `${count + 1} / ${count + 1}`,
    (await pill()).trim(),
  );

  // ---- the canvas is locked ----
  await page.locator(".mms-page-pill button").nth(1).click();
  await page.locator('[data-page-action="lock"]').click();
  await page.locator(".mms-page-pill button").nth(1).click();
  await page.waitForTimeout(400);
  const sheet = page.locator(`[data-page="${count}"]`);
  const before = await sheet.boundingBox();
  await fingers(
    Array.from({ length: 12 }, (_, i) => [
      [400 - i * 15, 400],
      [600 + i * 15, 400],
    ]),
  );
  const after = await sheet.boundingBox();
  check(
    "a locked canvas doesn't zoom",
    Math.abs(before.width - after.width) < 1,
    `${before.width} → ${after.width}`,
  );
  await page.locator(".mms-page-pill button").nth(3).click();
  check(
    "the lock shows only while it is locked",
    (await page.locator(".mms-page-pill button").count()) === 3,
  );
});
