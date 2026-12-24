/**
 * Every screen of ours as it is drawn, for eyes to judge: phone, tablet and
 * desktop, upright and lying, light and dark, and scenes from afar and near.
 * What can be told without eyes is measured on the way: what sticks out of
 * the screen, what lies on something else, what is too small for a finger.
 * `node gallery.mjs <url> <out> <view> [dark]`
 */
/* eslint-disable no-console */
import fs from "node:fs";

import { run } from "./run.mjs";
import { newCanvas, samplePdf } from "./start.mjs";

const touch = { hasTouch: true, deviceScaleFactor: 2 };
const VIEWS = {
  phone: { viewport: { width: 384, height: 750 }, isMobile: true, ...touch },
  phoneWide: {
    viewport: { width: 750, height: 384 },
    isMobile: true,
    ...touch,
  },
  // a Galaxy Tab S9 as its browser sees it
  tablet: { viewport: { width: 1206, height: 686 }, ...touch },
  tabletHigh: { viewport: { width: 753, height: 1139 }, ...touch },
  desktop: { viewport: { width: 1440, height: 900 } },
};
/** what Excalidraw's own buttons have on a tablet; less is hard to hit */
const FINGER = 32;

const view = process.argv[4] ?? "tablet";
const dark = process.argv[5] === "dark";
await run(
  { ...VIEWS[view], ...(dark && { colorScheme: "dark" }) },
  async ({ page, check, shot }) => {
    const isTouch = !!VIEWS[view].hasTouch;
    const found = {};
    let count = 0;
    let last = "the start";
    page.on("pageerror", (error) =>
      console.log(`NOTE error after ${last}: ${error.stack?.slice(0, 1500)}`),
    );
    page.on("console", (message) => {
      if (message.type() === "error") {
        console.log(
          `NOTE told after ${last}: ${message.text().slice(0, 1500)}`,
        );
      }
    });
    /** A picture, and what is wrong in it that can be measured. */
    const take = async (name) => {
      await page.waitForTimeout(400);
      count++;
      last = name;
      await shot(`gallery-${view}${dark ? "-dark" : ""}-${name}`);
      const wrong = await page.evaluate(
        ({ least }) => {
          const { innerWidth, innerHeight } = window;
          const told = [];
          const nameOf = (element) =>
            `${
              element.title ||
              element.getAttribute("aria-label") ||
              element.textContent.trim().slice(0, 24) ||
              element.className
            }`;
          const isOurs = (element) => element.closest('[class*="mms-"]');
          const seen = [
            ...document.querySelectorAll(
              "button, input, select, [role=menuitem]",
            ),
          ].filter((element) => {
            const { width, height } = element.getBoundingClientRect();
            const { visibility, opacity } = getComputedStyle(element);
            return width && height && visibility !== "hidden" && opacity > 0.05;
          });
          for (const element of seen.filter(isOurs)) {
            const { x, y, width, height } = element.getBoundingClientRect();
            const scrolls = element.closest(
              '[class*="scroll"], [class*="list"], .Modal, .dropdown-menu, .mms-home',
            );
            if (
              !scrolls &&
              (x < -1 ||
                y < -1 ||
                x + width > innerWidth + 1 ||
                y + height > innerHeight + 1)
            ) {
              told.push(`outside: ${nameOf(element)}`);
            }
            if (least && Math.min(width, height) < least) {
              told.push(
                `small: ${nameOf(element)} ${Math.round(width)}×${Math.round(
                  height,
                )}`,
              );
            }
            const [cx, cy] = [x + width / 2, y + height / 2];
            const top = document.elementFromPoint(cx, cy);
            if (
              top &&
              !element.contains(top) &&
              !top.contains(element) &&
              !top.closest("label")?.contains(element) &&
              !scrolls &&
              !document.querySelector(".Modal")
            ) {
              told.push(`covered: ${nameOf(element)} by ${nameOf(top)}`);
            }
          }
          return told;
        },
        { least: isTouch ? FINGER : 0 },
      );
      found[name] = [...new Set(wrong)];
      if (wrong.length) {
        console.log(`NOTE ${name}: ${found[name].join(" | ").slice(0, 900)}`);
      }
    };
    const attempt = async (name, work) => {
      try {
        await work();
      } catch (error) {
        check(`${name} can be reached`, false, String(error).slice(0, 300));
      }
    };
    const escape = async () => {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
    };

    if (dark) {
      await page.addInitScript(() =>
        localStorage.setItem("excalidraw-theme", "dark"),
      );
    }
    await page.goto(process.argv[2], { waitUntil: "commit" });
    await page.locator("[data-create]").waitFor({ timeout: 90000 });
    await take("home-empty");
    await page.locator("[data-create]").click();
    await take("home-new");
    await escape();
    if (await page.locator(".mms-sheet").count()) {
      await page.reload();
      await page.locator("[data-create]").waitFor({ timeout: 90000 });
    }
    await newCanvas(page);
    await take("canvas");

    await attempt("the menu", async () => {
      await page.locator(".main-menu-trigger").click();
      await take("menu");
      await page.getByText("Tercihler", { exact: true }).click();
      await take("menu-preferences");
      await page.getByText("Ajan bağla (MCP)").click();
      await take("agents");
    });
    // a menu that is open is so again after a reload
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    if (await page.locator(".main-menu, .dropdown-menu").count()) {
      await page.locator(".main-menu-trigger").click();
    }
    await page.waitForTimeout(600);
    await page.reload();
    await page.waitForSelector("canvas.interactive", { timeout: 90000 });
    await page.waitForTimeout(800);

    await attempt("the pens", async () => {
      await page.keyboard.press("p");
      await page.locator(".mms-pens").waitFor({ timeout: 4000 });
      await take("pens");
    });
    await page.keyboard.press("1");

    const insert = async (name) => {
      const more = page.locator(".App-toolbar__extra-tools-trigger").first();
      await more.click();
      await take("tools");
      await page.getByRole("menuitem", { name: "Simülasyon ekle" }).click();
      await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).click();
      await take("simulations");
      await page
        .locator(".mms-sim-dialog__samples button")
        .filter({ hasText: name })
        .click();
      await page.locator("[data-scene]").first().waitFor();
      await page.waitForTimeout(1200);
    };
    await attempt("a scene", async () => {
      await insert("Eğik düzlem laboratuvarı");
      await take("scene-ready");
      const bar = page.locator("[data-scene]").first();
      await bar.locator("button").first().click();
      await page.waitForTimeout(700);
      await take("scene-playing");
      await bar.locator("button").first().click();
      await take("scene-paused");
      for (const button of ["Ayarlar", "Daha fazla", "Sahne ayarları"]) {
        const one = bar.locator(`button[title="${button}"]`);
        if (await one.count()) {
          await one.first().click();
          await take("scene-menu");
          break;
        }
      }
    });
    await attempt("editing a scene", async () => {
      const bar = page.locator("[data-scene]").first();
      const edit = bar.getByRole("button", { name: "Simülasyonu düzenle" });
      if (!(await edit.isVisible())) {
        await bar.locator("button").last().click();
      }
      await edit.click();
      await take("scene-edit");
      await bar.getByRole("button", { name: "Kontrol ekle" }).click();
      await take("scene-add-control");
      await bar.getByRole("button", { name: "Kaydırıcı", exact: true }).click();
      await page.locator(".mms-control").waitFor();
      await take("control-panel");
      await bar.getByRole("button", { name: "Düzenlemeyi kaydet" }).click();
    });
    await attempt("near and far", async () => {
      await page.reload();
      await page.waitForSelector("canvas.interactive", { timeout: 90000 });
      const state = () =>
        page.evaluate(
          () => JSON.parse(localStorage.getItem("excalidraw-state")).zoom.value,
        );
      for (const [name, key, until] of [
        ["zoom-025", "Minus", (zoom) => zoom <= 0.26],
        ["zoom-200", "Equal", (zoom) => zoom >= 2],
        ["zoom-400", "Equal", (zoom) => zoom >= 4],
      ]) {
        for (let i = 0; i < 45; i++) {
          await page.keyboard.press(`Control+${key}`);
          await page.waitForTimeout(60);
          if (i % 5 === 4) {
            await page.waitForTimeout(500);
            if (until(await state())) {
              break;
            }
          }
        }
        await take(name);
      }
    });
    await attempt("a PDF", async () => {
      await page.locator(".mms-home-button").click();
      await page.locator("[data-create]").waitFor();
      await page.waitForTimeout(600);
      await take("home");
      await page.locator("[data-create]").click();
      const chooser = page.waitForEvent("filechooser", { timeout: 5000 });
      await page.locator("[data-new=pdf]").click();
      await (
        await chooser
      ).setFiles({
        name: "Ders.pdf",
        mimeType: "application/pdf",
        buffer: samplePdf(),
      });
      await page.waitForSelector("canvas.interactive", { timeout: 60000 });
      await page.locator(".mms-page__pdf canvas").first().waitFor();
      await page.waitForTimeout(1200);
      await take("pdf");
      await page.locator(".mms-page-pill button").nth(1).click();
      await take("pdf-pages");
    });
    fs.writeFileSync(
      `${process.argv[3]}/gallery-${view}${dark ? "-dark" : ""}.json`,
      JSON.stringify(found, null, 1),
    );
    check("pictures were taken", count > 15, count);
  },
);
