/** Somebody shows a drawing how to move, and plays it. */
import { TABLET, run } from "./run.mjs";

await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  const draw = async (key, [x1, y1], [x2, y2]) => {
    await page.keyboard.press(key);
    await page.mouse.move(x1, y1);
    await page.mouse.down();
    await page.mouse.move(x2, y2, { steps: 5 });
    await page.mouse.up();
  };
  await draw("r", [300, 200], [380, 260]);
  await draw("l", [420, 330], [820, 330]);
  await draw("o", [420, 180], [470, 230]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  const [box, line, ball] = (await scene()).map(({ id }) => id);
  const of = async (id) => (await scene()).find((el) => el.id === id);
  const stepsOf = async (id) => (await of(id)).customData?.animation;
  const panel = page.locator(".mms-behaviors");

  await page.locator(".App-toolbar__extra-tools-trigger").tap();
  await page.getByText("Davranışlar").tap();
  await panel.getByRole("tab", { name: "Animasyon" }).tap();
  await page.mouse.click(300, 230);
  await panel.getByText("Henüz bir adımı yok.").waitFor();
  await panel.getByText("Adım ekle").tap();
  await shot("animation-panel-add");
  await panel.getByText("Yaparak göster").tap();
  // it is dragged to where it should go
  const drag = async (from, to) => {
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(200);
  };
  await drag([300, 230], [600, 230]);
  await shot("animation-panel-shown");
  await panel.getByText("Bitti").tap();
  await page.waitForTimeout(300);
  const [first] = (await stepsOf(box)) ?? [];
  check(
    "where it was put is its step, and it is back",
    Math.abs(first?.by?.[0] - 300) < 2 &&
      Math.abs(first?.by?.[1]) < 2 &&
      first.at === 0 &&
      first.for === 1 &&
      Math.abs((await of(box)).x - 300) < 1,
    JSON.stringify([first, (await of(box)).x]),
  );
  // longer, by two taps
  await panel.locator('button[title="Daha uzun"]').tap();
  await panel.locator('button[title="Daha uzun"]').tap();
  check("it takes 2 s now", (await stepsOf(box))[0].for === 2);

  // ---- another one goes along a line ----
  await page.mouse.click(420, 205);
  await panel.getByText("Adım ekle").tap();
  await panel.getByText("Çizgiyi izlesin").tap();
  await page.mouse.click(600, 330);
  await page.waitForTimeout(300);
  const [follows] = (await stepsOf(ball)) ?? [];
  check(
    "the ball follows the line, once the box is there",
    follows?.along === line && follows.at === 2,
    JSON.stringify(follows),
  );
  await shot("animation-panel-steps");

  // ---- given up, nothing changes ----
  const before = JSON.stringify((await of(ball)).customData);
  await panel.getByText("Adım ekle").tap();
  await panel.getByText("Yaparak göster").tap();
  await panel.getByText("Vazgeç").tap();
  await page.waitForTimeout(200);
  check(
    "given up, it is where it was",
    JSON.stringify((await of(ball)).customData) === before &&
      Math.abs((await of(ball)).x - 420) < 1,
    (await of(ball)).x,
  );

  // ---- played ----
  await panel.getByText("Oynatılabilir yap").tap();
  const bar = page.locator("[data-scene]").first();
  await bar.waitFor();
  const range = bar.locator('input[type="range"]');
  check(
    "it is a scene that knows how long it takes",
    (await range.getAttribute("max")) === "4",
    await range.getAttribute("max"),
  );
  const frame = (await scene()).find((el) => el.type === "frame");
  check(
    "with all three in it",
    (await scene()).filter((el) => el.frameId === frame?.id).length === 3,
  );
  await range.fill("3");
  await page.waitForTimeout(300);
  await shot("animation-panel-played");
});
