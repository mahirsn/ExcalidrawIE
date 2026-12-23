/* eslint-disable no-console */
/**
 * Headless check of the simulation module in the running app.
 *   node excalidraw-app/simulations/e2e/smoke.mjs [url] [outDir]
 * Uses the repo's playwright and a Chromium (CHROMIUM, default /usr/bin/chromium).
 */
import { chromium } from "playwright";

import { newCanvas } from "../../e2e/start.mjs";

const url = process.argv[2] ?? "http://127.0.0.1:3001/";
const out = process.argv[3] ?? ".";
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
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(url, { timeout: 240000 });
await newCanvas(page);
await page.waitForTimeout(1500);

// main menu → insert simulation → samples
await page.locator(".main-menu-trigger").click();
await page
  .locator(".main-menu")
  .getByText(/^(More tools|Daha fazla araç)$/)
  .click();
await page
  .getByRole("menuitem", { name: /Insert simulation|Simülasyon ekle/ })
  .click();
await page.locator(".mms-sim-dialog").waitFor();
check("dialog opens from the main menu", true);
await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(2).click();
await page.locator(".mms-sim-dialog__samples button").first().click();
const frame = page.locator("iframe.mms-simulation");
await frame.first().waitFor({ timeout: 20000 });
check("sample inserted as a sandboxed frame", (await frame.count()) === 1);
check(
  "sandbox is allow-scripts only",
  (await frame.first().getAttribute("sandbox")) === "allow-scripts",
);
const child = page.frames().find((f) => f !== page.mainFrame());
const probe = await child.evaluate(() => {
  const r = { origin: self.origin };
  try {
    void window.parent.document;
    r.parent = "reachable";
  } catch {
    r.parent = "blocked";
  }
  try {
    void localStorage.length;
    r.storage = "reachable";
  } catch {
    r.storage = "blocked";
  }
  r.canvas = !!document.querySelector("canvas");
  return r;
});
check("frame origin is opaque", probe.origin === "null", probe.origin);
check("parent document blocked", probe.parent === "blocked");
check("storage blocked", probe.storage === "blocked");
check("simulation content rendered", probe.canvas);
await page.screenshot({ path: `${out}/sim-inserted.png` });

// pasting a whole HTML document makes a simulation
await page.keyboard.press("Escape");
await page.mouse.click(1000, 650);
await page.evaluate(() => {
  const dt = new DataTransfer();
  dt.setData(
    "text/plain",
    "<!doctype html><html><head><title>Pasted</title></head><body><h1>hi</h1></body></html>",
  );
  document.dispatchEvent(
    new ClipboardEvent("paste", { clipboardData: dt, bubbles: true }),
  );
});
await page.waitForTimeout(1500);
check("pasted HTML document becomes a simulation", (await frame.count()) === 2);

// survives a reload (saved by the app)
await page.waitForTimeout(1500);
await page.reload();
await page.waitForSelector("canvas.interactive", { timeout: 240000 });
await page.waitForTimeout(3000);
check(
  "simulations kept after reload",
  (await frame.count()) === 2,
  String(await frame.count()),
);
await page.screenshot({ path: `${out}/sim-reloaded.png` });
check("no page errors", errors.length === 0, errors.join(" | ").slice(0, 300));
await browser.close();
const failed = results.filter((ok) => !ok).length;
console.log(failed ? `${failed} FAILED` : `all ${results.length} passed`);
process.exit(failed ? 1 : 0);
