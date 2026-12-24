/**
 * Films samples for the README: `node e2e/demos.mjs <url> <outDir>`. For each
 * the pictures and a list of how long each is shown, for ffmpeg to join.
 */
import { mkdir, writeFile } from "node:fs/promises";

import { TABLET, run } from "./run.mjs";

const out = process.argv[3];
const SECONDS = 7;

await run(
  { ...TABLET, locale: "en-US" },
  async ({ page, check, open, scene }) => {
    await open();
    const cdp = await page.context().newCDPSession(page);
    const bar = page.locator("[data-scene]").first();
    const view = () =>
      page.evaluate(() => {
        const { scrollX, scrollY, zoom } = JSON.parse(
          localStorage.getItem("excalidraw-state"),
        );
        return { scrollX, scrollY, zoom: zoom.value };
      });

    /** Takes what is seen while `act` goes on. */
    const record = async (file, { crop, width = 640 }, act) => {
      const dir = `${out}/demos/${file}`;
      await mkdir(dir, { recursive: true });
      const frames = [];
      const onFrame = ({ data, metadata, sessionId }) => {
        frames.push({ data, at: metadata.timestamp });
        cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
      };
      cdp.on("Page.screencastFrame", onFrame);
      await page.waitForTimeout(300);
      await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92 });
      await act();
      await cdp.send("Page.stopScreencast");
      cdp.off("Page.screencastFrame", onFrame);
      // they don't always arrive in their order
      frames.sort((a, b) => a.at - b.at);
      const list = [];
      for (const [i, { data, at: time }] of frames.entries()) {
        const picture = `${String(i).padStart(4, "0")}.jpg`;
        await writeFile(`${dir}/${picture}`, Buffer.from(data, "base64"));
        const long = Math.max(0.001, (frames[i + 1]?.at ?? time + 0.05) - time);
        list.push(`file '${picture}'\nduration ${long.toFixed(4)}`);
      }
      await writeFile(`${dir}/list.txt`, `${list.join("\n")}\n`);
      await writeFile(`${dir}/crop.txt`, crop.map(Math.round).join(":"));
      await writeFile(`${dir}/width.txt`, String(width));
      check(`${file} is filmed`, frames.length > 60, `${frames.length}`);
    };

    /** Plays a sample; `acts` get the place of the scene and what to say when. */
    const film = async (file, name, act) => {
      await page.keyboard.press("Escape");
      await page.keyboard.press("v");
      await page.keyboard.press("Control+a");
      await page.keyboard.press("Delete");
      await page.locator(".App-toolbar__extra-tools-trigger").tap();
      await page.getByRole("menuitem", { name: "Insert simulation" }).tap();
      await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).tap();
      await page
        .locator(".mms-sim-dialog__samples button")
        .filter({ hasText: name })
        .tap();
      await bar.waitFor();
      // the bar ends at the right side of the frame, just above it
      await page.waitForTimeout(1200);
      const frame = (await scene()).find(
        (el) => el.type === "frame" && !el.isDeleted,
      );
      const { scrollX, scrollY, zoom } = await view();
      const box = frame && {
        ...{ x: (frame.x + scrollX) * zoom, y: (frame.y + scrollY) * zoom },
        ...{ width: frame.width * zoom, height: frame.height * zoom, zoom },
      };
      check(`${name} is there`, !!box, JSON.stringify(box));
      if (!box) {
        return;
      }
      const play = page.getByRole("button", { name: "Play", exact: true });
      const crop = [box.width, box.height, box.x, box.y];
      await record(file, { crop }, async () => {
        if (await play.count()) {
          await play.first().tap();
        }
        const at = ([x, y]) => [box.x + x * box.zoom, box.y + y * box.zoom];
        const drag = async (from, to, ms) => {
          await page.mouse.move(...at(from));
          await page.mouse.down();
          const steps = Math.round(ms / 40);
          for (let i = 1; i <= steps; i++) {
            const [x, y] = [0, 1].map(
              (k) => from[k] + ((to[k] - from[k]) * i) / steps,
            );
            await page.mouse.move(...at([x, y]));
            await page.waitForTimeout(40);
          }
          await page.mouse.up();
        };
        const began = Date.now();
        await act?.({
          drag,
          tap: (point) => page.touchscreen.tap(...at(point)),
          wait: (ms) => page.waitForTimeout(ms),
        });
        await page.waitForTimeout(
          Math.max(0, SECONDS * 1000 - (Date.now() - began)),
        );
      });
    };

    // ---- drawn by hand, and then it moves ----
    await page.evaluate(() => {
      const key = "excalidraw-state";
      const state = JSON.parse(localStorage.getItem(key) ?? "{}");
      localStorage.setItem(
        key,
        JSON.stringify({
          ...state,
          currentItemBackgroundColor: "#228be6",
          currentItemFillStyle: "hachure",
        }),
      );
    });
    await page.reload();
    await page.locator(".App-toolbar").waitFor();
    await page.waitForTimeout(1500);
    // a film has no pointer of its own
    await page.evaluate(() => {
      const pointer = document.createElement("div");
      pointer.innerHTML =
        '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M5 3l14 8-6.5 1.5L9 19z" fill="#1e1e1e" stroke="#fff" stroke-width="1.5"/></svg>';
      pointer.style.cssText =
        "position:fixed;left:-5px;top:-3px;z-index:99999;pointer-events:none";
      document.body.append(pointer);
      addEventListener(
        "pointermove",
        ({ clientX, clientY }) => {
          pointer.style.transform = `translate(${clientX}px,${clientY}px)`;
        },
        true,
      );
    });
    let hand = [600, 420];
    const go = async (to, ms) => {
      const from = hand;
      const steps = Math.ceil(ms / 25);
      for (let i = 1; i <= steps; i++) {
        const share = (1 - Math.cos((Math.PI * i) / steps)) / 2;
        await page.mouse.move(
          ...[0, 1].map((k) => from[k] + (to[k] - from[k]) * share),
        );
        await page.waitForTimeout(16);
      }
      hand = to;
    };
    const draw = async (tool, from, to) => {
      await page.keyboard.press(tool);
      await go(from, 260);
      await page.mouse.down();
      await go(to, 420);
      await page.mouse.up();
      await page.waitForTimeout(120);
    };
    const press = async (button) => {
      await button.waitFor();
      const { x, y, width, height } = await button.boundingBox();
      await go([x + width / 2, y + height / 2], 450);
      await page.mouse.down();
      await page.mouse.up();
    };
    const { width, height } = page.viewportSize();
    await record(
      "draw",
      { crop: [width, height, 0, 0], width: 960 },
      async () => {
        await draw("l", [250, 260], [640, 600]);
        await draw("l", [640, 602], [1120, 602]);
        await draw("o", [323, 280], [379, 336]);
        for (const i of [0, 1, 2, 3, 4]) {
          await draw("r", [740 + i * 56, 498], [760 + i * 56, 600]);
        }
        await page.keyboard.press("v");
        await page.keyboard.press("Control+a");
        await page.waitForTimeout(500);
        await press(page.locator("[data-make-scene]"));
        await bar.waitFor();
        await page.waitForTimeout(700);
        await press(bar.getByRole("button", { name: "Play", exact: true }));
        await go([hand[0] - 160, hand[1] + 40], 500);
        await page.waitForTimeout(4200);
      },
    );
    const moved = await page.locator("[data-scene]").count();
    check("what was drawn is a scene", moved === 1, moved);
    await page.reload();
    await page.locator(".App-toolbar").waitFor();
    await page.waitForTimeout(1500);

    await film("cradle", "Newton's cradle");
    await film("density", "What floats, what sinks", async ({ drag, wait }) => {
      await wait(2500);
      // a liquid as heavy as this carries the metal too
      await drag([667, 75], [839, 75], 1500);
    });
    await film("torque", "Torques in balance", async ({ drag, wait }) => {
      await wait(800);
      await drag([719, 75], [736, 75], 600);
      await wait(2400);
      await drag([736, 75], [719, 75], 600);
    });
    await film("electricity", "Two lamps on a battery", async (hand) => {
      await hand.wait(1500);
      await hand.tap([430, 150]);
      await hand.wait(2000);
      await hand.tap([160, 80]);
      await hand.wait(1500);
      await hand.tap([160, 80]);
    });
    await film(
      "magnetism",
      "A magnet and compasses",
      async ({ drag, wait }) => {
        await wait(800);
        await drag([350, 230], [300, 290], 1200);
        await drag([300, 290], [240, 230], 1200);
      },
    );
    await film("waves", "Waves behind slits");
  },
);
