/** Voice recordings: with the browser's own beeping microphone. */
import { run, TABLET } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot, scene, stroke }) => {
  // a part a second instead of a minute
  await page.addInitScript(() => {
    const { start } = MediaRecorder.prototype;
    MediaRecorder.prototype.start = function () {
      return start.call(this, 1000);
    };
  });
  await open();
  const panel = page.locator(".mms-voice");
  const openPanel = async () => {
    await page.locator(".App-toolbar__extra-tools-trigger").tap();
    await page.getByText("Ses kayıtları").tap();
    await panel.waitFor();
  };
  const button = (name) => panel.locator(`button[title="${name}"]`);
  await openPanel();
  await shot("voice-empty");
  await panel.getByText("Kaydet", { exact: true }).tap();
  await panel.locator('[aria-label="Kaydediliyor"]').waitFor();
  await page.keyboard.press("p");
  await page.waitForTimeout(700);
  await stroke([300, 250], [600, 250]);
  await page.waitForTimeout(2000);
  await button("Duraklat").tap();
  await page.waitForTimeout(1500);
  await stroke([300, 300], [600, 300]);
  await button("Devam et").tap();
  await page.waitForTimeout(500);
  await stroke([300, 350], [600, 350]);
  await page.waitForTimeout(800);
  await shot("voice-recording");
  await button("Bitir").tap();
  const entry = panel.locator("[data-recording]");
  await entry.waitFor();

  const parts = await page.evaluate(async () => {
    const result = (request) =>
      new Promise((resolve) => {
        request.onsuccess = () => resolve(request.result);
      });
    const db = await result(indexedDB.open("mms-documents"));
    const all = await result(
      db.transaction("assets").objectStore("assets").getAll(),
    );
    db.close();
    return all.map(({ id, blob }) => [id.split("/")[1], blob.size]);
  });
  check(
    "each part is stored once, by itself",
    parts.length >= 3 &&
      parts.every(([part, size], i) => Number(part) === i && size > 0),
    JSON.stringify(parts),
  );

  const [first, paused, last] = await scene();
  const at = (el) => el.customData?.mmsVoice?.[1];
  check(
    "ink knows when it was written, without the pause",
    at(first) > 500 &&
      at(last) - at(first) > 2300 &&
      at(last) - at(first) < 3700,
    `${at(first)}, ${at(last)} ms`,
  );
  check("but not what was written in the pause", at(paused) === undefined);

  // dark pixels on the line of each stroke
  const darkness = async (y) => {
    const png = await page.screenshot({
      clip: { x: 440, y: y - 3, width: 1, height: 6 },
    });
    return page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const context = document.createElement("canvas").getContext("2d");
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, 1, 6).data;
      return Math.min(...[0, 1, 2, 3, 4, 5].map((i) => pixels[i * 4]));
    }, png.toString("base64"));
  };
  await entry.tap();
  await button("Duraklat").waitFor();
  await page.waitForTimeout(1500);
  await button("Duraklat").tap();
  await page.waitForTimeout(200);
  const [early, late] = [await darkness(250), await darkness(350)];
  check(
    "what comes later is pale",
    early < 80 && late > 150,
    `${early}, ${late}`,
  );
  await shot("voice-playing");
  check(
    "the drawing itself is unchanged",
    (await scene()).every((el) => el.opacity === 100),
  );
  await page.keyboard.press("h");
  await page.touchscreen.tap(450, 350);
  await page.waitForTimeout(500);
  const seen = Number(await panel.locator('input[type="range"]').inputValue());
  check(
    "a tap on ink goes to its moment",
    Math.abs(seen - (at(last) - 1000)) < 400,
    `${seen} of ${at(last)}`,
  );
  await button("Bütün kayıtlar").tap();
  await page.waitForTimeout(300);
  check("closed, all ink is dark again", (await darkness(350)) < 80);

  await open();
  await openPanel();
  check("it is still there after a reload", (await entry.count()) === 1);
  await button("Bu kaydı sil").tap();
  await panel.getByText("Kalıcı olarak silinsin mi?").tap();
  await page.waitForTimeout(400);
  check("it is deleted when asked twice", (await entry.count()) === 0);

  // ---- a file from elsewhere: three seconds of a tone ----
  const rate = 8000;
  const wav = Buffer.alloc(44 + 3 * rate, 128);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(3 * rate, 40);
  for (let i = 0; i < 3 * rate; i++) {
    wav[44 + i] = 128 + 60 * Math.sin((i * 440 * 2 * Math.PI) / rate);
  }
  const add = (name, mimeType, buffer) =>
    panel.locator("[data-add-audio]").setInputFiles({ name, mimeType, buffer });
  await add("bozuk.mp3", "audio/mpeg", Buffer.from("not audio"));
  await page.getByText("Bu dosya bu cihazda oynatılamıyor.").waitFor();
  check("a broken file is not added", (await entry.count()) === 0);
  await add("Ders 3.wav", "audio/wav", wav);
  await entry.waitFor();
  await shot("voice-file");
  const label = await entry.textContent();
  check("an audio file is added", label === "Ders 300:03", label);
  await open();
  await openPanel();
  await entry.tap();
  const slider = panel.locator('input[type="range"]');
  await page.waitForFunction(
    () => document.querySelector('.mms-voice input[type="range"]')?.value > 500,
  );
  check(
    "it is kept, and plays",
    (await slider.getAttribute("max")) === "3000",
    await slider.getAttribute("max"),
  );
});
