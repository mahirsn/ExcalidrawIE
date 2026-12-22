/* eslint-disable no-console */
import { chromium } from "playwright";

export const PHONE = {
  viewport: { width: 384, height: 682 },
  isMobile: true,
  hasTouch: true,
};
export const TABLET = {
  viewport: { width: 1200, height: 800 },
  hasTouch: true,
};

/** Runs checks on the app in a browser: `node <file> [url] [outDir]`. */
export const run = async (options, test) => {
  const url = process.argv[2] ?? "http://127.0.0.1:3001/";
  const out = process.argv[3];
  const results = [];
  const check = (name, ok, detail = "") => {
    results.push(!!ok);
    console.log(
      `${ok ? "PASS" : "FAIL"} ${name}${detail !== "" ? ` (${detail})` : ""}`,
    );
  };
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
    headless: true,
    args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
    // download names with letters beyond ASCII need it
    env: { ...process.env, LANG: "C.UTF-8", LC_ALL: "C.UTF-8" },
  });
  try {
    const page = await browser.newPage({ locale: "tr-TR", ...options });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    if (process.env.DEBUG) {
      page.on("console", (message) => console.log(message.text()));
    }
    const cdp = await page.context().newCDPSession(page);
    const open = async () => {
      await page.goto(url, { waitUntil: "commit" });
      await page.waitForSelector("canvas.interactive", { timeout: 90000 });
      await page.waitForTimeout(800);
    };
    const shot = async (name) => {
      if (out) {
        await page.screenshot({ path: `${out}/${name}.png` });
      }
    };
    const scene = async () => {
      await page.waitForTimeout(700);
      return page.evaluate(() =>
        JSON.parse(localStorage.getItem("excalidraw") ?? "[]").filter(
          (element) => !element.isDeleted,
        ),
      );
    };
    /** a pen stroke; `button` "right" holds the pen's side button */
    const stroke = async ([x1, y1], [x2, y2], button = "left") => {
      const at = (type, x, y) =>
        cdp.send("Input.dispatchMouseEvent", {
          type,
          x,
          y,
          button,
          buttons: type === "mouseReleased" ? 0 : button === "left" ? 1 : 2,
          clickCount: 1,
          pointerType: "pen",
          force: 0.6,
        });
      await at("mousePressed", x1, y1);
      for (let i = 1; i <= 8; i++) {
        await at(
          "mouseMoved",
          x1 + ((x2 - x1) * i) / 8,
          y1 + ((y2 - y1) * i) / 8,
        );
        await page.waitForTimeout(16);
      }
      await at("mouseReleased", x2, y2);
      await page.waitForTimeout(150);
    };
    await test({ page, check, open, shot, scene, stroke });
    check("no page errors", !errors.length, errors.join(" | ").slice(0, 300));
  } finally {
    await browser.close();
  }
  const failed = results.filter((ok) => !ok).length;
  console.log(failed ? `${failed} FAILED` : `all ${results.length} passed`);
  process.exit(failed ? 1 : 0);
};
