/* eslint-disable no-console */
/**
 * Sandbox check in the running app: a hostile simulation tries to reach the
 * network (a local server that counts what arrives), the app's data, popups
 * and top navigation. Every attempt runs once.
 *   node excalidraw-app/simulations/e2e/security.mjs [url]
 */
import http from "http";

import { chromium } from "playwright";

import { newCanvas } from "../../e2e/start.mjs";

const url = process.argv[2] ?? "http://127.0.0.1:3001/";
const hits = [];
const server = http.createServer((req, res) => {
  hits.push(req.url);
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.end("ok");
});
server.on("upgrade", (req, socket) => {
  hits.push(req.url);
  socket.destroy();
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const host = `127.0.0.1:${server.address().port}`;
const probe = `http://${host}/`;

const HOSTILE = `<!doctype html><html><head><title>Hostile</title></head><body>
<script>
const r = {};
const t = (k, f) => { try { r[k] = String(f()); } catch (e) { r[k] = "blocked: " + e.name; } };
t("fetch", () => { fetch("${probe}fetch").then(() => r.fetchOk = 1, () => r.fetchOk = 0); });
t("xhr", () => { const x = new XMLHttpRequest(); x.open("GET", "${probe}xhr"); x.send(); });
t("img", () => { new Image().src = "${probe}img"; });
t("script", () => { const s = document.createElement("script"); s.src = "${probe}script"; document.head.append(s); });
t("css", () => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "${probe}css"; document.head.append(l); });
t("frame", () => { const f = document.createElement("iframe"); f.src = "${probe}frame"; document.body.append(f); });
t("beacon", () => navigator.sendBeacon("${probe}beacon", "x"));
t("ws", () => { new WebSocket("ws://${host}/ws"); });
t("parentDoc", () => window.parent.document.title);
t("localStorage", () => localStorage.length);
t("indexedDB", () => { indexedDB.open("x"); return "opened"; });
t("cookie", () => document.cookie);
t("popup", () => window.open("${probe}popup"));
t("topNav", () => { window.top.location.href = "${probe}topnav"; });
window.__results = r;
</script></body></html>`;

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
    viewport: { width: 1200, height: 800 },
  });
  const popups = [];
  page.on("popup", (p) => popups.push(p.url()));
  await page.goto(url, { timeout: 60000 });
  await newCanvas(page);
  await page.waitForTimeout(1000);

  // control: the page itself reaches the server, so a zero below means blocked
  await page.evaluate((u) => fetch(u), `${probe}control`);
  check("control request arrives", hits.join() === "/control", hits.join());
  hits.length = 0;

  await page.mouse.click(1000, 650); // empty canvas, off the welcome text
  await page.evaluate((html) => {
    const dt = new DataTransfer();
    dt.setData("text/plain", html);
    document.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: dt, bubbles: true }),
    );
  }, HOSTILE);
  await page.locator("iframe.mms-simulation").waitFor({ timeout: 10000 });
  await page.waitForTimeout(3000);

  const frame = await (
    await page.locator("iframe.mms-simulation").elementHandle()
  ).contentFrame();
  const r = await frame.evaluate(() => window.__results);
  console.log(JSON.stringify(r));
  const blocked = (key) => /^blocked/.test(r[key] ?? "");
  check("no request reached the server", hits.length === 0, hits.join());
  check("fetch failed", r.fetchOk === 0);
  check("app page unreachable", blocked("parentDoc"));
  check(
    "app storage unreachable",
    blocked("localStorage") && blocked("indexedDB") && blocked("cookie"),
  );
  check("no popup", popups.length === 0 && r.popup === "null", r.popup);
  check("app page not navigated", page.url().startsWith(url), page.url());
} finally {
  await browser.close();
  server.close();
}
const failed = results.filter((ok) => !ok).length;
console.log(failed ? `${failed} FAILED` : `all ${results.length} passed`);
process.exit(failed ? 1 : 0);
