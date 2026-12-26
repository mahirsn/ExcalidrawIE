/* eslint-disable no-console */
/**
 * The pen's side button erases while the pen is down, on the web (`buttons`)
 * and in the Android app (`mmsnotesPen`, stubbed here).
 *   node excalidraw-app/simulations/e2e/pen.mjs [url]
 */
import { chromium } from "playwright";

import { newCanvas, readDocument } from "../../e2e/start.mjs";

const url = process.argv[2] ?? "http://127.0.0.1:3001/";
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
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  page.setDefaultTimeout(15000);
  await page.goto(url, { timeout: 60000 });
  await newCanvas(page);
  await page.waitForTimeout(1000);

  await page.evaluate(() => {
    window.menus = [];
    window.addEventListener(
      "contextmenu",
      (e) =>
        // after every other listener
        setTimeout(() => window.menus.push(e.defaultPrevented)),
      true,
    );
  });

  // `held`: the side button as the browser reports it
  const input = await page.context().newCDPSession(page);
  const stroke = async (from, to, held = false) => {
    const button = held ? "right" : "left";
    const send = (type, x, y, more) =>
      input.send("Input.dispatchMouseEvent", {
        type,
        x,
        y,
        pointerType: "pen",
        ...more,
      });
    const buttons = held ? 2 : 1;
    await send("mouseMoved", ...from);
    await send("mousePressed", ...from, { button, buttons, clickCount: 1 });
    for (let i = 1; i <= 12; i++) {
      await send(
        "mouseMoved",
        from[0] + ((to[0] - from[0]) * i) / 12,
        from[1] + ((to[1] - from[1]) * i) / 12,
        { button, buttons, force: 0.5 },
      );
      await page.waitForTimeout(20);
    }
    await send("mouseReleased", ...to, { button, clickCount: 1 });
  };
  const state = async () => {
    await page.waitForTimeout(900);
    return {
      count: (await readDocument(page)).length,
      tool: await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("excalidraw-state")).activeTool.type,
      ),
    };
  };
  const text = (s) => `${s.count} elements, ${s.tool}`;

  await page.keyboard.press("p");
  await stroke([300, 300], [600, 300]);
  await stroke([300, 450], [600, 450]);
  let s = await state();
  check("the pen draws", s.count === 2, text(s));

  await stroke([450, 250], [450, 350], true);
  s = await state();
  check("side button erases what it crosses", s.count === 1, text(s));
  check("then the pen is back", s.tool === "freedraw", text(s));
  const menus = await page.evaluate(() => window.menus);
  check(
    "no context menu",
    menus.every(Boolean) && (await page.locator(".context-menu").count()) === 0,
    `${menus.length} suppressed`,
  );

  await page.evaluate(() => {
    window.held = true;
    window.mmsnotesPen = { isErasing: () => window.held };
  });
  await stroke([450, 400], [450, 500]);
  s = await state();
  check(
    "Android button erases",
    s.count === 0 && s.tool === "freedraw",
    text(s),
  );
  await page.evaluate(() => (window.held = false));
  await stroke([300, 300], [600, 300]);
  s = await state();
  check("draws again once released", s.count === 1, text(s));

  // erasing that starts on a simulation leaves the simulation alone
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData(
      "text/plain",
      "<!doctype html><html><body>simulation</body></html>",
    );
    document.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: dt, bubbles: true }),
    );
  });
  const frame = page.locator("iframe.mms-simulation");
  await frame.waitFor();
  await page.keyboard.press("p");
  await page.waitForTimeout(300);
  // it was put beside the ink: some more is drawn on it
  const { x, y, width, height } = await frame.boundingBox();
  const middle = [x + width / 2, y + height / 2];
  await stroke([middle[0] - 80, middle[1]], [middle[0] + 80, middle[1]]);
  const drawn = (await state()).count;
  await stroke([middle[0], middle[1] - 40], [middle[0], middle[1] + 40], true);
  s = await state();
  check(
    "erases the ink on a simulation, not the simulation",
    s.count === drawn - 1 &&
      (await frame.count()) === 1 &&
      s.tool === "freedraw",
    `${drawn}, then ${text(s)}`,
  );
} finally {
  await browser.close();
}
const failed = results.filter((ok) => !ok).length;
console.log(failed ? `${failed} FAILED` : `all ${results.length} passed`);
process.exit(failed ? 1 : 0);
