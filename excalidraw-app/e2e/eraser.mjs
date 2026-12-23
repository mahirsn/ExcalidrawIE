/** The eraser for part of a stroke, on the screen of a tablet. */
import { run, TABLET } from "./run.mjs";

await run(
  TABLET,
  async ({ page, check, open, shot, scene, stroke, fingers }) => {
    await open();
    const button = (name) =>
      page.locator(`.mms-eraser button[title="${name}"]`);
    const ink = async () =>
      (await scene()).filter((el) => el.type === "freedraw" && !el.isDeleted);
    const ends = (el) => {
      const xs = el.points.map(([x]) => el.x + x);
      return [Math.min(...xs), Math.max(...xs)].map(Math.round);
    };

    await page.keyboard.press("p");
    await stroke([300, 300], [700, 300]);
    await page.keyboard.press("r");
    await stroke([300, 500], [700, 600]);
    await page.keyboard.press("p");
    const side = page.locator(".selected-shape-actions").first();
    check(
      "the pens don't cover the page with a panel",
      !(await side.isVisible()),
    );
    const pens = (name) => page.locator(`.mms-pens button[title="${name}"]`);
    await pens("Renk #e03131").tap();
    await stroke([800, 300], [900, 300]);
    check(
      "a colour is one tap away",
      (await ink()).at(-1).strokeColor === "#e03131",
    );
    await page.keyboard.press("Control+z");
    await pens("Renk #1e1e1e").tap();
    await shot("pens-tablet");
    await pens("Kalemin bütün ayarları").tap();
    check("the panel comes when asked for", await side.isVisible());
    await pens("Kalemin bütün ayarları").tap();
    const [whole] = await ink();
    check("a stroke to begin with", !!whole);

    await page.keyboard.press("e");
    await button("Yalnızca dokunduğu mürekkebi sil").waitFor();
    check(
      "whole strokes are erased unless asked otherwise",
      (await button("Çizgiyi ve şekli bütün sil").getAttribute(
        "aria-pressed",
      )) === "true",
    );
    await button("Yalnızca dokunduğu mürekkebi sil").tap();
    await button("Büyük silgi").waitFor();
    await shot("eraser-bar");

    // across the stroke and the rectangle, with the medium one: 32 pixels
    await stroke([500, 200], [500, 700]);
    let left = await ink();
    const gap = left.length === 2 ? ends(left[1])[0] - ends(left[0])[1] : 0;
    check("the stroke is cut in two", left.length === 2, left.length);
    check("the gap is as wide as the eraser", gap >= 32 && gap <= 38, gap);
    check(
      "both pieces look as the stroke did",
      left.every(
        (el) =>
          el.strokeWidth === whole.strokeWidth &&
          el.strokeColor === whole.strokeColor &&
          el.strokeOptions.variability === whole.strokeOptions.variability,
      ),
    );
    check(
      "a shape isn't ink",
      (await scene()).some((el) => el.type === "rectangle" && !el.isDeleted),
    );
    await shot("eraser-cut");

    await page.keyboard.press("Control+z");
    left = await ink();
    check(
      "one undo gives the stroke back",
      left.length === 1 &&
        left[0].id === whole.id &&
        ends(left[0]).join() === ends(whole).join(),
      left.map(ends).join(" | "),
    );
    await page.keyboard.press("Control+Shift+z");
    check("redo cuts it again", (await ink()).length === 2);
    await page.keyboard.press("Control+z");

    // the pen's button erases so too, with a pen in hand
    await page.keyboard.press("p");
    await stroke([400, 250], [400, 350], "right");
    check("the pen's button cuts", (await ink()).length === 2);
    check(
      "and draws nothing",
      (await scene()).every(
        (el) => el.type !== "freedraw" || Math.abs(el.height) < 5,
      ),
    );
    await page.keyboard.press("Control+z");

    // along the whole stroke
    await page.keyboard.press("e");
    await stroke([280, 300], [720, 300]);
    check("a stroke gone over is gone", (await ink()).length === 0);
    await page.keyboard.press("Control+z");
    check("and comes back", (await ink()).length === 1);

    // ---- what is done with writing that is selected ----
    await page.keyboard.press("v");
    await page.mouse.click(1000, 700);
    const old = (await ink())[0];
    await page.mouse.click(400, 300);
    const menu = page.locator(".mms-ink-menu");
    await menu.waitFor();
    check(
      "selected writing has a menu near it, and no panel over the page",
      // right above the line, which is at 300
      (await menu.boundingBox()).y > 180 &&
        (await menu.boundingBox()).y < 260 &&
        !(await side.isVisible()),
      JSON.stringify(await menu.boundingBox()),
    );
    await shot("ink-menu");
    await menu.locator('button[title="Renk #1971c2"]').tap();
    await menu.locator('button[title="Kalınlaştır"]').tap();
    const [changed] = await ink();
    check(
      "it gets another colour, and thicker",
      changed.strokeColor === "#1971c2" &&
        Math.abs(changed.strokeWidth / old.strokeWidth - 1.25) < 0.01,
      `${changed.strokeColor} ${old.strokeWidth} → ${changed.strokeWidth}`,
    );
    await menu.locator('button[title="Çoğalt"]').tap();
    const both = await ink();
    check(
      "it is copied beside itself",
      both.length === 2 &&
        Math.abs(both[1].x - both[0].x - 24) < 0.01 &&
        both[1].strokeColor === "#1971c2",
    );
    const ids = async () => (await ink()).map(({ id }) => id).join();
    // the copy is what is selected now
    await menu.locator('button[title="En arkaya gönder"]').tap();
    const behind = await ids();
    await menu.locator('button[title="En öne getir"]').tap();
    check(
      "it goes behind the other, and in front",
      behind === `${both[1].id},${both[0].id}` &&
        (await ids()) === `${both[0].id},${both[1].id}`,
      behind,
    );
    await shot("ink-menu-copy");
    await page.keyboard.press("Control+z");
    check("the order is undone", (await ids()) === behind);
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Control+z");
    check("and the copy", (await ink()).length === 1);
    // undoing gives the selection back
    if ((await menu.count()) === 0) {
      await page.mouse.click(400, 300);
      await menu.waitFor();
    }
    await menu.locator('button[title="Sil"]').tap();
    check(
      "and is deleted",
      (await ink()).length === 0 && (await menu.count()) === 0,
    );
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press("Control+z");
    }
    check(
      "each a step to undo",
      (await ink())[0]?.strokeColor === old.strokeColor,
    );

    // ---- cut, and pasted with a finger; this browser refuses the clipboard ----
    if ((await menu.count()) === 0) {
      await page.mouse.click(400, 300);
      await menu.waitFor();
    }
    check(
      "the clipboard can't be read here, as in the app",
      await page.evaluate(() =>
        navigator.clipboard.read().then(
          () => false,
          () => true,
        ),
      ),
    );
    const pasteAt = async (x, y) => {
      await fingers([[[x, y]]], { rest: 900 });
      await page.locator(".context-menu").getByText("Yapıştır").first().tap();
      await page.waitForTimeout(300);
    };
    await menu.locator('button[title="Kes"]').tap();
    check("what is cut is gone", (await ink()).length === 0);
    await pasteAt(900, 650);
    const pasted = await ink();
    check(
      "and is pasted where the finger was held",
      pasted.length === 1 &&
        Math.abs(pasted[0].x + 200 - 900) < 20 &&
        Math.abs(pasted[0].y - 650) < 20,
      JSON.stringify(pasted.map(({ x, y }) => [x, y])),
    );
    for (let i = 0; i < 2; i++) {
      await page.keyboard.press("Control+z");
    }
    check("both are undone", (await ink())[0]?.y === old.y);
    if ((await menu.count()) === 0) {
      await page.mouse.click(400, 300);
      await menu.waitFor();
    }
    await menu.locator('button[title="Kopyala"]').tap();
    await page.keyboard.press("e");
    await page.waitForTimeout(200);

    // ---- with a pen in hand, the finger that rests opens the menu ----
    await page.keyboard.press("p");
    await fingers(
      Array.from({ length: 8 }, (_, i) => [[900 - i * 10, 650]]),
      { rest: 800 },
    );
    check(
      "a finger that moves opens no menu",
      (await page.locator(".context-menu").count()) === 0,
    );
    const before = await ink();
    check("nor does it draw", before.length === 1);
    await pasteAt(900, 650);
    const after = await ink();
    check(
      "what was copied is pasted with the pen in hand too",
      after.length === before.length + 1,
      `${before.length} → ${after.length}`,
    );
    await page.keyboard.press("Control+z");
    check("and undone", (await ink()).length === before.length);

    // ---- writing that slopes is made level ----
    // pasting has put the pen down
    await page.keyboard.press("p");
    await page.waitForTimeout(200);
    for (let i = 0; i < 8; i++) {
      await stroke([660 + i * 30, 520 + i * 6], [666 + i * 30, 550 + i * 6]);
    }
    const slope = async () => {
      const letters = (await ink()).slice(-8);
      return letters[7].y - letters[0].y;
    };
    const sloping = await slope();
    await page.keyboard.press("v");
    await page.mouse.move(630, 490);
    await page.mouse.down();
    await page.mouse.move(920, 640, { steps: 8 });
    await page.mouse.up();
    await menu.waitFor();
    await shot("ink-sloping");
    await menu.locator('button[title="Yazıyı düzelt"]').tap();
    const level = await slope();
    await shot("ink-level");
    check(
      "sloping writing is straightened",
      sloping > 35 && Math.abs(level) < 4,
      `${sloping} → ${level}`,
    );
    await page.keyboard.press("Control+z");
    check("in one step to undo", Math.abs((await slope()) - sloping) < 0.01);
    if ((await menu.count()) === 0) {
      await page.keyboard.press("Control+Shift+z");
      await menu.waitFor();
    }
    await menu.locator('button[title="Sil"]').tap();
    check("only the letters were selected", (await ink()).length === 1);
    await page.keyboard.press("e");
    await page.waitForTimeout(200);

    // two fingers don't erase, but zoom
    const zoom = () =>
      page
        .getByText(/^\d+%$/)
        .first()
        .textContent();
    const was = await zoom();
    await fingers([
      [[480, 300]],
      [
        [480, 300],
        [560, 300],
      ],
      ...Array.from({ length: 10 }, (_, i) => [
        [480 - i * 10, 300],
        [560 + i * 10, 300],
      ]),
    ]);
    check(
      "two fingers zoom",
      (await zoom()) !== was,
      `${was} → ${await zoom()}`,
    );
    check("and erase nothing", (await ink()).length === 1);

    await button("Çizgiyi ve şekli bütün sil").tap();
    await page.keyboard.press("Control+0");
    await page.waitForTimeout(400);
    const box = (await ink())[0];
    check(
      "the drawing is still whole",
      ends(box).join() === ends(whole).join(),
    );

    // ---- from one note to another ----
    await page.locator(".mms-home-button").click();
    await page.locator("[data-create]").click();
    await page.locator("[data-new=canvas]").click();
    await page.waitForSelector("canvas.interactive");
    await page.waitForTimeout(1000);
    const empty = (await ink()).length;
    await page.keyboard.press("v");
    await shot("ink-other-note");
    // the middle has the buttons of the welcome screen
    check(
      "a corner of the new note is empty",
      await page.evaluate(() =>
        document.elementFromPoint(950, 650).matches("canvas.interactive"),
      ),
      await page.evaluate(() => {
        const { tagName, className } = document.elementFromPoint(700, 400);
        return `in the middle: ${tagName} ${className}`;
      }),
    );
    await pasteAt(950, 650);
    check(
      "writing is copied from one note to another",
      empty === 0 && (await ink()).length === 1,
      `${empty} → ${(await ink()).length}`,
    );

    await open();
    await page.keyboard.press("e");
    check(
      "the kind of eraser is remembered",
      (await button("Çizgiyi ve şekli bütün sil").getAttribute(
        "aria-pressed",
      )) === "true",
    );
  },
);
