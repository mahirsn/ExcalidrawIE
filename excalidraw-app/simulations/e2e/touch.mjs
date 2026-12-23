/* eslint-disable no-console */
/**
 * Simulations on a touch screen the size of a phone: the interaction
 * mode, ink on top, stopping and starting, and erasing ink only.
 *   node excalidraw-app/simulations/e2e/touch.mjs [url] [outDir]
 */
import { chromium } from "playwright";

import { newCanvas, readDocument } from "../../e2e/start.mjs";

const url = process.argv[2] ?? "http://127.0.0.1:3001/";
const out = process.argv[3];

const SIM = `<!doctype html><html><head><title>T</title></head>
<body style="margin:0;background:#cfe8ff">
<input id="s" type="range" min="0" max="100" value="0" style="position:absolute;left:5%;bottom:5%;width:90%;margin:0">
<script>window.n=0;(function f(){n++;requestAnimationFrame(f)})()</script></body></html>`;

const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 384, height: 682 },
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(url, { timeout: 60000 });
  await newCanvas(page);
  await page.waitForTimeout(1000);

  await page.locator(".main-menu-trigger").tap();
  await page
    .locator(".main-menu")
    .getByText(/^(More tools|Daha fazla araç)$/)
    .tap();
  await page.getByText(/Insert simulation|Simülasyon ekle/).tap();
  await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(1).tap();
  await page.locator(".mms-sim-dialog textarea").fill(SIM);
  await page.locator(".mms-sim-dialog .ExcButton").last().tap();
  const iframe = page.locator("iframe.mms-simulation");
  await iframe.waitFor();
  await page.waitForTimeout(800);
  const frame = await (await iframe.elementHandle()).contentFrame();
  const box = await iframe.boundingBox();
  const value = () => frame.evaluate(() => Number(window.s.value));
  const touch = await page.context().newCDPSession(page);
  const drag = async (from, to) => {
    const at = ([x, y]) => [
      { x: box.x + box.width * x, y: box.y + box.height * y },
    ];
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: at(from),
    });
    for (let i = 1; i <= 12; i++) {
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: at([
          from[0] + ((to[0] - from[0]) * i) / 12,
          from[1] + ((to[1] - from[1]) * i) / 12,
        ]),
      });
      await page.waitForTimeout(16);
    }
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await page.waitForTimeout(500);
  };
  const shot = async (name) => {
    if (out) {
      await page.screenshot({ path: `${out}/${name}.png` });
    }
  };
  const scene = async () =>
    (await readDocument(page))
      .map((el) => `${el.type}${el.locked ? ":locked" : ""}`)
      .sort()
      .join();
  // colour on screen at a point of the simulation
  const pixel = async (x, y) => {
    const png = await page.screenshot({
      clip: {
        x: Math.round(box.x + box.width * x) - 3,
        y: Math.round(box.y + box.height * y) - 3,
        width: 7,
        height: 7,
      },
    });
    return page.evaluate(async (b64) => {
      const bitmap = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${b64}`)).blob(),
      );
      const c = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = c.getContext("2d");
      ctx.drawImage(bitmap, 0, 0);
      const { data } = ctx.getImageData(0, 0, c.width, c.height);
      let dark = 765;
      for (let i = 0; i < data.length; i += 4) {
        dark = Math.min(dark, data[i] + data[i + 1] + data[i + 2]);
      }
      return dark;
    }, png.toString("base64"));
  };

  const mode = page.locator(".mms-tool__button");
  const play = page.locator(".mms-sim-play");
  const interacting = async () => {
    await page.waitForTimeout(300);
    return (await mode.getAttribute("aria-pressed")) === "true";
  };
  const framesIn = async (ms) => {
    const start = await frame.evaluate(() => window.n);
    await page.waitForTimeout(ms);
    return (await frame.evaluate(() => window.n)) - start;
  };

  const toolbar = await page.locator(".mobile-toolbar").evaluate((el) => ({
    fits: el.scrollWidth <= el.clientWidth,
    second: el.children[1].className,
  }));
  check(
    "the mode is next to the hand and the toolbar fits",
    toolbar.fits && toolbar.second === "mms-tool",
    JSON.stringify(toolbar),
  );
  check("no buttons on it outside the mode", (await play.count()) === 0);
  await mode.tap();
  check("the toolbar mode turns on", await interacting());
  check("only Stop shows in the mode", (await play.count()) === 1);
  await drag([0.08, 0.93], [0.8, 0.93]);
  check("a finger moves the slider", (await value()) > 50, `${await value()}`);
  await shot("touch-active");
  await page.touchscreen.tap(192, box.y + box.height + 40);
  check("tapping outside keeps the mode", await interacting());
  await mode.tap();
  check("the toolbar mode turns off", !(await interacting()));
  await mode.tap();
  await drag([0.5, 1.2], [0.5, 1.35]);
  const moved = (await iframe.boundingBox()).y - box.y;
  check("a finger beside it moves the canvas", moved > 20, `${moved}px`);
  check("and the mode stays", await interacting());
  await page.locator(".mobile-toolbar .ToolIcon").first().tap();
  check("choosing the hand ends it", !(await interacting()));
  await drag([0.5, 1.35], [0.5, 1.2]);
  const back = Math.abs((await iframe.boundingBox()).y - box.y);
  check("the hand still moves the canvas", back < 3, `${back}px off`);

  const before = await pixel(0.5, 0.4);
  await page.keyboard.press("p");
  await page.waitForTimeout(400);
  await mode.tap();
  await mode.tap();
  await page.waitForTimeout(300);
  check(
    "leaving the mode returns to the pen",
    (await page.locator(".mms-pens").count()) === 1 &&
      (await play.count()) === 0,
  );
  let frames = await framesIn(500);
  check("keeps running with the pen", frames > 5, `${frames} frames`);
  await mode.tap();
  await play.tap();
  await mode.tap();
  await page.waitForTimeout(300);
  frames = await framesIn(500);
  check("Stop stops it", frames <= 1, `${frames} frames`);
  await drag([0.2, 0.4], [0.8, 0.4]);
  const inked = await pixel(0.5, 0.4);
  check("ink shows on it", before > 500 && inked < 250, `${before}→${inked}`);
  await shot("touch-ink");

  await page.keyboard.press("e");
  await page.waitForTimeout(400);
  await drag([0.5, 0.25], [0.5, 0.6]);
  await page.keyboard.press("v");
  await page.waitForTimeout(1200);
  check(
    "the eraser takes the ink only",
    (await scene()) === "embeddable",
    await scene(),
  );
  frames = await framesIn(500);
  check("stays stopped across tools", frames <= 1, `${frames} frames`);
  await mode.tap();
  await play.tap();
  await page.waitForTimeout(300);
  frames = await framesIn(500);
  check("Start starts it", frames > 5, `${frames} frames`);
  check("without reloading it", (await value()) > 50, `${await value()}`);
  check(
    "no page errors",
    errors.length === 0,
    errors.join(" | ").slice(0, 300),
  );
} finally {
  await browser.close();
}
const failed = results.filter((ok) => !ok).length;
console.log(failed ? `${failed} FAILED` : `all ${results.length} passed`);
process.exit(failed ? 1 : 0);
