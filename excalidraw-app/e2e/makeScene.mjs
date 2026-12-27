/**
 * The first thing that anybody tries: a ball above a line, and "make a
 * scene". On a narrow screen and in the dark, where the panel is in the way
 * most easily: what it sets up stays in sight, and its cells are seen.
 */
import { openPhysics, run } from "./run.mjs";

const SCREEN = { viewport: { width: 600, height: 960 }, hasTouch: true };

await run(SCREEN, async ({ page, check, open, shot, scene }) => {
  await open();
  await page.keyboard.press("Alt+Shift+D");
  const drag = async (key, from, to) => {
    await page.keyboard.press(key);
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(300);
  };
  await drag("l", [120, 760], [560, 760]);
  await page.keyboard.press("Escape");
  await drag("o", [372, 480], [462, 570]);
  for (const name of ["Kuvvet", "Işık", "Isı", "Devre"]) {
    const panel = await openPhysics(page, name);
    await page.waitForTimeout(300);
    const box = await panel.boundingBox();
    const hidden =
      Math.max(0, Math.min(462, box.x + box.width) - Math.max(372, box.x)) *
      Math.max(0, Math.min(570, box.y + box.height) - Math.max(480, box.y));
    check(
      `${name}: the ball is in sight beside its panel`,
      hidden <= (90 * 90) / 3 && box.height > 190,
      JSON.stringify(box),
    );
  }
  await shot("narrow-dark");
  const colors = await page.evaluate(() => {
    const of = (element) => getComputedStyle(element).backgroundColor;
    const panel = document.querySelector(".mms-behaviors");
    const cell = panel.querySelector('[role="group"] > [aria-pressed="false"]');
    return [of(panel), of(cell)];
  });
  check(
    "cells are told from the panel in the dark",
    colors[0] !== colors[1],
    colors,
  );

  const panel = await openPhysics(page, "Kuvvet");
  await panel.getByRole("button", { name: "Sahne yap" }).tap();
  const bar = page.locator("[data-scene]");
  await bar.waitFor();
  const parts = (await scene()).filter(
    (el) => !el.isDeleted && el.customData?.scenePart === el.id,
  );
  check(
    "a plain ball and the line below it are a scene",
    parts
      .map(({ type }) => type)
      .sort()
      .join() === "ellipse,line",
    parts.map(({ type }) => type).join(),
  );
  await bar.getByRole("button", { name: "Oynat" }).tap();
  await page.waitForTimeout(400);
  await bar.getByRole("button", { name: "Simülasyon ayarları" }).tap();
  await page.waitForTimeout(400);
  const settings = await page.locator(".mms-scene-bar__more").boundingBox();
  check(
    "its settings are within the screen",
    settings.x >= 0 &&
      settings.y >= 0 &&
      settings.x + settings.width <= 600 &&
      settings.y + settings.height <= 960,
    JSON.stringify(settings),
  );
  await shot("narrow-dark-settings");
  const last = page
    .locator(".mms-scene-bar__more")
    .getByRole("button", { name: "Normal çizime dönüştür" });
  await last.scrollIntoViewIfNeeded();
  const [row, help] = [
    await last.boundingBox(),
    await page.locator(".help-icon").last().boundingBox(),
  ];
  check(
    "all of them can be reached, none is squeezed or under a button",
    row.height >= 43 && settings.y + settings.height <= help.y,
    JSON.stringify({ row, help }),
  );
});
