/* eslint-disable no-console */
/**
 * Large PDFs: that they open, stay within memory, and how fast they are.
 *   node e2e/big.mjs [url] [outDir] [pages]
 * The times are of the machine it runs on, not of a tablet.
 */
import { TABLET, run } from "./run.mjs";
import { bookPdf } from "./start.mjs";

const count = Number(process.argv[4] ?? 300);

await run(TABLET, async ({ page, check, shot, stroke }) => {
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
});
