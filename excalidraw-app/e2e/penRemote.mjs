/** An S Pen away from the screen, with the Android app played by the test. */
import { TABLET, run } from "./run.mjs";
import { drawnPdf, samplePdf } from "./start.mjs";

await run(TABLET, async ({ page, check, open, scene, stroke }) => {
  await page.addInitScript(() => {
    window.heard = [];
    window.Capacitor = {
      isNativePlatform: () => true,
      addListener: (_plugin, event, listener) => {
        const entry = { event, listener };
        window.heard.push(entry);
        return {
          remove: () => {
            window.heard = window.heard.filter((other) => other !== entry);
          },
        };
      },
      nativePromise: () => Promise.resolve({ version: "99.0.0" }),
    };
  });
  await open();
  const act = async (action) => {
    await page.evaluate((action) => {
      for (const { event, listener } of window.heard) {
        if (event === "pen") {
          listener({ action });
        }
      }
    }, action);
    await page.waitForTimeout(500);
  };
  const tool = () =>
    page
      .locator(
        ".App-toolbar [aria-pressed=true]:not([data-testid=toolbar-lock])",
      )
      .first()
      .getAttribute("data-testid");
  const pen = () =>
    page
      .locator('.mms-pens > button[aria-pressed="true"]')
      .first()
      .getAttribute("title");
  const zoom = () => page.locator(".zoom-menu-trigger").textContent();

  await act("nextPen");
  check(
    "the button takes the pen up",
    (await tool()) === "toolbar-freedraw" && (await pen()) === "Tükenmez kalem",
    await pen(),
  );
  await act("nextPen");
  const second = await pen();
  await act("previousPen");
  check(
    "and then the next one, and the one before",
    second !== "Tükenmez kalem" && (await pen()) === "Tükenmez kalem",
    second,
  );
  await act("eraser");
  const erasing = await tool();
  await act("eraser");
  check(
    "eraser and back",
    erasing === "toolbar-eraser" && (await tool()) === "toolbar-freedraw",
  );
  await stroke([400, 300], [600, 380]);
  const drawn = (await scene()).length;
  await act("undo");
  const undone = (await scene()).length;
  await act("redo");
  check(
    "undo and redo",
    drawn === 1 && undone === 0 && (await scene()).length === 1,
    `${drawn}, ${undone}`,
  );
  const before = await zoom();
  await act("zoomIn");
  const nearer = await zoom();
  await act("zoomOut");
  check(
    "nearer and back",
    nearer === "110%" && (await zoom()) === before,
    `${before}, ${nearer}`,
  );
  await act("alert(1)");
  check("what it doesn't know does nothing", (await scene()).length === 1);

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
  const place = async () =>
    (
      await page
        .getByText(/^\d+ \/ \d+$/)
        .first()
        .textContent()
    ).trim();
  const from = await place();
  await act("nextPage");
  const next = await place();
  await act("previousPage");
  check(
    "from page to page",
    parseInt(next, 10) === parseInt(from, 10) + 1 && (await place()) === from,
    `${from}, ${next}`,
  );
});
