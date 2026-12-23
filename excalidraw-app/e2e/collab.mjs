/** Two people draw together; a third opens the link when they have left. */
import fs from "node:fs";

import { run, TABLET } from "./run.mjs";
import { drawnPdf, newCanvas, samplePdf } from "./start.mjs";

const SIMULATION =
  "<!doctype html><html><head><title>Shared</title></head><body><p id='shared'>shared</p></body></html>";

/** how many pixels of the drawing are of a colour */
const pixels = (page, colour) =>
  page.evaluate((name) => {
    const canvas = document.querySelector("canvas.static");
    const { data } = canvas
      .getContext("2d")
      .getImageData(0, 0, canvas.width, canvas.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      count +=
        name === "red"
          ? r > 230 && g < 30 && b < 30
          : r < 70 && g < 70 && b < 70;
    }
    return count;
  }, colour);

const pen = async (page, y) => {
  await page.keyboard.press("p");
  await page.mouse.move(420, y);
  await page.mouse.down();
  await page.mouse.move(520, y + 20, { steps: 8 });
  await page.mouse.move(620, y, { steps: 8 });
  await page.mouse.up();
};

const until = async (condition, seconds = 20) => {
  for (let i = 0; i < seconds * 4; i++) {
    if (await condition()) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
};

await run(TABLET, async ({ page: a, check, open, shot, stroke }) => {
  const elsewhere = [];
  const saves = [];
  const watch = (page) => {
    page.on("request", (request) => {
      if (/excalidraw\.com|firebase|firestore/.test(request.url())) {
        elsewhere.push(request.url());
      }
    });
    page.on("response", (response) => {
      if (response.request().method() === "PUT") {
        saves.push([response.url(), response.status()]);
      }
    });
  };
  const join = async (link, script) => {
    const context = await a.context().browser().newContext(TABLET);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    watch(page);
    if (script) {
      await page.addInitScript(script);
    }
    await page.goto(link, { waitUntil: "commit" });
    if (link.includes("#")) {
      await page.waitForSelector("canvas.interactive", { timeout: 60000 });
    } else {
      await newCanvas(page);
    }
    return page;
  };

  await open();
  watch(a);
  const start = async (page) => {
    await page.locator(".collab-button").first().click();
    await page.locator(".ShareDialog__picker__button button").first().click();
    return page
      .locator(".ShareDialog__active__linkRow input")
      .inputValue({ timeout: 15000 });
  };
  const link = await start(a);
  check("a session starts", /#room=[\w-]+,[\w-]{22}$/.test(link));
  await shot("collab-link");
  await a.mouse.click(150, 600); // beside the dialog
  await a.locator(".Modal").waitFor({ state: "detached" });

  const b = await join(link);
  check(
    "the second person is there",
    await until(
      async () =>
        (await a
          .locator(".CollabButton-collaborators")
          .innerText()
          .catch(() => "")) === "2",
    ),
  );

  // from the first person: loading it from the server starts after 5 seconds
  check(
    "the second person gets the drawing at once",
    await until(
      async () => (await b.getByText("Loading scene").count()) === 0,
      3,
    ),
  );

  const before = await pixels(b, "dark");
  await a.keyboard.press("p");
  await stroke([420, 300], [620, 360]);
  check(
    "a stroke arrives",
    await until(async () => (await pixels(b, "dark")) > before + 100),
  );

  await a.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 80;
    const context = canvas.getContext("2d");
    context.fillStyle = "#ff0000";
    context.fillRect(0, 0, 80, 80);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve));
    const data = new DataTransfer();
    data.items.add(new File([blob], "red.png", { type: "image/png" }));
    document.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
    );
  });
  check(
    "an image arrives",
    await until(async () => (await pixels(b, "red")) > 1000, 40),
  );

  await a.evaluate((html) => {
    const data = new DataTransfer();
    data.setData("text/plain", html);
    document.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
    );
  }, SIMULATION);
  check(
    "a simulation arrives and runs",
    await until(async () => {
      const frame = await b
        .locator("iframe.mms-simulation")
        .elementHandle({ timeout: 500 })
        .catch(() => null);
      const content = await frame?.contentFrame();
      return !!(await content?.$("#shared").catch(() => null));
    }),
  );
  await b.screenshot({
    path: `${process.argv[3] || "/tmp"}/collab-second.png`,
  });

  // a PDF: its pages are in the drawing, the file goes on its own
  const fileSaves = [];
  a.on("request", (request) => {
    if (request.method() === "PUT" && request.url().includes("/files/")) {
      fileSaves.push(request.postDataBuffer()?.toString("latin1") ?? "");
    }
  });
  await a.locator(".main-menu-trigger").click();
  await a.getByText("Sayfalar ve PDF").click();
  await a.locator(".mms-pages-dialog input[data-open-pdf]").setInputFiles({
    name: "shared.pdf",
    mimeType: "application/pdf",
    buffer: samplePdf(),
  });
  await a.locator(".mms-pages-dialog").waitFor({ state: "detached" });
  const arrived = (page) =>
    drawnPdf(page, 1).then(
      () => true,
      () => false,
    );
  // the second person has the infinite canvas, and looks at all of it
  await b.waitForTimeout(3000);
  await b.keyboard.press("Shift+1");
  check("a PDF arrives, without the view of pages", await arrived(b));
  await b.screenshot({ path: `${process.argv[3] || "/tmp"}/collab-pdf.png` });
  check(
    "encrypted: the server can't read it",
    fileSaves.length >= 2 &&
      fileSaves.every(
        (body) => !body.includes("%PDF") && !body.includes("pieces"),
      ),
    `${fileSaves.length} files`,
  );

  // a room is saved every 20 seconds, and when somebody leaves
  saves.length = 0;
  const saved = await until(
    () =>
      saves.some(
        ([url, status]) => url.includes("/collab/scenes/") && status === 204,
      ),
    45,
  );
  check(
    "the room is saved on our server",
    saved,
    JSON.stringify(saves.slice(0, 3)),
  );
  await b.context().close();
  await a.goto("about:blank");

  const c = await join(link);
  check(
    "who comes later finds everything",
    await until(
      async () =>
        (await pixels(c, "red")) > 1000 &&
        (await c.locator("iframe.mms-simulation").count()) === 1,
      30,
    ),
  );
  await c.keyboard.press("Shift+1");
  check("the PDF too", await arrived(c));
  await c.context().close();

  // the server deletes rooms nobody opens for long; the first one has the note
  const rooms = `${process.argv[3]}/room`;
  const room = /#room=([\w-]+),/.exec(link)[1];
  await a.waitForTimeout(1500);
  if (fs.existsSync(`${rooms}/scenes/${room}`)) {
    fs.rmSync(`${rooms}/scenes/${room}`);
    fs.rmSync(`${rooms}/files/rooms/${room}`, { recursive: true });
    await a.goto(link, { waitUntil: "commit" });
    check(
      "a note whose room is gone is still on the device, images and all",
      await until(
        async () =>
          (await pixels(a, "red").catch(() => 0)) > 1000 &&
          (await a.locator("iframe.mms-simulation").count()) === 1,
        30,
      ),
    );
    await shot("collab-room-back");
    await pen(a, 550);
    await a.waitForTimeout(1500);
    const d = await join(link);
    check(
      "and brings the room back for the others",
      await until(async () => (await pixels(d, "red")) > 1000, 30),
    );
    await d.context().close();
    await a.goto("about:blank");
  } else {
    check("the room is where this test looks for it", !process.argv[3], rooms);
  }

  // the link is copied, the dialog closed, and the phone goes to the
  // messenger: its browser stands still when somebody opens the link
  const hostContext = await a.context().browser().newContext(TABLET);
  const host = await hostContext.newPage();
  host.setDefaultTimeout(15000);
  await host.goto(process.argv[2], { waitUntil: "commit" });
  await newCanvas(host);
  await host.waitForTimeout(800);
  await pen(host, 300);
  const awayLink = await start(host);
  await host.mouse.click(150, 600);
  await host.locator(".Modal").waitFor({ state: "detached" });
  await host.waitForTimeout(1500);
  const cdp = await hostContext.newCDPSession(host);
  await cdp.send("Page.setWebLifecycleState", { state: "frozen" });
  const guest = await join(awayLink);
  check(
    "who comes while the first one is away finds the drawing",
    await until(async () => (await pixels(guest, "dark")) > 100, 12),
  );
  const guestBefore = await pixels(guest, "dark");
  await pen(guest, 400);
  await guest.waitForTimeout(26000); // the server drops who stands still
  await cdp.send("Page.setWebLifecycleState", { state: "active" });
  const both = await until(
    async () => (await pixels(host, "dark")) > guestBefore + 100,
    40,
  );
  check("the first one is back and sees what changed", both);
  const seen = await pixels(guest, "dark");
  await pen(host, 500);
  check(
    "and they go on together",
    await until(async () => (await pixels(guest, "dark")) > seen + 100),
  );
  await guest.context().close();
  await hostContext.close();

  const native = await join(process.argv[2], () => {
    window.Capacitor = {
      isNativePlatform: () => true,
      addListener: () => ({ remove() {} }),
      nativePromise: () => new Promise(() => {}),
    };
  });
  const site = new URL(process.env.ROOM_SERVER ?? process.argv[2]).origin;
  check(
    "a link made in the Android app leads to the site",
    (await start(native)).startsWith(`${site}/#room=`),
  );
  await native.context().close();

  check(
    "nothing goes to Excalidraw's servers",
    !elsewhere.some((url) => /firebase|firestore|oss-collab/.test(url)),
    elsewhere.slice(0, 2).join(),
  );
});
