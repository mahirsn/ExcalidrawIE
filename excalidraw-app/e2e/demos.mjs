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

    /** Plays a sample; `acts` get the place of the scene and what to say when. */
    const film = async (file, name, act) => {
      await page.keyboard.press("Escape");
      await page.keyboard.press("v");
      await page.keyboard.press("Control+a");
      await page.keyboard.press("Delete");
      await page.locator(".App-toolbar__extra-tools-trigger").tap();
      await page.getByRole("menuitem", { name: "Insert simulation" }).tap();
      await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(2).tap();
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
      const dir = `${out}/demos/${file}`;
      await mkdir(dir, { recursive: true });
      const frames = [];
      const onFrame = ({ data, metadata, sessionId }) => {
        frames.push({ data, at: metadata.timestamp });
        cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
      };
      cdp.on("Page.screencastFrame", onFrame);
      await page.waitForTimeout(300);
      const play = page.getByRole("button", { name: "Play", exact: true });
      await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92 });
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
      const crop = [box.width, box.height, box.x, box.y].map(Math.round);
      await writeFile(`${dir}/crop.txt`, crop.join(":"));
      check(
        `${name} is filmed`,
        frames.length > 60,
        `${frames.length} pictures`,
      );
    };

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
