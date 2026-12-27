/**
 * A battery, a lamp and two plates of copper, on the endless canvas and on a
 * page of a PDF. What the lamp gets doesn't depend on how near one looks, and
 * follows whatever is done to the plates: 6 V over 12 ohms is half an ampere.
 */
import { TABLET, closePanel, openPhysics, run } from "./run.mjs";
import { samplePdf } from "./start.mjs";

const thing = (id, [x, y, width, height], customData, more) => ({
  ...{ id, type: "rectangle", x, y, width, height, angle: 0, seed: 1 },
  ...{ strokeColor: "#1e1e1e", backgroundColor: "transparent" },
  ...{ fillStyle: "solid", strokeWidth: 2, strokeStyle: "solid" },
  ...{ roughness: 0, opacity: 100, groupIds: [], roundness: null },
  ...{ version: 1, versionNonce: 1, isDeleted: false, boundElements: null },
  ...{ updated: 1, link: null, locked: false, frameId: null },
  ...{ customData, ...more },
});
const copper = { matter: { of: "copper" } };
const filled = { backgroundColor: "#e8a87c" };
const CIRCUIT = [
  thing("battery", [30, 150, 80, 36], { circuit: { is: "battery", volts: 6 } }),
  thing("lamp", [30, 0, 80, 36], { circuit: { is: "lamp", ohms: 12 } }),
  thing("left", [10, 5, 20, 176], copper, filled),
  thing("right", [110, 5, 20, 176], copper, filled),
];
const MIDDLE = [620, 420];

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  // the pages of a PDF are in the drawing too
  const all = async () =>
    (await scene()).filter(
      (el) =>
        !el.isDeleted && (el.customData?.circuit || el.customData?.matter),
    );
  const view = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("excalidraw-state")));
  /** where on the screen a place in a thing is, from its middle */
  const at = async (el, [dx, dy]) => {
    const { scrollX, scrollY, zoom } = await view();
    const [cos, sin] = [Math.cos(el.angle), Math.sin(el.angle)];
    return [
      (el.x + el.width / 2 + dx * cos - dy * sin + scrollX) * zoom.value,
      (el.y + el.height / 2 + dx * sin + dy * cos + scrollY) * zoom.value,
    ];
  };
  const lampOf = async () =>
    (await all()).find((el) => el.customData?.circuit?.is === "lamp");
  /** what the panel says of the lamp */
  const said = async (press) => {
    await closePanel(page);
    await page.keyboard.press("Escape");
    await page.keyboard.press("v");
    const lamp = await lampOf();
    const edge = await at(lamp, [0, -lamp.height / 2]);
    await page.mouse.click(...edge);
    await page.waitForTimeout(500);
    if (press === "dblclick") {
      await page.mouse.dblclick(...edge);
      await page.waitForTimeout(500);
      await shot("circuit-in-group");
    }
    const panel = await openPhysics(page, "Devre");
    return panel.locator(".mms-circuit__state").textContent();
  };
  /** half an ampere, in either unit */
  const isHalf = (text) => {
    const [, number, unit] = /· ([\d.,]+) (m?A)$/.exec(text) ?? [];
    const amperes =
      parseFloat(number?.replace(",", ".")) * (unit === "mA" ? 1e-3 : 1);
    return text.startsWith("Çalışıyor") && Math.abs(amperes - 0.5) < 0.0005;
  };
  const zoomTo = async (wanted) => {
    await closePanel(page);
    await page.keyboard.press("Escape");
    await page.mouse.move(...MIDDLE);
    let now = (await view()).zoom.value;
    await page.keyboard.down("Control");
    for (let i = 0; i < 80 && Math.abs(now - wanted) > 0.015; i++) {
      const by = Math.max(-10, Math.min(10, (now - wanted) * 60));
      await page.mouse.wheel(0, by);
      await page.waitForTimeout(450);
      now = (await view()).zoom.value;
    }
    await page.keyboard.up("Control");
    // a page keeps to the edges of the screen, and takes the circuit along
    const lamp = await lampOf();
    const [, y] = await at(lamp, [0, -lamp.height / 2]);
    if (y < 130 || y > 500) {
      await page.mouse.wheel(0, y - 200);
      await page.waitForTimeout(700);
    }
    return Math.round(now * 100);
  };
  const plate = async () => {
    await closePanel(page);
    await page.keyboard.press("Escape");
    const plates = (await all()).filter((el) => el.customData?.matter);
    const right = plates.sort((a, b) => b.x - a.x)[0];
    await page.mouse.click(...(await at(right, [0, 20])));
    await page.waitForTimeout(200);
  };

  /** What was selected since then is a step of its own. */
  const undone = async () => {
    await closePanel(page);
    for (let i = 0; i < 8 && (await all()).length < 4; i++) {
      await page.keyboard.press("Control+z");
    }
  };

  const measure = async (name) => {
    await page.mouse.move(...MIDDLE);
    await page.evaluate((elements) => {
      const data = new DataTransfer();
      data.setData(
        "text/plain",
        JSON.stringify({ type: "excalidraw/clipboard", elements }),
      );
      document.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
      );
    }, CIRCUIT);
    await page.waitForTimeout(800);
    check(`${name}: it is there`, (await all()).length === 4);

    for (const wanted of [0.66, 1, 1.84, 2.49]) {
      const zoom = await zoomTo(wanted);
      const text = await said();
      check(
        `${name}: half an ampere at ${zoom} %`,
        isHalf(text) && Math.abs(zoom - wanted * 100) < 3,
        text,
      );
      await shot(`circuit-${name}-${zoom}`);
    }
    await zoomTo(1);

    await plate();
    await page.keyboard.press("Delete");
    let text = await said();
    check(
      `${name}: a plate less, and an end is loose`,
      text === "Bir ucu boşta",
      text,
    );
    await undone();
    text = await said();
    check(`${name}: undone, it works`, isHalf(text), text);
    await plate();
    await page.keyboard.press("Control+x");
    text = await said();
    check(`${name}: cut out, an end is loose`, text === "Bir ucu boşta", text);
    await undone();
    text = await said();
    check(`${name}: and back again`, isHalf(text), text);

    // ---- all of it turned by a quarter ----
    await closePanel(page);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+a");
    await page.waitForTimeout(300);
    const own = await all();
    const { scrollX, scrollY, zoom } = await view();
    const [left, top, right, bottom] = [
      Math.min(...own.map((el) => el.x)),
      Math.min(...own.map((el) => el.y)),
      Math.max(...own.map((el) => el.x + el.width)),
      Math.max(...own.map((el) => el.y + el.height)),
    ];
    const cx = ((left + right) / 2 + scrollX) * zoom.value;
    const cy = ((top + bottom) / 2 + scrollY) * zoom.value;
    const above = (top + scrollY) * zoom.value;
    let handle = null;
    for (let up = 8; up < 50 && !handle; up += 2) {
      await page.mouse.move(cx, above - up);
      await page.waitForTimeout(30);
      const cursor = await page.evaluate(
        () => document.querySelector("canvas.interactive").style.cursor,
      );
      handle = cursor === "grab" ? above - up - 2 : null;
    }
    if (handle) {
      await page.mouse.move(cx, handle);
      await page.mouse.down();
      await page.keyboard.down("Shift");
      await page.mouse.move(cx + 80, cy - 80, { steps: 6 });
      await page.mouse.move(cx + 130, cy, { steps: 6 });
      await page.mouse.up();
      await page.keyboard.up("Shift");
    }
    const { angle } = await lampOf();
    text = await said();
    check(
      `${name}: turned by a quarter, half an ampere still`,
      isHalf(text) && Math.abs(angle - Math.PI / 2) < 0.01,
      `${((angle * 180) / Math.PI).toFixed(1)} degrees, ${text}`,
    );
    await shot(`circuit-${name}-turned`);

    // ---- one group ----
    await closePanel(page);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Control+g");
    const groups = new Set((await all()).map((el) => el.groupIds[0]));
    text = await said("dblclick");
    check(
      `${name}: and as a group`,
      isHalf(text) && groups.size === 1 && !groups.has(undefined),
      text,
    );
    await closePanel(page);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  };

  await measure("canvas");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");

  await page.locator(".main-menu-trigger").tap();
  await page.getByText("Sayfalar ve PDF").tap();
  await page.locator(".mms-pages-dialog input[data-open-pdf]").setInputFiles({
    ...{ name: "sample.pdf", mimeType: "application/pdf" },
    buffer: samplePdf(),
  });
  await page.locator(".mms-pages-dialog").waitFor({ state: "detached" });
  await page.locator(".mms-page__pdf canvas").first().waitFor();
  await page.waitForTimeout(1000);
  check(
    "with a PDF opened, the editor has the keyboard",
    await page.evaluate(
      () => !!document.activeElement.closest(".excalidraw-container"),
    ),
    await page.evaluate(() => document.activeElement.className),
  );
  await measure("pdf");
});
