/** The whole screen for the paper: what goes, what stays, and the ways back. */
import { PHONE, TABLET, run } from "./run.mjs";

const phone = process.argv[4] === "phone";

await run(
  phone ? PHONE : TABLET,
  async ({ page, check, open, shot, scene }) => {
    await open();
    const seen = (selector) =>
      page.locator(selector).filter({ visible: true }).count();
    const isFull = () => page.evaluate(() => !!document.fullscreenElement);
    const enter = async () => {
      if (phone) {
        await page.locator(".App-toolbar__extra-tools-trigger").tap();
        await page.getByText("Tam ekran", { exact: true }).tap();
      } else {
        await page.locator(".mms-full-screen-enter").tap();
      }
      await page.waitForTimeout(800);
    };
    const leave = page.locator(".mms-full-screen__leave");
    const toolsBefore = await page.locator(".App-toolbar").boundingBox();
    await enter();
    await shot(`full-screen${phone ? "-phone" : ""}`);
    check("the browser gives its whole screen", await isFull());
    check(
      "the menu and the way home are gone",
      (await seen(".main-menu-trigger")) === 0 &&
        (await seen(".mms-home-button")) === 0,
    );
    check(
      "the tools and undo are there",
      (await seen(".App-toolbar")) === 1 &&
        (await seen(".undo-button-container, [data-testid=button-undo]")) > 0,
    );
    const [button, tools] = await Promise.all([
      page.locator(".mms-full-screen").boundingBox(),
      page.locator(".App-toolbar").boundingBox(),
    ]);
    check(
      "the button isn't on the tools",
      button.x >= tools.x + tools.width || button.y + button.height <= tools.y,
      JSON.stringify([button, tools]),
    );
    const middle = ({ x, width }) => x + width / 2;
    check(
      "the tools stay where they were",
      Math.abs(middle(tools) - middle(toolsBefore)) < 2 &&
        tools.y === toolsBefore.y,
      JSON.stringify([toolsBefore, tools]),
    );
    await page.keyboard.press("p");
    await page.mouse.move(120, 300);
    await page.mouse.down();
    await page.mouse.move(300, 360, { steps: 8 });
    await page.mouse.up();
    check("one can write", (await scene()).length === 1);

    if (!phone) {
      const at = async () =>
        (await page.locator(".App-toolbar").boundingBox()).y;
      const pin = page.getByRole("button", { name: "Araçlar sabit kalsın" });
      const show = page.getByRole("button", { name: "Araçları göster" });
      check("pinned tools stay while one writes", (await at()) === tools.y);
      await pin.tap();
      check("not pinned, they are there until then", (await at()) === tools.y);
      await page.mouse.move(120, 420);
      await page.mouse.down();
      await page.mouse.move(300, 480, { steps: 8 });
      await page.waitForTimeout(400);
      check("and go while one writes", (await at()) < -40, await at());
      await page.mouse.up();
      check(
        "what was written is whole",
        (await scene()).length === 2 && (await scene())[1].width > 170,
        (await scene())[1]?.width,
      );
      await shot("full-screen-away");
      await show.tap();
      await page.waitForTimeout(400);
      check("a tap at the top brings them back", (await at()) === tools.y);
      check("and what asks for that goes", (await show.count()) === 0);
      await pin.tap();
    }
    await leave.tap();
    await page.waitForTimeout(500);
    check(
      "the button brings everything back",
      (await seen(".main-menu-trigger")) === 1 && !(await isFull()),
    );
    await enter();
    await page.evaluate(() => document.exitFullscreen());
    await page.waitForTimeout(500);
    check(
      "and so does the browser's own way out",
      (await seen(".main-menu-trigger")) === 1 && (await leave.count()) === 0,
    );
  },
);
