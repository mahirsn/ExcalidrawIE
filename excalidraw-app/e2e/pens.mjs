/** Pen types and favourites, on the screen of a phone. */
import { PHONE, run } from "./run.mjs";

await run(PHONE, async ({ page, check, open, shot, scene, stroke }) => {
  await open();
  const pen = (name) => page.locator(`.mms-pens button[title="${name}"]`);
  check(
    "no pens before drawing",
    (await page.locator(".mms-pens").count()) === 0,
  );
  await page.keyboard.press("p");
  await page.locator(".mms-pens").waitFor();
  const bar = await page.locator(".mms-pens").boundingBox();
  check(
    "the pens fit above the toolbar",
    bar.x >= 0 && bar.x + bar.width <= 384 && bar.y > 450,
    JSON.stringify(bar),
  );

  await stroke([60, 150], [200, 150]);
  await pen("Dolma kalem").tap();
  await stroke([60, 190], [200, 190]);
  await pen("Fosforlu kalem").tap();
  await stroke([60, 230], [200, 230]);
  await pen("Tükenmez kalem").tap();
  await stroke([60, 270], [200, 270]);
  const look = (el) =>
    [
      el.strokeWidth,
      el.opacity,
      el.strokeColor,
      el.strokeOptions.variability,
    ].join();
  const [first, fountain, highlighter, ballpoint] = (await scene()).map(look);
  const plain = "1,100,#1e1e1e,constant";
  check("the first stroke keeps its pen", first === plain, first);
  check("fountain", fountain === "1,100,#1e1e1e,variable", fountain);
  check("highlighter", highlighter === "8,45,#ffd43b,constant", highlighter);
  check("back to the ballpoint", ballpoint === plain, ballpoint);

  await pen("Fosforlu kalem").tap();
  await pen("Bu kalemi favorilere ekle").tap();
  await pen("Kurşun kalem").tap();
  await pen("Bu kalemi favorilere ekle").tap();
  await shot("pens-phone");
  await pen("Tükenmez kalem").tap();
  const favorite = pen("Favori: Fosforlu kalem");
  await favorite.tap();
  check(
    "a favourite is taken with one tap",
    (await favorite.getAttribute("aria-pressed")) === "true" &&
      (await pen("Fosforlu kalem").getAttribute("aria-pressed")) === "true",
  );

  // another tool gets none of the pen, and the pen comes back as it was
  await page.keyboard.press("r");
  await page.waitForTimeout(300);
  await stroke([60, 320], [160, 380]);
  const rect = (await scene()).find((el) => el.type === "rectangle");
  check(
    "a rectangle isn't drawn with the highlighter",
    rect?.opacity === 100 && rect?.strokeColor === "#1e1e1e",
    `${rect?.opacity} ${rect?.strokeColor}`,
  );
  await page.keyboard.press("p");
  await page.waitForTimeout(300);
  await stroke([60, 420], [200, 420], "right");
  await stroke([220, 150], [320, 150]);
  const last = look((await scene()).findLast((el) => el.type === "freedraw"));
  check("the pen comes back", last === highlighter, last);

  await open();
  if (!(await page.locator(".mms-pens").count())) {
    await page.keyboard.press("p");
  }
  await page.waitForTimeout(300);
  check(
    "pens and favourites are remembered",
    (await page.locator(".mms-pens__favorites button").count()) === 2 &&
      (await pen("Fosforlu kalem").getAttribute("aria-pressed")) === "true",
  );
  await pen("Bu kalemi favorilerden çıkar").tap();
  check(
    "the star removes a favourite",
    (await page.locator(".mms-pens__favorites button").count()) === 1,
  );
  await page.keyboard.press("v");
  await page.waitForTimeout(300);
  await page.keyboard.press("r");
  await stroke([220, 320], [300, 380]);
  const other = (await scene()).findLast((el) => el.type === "rectangle");
  check("other tools are right after a reload", other?.opacity === 100);
});
