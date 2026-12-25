/** The page view: layout, limits, opening a PDF, writing on it, saving. */
import { readFile } from "node:fs/promises";

import { PHONE, TABLET, run } from "./run.mjs";
import { drawnPdf, samplePdf } from "./start.mjs";

const phone = process.argv[4] !== "tablet";

await run(
  phone ? PHONE : TABLET,
  async ({ page, check, open, shot, scene, stroke, fingers, penHold }) => {
    const prefix = phone ? "pages-phone" : "pages-tablet";
    // stands in for the list of apps, which this browser hasn't
    await page.addInitScript(() => {
      navigator.canShare = ({ files }) => files.length > 0;
      navigator.share = async ({ files: [file] }) => {
        window.shared = [file.name, await file.text()];
      };
    });
    await open();
    const openDialog = async () => {
      await page.locator(".main-menu-trigger").tap();
      await page.getByText("Sayfalar ve PDF").tap();
      await page.locator(".mms-pages-dialog").waitFor();
    };
    const choose = (label) =>
      page
        .locator(".mms-pages-dialog .RadioGroup__choice", { hasText: label })
        .tap();
    const close = () => page.keyboard.press("Escape");
    // only pages near the view are in the document
    const sheets = async () => {
      const pill = page.locator(".mms-page-pill button").nth(1);
      return (await pill.count())
        ? Number((await pill.textContent()).split("/")[1])
        : 0;
    };
    const count = async () =>
      (await page.locator(".mms-page-pill button").nth(1).textContent()).trim();
    const togglePanel = async () => {
      // on a phone it covers the page number
      const close = page.locator(
        '.mms-pages-panel [data-testid="sidebar-close"]',
      );
      if (phone && (await close.isVisible())) {
        await close.tap();
      } else {
        await page.locator(".mms-page-pill button").nth(1).tap();
      }
      await page.waitForTimeout(200);
    };
    const sheet = (i) => page.locator(`[data-page="${i}"]`).boundingBox();

    await openDialog();
    await choose("Sayfalar");
    await page.locator("[data-paper=cornell]").tap();
    await page.waitForTimeout(300);
    check(
      "a template is printed on the page",
      (await page.locator(".mms-page__template path").count()) > 0,
    );
    await shot(`${prefix}-template`);
    await page.locator("[data-paper=ruled]").tap();
    await shot(`${prefix}-dialog`);
    await close();
    await page.waitForTimeout(400);
    const first = await sheet(0);
    const { width } = page.viewportSize();
    check("one empty page to begin with", (await sheets()) === 1);
    check(
      "it fits the screen, in the middle",
      first.x >= 0 &&
        first.x + first.width <= width + 1 &&
        Math.abs(first.x * 2 + first.width - width) < 3,
      JSON.stringify(first),
    );

    await page.keyboard.press("p");
    await page.waitForTimeout(300);
    const middle = width / 2;
    await stroke([middle - 80, 300], [middle + 80, 340]);
    await page.waitForTimeout(500);
    check("writing on it adds no page", (await sheets()) === 1);
    check("the page number shows", (await count()) === "1 / 1", await count());
    await togglePanel();
    await page.locator('[data-page-action="new"]').tap();
    await page.waitForTimeout(500);
    check(
      "the plus adds one, and goes there",
      (await count()) === "2 / 2",
      await count(),
    );
    await togglePanel();
    await page.waitForTimeout(300);
    const pens = await page.locator(".mms-pens").boundingBox();
    check(
      "the pens are in the middle, clear of the toolbar",
      Math.abs(pens.x * 2 + pens.width - width) < 40 &&
        (phone ? pens.y + pens.height < 640 : pens.y > 60),
      JSON.stringify(pens),
    );
    check(
      "the page number closes the panel too",
      !(await page.locator(".mms-pages-panel").isVisible()),
    );
    await shot(`${prefix}-ink`);

    await page.mouse.move(middle, 300);
    await page.mouse.wheel(0, -4000);
    await page.waitForTimeout(700);
    const top = await sheet(0);
    check("no scrolling above the pages", top.y < 200, `${top.y}`);
    await page.mouse.wheel(4000, 0);
    await page.waitForTimeout(700);
    const side = await sheet(0);
    check("nor away to the side", Math.abs(side.x - first.x) < 60, `${side.x}`);
    await page.locator(".mms-page-pill button").nth(2).tap();
    await page.waitForTimeout(400);
    check(
      "Next goes to the next page",
      (await count()) === "2 / 2",
      await count(),
    );

    // ---- fingers, with a pen around: they move the pages, exactly ----
    const drag = (dx, dy, count, options) => {
      const spots = [
        [middle - 40, 380],
        [middle + 40, 380],
      ].slice(0, count);
      return fingers(
        Array.from({ length: 21 }, (_, i) =>
          spots.map(([x, y]) => [x + (dx * i) / 20, y + (dy * i) / 20]),
        ),
        options,
      );
    };
    await page.locator(".mms-page-pill button").nth(0).tap();
    await page.waitForTimeout(400);
    const elementsBefore = (await scene()).length;
    for (const count of [2, 1]) {
      const from = await sheet(0);
      await drag(60, -100, count);
      await page.waitForTimeout(400);
      const to = await sheet(0);
      check(
        `${count} finger(s): the page goes as far as they do, and not sideways`,
        // a single one first has to be told from a tap
        Math.abs(from.y - to.y - 100) < (count === 1 ? 11 : 6) &&
          Math.abs(to.x - from.x) < 1,
        `${(from.y - to.y).toFixed(1)}, ${(to.x - from.x).toFixed(1)}`,
      );
    }
    // fast, as a finger flings; a busy machine may still make it stop first
    let from = await sheet(0);
    let to = from;
    for (let i = 0; i < 3 && from.y - to.y <= 170; i++) {
      await drag(0, 150, 2);
      await page.waitForTimeout(300);
      from = await sheet(0);
      await drag(0, -150, 2, { rest: 0, between: 0 });
      await page.waitForTimeout(2000);
      to = await sheet(0);
    }
    check("let go in motion, it glides on", from.y - to.y > 170, from.y - to.y);
    await page.waitForTimeout(300);
    check("and comes to rest", (await sheet(0)).y === to.y);

    const pinch = (start, end) =>
      fingers(
        Array.from({ length: 16 }, (_, i) => {
          const half = (start + ((end - start) * i) / 15) / 2;
          return [
            [middle - half, 380],
            [middle + half, 380],
          ];
        }),
      );
    from = await sheet(0);
    await pinch(80, 240);
    await page.waitForTimeout(400);
    to = await sheet(0);
    check("two fingers apart zoom in", to.width > from.width * 1.8, to.width);
    check(
      "the zoom is told once, by the editor",
      (await page.getByText(/^\d+%$/).count()) <= 1,
    );
    await shot(`${prefix}-zoom`);
    for (let i = 0; i < 4; i++) {
      await drag(300, 0, 2);
      await page.waitForTimeout(300);
    }
    const [atLeft, sideBar] = [await sheet(0), phone ? 24 : 80];
    check(
      "zoomed in, the left edge comes out from below the bars",
      Math.abs(atLeft.x - sideBar - 8) < 2,
      atLeft.x,
    );
    for (let i = 0; i < 8; i++) {
      await drag(-300, 0, 2);
      await page.waitForTimeout(300);
    }
    const atRight = await sheet(0);
    const free = width - atRight.x - atRight.width;
    check(
      "and so does the right one, but no further",
      Math.abs(free - (phone ? 24 : 64) - 8) < 2,
      free,
    );
    await shot(`${prefix}-edge`);
    await pinch(300, 20);
    await pinch(300, 20);
    await page.waitForTimeout(400);
    to = await sheet(0);
    check(
      "zooming out ends with a whole page, in the middle",
      to.height > 300 && Math.abs(to.x * 2 + to.width - width) < 3,
      JSON.stringify(to),
    );
    check("fingers drew nothing", (await scene()).length === elementsBefore);

    // ---- no ink beside the paper ----
    // on the first page, wherever the fling went
    await page.mouse.move(middle, 400);
    await page.mouse.wheel(0, -4000);
    await page.waitForTimeout(500);
    to = await sheet(0);
    await page.keyboard.press("p");
    await page.waitForTimeout(200);
    if (to.x > 40) {
      await stroke([to.x - 30, 300], [to.x - 10, 360]);
      check(
        "a stroke beside the page isn't drawn",
        (await scene()).length === elementsBefore,
      );
    }
    const edge = to.x + to.width;
    await stroke(
      [edge - 60, to.y + 100],
      [Math.min(width, edge + 60), to.y + 130],
    );
    const last = (await scene()).at(-1);
    const paper = await page.evaluate(() => {
      const { left, top, width } = document.querySelector(".mms-page").style;
      return [left, top, width].map(parseFloat);
    });
    check(
      "one that leaves the page ends at its edge",
      last.type === "freedraw" &&
        last.points.every(([x]) => last.x + x <= paper[0] + paper[2] + 0.01) &&
        last.x + last.width > paper[0] + paper[2] - 20,
      `${last.x + last.width} of ${paper[0] + paper[2]}`,
    );
    await page.keyboard.press("Control+z");
    check("and is undone", (await scene()).length === elementsBefore);
    // the same at the bottom, though another page follows
    const { bottom, next } = await page.evaluate(() => {
      const [a, b] = document.querySelectorAll(".mms-page");
      return {
        bottom: parseFloat(a.style.top) + parseFloat(a.style.height),
        next: b && b.getBoundingClientRect().top,
      };
    });
    if (next && next < page.viewportSize().height - 160) {
      await stroke([middle, next - 60], [middle + 10, next + 40]);
      const ink = (await scene()).at(-1);
      check(
        "a stroke doesn't go on to the next page",
        ink.type === "freedraw" &&
          Math.max(...ink.points.map(([, y]) => ink.y + y)) <= bottom + 0.01,
      );
      await page.keyboard.press("Control+z");
    }
    // back to the width of the page, on the second one
    await pinch(80, 200);
    await page.waitForTimeout(300);
    if ((await count()) !== "2 / 2") {
      await page.locator(".mms-page-pill button").nth(2).tap();
    }
    await page.waitForTimeout(400);

    // ---- room is made in writing, on the second page ----
    const at2 = await sheet(1);
    const unit2 = at2.width / 794;
    const on2 = (x, y) => [at2.x + x * unit2, at2.y + y * unit2];
    const known = (await scene()).map((el) => el.id);
    await page.keyboard.press("p");
    await page.waitForTimeout(200);
    for (const y of [120, 200, 280]) {
      await stroke(on2(200, y), on2(400, y));
    }
    await fingers([[on2(320, 420)]], { rest: 800 });
    const ownMenu = page.locator(".context-menu");
    check(
      "a resting finger opens the menu, with a pen in hand",
      await ownMenu.getByText("Yapıştır").first().isVisible(),
    );
    await fingers([[on2(100, 90)]], { rest: 50 });
    await ownMenu.waitFor({ state: "detached" });
    const written = async () =>
      (await scene()).filter(
        (el) => el.type === "freedraw" && !known.includes(el.id),
      );
    const lines_ = await written();
    await penHold(on2(300, 200), on2(300, 260));
    const apart = await written();
    check(
      "a held pen makes room: its line and those below go down",
      apart.length === 3 &&
        Math.abs(apart[0].y - lines_[0].y) < 0.01 &&
        Math.abs(apart[1].y - lines_[1].y - 60) < 3 &&
        Math.abs(apart[2].y - lines_[2].y - 60) < 3,
      apart.map((el, i) => Math.round(el.y - lines_[i].y)).join(),
    );
    await page.keyboard.press("Control+z");
    const again_ = await written();
    check(
      "which is one step to undo",
      again_.length === 3 &&
        again_.every((el, i) => Math.abs(el.y - lines_[i].y) < 0.01),
    );
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press("Control+z");
    }

    // ---- the tablet is turned ----
    if (!phone) {
      const wide_ = page.viewportSize();
      const { width: lying_ } = await sheet(1);
      await page.setViewportSize({ width: 753, height: 1204 });
      await page.waitForTimeout(900);
      const upright = await sheet(1);
      check(
        "upright, the page still fits the width",
        upright.x >= 0 && upright.x + upright.width <= 754,
        JSON.stringify(upright),
      );
      await shot(`${prefix}-upright`);
      await page.setViewportSize(wide_);
      await page.waitForTimeout(900);
      const { width: back_ } = await sheet(1);
      check(
        "and is as large as it can be on its side again",
        back_ >= Math.min(lying_, 794) - 2,
        `${lying_} → ${upright.width} → ${back_}`,
      );
      if ((await count()) !== "2 / 2") {
        await page.locator(".mms-page-pill button").nth(2).tap();
        await page.waitForTimeout(400);
      }
    }

    // ---- other paper for one page ----
    await openDialog();
    await choose("Yalnızca 2. sayfa");
    await page.locator("[data-paper=music]").tap();
    await page.waitForTimeout(400);
    await shot(`${prefix}-paper`);
    await close();
    check(
      "one page has its own paper",
      (await page.locator('[data-page="1"].is-music').count()) === 1 &&
        (await page.locator('[data-page="0"].is-ruled').count()) === 1,
    );
    await openDialog();
    await choose("Bütün sayfalar");
    await page.locator("[data-paper=ruled]").tap();
    await page.waitForTimeout(400);
    await close();
    check(
      "until all get the same",
      (await page.locator('[data-page="1"].is-ruled').count()) === 1,
    );

    // ---- the scroll bar ----
    const bar = page.locator(".mms-scroll");
    const thumb = page.locator(".mms-scroll__thumb");
    await page.mouse.move(middle, 400);
    await page.mouse.wheel(0, -3000);
    await page.waitForTimeout(500);
    check(
      "the scroll bar comes with scrolling",
      (await bar.getAttribute("class")).includes("is-shown"),
    );
    const grip_ = await thumb.boundingBox();
    const at_ = [grip_.x + grip_.width / 2, grip_.y + grip_.height / 2];
    check(
      "at the edge",
      grip_.x + grip_.width >= width - 1 && grip_.height >= 50,
    );
    await page.mouse.move(...at_);
    await page.mouse.down();
    await page.mouse.move(at_[0], at_[1] + 200, { steps: 8 });
    await page.mouse.move(at_[0], at_[1] + 900, { steps: 8 });
    check(
      "dragged down, it tells the last page",
      (await thumb.locator("span").textContent()) === "2/2" &&
        (await thumb.locator("span").isVisible()),
      await thumb.locator("span").textContent(),
    );
    await shot(`${prefix}-scroll`);
    await page.mouse.up();
    await page.waitForTimeout(3200);
    check("and it goes again", !(await bar.isVisible()));
    // the second page was for these tests
    await togglePanel();
    await page.locator('.mms-pages-panel [data-page-action="delete"]').click();
    await page.waitForTimeout(300);
    await togglePanel();
    check("one page is left", (await count()) === "1 / 1", await count());

    await openDialog();
    await page.locator(".mms-pages-dialog input[data-open-pdf]").setInputFiles({
      name: "sample.pdf",
      mimeType: "application/pdf",
      buffer: samplePdf(),
    });
    await page.locator(".mms-pages-dialog").waitFor({ state: "detached" });
    await page.waitForTimeout(1000);
    let elements = await scene();
    const pdf = elements.filter((el) => el.customData?.mmsPage?.asset);
    check(
      "the PDF's pages are locked, behind everything, in their own shape",
      pdf.length === 2 &&
        pdf.every((el) => el.locked && el.width === 794) &&
        elements.indexOf(pdf[1]) === 1 &&
        pdf[0].height === 1124 &&
        pdf[1].height === 561,
      JSON.stringify(pdf.map((el) => [el.y, el.height])),
    );
    // it goes there, which takes a while on a busy machine
    for (let i = 0; i < 20 && (await count()) !== "2 / 3"; i++) {
      await page.waitForTimeout(250);
    }
    check(
      "they come after the page in use",
      (await count()) === "2 / 3",
      await count(),
    );
    await drawnPdf(page, 1);
    check("the PDF shows, drawn from the file", true);
    await shot(`${prefix}-pdf`);

    await page.keyboard.press("p");
    await page.waitForTimeout(300);
    await stroke([middle - 60, 250], [middle + 60, 250]);
    await stroke([middle - 60, 290], [middle + 60, 290]);
    await page.keyboard.press("e");
    await page.waitForTimeout(300);
    await stroke([middle, 270], [middle, 310]);
    elements = await scene();
    check(
      "the eraser leaves the PDF",
      elements.filter((el) => el.type === "freedraw").length === 2 &&
        elements.filter((el) => el.customData?.mmsPage?.asset).length === 2,
    );
    await page.keyboard.press("v");
    await page.waitForTimeout(300);
    await page.touchscreen.tap(middle, 400);
    await page.waitForTimeout(500);
    check(
      "tapping a PDF page doesn't offer to unlock it",
      (await page.locator(".UnlockPopup").count()) === 0,
    );

    // ---- searching the PDF ----
    await page.locator(".mms-page-pill button").nth(1).tap();
    await page.locator('[data-page-action="search"]').click();
    const search = page.locator(".mms-search");
    await search.locator("input").fill("PÁGE");
    const result = async (text) => {
      await page.waitForFunction(
        (text) =>
          document.querySelector(".mms-search span")?.textContent === text,
        text,
      );
      await page.waitForTimeout(300);
    };
    await result("1 / 2");
    const mark = page.locator(".mms-page__hit.is-current");
    // where the word is, in units of the page
    const spot = await mark.evaluate((el) => [
      el.closest(".mms-page").querySelectorAll(".mms-page__hit").length,
      ...["left", "top", "width"].map((side) => parseFloat(el.style[side])),
    ]);
    check(
      "a word is found and marked where it stands",
      spot[0] === 1 &&
        Math.abs(spot[1] - 233) < 15 &&
        Math.abs(spot[2] - 131) < 15 &&
        Math.abs(spot[3] - 143) < 20,
      spot.map(Math.round).join(),
    );
    const { x, y, width: wide, height: high } = await mark.boundingBox();
    // its lower edge, where no letter is
    const png = await page.screenshot({
      clip: { x: x + wide / 2, y: y + high - 4, width: 1, height: 1 },
    });
    const colour = await page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const context = document.createElement("canvas").getContext("2d");
      context.drawImage(image, 0, 0);
      return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
    }, png.toString("base64"));
    check(
      "the mark is seen",
      colour[0] > 200 && colour[2] < 160,
      `${colour}, ${await mark.evaluate((el) => {
        const { background, display, visibility, opacity, zIndex, height } =
          getComputedStyle(el);
        return JSON.stringify([
          el.outerHTML,
          background,
          display,
          visibility,
          opacity,
          zIndex,
          height,
          [...el.parentElement.children].map((other) => other.className),
        ]);
      })}`,
    );
    await shot(`${prefix}-search`);
    await search.locator('button[title="Sonraki sonuç"]').tap();
    await result("2 / 2");
    const at = await mark.boundingBox();
    check(
      "the next one comes into view",
      at.y > 100 && at.y < page.viewportSize().height - 100,
      Math.round(at.y),
    );
    await search.locator("input").fill("yok böyle bir şey");
    await result("Bulunamadı");
    await search.locator('button[title="Aramayı kapat"]').tap();
    await page.waitForTimeout(200);
    check(
      "closing the search takes the marks away",
      (await page.locator(".mms-page__hit, .mms-search").count()) === 0,
    );
    check(
      "searching changed nothing in the drawing",
      (await scene()).length === elements.length,
    );

    // ---- selecting text of the PDF ----
    await togglePanel();
    const first_ = page.locator(".mms-pages-panel__where input");
    await first_.fill("2");
    await first_.press("Enter");
    await togglePanel();
    await page.waitForTimeout(400);
    // the words "First page", in units of the page
    const onPdf = async (x, y) => {
      const box = await page.locator(".mms-page__pdf").first().boundingBox();
      const unit = box.width / 794;
      return [box.x + x * unit, box.y + y * unit];
    };
    const menu = page.locator(".mms-text__menu");
    const inkBefore = (await scene()).length;
    await fingers([[await onPdf(300, 170)]], { rest: 700 });
    await menu.waitFor();
    const taken = () =>
      page.evaluate(() => {
        const data = new DataTransfer();
        window.dispatchEvent(
          new ClipboardEvent("copy", { clipboardData: data, cancelable: true }),
        );
        return data.getData("text/plain");
      });
    check(
      "a long press takes a word",
      (await taken()) === "page",
      await taken(),
    );
    check(
      "and opens no menu of the editor",
      (await page.locator(".context-menu").count()) === 0,
    );
    const grip = await page.locator(".mms-text__handle.is-from").boundingBox();
    const from_ = [grip.x + grip.width / 2 - 8, grip.y + 10];
    const to_ = await onPdf(90, 170);
    await fingers(
      Array.from({ length: 10 }, (_, i) => [
        [
          from_[0] + ((to_[0] - from_[0]) * i) / 9,
          from_[1] + ((to_[1] + 22 - from_[1]) * i) / 9,
        ],
      ]),
    );
    check(
      "a handle takes more",
      (await taken()) === "First page",
      await taken(),
    );
    await shot(`${prefix}-text`);
    await menu.getByText("Fosforla").tap();
    const [mark_] = (await scene()).slice(-1);
    check(
      "the text is highlighted, as an ordinary stroke",
      (await scene()).length === inkBefore + 1 &&
        mark_.customData?.mmsPen === "highlighter" &&
        mark_.width > 180 &&
        mark_.width < 300,
      JSON.stringify([mark_.width, mark_.strokeWidth]),
    );
    await shot(`${prefix}-marked`);
    await page
      .locator('button[aria-label="Geri Al"], [data-testid="button-undo"]')
      .first()
      .tap();
    check(
      "and that can be undone",
      (await scene()).filter((el) => !el.isDeleted).length === inkBefore,
    );

    // ---- the highlighter on the text of the PDF ----
    await page.keyboard.press("p");
    await page.locator('.mms-pens button[title="Fosforlu kalem"]').tap();
    await page.locator('.mms-pens button[title="Yalnızca düz çizgi"]').tap();
    await stroke(await onPdf(70, 150), await onPdf(360, 185));
    const fitted_ = (await scene()).at(-1);
    check(
      "the highlighter is as thick as the text, and on its line",
      Math.abs(fitted_.strokeWidth * 2.8 - 73) < 3 &&
        fitted_.height === 0 &&
        // from where the pen came down to where it left, round ends and all
        Math.abs(fitted_.width + 73 - 290) < 8,
      JSON.stringify([fitted_.strokeWidth, fitted_.height, fitted_.points]),
    );
    await shot(`${prefix}-fitted`);
    await page.keyboard.press("Control+z");
    await page.locator('.mms-pens button[title="Yalnızca düz çizgi"]').tap();
    await page.locator('.mms-pens button[title="Tükenmez kalem"]').tap();
    await page.keyboard.press("v");
    await page.waitForTimeout(300);

    // ---- two pages side by side ----
    const before2 = JSON.stringify(
      (await scene()).map((el) => [el.id, Math.round(el.x), Math.round(el.y)]),
    );
    await openDialog();
    await choose("İki sayfa yan yana");
    await close();
    await page.waitForTimeout(600);
    await page.mouse.move(middle, 400);
    await page.mouse.wheel(0, -4000);
    await page.waitForTimeout(600);
    const [left_, right_] = [await sheet(0), await sheet(1)];
    check(
      "two pages lie side by side, and both fit",
      Math.abs(left_.y - right_.y) < 1 &&
        left_.x >= 0 &&
        right_.x > left_.x + left_.width &&
        right_.x + right_.width <= width + 1,
      `${JSON.stringify(left_)} ${JSON.stringify(right_)}`,
    );
    await shot(`${prefix}-two`);
    await page.locator(".mms-page-pill button").nth(2).tap();
    await page.waitForTimeout(400);
    check("the next row is next", (await count()) === "3 / 3", await count());
    await openDialog();
    await choose("Aşağı doğru");
    await close();
    await page.waitForTimeout(400);
    check(
      "below each other again, all is where it was",
      JSON.stringify(
        (await scene()).map((el) => [
          el.id,
          Math.round(el.x),
          Math.round(el.y),
        ]),
      ) === before2,
    );
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Control+z");
    await page.locator(".mms-page-pill button").nth(0).tap();
    await page.waitForTimeout(400);

    // ---- one page at a time ----
    const inkOf = async () => (await scene()).map((el) => [el.id, el.x, el.y]);
    const places_ = JSON.stringify(await inkOf());
    await openDialog();
    await choose("Sayfa sayfa, yana");
    await close();
    await page.waitForTimeout(500);
    const single = await page.locator('[data-page="1"]').boundingBox();
    check(
      "the page in view fits as a whole",
      (await count()) === "2 / 3" &&
        single.x >= 0 &&
        single.x + single.width <= width + 1 &&
        single.y >= 60 &&
        single.y + single.height <= page.viewportSize().height - 60,
      `${await count()} ${JSON.stringify(single)}`,
    );
    await shot(`${prefix}-single`);
    const swipe = async (by) => {
      await fingers(
        Array.from({ length: 10 }, (_, i) => [
          [middle + (by * i) / 9, 300],
          [middle + 60 + (by * i) / 9, 300],
        ]),
      );
      await page.waitForTimeout(500);
    };
    await swipe(-160);
    check("a swipe turns the page", (await count()) === "3 / 3", await count());
    await swipe(-60);
    check("a short pull at the end adds none", (await count()) === "3 / 3");
    await swipe(160);
    await swipe(160);
    check("and back", (await count()) === "1 / 3", await count());
    await swipe(160);
    check("there is nothing before the first", (await count()) === "1 / 3");
    await openDialog();
    await choose("Aşağı doğru");
    await close();
    await page.waitForTimeout(400);
    check(
      "turning pages moved nothing in the drawing",
      JSON.stringify(await inkOf()) === places_,
    );

    // ---- the panel: arranging pages, with what is on them ----
    const before = await scene();
    const total = await sheets();
    const panel = page.locator(".mms-pages-panel");
    const act = async (name) => {
      await panel.locator(`[data-page-action="${name}"]`).click();
      await page.waitForTimeout(500);
    };
    const pdfPages = async () =>
      (await scene())
        .filter((el) => el.customData?.mmsPage?.asset)
        .sort((a, b) => a.y - b.y);
    await page.locator(".mms-page-pill button").nth(1).click();
    await panel.locator('[data-thumbnail="2"] canvas').waitFor();
    await panel.locator('[data-thumbnail="2"]').click();
    await page.waitForTimeout(500);
    await shot(`${prefix}-panel`);
    if (!phone) {
      await page.mouse.click(60, 500);
      await page.waitForTimeout(200);
      check("it stays open beside the pages", await panel.isVisible());
    }
    if (!phone) {
      const free_ = await page.locator('[data-page="1"]').boundingBox();
      const { x: edge_ } = await panel.boundingBox();
      check(
        "beside the panel, the page is in the middle of the rest",
        Math.abs(free_.x + free_.width / 2 - edge_ / 2) < 12,
        `${free_.x + free_.width / 2} of ${edge_}`,
      );
    }
    const inkOn = async (id) => {
      const elements = await scene();
      const at = elements.find((el) => el.id === id);
      return elements.filter(
        (el) =>
          el.type === "freedraw" && el.y > at.y && el.y < at.y + at.height,
      ).length;
    };
    await act("move");
    const [one] = await pdfPages();
    const ink = await inkOn(one.id);
    await act("down");
    check(
      "a page moves down, with its ink",
      (await pdfPages())[1].id === one.id && (await inkOn(one.id)) === ink,
      `${ink} strokes`,
    );
    // the page that was moved, dragged back over the one before it
    const held = await panel.locator('[data-thumbnail="3"]').boundingBox();
    const target = await panel.locator('[data-thumbnail="2"]').boundingBox();
    const mid = ({ x, y, width, height }) => [x + width / 2, y + height / 2];
    await page.mouse.move(...mid(held));
    await page.mouse.down();
    await page.waitForTimeout(450);
    await page.mouse.move(...mid(target), { steps: 6 });
    await shot(`${prefix}-drag`);
    await page.mouse.up();
    await page.waitForTimeout(600);
    check(
      "a held page goes where it is dragged",
      (await pdfPages())[0].id === one.id && (await inkOn(one.id)) === ink,
    );
    await act("clear");
    check(
      "a page is cleared, and stays",
      (await inkOn(one.id)) === 0 && (await sheets()) === total,
    );
    await page.keyboard.press("Control+z");
    await page.waitForTimeout(300);
    check("which is undone at once", (await inkOn(one.id)) === ink);
    await act("down");
    await act("copy");
    check(
      "a copy has the same ink",
      (await pdfPages()).length === 3 &&
        (await scene()).filter((el) => el.type === "freedraw").length ===
          before.filter((el) => el.type === "freedraw").length + ink,
    );
    await act("turn");
    const lying = (await pdfPages()).at(-1);
    check(
      "a page turns",
      lying.customData.mmsPage.rotation === 90 && lying.width === 1124,
      JSON.stringify(lying.customData),
    );
    await shot(`${prefix}-turned`);
    check(
      "there is no filter for bookmarks before there is one",
      (await panel.locator('[data-page-action="marked"]').count()) === 0,
    );
    const lastOne = (await panel.locator("[data-corner]").count()) - 1;
    await panel.locator("[data-corner]").nth(lastOne).click();
    await page.waitForTimeout(300);
    check(
      "a page is marked in its corner, without going there",
      (await panel
        .locator("[data-corner]")
        .nth(lastOne)
        .getAttribute("aria-pressed")) === "true",
    );
    await act("marked");
    check(
      "bookmarks can be looked for",
      (await panel.locator("[data-thumbnail]").count()) === 1,
    );
    await act("marked");
    await act("add");
    check("a page is added", (await sheets()) === total + 2, await sheets());
    await act("delete");
    await act("up");
    await page.keyboard.press("Escape");
    for (let i = 0; i < 9; i++) {
      await page.keyboard.press("Control+z");
      await page.waitForTimeout(80);
    }
    await page.waitForTimeout(400);
    const places = (elements) =>
      JSON.stringify(
        elements
          .filter((el) => el.type === "freedraw" || el.customData?.mmsPage)
          .map((el) => [el.id, el.x, el.y, el.angle, el.width])
          .sort(),
      );
    check(
      "each is one step to undo",
      places(await scene()) === places(before),
      `${(await scene()).length} of ${before.length}`,
    );
    if (await panel.isVisible()) {
      await page.locator(".mms-page-pill button").nth(1).click();
    }

    // several pages at once
    await togglePanel();
    await panel.locator('[data-page-action="select"]').click();
    await panel.locator('[data-thumbnail="2"]').click();
    await panel.locator('[data-thumbnail="3"]').click();
    await shot(`${prefix}-several`);
    const part = page.waitForEvent("download");
    await panel.locator('[data-page-action="save"]').click();
    await shot(`${prefix}-save-as`);
    await panel.locator("[data-as=pdf]").click();
    const partFile = await part;
    const partText = (await readFile(await partFile.path())).toString("latin1");
    check(
      "only these are saved as a PDF",
      partFile.suggestedFilename().endsWith("(2, 3).pdf") &&
        partText.includes("/Count 2"),
      partFile.suggestedFilename(),
    );
    const pictureSaved = page.waitForEvent("download");
    await panel.locator('[data-page-action="save"]').click();
    await panel.locator("[data-as=picture]").click();
    const picture = await pictureSaved;
    const pictureBytes = await readFile(await picture.path());
    const [pictureWidth, pictureHeight, red] = await page.evaluate(
      async (data) => {
        const bitmap = await createImageBitmap(
          await (await fetch(`data:image/png;base64,${data}`)).blob(),
        );
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(bitmap, 0, 0);
        const { data: all } = ctx.getImageData(
          0,
          0,
          bitmap.width,
          bitmap.height,
        );
        let red = 0;
        for (let i = 0; i < all.length; i += 4) {
          red += all[i] > 240 && all[i + 1] < 20 && all[i + 2] < 20 ? 1 : 0;
        }
        return [bitmap.width, bitmap.height, red];
      },
      pictureBytes.toString("base64"),
    );
    check(
      "or as one picture, with what the PDF shows",
      picture.suggestedFilename().endsWith("(2, 3).png") &&
        pictureHeight > pictureWidth &&
        red > 100_000,
      `${pictureWidth}x${pictureHeight}, ${red} red, ${pictureBytes.length} bytes`,
    );
    if (process.argv[3]) {
      await picture.saveAs(`${process.argv[3]}/${prefix}-as-picture.png`);
    }
    await panel.locator('[data-page-action="share"]').click();
    await panel.locator("[data-as=pdf]").click();
    await page.waitForFunction(() => window.shared);
    const [sharedName, sharedText] = await page.evaluate(() => window.shared);
    check(
      "or handed to another app",
      sharedName.endsWith("(2, 3).pdf") &&
        sharedText.startsWith("%PDF-") &&
        sharedText.includes("/Count 2"),
      sharedName,
    );
    await act("copy");
    check(
      "two pages are copied at once",
      (await sheets()) === total + 2 && (await pdfPages()).length === 4,
      `${await sheets()}`,
    );
    await panel.locator('[data-thumbnail="4"]').click();
    await panel.locator('[data-thumbnail="5"]').click();
    await act("delete");
    const undo = page.locator(".Toast").getByText("Geri al");
    await undo.waitFor();
    check(
      "and deleted",
      (await sheets()) === total && (await pdfPages()).length === 2,
      `${await sheets()}`,
    );
    // looking took long; what counts is the button of a deletion just made
    await page.keyboard.press("Control+z");
    await page.waitForTimeout(400);
    await shot(`${prefix}-undone`);
    for (const page of ["4", "5"]) {
      await panel.locator(`[data-thumbnail="${page}"]`).click();
    }
    await act("delete");
    await undo.click();
    await page.waitForTimeout(400);
    check("the panel stays open", await panel.isVisible());
    check(
      "a tap brings them back",
      (await sheets()) === total + 2 && (await pdfPages()).length === 4,
      `${await sheets()}`,
    );
    await page.keyboard.press("Control+Shift+z");
    await page.waitForTimeout(400);
    await panel.locator('[data-page-action="select"]').click();
    await togglePanel();

    const saved = page.waitForEvent("download");
    await openDialog();
    await shot(`${prefix}-share`);
    await page.getByText("PDF olarak kaydet").tap();
    const file = await saved;
    const bytes = await readFile(await file.path());
    const text = bytes.toString("latin1");
    check(
      "saves a PDF with the pages in use",
      file.suggestedFilename().endsWith(".pdf") &&
        text.startsWith("%PDF-") &&
        text.includes("/Count 3"),
      `${file.suggestedFilename()}, ${bytes.length} bytes`,
    );
    check(
      "its text stays text, and nothing became a picture",
      text.includes("(First page) Tj") &&
        text.includes("(Second page) Tj") &&
        !text.includes("/Subtype /Image"),
      `${bytes.length} bytes`,
    );

    // the saved file opens again, in its turn
    await page.waitForTimeout(500);
    await openDialog();
    await page.locator(".mms-pages-dialog input[data-open-pdf]").setInputFiles({
      name: "again.pdf",
      mimeType: "application/pdf",
      buffer: bytes,
    });
    await page.locator(".mms-pages-dialog").waitFor({ state: "detached" });
    await page.waitForTimeout(1500);
    check("and it opens again", (await pdfPages()).length === 5);
    await shot(`${prefix}-again`);

    await open();
    await page.waitForTimeout(700);
    check(
      "the view is remembered",
      (await sheets()) === 6,
      `${await sheets()}`,
    );
    await drawnPdf(page, 1);
    check("and the PDF, from what is stored", true);

    await openDialog();
    await page.getByText("PDF sayfalarını kaldır").tap();
    check(
      "the PDF can be removed, ink stays",
      (await scene())
        .filter((el) => el.type !== "line")
        .map((el) => el.type)
        .join() === "freedraw,freedraw",
    );
    // ---- templates of one's own ----
    const sheetsBefore = await sheets();
    await openDialog();
    await page.locator("[data-add-template]").setInputFiles({
      name: "Planım.pdf",
      mimeType: "application/pdf",
      buffer: samplePdf(),
    });
    const template = page.locator("[data-template]");
    await template.locator("img").waitFor();
    await template.locator("input").fill("Haftalık planım");
    await template.locator("input").blur();
    await page.locator('[data-template="Haftalık planım"]').waitFor();
    await page.locator(".mms-own-templates").scrollIntoViewIfNeeded();
    await shot(`${prefix}-own-templates`);
    await template.locator(".mms-own-templates__use").tap();
    await page.locator(".mms-pages-dialog").waitFor({ state: "detached" });
    await drawnPdf(page, 1);
    check(
      "a template of one's own adds its pages",
      (await sheets()) === sheetsBefore + 2 && (await pdfPages()).length === 2,
      `${sheetsBefore} → ${await sheets()}`,
    );
    await open();
    await openDialog();
    await template.locator("img").waitFor();
    check(
      "it is there the next time, by the name it got",
      (await template.locator("input").inputValue()) === "Haftalık planım",
    );
    page.once("dialog", (question) => question.accept());
    await template.locator(".mms-own-templates__remove").tap();
    await template.waitFor({ state: "detached" });
    await close();
    await page.waitForTimeout(500);
    await drawnPdf(page, 1);
    check(
      "without it the note keeps its pages",
      (await pdfPages()).length === 2,
    );
    // ---- the app was ended while a PDF was being added ----
    const whole = await sheets();
    await page.evaluate(async (size) => {
      const result = (request) =>
        new Promise((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      const db = await result(indexedDB.open("mms-documents"));
      const change = db.transaction(["documents", "assets"], "readwrite");
      const [documents, assets] = ["documents", "assets"].map((name) =>
        change.objectStore(name),
      );
      const pdf = (await result(assets.getAll())).find(
        ({ blob }) => blob.size === size,
      );
      assets.put({ ...pdf, id: "unfinished" });
      const id = localStorage.getItem("mms-open-document");
      const meta = await result(documents.get(id));
      documents.put({ ...meta, adding: "unfinished" });
      await new Promise((resolve) => (change.oncomplete = resolve));
      db.close();
    }, samplePdf().length);
    await open();
    for (let i = 0; i < 40 && (await sheets()) === whole; i++) {
      await page.waitForTimeout(250);
    }
    check(
      "adding a PDF goes on when the app was ended",
      (await sheets()) === whole + 2,
      `${whole} → ${await sheets()}`,
    );
    await page.waitForTimeout(1000);
    await open();
    await page.waitForTimeout(1500);
    check("and only once", (await sheets()) === whole + 2, await sheets());
    await shot(`${prefix}-went-on`);

    await openDialog();
    await choose("Sonsuz tuval");
    await close();
    await page.waitForTimeout(300);
    check("the infinite canvas comes back", (await sheets()) === 0);
  },
);
