/** A laboratory on a phone: large enough to read and to touch, both ways up. */
import { PHONE, run } from "./run.mjs";

const wide = process.argv[4] === "wide";
const name = wide ? "phone-scene-wide" : "phone-scene";

await run(
  wide ? { ...PHONE, viewport: { width: 750, height: 384 } } : PHONE,
  async ({ page, check, open, shot, scene }) => {
    await open();
    await page.locator(".App-toolbar__extra-tools-trigger").first().tap();
    await page.getByRole("menuitem", { name: "Simülasyon ekle" }).tap();
    await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).tap();
    await page
      .locator(".mms-sim-dialog__samples button")
      .filter({ hasText: "Eğik düzlem laboratuvarı" })
      .tap();
    const bar = page.locator("[data-scene]").first();
    await bar.waitFor();
    await page.waitForTimeout(1200);
    const document = JSON.stringify(await scene());
    const view = () =>
      page.evaluate(() => {
        const { zoom, scrollX, scrollY } = JSON.parse(
          localStorage.getItem("excalidraw-state"),
        );
        return { zoom: zoom.value, scrollX, scrollY };
      });
    const before = await view();

    await bar.getByRole("button", { name: "Büyüt" }).tap();
    const panel = page.locator(".mms-phone-view");
    const angle = panel.getByRole("slider", { name: "Eğim açısı" });
    await angle.waitFor();
    await page.waitForTimeout(1200);
    await shot(name);
    check(
      "the drawing is larger",
      (await view()).zoom > before.zoom * 1.5,
      `${before.zoom} to ${(await view()).zoom}`,
    );
    const sizes = await panel
      .locator("label > span")
      .evaluateAll((all) =>
        all.map((one) => parseFloat(getComputedStyle(one).fontSize)),
      );
    check(
      "what the controls are called can be read",
      sizes.length > 10 && Math.min(...sizes) >= 14,
      `${sizes.length}, ${Math.min(...sizes)} px`,
    );
    const box = await panel.boundingBox();
    const { width, height } = page.viewportSize();
    check(
      "the controls leave room for the drawing",
      wide
        ? box.x >= width * 0.49 && box.x + box.width <= width + 1
        : box.y >= height * 0.49 && box.y + box.height <= height + 1,
      JSON.stringify(box),
    );

    const told = panel.locator("label", { hasText: "Eğim açısı" });
    const track = await angle.boundingBox();
    const said = await told.locator("b").textContent();
    await page.touchscreen.tap(
      track.x + track.width * 0.8,
      track.y + track.height / 2,
    );
    await page.waitForTimeout(400);
    await shot(`${name}-set`);
    check(
      "the controls stay when one is set",
      await told.count(),
      (await panel.count())
        ? (await panel.innerText()).slice(0, 200)
        : (await page.locator("body").innerText()).slice(0, 300),
    );
    check(
      "a slider sets its value",
      (await told.locator("b").textContent()) !== said,
      `${said} to ${await told.locator("b").textContent()}`,
    );
    const friction = panel.getByRole("checkbox", {
      name: "Sürtünme",
      exact: true,
    });
    await friction.tap();
    await page.waitForTimeout(300);
    check("a switch is turned off", !(await friction.isChecked()));

    await panel.getByRole("tab", { name: "Ölçümler" }).tap();
    const graph = await panel.locator("canvas").first().boundingBox();
    check(
      "what is measured is one tap away",
      graph &&
        graph.y + graph.height <= height &&
        !(await panel.getByRole("slider").count()),
      JSON.stringify(graph),
    );
    const speed = panel
      .locator("div", { hasText: /^Hız/ })
      .locator("[data-phone-value]");
    const rest = await speed.first().textContent();
    await bar.getByRole("button", { name: "Oynat" }).tap();
    await page.waitForTimeout(600);
    await shot(`${name}-playing`);
    check(
      "it plays, and its values go along",
      (await speed.first().textContent()) !== rest,
      `${rest} to ${await speed.first().textContent()}`,
    );
    await bar.getByRole("button", { name: "Duraklat" }).tap();

    await bar.getByRole("button", { name: "Küçült" }).tap();
    await page.waitForTimeout(900);
    const after = await view();
    check(
      "one is back where one was",
      Object.keys(before).every(
        (key) => Math.abs(before[key] - after[key]) < 1,
      ),
      JSON.stringify([before, after]),
    );
    check(
      "the document is as it was",
      JSON.stringify(await scene()) === document,
    );

    const play = async () => {
      await bar.getByRole("button", { name: "Oynat" }).tap();
      await page.waitForTimeout(900);
      const isLarge = !!(await panel.count());
      await bar.getByRole("button", { name: "Duraklat" }).tap();
      return isLarge;
    };
    check("made small by hand, it stays small", !(await play()));
    await page.reload();
    await bar.waitFor();
    await page.waitForTimeout(1500);
    check("too small to read, it is large as it plays", await play());
  },
);
