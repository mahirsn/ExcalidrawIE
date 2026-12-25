/**
 * The inclined plane laboratory as a person uses it: with sliders, switches
 * and buttons on the canvas, in a real browser. That its numbers are right is
 * tested in session.test.ts; here, that hands, eyes and the document agree.
 */
import { run, TABLET } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  await page.locator(".App-toolbar__extra-tools-trigger").click();
  await page.getByRole("menuitem", { name: "Simülasyon ekle" }).click();
  await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).click();
  await page
    .locator(".mms-sim-dialog__samples button")
    .filter({ hasText: "Eğik düzlem" })
    .click();
  const bar = page.locator("[data-scene]").first();
  await bar.waitFor();
  await page.waitForTimeout(1000);
  await shot("controls-ready");

  const there = async () => (await scene()).filter((el) => !el.isDeleted);
  const all = await there();
  const boxes = new Map(
    all
      .filter((el) => el.customData?.control)
      .map((el) => [el.customData.control.name, el]),
  );
  check("the laboratory has its controls", boxes.size === 23, boxes.size);
  check(
    "they are shapes of the drawing, and nothing is a page of its own",
    all.filter((el) => el.customData?.controlShape).length > 60 &&
      !all.some((el) => ["iframe", "embeddable"].includes(el.type)),
    all.length,
  );
  const button = (title) => bar.locator(`button[title="${title}"]`);
  const status = () => bar.getAttribute("data-status");

  /** Where a point of the canvas is on the screen. */
  const frame = all.find((el) => el.type === "frame");
  const view = await page.evaluate(() => {
    const { scrollX, scrollY, zoom } = JSON.parse(
      localStorage.getItem("excalidraw-state"),
    );
    return { scrollX, scrollY, zoom: zoom.value };
  });
  const at = (x, y) => [
    (x + view.scrollX) * view.zoom,
    (y + view.scrollY) * view.zoom,
  ];
  const middleOf = (name) => {
    const { x, y, width, height } = boxes.get(name);
    return at(x + width / 2, y + height / 2);
  };
  const tap = (name) => page.touchscreen.tap(...middleOf(name));
  /** Slides to a share of its way, as a finger does. */
  const slide = async (name, share, { hold = false } = {}) => {
    const { x, y, width, height } = boxes.get(name);
    const [px, py] = at(x + 20 + (width - 40) * share, y + height - 18);
    await page.mouse.move(...middleOf(name));
    await page.mouse.down();
    await page.mouse.move(px, py, { steps: 8 });
    if (!hold) {
      await page.mouse.up();
    }
  };
  /** What a display says, read where it is painted. */
  const live = () =>
    page.evaluate(() => {
      const canvas = document.querySelector(".mms-scene-stage");
      return canvas.toDataURL().length;
    });
  /** How many points of a colour are in a part of the frame. */
  const count = (color, box = frame) =>
    page.evaluate(
      ({ color, from, to }) => {
        const canvas = document.querySelector(".mms-scene-stage");
        const ratio = devicePixelRatio;
        const [x, y] = from.map((v) => Math.max(0, Math.round(v * ratio)));
        const { data } = canvas
          .getContext("2d")
          .getImageData(
            x,
            y,
            Math.round((to[0] - from[0]) * ratio),
            Math.round((to[1] - from[1]) * ratio),
          );
        let found = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (
            data[i + 3] > 200 &&
            color.every((part, k) => Math.abs(data[i + k] - part) < 12)
          ) {
            found++;
          }
        }
        return found;
      },
      {
        color,
        from: at(box.x, box.y),
        to: at(box.x + box.width, box.y + box.height),
      },
    );
  const field = { ...frame, width: 600, height: 520 };

  // ---- hands on the controls ----
  const before = JSON.stringify(await there());
  await button("Oynat").tap();
  await page.waitForTimeout(700);
  check("it plays", (await status()) === "playing");
  await button("Duraklat").tap();
  await shot("controls-played");
  const arrows = await count([47, 158, 68], field);
  check("the normal force is drawn", arrows > 20, arrows);
  await tap("show_normal");
  await page.waitForTimeout(200);
  const without = await count([47, 158, 68], field);
  check("and gone when that is off", without === 0, without);
  await button("Başa dön").tap();
  await page.waitForTimeout(200);
  check("its bar puts it back", (await status()) === "ready");

  // the ramp follows the slider while it is moved
  await slide("theta", 0.5, { hold: true });
  await page.waitForTimeout(200);
  await shot("controls-steep");
  await page.mouse.up();
  check("something is painted", (await live()) > 1000);
  await button("Oynat").tap();
  await page.waitForTimeout(300);
  check("and plays it with what was set", (await status()) === "playing");
  await slide("theta", 0.2, { hold: true });
  await page.waitForTimeout(400);
  const held = await page.evaluate(() =>
    document.querySelector(".mms-scene-stage").toDataURL(),
  );
  await page.waitForTimeout(300);
  check(
    "while the slope is changed it waits at the start",
    (await page.evaluate(() =>
      document.querySelector(".mms-scene-stage").toDataURL(),
    )) === held,
  );
  await page.mouse.up();
  await button("Başa dön").tap();
  check(
    "the document hears nothing of all this",
    JSON.stringify(await there()) === before,
  );
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(300);
  check(
    "nor does undo: it takes back the laboratory itself",
    (await there()).length === 0,
    (await there()).length,
  );
  await page.keyboard.press("Control+Shift+z");
  await bar.waitFor();
  await page.waitForTimeout(500);

  // ---- a control made by hand ----
  await page.keyboard.press("v");
  await button("Simülasyon ayarları").tap();
  await bar.getByRole("button", { name: "Simülasyonu düzenle" }).tap();
  await bar.getByRole("button", { name: "Kontrol ekle" }).tap();
  await shot("controls-kinds");
  await bar.getByRole("button", { name: "Kaydırıcı", exact: true }).tap();
  const panel = page.locator(".mms-control");
  await panel.waitFor();
  await panel.getByRole("button", { name: "Nesneye bağla" }).tap();
  await page.waitForTimeout(500);
  await shot("controls-pick");
  check(
    "what can be bound is marked",
    (await page.locator(".mms-scene-ties rect").count()) > 1,
  );
  const block = all.find(
    (el) => el.customData?.physics?.mass && el.type === "rectangle",
  );
  await page.touchscreen.tap(
    ...at(block.x + block.width / 2, block.y + block.height / 2),
  );
  await page.waitForTimeout(300);
  await shot("controls-properties");
  const offered = () => panel.locator(".mms-control__choices button").count();
  const ofBlock = await offered();
  const ramp = all.find(
    (el) =>
      el.type === "line" &&
      el.customData?.physics?.behaves === "stays" &&
      el.customData.physics.collides !== false,
  );
  const [from, to] = ramp.points;
  const onRamp = at(
    ramp.x + from[0] + (to[0] - from[0]) * 0.2,
    ramp.y + from[1] + (to[1] - from[1]) * 0.2,
  );
  await page.touchscreen.tap(...onRamp);
  await page.waitForTimeout(300);
  await shot("controls-several");
  const ofBoth = await offered();
  check(
    "of two things, what both have is offered",
    (await page.locator(".mms-scene-ties rect.is-chosen").count()) === 2 &&
      ofBoth > 0 &&
      ofBoth < ofBlock,
    [ofBlock, ofBoth],
  );
  await page.touchscreen.tap(...onRamp);
  await page.waitForTimeout(300);
  check("a second tap takes one out again", (await offered()) === ofBlock);
  await panel.getByRole("button", { name: /^Geri sıçrama/ }).tap();
  await page.waitForTimeout(500);
  await shot("controls-bound");
  const made = (await there()).find(
    (el) => el.customData?.control && !boxes.has(el.customData.control.name),
  );
  check(
    "it is tied to the block, with its name and range",
    made?.customData.control.bindings[0].to[0].of === block.id &&
      made.customData.control.bindings[0].to[0].property === "bounce" &&
      made.customData.control.label === "Geri sıçrama katsayısı" &&
      made.customData.control.max === 1,
    JSON.stringify(made?.customData.control),
  );
  check(
    "a dashed line shows to what",
    (await page.locator(".mms-scene-ties line").count()) === 1,
  );
  await panel.locator(".mms-control__to").tap();
  await page.touchscreen.tap(
    ...at(block.x + block.width / 2, block.y + block.height / 2),
  );
  await panel
    .getByRole("button", { name: /^Kinetik sürtünme/ })
    .first()
    .tap();
  await page.waitForTimeout(500);
  await shot("controls-rebound");
  const changed = (await there()).find(({ id }) => id === made.id)?.customData
    .control;
  check(
    "a tap on what it is tied to changes that, and its range goes along",
    changed?.bindings.length === 1 &&
      changed.bindings[0].to[0].property === "friction" &&
      changed.label.includes("sürtünme"),
    JSON.stringify(changed),
  );
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  check(
    "and only while it is selected",
    (await page.locator(".mms-scene-ties line").count()) === 0,
  );
  await bar.getByRole("button", { name: "Düzenlemeyi kaydet" }).tap();

  // ---- it is all there again ----
  await open();
  await bar.waitFor();
  const again = await there();
  check(
    "opened again, all is as it was",
    again.filter((el) => el.customData?.control).length === boxes.size + 1,
  );
});
