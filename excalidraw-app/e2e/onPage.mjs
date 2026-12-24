/**
 * Scenes on pages: what is put into them stays on the paper, cancelling gives
 * the frame its size back, and one menu at a time lies over the drawing.
 */
import { TABLET, run } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot, scene, hold }) => {
  await open();
  const there = async () => (await scene()).filter((el) => !el.isDeleted);
  const framesOf = (all) => all.filter(({ type }) => type === "frame");
  const insert = async (name) => {
    await page.locator(".App-toolbar__extra-tools-trigger").click();
    await page.getByRole("menuitem", { name: "Simülasyon ekle" }).click();
    await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).click();
    await page
      .locator(".mms-sim-dialog__samples button")
      .filter({ hasText: name })
      .click();
    await page.waitForTimeout(1200);
  };
  await page.locator(".main-menu-trigger").tap();
  await page.getByText("Sayfalar ve PDF").tap();
  await page
    .locator(".mms-pages-dialog .RadioGroup__choice", { hasText: "Sayfalar" })
    .tap();
  await page.keyboard.press("Escape");
  await page.locator(".mms-page").first().waitFor();

  // ---- a sample that is wider than a page ----
  await insert("Tork dengesi");
  await shot("page-sample");
  const pageBox = () => page.locator(".mms-page").first().boundingBox();
  const onScreen = async ({ x, y, width, height }) => {
    const { scrollX, scrollY, zoom } = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("excalidraw-state")),
    );
    const [a, b] = [(x + scrollX) * zoom.value, (y + scrollY) * zoom.value];
    return [a, b, a + width * zoom.value, b + height * zoom.value];
  };
  const isOnPaper = async (all) => {
    const { x, y, width, height } = await pageBox();
    const boxes = await Promise.all(all.map(onScreen));
    return boxes.every(
      ([left, top, right, bottom]) =>
        left >= x - 1 &&
        top >= y - 1 &&
        right <= x + width + 1 &&
        bottom <= y + height + 1,
    );
  };
  await page.waitForTimeout(500);
  const [frame] = framesOf(await there());
  check(
    "a wide sample is on the first page, with its controls",
    await isOnPaper([
      frame,
      ...(await there()).filter(({ customData }) => customData?.control),
    ]),
    JSON.stringify([await onScreen(frame), await pageBox()]),
  );

  check(
    "it ends above the buttons at the bottom",
    (await onScreen(frame))[3] <= 800 - 60,
    JSON.stringify(await onScreen(frame)),
  );

  // ---- controls that are added, and cancelled ----
  await page.keyboard.press("v");
  const bar = page.locator("[data-scene]").first();
  const named = (name) => bar.getByRole("button", { name, exact: true });
  await named("Simülasyon ayarları").tap();
  await named("Simülasyonu düzenle").tap();
  for (const kind of ["Grafik", "Tablo"]) {
    await named("Kontrol ekle").tap();
    await named(kind).tap();
    await page.waitForTimeout(400);
  }
  await shot("page-added");
  const boxes = (await there()).filter(({ customData }) => customData?.control);
  check(
    "each has some room, and the last one is seen",
    boxes.every((a, i) =>
      boxes
        .slice(i + 1)
        .every(
          (b) =>
            a.x + a.width + 5 < b.x ||
            b.x + b.width + 5 < a.x ||
            a.y + a.height + 5 < b.y ||
            b.y + b.height + 5 < a.y,
        ),
    ) && (await onScreen(boxes[boxes.length - 1]))[3] < 740,
  );
  const grown = (await there()).find(({ id }) => id === frame.id);
  check(
    "a frame on a page grows downwards for them",
    grown.width === frame.width && grown.height > frame.height,
    `${frame.width}×${frame.height} ${grown.width}×${grown.height}`,
  );
  await named("Vazgeç").tap();
  await page.waitForTimeout(400);
  const back = (await there()).find(({ id }) => id === frame.id);
  check(
    "cancelling gives it its size back",
    back.width === frame.width && back.height === frame.height,
    `${back.width}×${back.height}`,
  );

  // ---- menus ----
  await named("Simülasyon ayarları").tap();
  const more = page.locator(".mms-scene-bar__more");
  check("its settings open", (await more.count()) === 1);
  const { x, y, height } = await pageBox();
  await page.touchscreen.tap(x + 6, Math.min(y + height - 6, 700));
  await page.waitForTimeout(300);
  check("a tap beside them closes them", (await more.count()) === 0);
  await named("Simülasyon ayarları").tap();
  const [menu, own] = [
    await more.boundingBox(),
    await page.locator(".mms-scene-bar").boundingBox(),
  ];
  check(
    "they are within the screen, and not over their button",
    menu.x >= 0 &&
      menu.y >= 0 &&
      menu.x + menu.width <= 1200 &&
      menu.y + menu.height <= 800 &&
      (menu.y >= own.y + own.height || menu.y + menu.height <= own.y),
    JSON.stringify([menu, own]),
  );
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  check("Escape closes them", (await more.count()) === 0);
  await named("Simülasyon ayarları").tap();
  const wentBack = await page.evaluate(() => window.mmsBack());
  await page.waitForTimeout(200);
  check(
    "and so does Android's back button, which then has nothing left",
    wentBack &&
      (await more.count()) === 0 &&
      !(await page.evaluate(() => window.mmsBack())),
  );
  await page.locator(".App-toolbar__extra-tools-trigger").click();
  await shot("page-menu");
  check(
    "a menu of the editor lies over the bars of scenes",
    await page.evaluate(() => {
      const layer = (selector) =>
        Number(getComputedStyle(document.querySelector(selector)).zIndex);
      return layer(".mms-scene-slot") < layer(".layer-ui__wrapper");
    }),
  );

  // ---- once a pen was seen, the editor has a button for it at the left ----
  await page.keyboard.press("Escape");
  await page.keyboard.press("p");
  await page.waitForTimeout(300);
  await hold([
    [x + 30, 690],
    [x + 60, 696],
    [x + 90, 688],
  ]);
  const penButton = page.locator(".ToolIcon__penMode").first();
  check("the button for pens is there", await penButton.isVisible());
  await page.keyboard.press("v");
  await named("Simülasyon ayarları").tap();
  await named("Simülasyonu düzenle").tap();
  await named("Kontrol ekle").tap();
  await named("Tablo").tap();
  const panel = page.locator(".mms-control");
  await panel.waitFor();
  await page.waitForTimeout(400);
  await shot("page-pen");
  const [a, b] = [
    await panel.boundingBox(),
    (await penButton.isVisible()) ? await penButton.boundingBox() : null,
  ];
  check(
    "it doesn't lie over the panel of a control",
    !b ||
      b.x >= a.x + a.width ||
      b.x + b.width <= a.x ||
      b.y >= a.y + a.height ||
      b.y + b.height <= a.y,
    JSON.stringify([a, b]),
  );
});
