/** The update notice, with the Android app and GitHub played by the test. */
import { PHONE, run } from "./run.mjs";

await run(PHONE, async ({ page, check, open, shot }) => {
  await page.route("https://api.github.com/**", (route) =>
    route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: {
        body: "### Features\n- One new thing\n\n### Download\n- Android: `x.apk`\n",
      },
    }),
  );
  await open();
  check(
    "nothing in a browser",
    (await page.locator(".mms-update").count()) === 0,
  );

  const release = (latest) =>
    page.addInitScript((version) => {
      window.latest = version;
    }, latest);
  await release("9.1.0");
  await page.addInitScript(() => {
    window.calls = [];
    window.chunks = [];
    window.Capacitor = {
      isNativePlatform: () => true,
      addListener: (_plugin, event, listener) => {
        if (event === "progress") {
          window.progress = listener;
        }
        return { remove() {} };
      },
      nativePromise: (_plugin, method, options) => {
        window.calls.push(method);
        if (method === "installUpdate") {
          return new Promise((resolve) => (window.downloaded = resolve));
        }
        if (method === "write") {
          window.chunks.push(options);
        }
        if (method === "save") {
          window.saved = options;
        }
        return Promise.resolve(
          method === "getInfo"
            ? { version: "0.4.0" }
            : method === "getLatest"
            ? { version: window.latest }
            : {},
        );
      },
    };
  });
  await open();
  const notice = page.locator(".mms-update");
  await notice.waitFor();
  check(
    "a newer version shows on the screen",
    (await notice.textContent()).includes("Yeni sürüm var: 9.1.0"),
  );
  await shot("update-notice");
  await page.locator(".mms-update__text").tap();
  const dialog = page.locator(".mms-update-dialog");
  await dialog.waitFor();
  const text = await dialog.textContent();
  check(
    "with what changed",
    text.includes("One new thing") && !text.includes("x.apk"),
  );
  await shot("update-dialog");
  await page.locator(".Dialog__close").tap();
  await notice.getByText("Güncelle", { exact: true }).tap();
  await page.evaluate(() => window.progress({ percent: 42 }));
  await page.waitForTimeout(200);
  check("downloading shows", (await notice.textContent()).includes("%42"));
  await page.evaluate(() => window.downloaded({}));
  await page.waitForTimeout(200);
  check("then the installer", (await notice.textContent()).includes("onayla"));
  await notice.getByText("Sonra").tap();
  check("Later hides it", (await notice.count()) === 0);
  await open();
  await page.waitForTimeout(500);
  check("and it stays hidden", (await notice.count()) === 0);
  await page.locator(".main-menu-trigger").tap();
  await page.getByText("Tercihler", { exact: true }).tap();
  await page.getByText("Uygulama güncellemeleri").tap();
  await page.getByText("Güncelle", { exact: true }).waitFor();
  await release("0.4.0");
  await open();
  await page.locator(".main-menu-trigger").tap();
  await page.getByText("Tercihler", { exact: true }).tap();
  await page.getByText("Uygulama güncellemeleri").tap();
  await page.getByText("En yeni sürüm yüklü.").waitFor();
  check("the menu says when it is up to date", true);
  await page.keyboard.press("Escape");

  // files made by the page go to the app, in order and whole
  const same = await page.evaluate(async () => {
    const bytes = new Uint8Array(1_000_000).map((_, i) => i % 251);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
    link.download = "a.png";
    link.click();
    while (!window.saved) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const got = window.chunks.flatMap(({ data }) =>
      Array.from(atob(data), (char) => char.charCodeAt(0)),
    );
    return (
      window.chunks.map(({ append }) => append).join() === "false,true" &&
      window.saved.name === "a.png" &&
      window.saved.type === "image/png" &&
      got.length === bytes.length &&
      got.every((byte, i) => byte === bytes[i])
    );
  });
  check("saving goes through the app", same);
});
