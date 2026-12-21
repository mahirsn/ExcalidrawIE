/* eslint-disable no-console */
/**
 * Renders the Android launcher icons and splash screens from Excalidraw's
 * own logo (public/) into mobile/android. Uses the repo's playwright and a
 * Chromium (CHROMIUM, default /usr/bin/chromium).
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.join(here, "..");
const res = path.join(app, "android/app/src/main/res");
const web = path.join(app, "../public");
const logo = fs.readFileSync(path.join(web, "favicon.svg"), "utf8");
const maskable = `<img style="display:block;width:100%;height:100%" src="data:image/png;base64,${fs
  .readFileSync(path.join(web, "maskable_icon_x512.png"))
  .toString("base64")}">`;
const pngSize = (file) => {
  const b = fs.readFileSync(file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
});
const render = async (html, w, h, out) => {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(`<html><body style="margin:0">${html}</body></html>`);
  await page.screenshot({ path: out, omitBackground: true });
  await page.close();
};
const sized = (s, w, h) =>
  s.replace(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000">',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="${w}" height="${h}" style="display:block">`,
  );

for (const [d, k] of Object.entries(densities)) {
  const dir = path.join(res, `mipmap-${d}`);
  const legacy = Math.round(48 * k);
  const fg = Math.round(108 * k);
  await render(
    sized(logo, legacy, legacy),
    legacy,
    legacy,
    path.join(dir, "ic_launcher.png"),
  );
  await render(
    `<div style="width:${legacy}px;height:${legacy}px;border-radius:50%;overflow:hidden">${maskable}</div>`,
    legacy,
    legacy,
    path.join(dir, "ic_launcher_round.png"),
  );
  await render(maskable, fg, fg, path.join(dir, "ic_launcher_foreground.png"));
}
fs.writeFileSync(
  path.join(res, "values/ic_launcher_background.xml"),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FFFFFF</color>\n</resources>\n`,
);
// splash screens: white with the icon in the middle
for (const dir of fs.readdirSync(res).filter((d) => d.startsWith("drawable"))) {
  const file = path.join(res, dir, "splash.png");
  if (!fs.existsSync(file)) {
    continue;
  }
  const [w, h] = pngSize(file);
  const icon = Math.round(Math.min(w, h) * 0.28);
  await render(
    `<div style="width:${w}px;height:${h}px;background:#ffffff;display:flex;align-items:center;justify-content:center">${sized(
      logo,
      icon,
      icon,
    )}</div>`,
    w,
    h,
    file,
  );
}
await browser.close();
console.log("android resources rendered");
