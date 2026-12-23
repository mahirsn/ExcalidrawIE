/** Writing in large on the pad: small strokes on the paper, where the box is. */
import { PHONE, TABLET, run } from "./run.mjs";
import { drawnPdf, samplePdf } from "./start.mjs";

const phone = process.argv[4] === "phone";

await run(
  phone ? PHONE : TABLET,
  async ({ page, check, open, shot, scene, stroke, fingers }) => {
    await open();
    await page.locator(".main-menu-trigger").tap();
    await page.getByText("Daha fazla araç", { exact: true }).tap();
    await page.getByText("Yazma alanı", { exact: true }).tap();
    const paper = page.locator(".mms-pad__paper");
    const frame = page.locator(".mms-pad__frame");
    await paper.waitFor();
    await page.waitForTimeout(600);
    const pad = await paper.boundingBox();
    const before = await frame.boundingBox();
    const pens = await page.locator(".mms-pens").first().boundingBox();
    check(
      "the pens don't cover it",
      pens.y >= pad.y + pad.height || pens.y + pens.height <= pad.y,
      JSON.stringify([pens, pad]),
    );
    check(
      "the box on the paper is a third of the pad",
      Math.abs(before.width * 3 - pad.width) < 2 &&
        Math.abs(before.height * 3 - pad.height) < 2 &&
        before.y + before.height < pad.y,
      JSON.stringify([before, pad]),
    );
    /** from and to are parts of the pad */
    const write = async ([x1, y1], [x2, y2]) => {
      const at = (x, y) => [pad.x + pad.width * x, pad.y + pad.height * y];
      await page.mouse.move(...at(x1, y1));
      await page.mouse.down();
      await page.mouse.move(...at((x1 + x2) / 2, y1), { steps: 6 });
      await page.mouse.move(...at(x2, y2), { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(250);
    };
    await write([0.1, 0.2], [0.4, 0.7]);
    const strokes = await scene();
    const [first] = strokes;
    check(
      "a large stroke is a small one on the paper",
      strokes.length === 1 &&
        first.type === "freedraw" &&
        Math.abs(first.width - before.width * 0.3) < 3 &&
        Math.abs(first.height - before.height * 0.5) < 3,
      JSON.stringify(
        strokes.map(({ type, width, height }) => [type, width, height]),
      ),
    );
    const ink = () =>
      paper.evaluate((canvas) => {
        const { data } = canvas
          .getContext("2d")
          .getImageData(0, 0, canvas.width, canvas.height);
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          count += data[i + 3] > 200 && data[i] < 100 ? 1 : 0;
        }
        return count;
      });
    const seen = await ink();
    check("the pad shows it in large", seen > 300, seen);
    await shot(`writing-pad${phone ? "-phone" : ""}`);
    await page.waitForTimeout(900);
    const still = await frame.boundingBox();
    check("it stays while there is room", Math.abs(still.x - before.x) < 1);

    await write([0.5, 0.5], [0.9, 0.5]);
    await page.waitForTimeout(1100);
    const moved = await frame.boundingBox();
    check(
      "a full pad goes on",
      Math.abs(moved.x - before.x - before.width * 0.6) < 2 ||
        (phone && moved.x > before.x + 5),
      `${before.x} → ${moved.x}`,
    );
    check("holding on to its place writes there", (await scene()).length === 2);
    await page.locator('.mms-pad button[title="Alt satır"]').tap();
    await page.waitForTimeout(500);
    const next = await frame.boundingBox();
    check(
      "the next line begins below the first",
      Math.abs(next.x - before.x) < 2 && next.y > before.y + 10,
      JSON.stringify([before, next]),
    );
    await page.locator('.mms-pad button[title="Geri"]').tap();
    await page.waitForTimeout(500);
    const back = await frame.boundingBox();
    check("and back is the end of the first", back.x > before.x + 5);

    // ---- to a place of one's own ----
    const handle = await page.locator(".mms-pad__handle").boundingBox();
    const from = await frame.boundingBox();
    await page.mouse.move(handle.x + 10, handle.y + 10);
    await page.mouse.down();
    await page.mouse.move(handle.x - 20, handle.y + 50, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    const to = await frame.boundingBox();
    check(
      "the box can be dragged",
      Math.abs(to.x - from.x + 30) < 2 && Math.abs(to.y - from.y - 40) < 2,
      JSON.stringify([from, to]),
    );
    check("and draws nothing by that", (await scene()).length === 2);
    await page.keyboard.press("Control+z");
    await page.waitForTimeout(300);
    check("undo takes back one stroke", (await scene()).length === 1);
    await page.locator('.mms-pad button[title="Kapat"]').tap();
    await page.waitForTimeout(300);
    check("it closes", (await paper.count()) === 0);

    // ---- on a page of a PDF, with a finger and a pen ----
    await page.locator(".main-menu-trigger").tap();
    await page.getByText("Sayfalar ve PDF").tap();
    await page.locator(".mms-pages-dialog input[data-open-pdf]").setInputFiles({
      name: "sample.pdf",
      mimeType: "application/pdf",
      buffer: samplePdf(),
    });
    await page.locator(".mms-pages-dialog").waitFor({ state: "detached" });
    await page.waitForTimeout(1000);
    await drawnPdf(page, 1);
    await page.waitForTimeout(500);
    // a mouse resting on the menu would choose another item; fingers don't
    const { width: right, height: bottom } = page.viewportSize();
    await page.mouse.move(right - 2, bottom - 2);
    const tool = page.getByText("Yazma alanı", { exact: true });
    let stayed = 0;
    for (let i = 0; i < 5; i++) {
      await page.locator(".main-menu-trigger").tap();
      await page.getByText("Daha fazla araç", { exact: true }).tap();
      await page.waitForTimeout(500);
      stayed += (await tool.isVisible()) ? 1 : 0;
      await page.keyboard.press("Escape");
      await page
        .locator(".dropdown-menu")
        .first()
        .waitFor({ state: "detached" });
    }
    check("the tools in the menu stay open", stayed === 5, `${stayed} of 5`);
    await page.locator(".main-menu-trigger").tap();
    await page.getByText("Daha fazla araç", { exact: true }).tap();
    await page.getByText("Yazma alanı", { exact: true }).tap();
    await paper.waitFor();
    await page.waitForTimeout(800);
    const large = await paper.boundingBox();
    const at = (x, y) => [
      large.x + large.width * x,
      large.y + large.height * y,
    ];
    const ids = new Set((await scene()).map(({ id }) => id));
    const added = async () =>
      (await scene()).filter(
        ({ id, type }) => type === "freedraw" && !ids.has(id),
      );
    const place = await frame.boundingBox();
    await fingers(
      Array.from({ length: 8 }, (_, i) => [at(0.1 + i * 0.05, 0.3 + i * 0.03)]),
    );
    await page.waitForTimeout(400);
    const byFinger = await added();
    check(
      "a finger writes on a PDF's page",
      byFinger.length === 1,
      byFinger.length,
    );
    const onPdf = await ink();
    check("the pad shows it on the PDF", onPdf > 100, onPdf);
    const stays = await frame.boundingBox();
    check(
      "and doesn't move the page",
      Math.abs(stays.x - place.x) < 1 && Math.abs(stays.y - place.y) < 1,
      JSON.stringify([place, stays]),
    );
    await stroke(at(0.2, 0.6), at(0.5, 0.8));
    const byPen = await added();
    check(
      "and so does a pen, with its pressure",
      byPen.length === 2 && byPen[1].pressures.length > 2,
      JSON.stringify(byPen.map(({ pressures }) => pressures.length)),
    );
    await fingers([[at(0.3, 0.3)], [at(0.4, 0.4)], [at(0.5, 0.5)]]);
    check("a hand beside the pen writes nothing", (await added()).length === 2);
    for (let i = 0; i < 45; i++) {
      await page.locator('.mms-pad button[title="Alt satır"]').tap();
    }
    await page.waitForTimeout(700);
    const low = await frame.boundingBox();
    const panel = await page.locator(".mms-pad").boundingBox();
    check(
      "far down the page the box is still in view",
      low.y > 0 && low.y + low.height < panel.y,
      JSON.stringify(low),
    );
    await stroke(at(0.2, 0.3), at(0.5, 0.6));
    check("and one can write there", (await added()).length === 3);
    await shot(`writing-pad-pdf${phone ? "-phone" : ""}`);
  },
);
