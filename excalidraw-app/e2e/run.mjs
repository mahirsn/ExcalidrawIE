/* eslint-disable no-console */
import { chromium } from "playwright";

import { newCanvas, readDocument } from "./start.mjs";

export const PHONE = {
  viewport: { width: 384, height: 682 },
  isMobile: true,
  hasTouch: true,
};
export const TABLET = {
  viewport: { width: 1200, height: 800 },
  hasTouch: true,
};

/** So that nothing is drawn under it. */
export const closePanel = async (page) => {
  if (await page.locator('.mms-behaviors[role="dialog"]').isVisible()) {
    await page.keyboard.press("Escape");
  }
};

/** Opens what the selected thing does, and what kind of simulation it is. */
export const openPhysics = async (page, kind) => {
  const panel = page.locator(".mms-behaviors");
  // the other button of the two opens it too
  if (!(await panel.getByRole("tab", { name: kind }).isVisible())) {
    await page.locator('.mms-setup button[title="Fizik"]').tap();
  }
  await panel.getByRole("tab", { name: kind }).tap();
  return panel;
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
    args: [
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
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
    let opened = false;
    const open = async () => {
      await page.goto(url, { waitUntil: "commit" });
      if (opened) {
        // the app goes on with what was open
        await page.waitForSelector("canvas.interactive", { timeout: 90000 });
      } else {
        await newCanvas(page);
        opened = true;
      }
      await page.waitForTimeout(800);
    };
    const shot = async (name) => {
      if (out) {
        await page.screenshot({ path: `${out}/${name}.png` });
      }
    };
    const scene = async () => {
      await page.waitForTimeout(700);
      return readDocument(page);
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
    /** a pen along points that rests at the end; `onto`: then moves on */
    const hold = async (points, onto) => {
      const at = (type, [x, y]) =>
        cdp.send("Input.dispatchMouseEvent", {
          type,
          x,
          y,
          button: "left",
          buttons: type === "mouseReleased" ? 0 : 1,
          clickCount: 1,
          pointerType: "pen",
          force: 0.6,
        });
      await at("mousePressed", points[0]);
      for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]];
        for (let t = 1; t <= 10; t++) {
          await at("mouseMoved", [
            a[0] + ((b[0] - a[0]) * t) / 10,
            a[1] + ((b[1] - a[1]) * t) / 10,
          ]);
          await page.waitForTimeout(8);
        }
      }
      await page.waitForTimeout(800);
      const end = points[points.length - 1];
      for (let t = 1; onto && t <= 10; t++) {
        await at("mouseMoved", [
          end[0] + ((onto[0] - end[0]) * t) / 10,
          end[1] + ((onto[1] - end[1]) * t) / 10,
        ]);
        await page.waitForTimeout(16);
      }
      await at("mouseReleased", onto ?? end);
      await page.waitForTimeout(150);
    };
    /** a pen that rests where it lands, then goes somewhere */
    const penHold = async ([x1, y1], [x2, y2]) => {
      const at = (type, x, y) =>
        cdp.send("Input.dispatchMouseEvent", {
          type,
          x,
          y,
          button: "left",
          buttons: type === "mouseReleased" ? 0 : 1,
          clickCount: 1,
          pointerType: "pen",
          force: 0.6,
        });
      await at("mousePressed", x1, y1);
      await page.waitForTimeout(800);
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
    /** fingers from their first place through the others; `rest` before lifting */
    const fingers = async (steps, { rest = 150, between = 16 } = {}) => {
      const touch = (type, spots) =>
        cdp.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: spots.map(([x, y], id) => ({ x, y, id })),
        });
      await touch("touchStart", steps[0]);
      for (const spots of steps.slice(1)) {
        await touch("touchMove", spots);
        await page.waitForTimeout(between);
      }
      await page.waitForTimeout(rest);
      await touch("touchEnd", []);
    };
    await test({
      page,
      check,
      open,
      shot,
      scene,
      stroke,
      hold,
      fingers,
      penHold,
    });
    check("no page errors", !errors.length, errors.join(" | ").slice(0, 300));
  } finally {
    await browser.close();
  }
  const failed = results.filter((ok) => !ok).length;
  console.log(failed ? `${failed} FAILED` : `all ${results.length} passed`);
  process.exit(failed ? 1 : 0);
};
