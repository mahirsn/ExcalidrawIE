/** Documents: the list, saving, coming back, backups, and what must not get lost. */
import { readFile } from "node:fs/promises";

/* eslint-disable no-console */
import { PHONE, TABLET, run } from "./run.mjs";
import { drawnPdf, newCanvas, readDocument, samplePdf } from "./start.mjs";

await run(TABLET, async ({ page: first, check }) => {
  const browser = first.context().browser();
  // tabs of one browser, which share what is stored
  const context = await browser.newContext({
    ...TABLET,
    locale: "tr-TR",
    // the one of a crashed page answers no more while Playwright watches it
    serviceWorkers: "block",
  });
  let page = await context.newPage();
  page.setDefaultTimeout(15000);
  const shot = async (name) => {
    if (process.argv[3]) {
      await page.screenshot({ path: `${process.argv[3]}/${name}.png` });
    }
  };
  const scene = async () => {
    await page.waitForTimeout(700);
    return readDocument(page);
  };
  const url = process.argv[2];
  const canvas = (p = page) => p.locator("canvas.interactive");
  const cards = (p = page) => p.locator("[data-document]");
  const names = async (p = page) =>
    (await p.locator("[data-document] .mms-card__name").allTextContents()).map(
      (name) => name.trim(),
    );
  const home = async (p = page) => {
    await p.locator(".mms-home-button").click();
    await p.locator("[data-create]").waitFor();
  };
  const create = async (kind, p = page) => {
    await p.locator("[data-create]").click();
    await p.locator(`[data-new=${kind}]`).click();
    await canvas(p).waitFor();
    await p.waitForTimeout(800);
  };
  const draw = async (y = 400, p = page) => {
    await p.keyboard.press("p");
    await p.mouse.move(400, y);
    await p.mouse.down();
    await p.mouse.move(600, y + 60, { steps: 10 });
    await p.mouse.up();
  };
  const card = (name, p = page) =>
    p.locator("[data-document]", { hasText: name });
  const menu = async (name, item, p = page) => {
    await card(name, p).locator(".mms-card__more").click();
    await p.locator(".mms-sheet .mms-row", { hasText: item }).first().click();
  };
  const fill = async (value) => {
    await page.locator(".mms-sheet input").fill(value);
    await page.locator(".mms-sheet .is-primary").click();
    await page.locator(".mms-sheet").waitFor({ state: "detached" });
    await page.waitForTimeout(300);
  };
  const tools = async (item) => {
    await page.locator("[data-tools]").click();
    await page.locator(".mms-sheet .mms-row", { hasText: item }).click();
  };

  await page.goto(url, { waitUntil: "commit" });
  await page.locator("[data-create]").waitFor({ timeout: 90000 });
  await page.waitForTimeout(500);
  await shot("home-empty");
  check("it starts with an empty list", (await cards().count()) === 0);

  await create("canvas");
  await draw();
  const strokes = await scene();
  check("a drawing is saved in its document", strokes.length === 1);
  await shot("home-button");
  await home();
  await page.locator("[data-document] img").waitFor();
  check("the list has it, with a picture", (await cards().count()) === 1);

  await menu("Yeni sonsuz tuval", "Yeniden adlandır");
  await fill("Sarkaç notu");
  check("renaming", (await names()).join() === "Sarkaç notu");

  await page.locator("[data-create]").click();
  const preview = await page.locator("[data-paper=grid] svg").boundingBox();
  check(
    "the paper can be seen before it is chosen",
    preview.width > 60 && preview.height > 60,
    `${Math.round(preview.width)} × ${Math.round(preview.height)}`,
  );
  await page.locator("[data-paper=grid]").click();
  await shot("home-new");
  await page.locator("[data-new=paged]").click();
  await canvas().waitFor();
  await page.locator(".mms-page.is-grid").first().waitFor();
  check("a notebook opens with its pages", true);
  await page.waitForTimeout(800);
  check("another document is empty", (await scene()).length === 0);
  check(
    "with the pen in hand",
    (await page.locator(".mms-pens").count()) === 1,
  );
  const title = page.locator(".mms-title");
  await title.fill("Ders defteri");
  await title.press("Enter");
  await shot("title");
  await page.waitForTimeout(400);
  await page.goBack();
  // the notes come a moment after the page
  await cards().nth(1).waitFor();
  check("back leads to the list", (await cards().count()) === 2);
  check(
    "a note is renamed where it is open",
    (await names()).includes("Ders defteri"),
    (await names()).join(),
  );

  await page.locator("[data-create]").click();
  check(
    "the next notebook gets the paper of the last",
    await page.locator("[data-paper=grid] input").isChecked(),
  );
  await page.keyboard.press("Escape");
  await page.locator(".mms-sheet").waitFor({ state: "detached" });
  await card("Sarkaç notu").locator(".mms-card__open").click();
  await canvas().waitFor();
  await page.waitForTimeout(800);
  check(
    "each opens with its own settings",
    (await page.locator(".mms-page").count()) === 0,
  );
  await page.mouse.move(600, 500);
  await page.mouse.wheel(0, 240);
  await page.waitForTimeout(900);
  const scrolled = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          indexedDB.open("mms-documents").onsuccess = (event) => {
            const db = event.target.result;
            db.transaction("scenes").objectStore("scenes").getAll().onsuccess =
              (all) => {
                db.close();
                resolve(
                  Math.round(
                    all.target.result.find((s) => s.elements.length).view
                      .scrollY,
                  ),
                );
              };
          };
        }),
    );
  const at = await scrolled();
  await draw(300);
  // no closing, no hiding: as when the device dies
  await page.waitForTimeout(700);
  const cdp = await page.context().newCDPSession(page);
  cdp.send("Page.crash").catch(() => {}); // never answers
  await page.waitForTimeout(500);
  const again = await context.newPage();
  again.setDefaultTimeout(15000);
  await again.goto(url, { waitUntil: "commit" });
  const reopened = await canvas(again)
    .waitFor()
    .then(
      () => true,
      () => false,
    );
  if (!reopened) {
    page = again;
    await shot("crash");
    console.log(
      await again.evaluate(async () =>
        JSON.stringify({
          text: document.body.innerText.slice(0, 300),
          last: localStorage.getItem("mms-open-document"),
          state: window.history.state,
          locks: await navigator.locks.query(),
        }),
      ),
    );
    await card("Sarkaç notu", again).locator(".mms-card__open").click();
    await canvas(again).waitFor();
  }
  check("after a crash it goes on with the document", reopened);
  await again.waitForTimeout(800);
  check(
    "with everything that was drawn",
    (await readDocument(again)).length === 2,
  );
  page = again;
  check(
    "where it was left",
    (await scrolled()) === at,
    `${await scrolled()} / ${at}`,
  );

  await home();
  await tools("Yeni klasör");
  await fill("Fizik");
  await menu("Sarkaç notu", "Taşı");
  await page.locator(".mms-sheet .mms-row", { hasText: "Fizik" }).click();
  await page.waitForTimeout(400);
  check("moving into a folder", (await names()).join() === "Ders defteri");
  await page.locator(".mms-card.is-folder .mms-card__open").click();
  check("the folder has it", (await names()).join() === "Sarkaç notu");
  await menu("Sarkaç notu", "Favorilere ekle");
  await page.locator("[data-section=favorites]").click();
  check("favorites", (await names()).join() === "Sarkaç notu");

  // ---- favourites on top, and groups of days ----
  await page.locator("[data-section=notes]").click();
  // whatever folder they are in
  await page.locator("[type=search]").fill("r");
  const setList = async (name) => {
    await page.locator(".mms-home__filters button").last().click();
    await page.locator(".mms-sheet .mms-row", { hasText: name }).click();
    if (await page.locator(".mms-sheet").count()) {
      await page.keyboard.press("Escape");
    }
    await page.waitForTimeout(200);
  };
  await setList("Ada göre");
  const byName = await names();
  await setList("Favorileri üstte tut");
  check(
    "favorites can stay on top",
    byName[0] !== "Sarkaç notu" && (await names())[0] === "Sarkaç notu",
    `${byName.join()} → ${(await names()).join()}`,
  );
  const groups = () => page.locator(".mms-home__group").allTextContents();
  await setList("Tarihe göre grupla");
  check("names have no days", (await groups()).length === 0);
  await setList("Son değişen");
  await shot("home-groups");
  check(
    "notes are in groups of days",
    (await groups()).join() === "Favoriler,Bugün",
    (await groups()).join(),
  );
  await setList("Favorileri üstte tut");
  await setList("Tarihe göre grupla");
  check("and not any more", (await groups()).length === 0);
  await page.locator("[type=search]").fill("");
  await page.locator("[data-section=favorites]").click();
  await menu("Sarkaç notu", "Çoğalt");
  await page.waitForTimeout(400);
  await page.locator("[data-section=recent]").click();
  check("a copy is a document of its own", (await cards().count()) === 3);
  await page.locator("[type=search]").fill("sarkaç");
  check("search", (await cards().count()) === 2);
  await page.locator("[type=search]").fill("");
  await menu("Sarkaç notu (kopya)", "Çöpe at");
  await page.waitForTimeout(400);
  check("the trash takes it from the lists", (await cards().count()) === 2);
  await page.locator("[data-section=trash]").click();
  check("and has it", (await names()).join() === "Sarkaç notu (kopya)");
  await menu("Sarkaç notu (kopya)", "Kalıcı olarak sil");
  await page.locator(".mms-sheet .is-danger").click();
  await page.waitForTimeout(400);
  check("deleting for good", (await cards().count()) === 0);

  // a PDF as a document
  await page.locator("[data-section=notes]").click();
  await page.locator("[data-create]").click();
  const chooser = page.waitForEvent("filechooser");
  await page.locator("[data-new=pdf]").click();
  await (
    await chooser
  ).setFiles({
    name: "Ders notu.pdf",
    mimeType: "application/pdf",
    buffer: samplePdf(),
  });
  await canvas().waitFor();
  await page.waitForFunction(
    () =>
      document
        .querySelectorAll(".mms-page-pill button")[1]
        ?.textContent.trim() === "1 / 2",
  );
  await page.waitForTimeout(900);
  const pdf = await readDocument(page);
  check(
    "a PDF opens as a document",
    pdf.filter((el) => el.customData?.mmsPage).length === 2,
  );
  await shot("home-pdf");
  await home();
  await page.locator("[data-document] img").nth(1).waitFor();
  await shot("home");
  await page.locator(".mms-home__bar .mms-icon").first().click();
  await shot("home-list");
  await page.locator(".mms-home__bar .mms-icon").first().click();
  const usage = await page.evaluate(
    () =>
      new Promise((resolve) => {
        indexedDB.open("mms-documents").onsuccess = (event) => {
          const db = event.target.result;
          db.transaction("assets").objectStore("assets").getAll().onsuccess =
            async (all) => {
              db.close();
              const [asset] = all.target.result;
              resolve([asset.blob.size, (await asset.blob.text()).slice(0, 8)]);
            };
        };
      }),
  );
  check(
    "the PDF itself is kept as it came",
    usage[0] === samplePdf().length && usage[1] === "%PDF-1.4",
    usage.join(),
  );

  // a template of one's own, which belongs to no document
  const pagesDialog = async (p) => {
    await p.locator(".main-menu-trigger").click();
    await p.getByText("Sayfalar ve PDF").click();
    await p.locator(".mms-pages-dialog").waitFor();
  };
  await card("Ders notu").locator(".mms-card__open").click();
  await canvas().waitFor();
  await page.waitForTimeout(1000);
  await pagesDialog(page);
  await page.locator("[data-add-template]").setInputFiles({
    name: "Planım.pdf",
    mimeType: "application/pdf",
    buffer: samplePdf(),
  });
  await page.locator('[data-template="Planım"] img').waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".mms-pages-dialog").waitFor({ state: "detached" });
  await home();

  // everything into a file, and from there to another device
  const saving = page.waitForEvent("download");
  await tools("Hepsini yedekle");
  const download = await saving;
  const file = await download.path();
  check(
    "a backup",
    /^ExcalidrawIE-[\d-]+\.mmsbackup$/.test(download.suggestedFilename()),
    `${(await readFile(file)).length} bytes`,
  );
  const other = await (
    await browser.newContext({ ...PHONE, locale: "tr-TR" })
  ).newPage();
  other.setDefaultTimeout(15000);
  await other.goto(url, { waitUntil: "commit" });
  await other.locator("[data-create]").waitFor({ timeout: 60000 });
  await other.locator("[data-tools]").click();
  const restoring = other.waitForEvent("filechooser");
  await other
    .locator(".mms-sheet .mms-row", { hasText: "Yedeği geri yükle" })
    .click();
  await (
    await restoring
  ).setFiles({
    name: "a.mmsbackup",
    mimeType: "application/octet-stream",
    buffer: await readFile(file),
  });
  await other
    .locator("[role=status]", { hasText: "3 not geri geldi. Şablon: 1." })
    .waitFor();
  await other.locator("[data-document] img").nth(1).waitFor();
  check(
    "comes back on another device, with its pictures",
    (await other.locator("[data-document] img").count()) === 2,
  );
  await other.locator("[data-section=recent]").click();
  await card("Ders notu", other).locator(".mms-card__open").click();
  await canvas(other).waitFor();
  await other.waitForTimeout(1500);
  await drawnPdf(other, 1);
  check("with the pages of the PDF", true);
  const pagesOf = async () =>
    (await readDocument(other)).filter((el) => el.customData?.mmsPage).length;
  const before = await pagesOf();
  await pagesDialog(other);
  await other
    .locator('[data-template="Planım"] .mms-own-templates__use')
    .click();
  await other.locator(".mms-pages-dialog").waitFor({ state: "detached" });
  await other.waitForTimeout(1200);
  const after = await pagesOf();
  check(
    "and the template, whose pages can be added there",
    after === before + 2,
    `${before} → ${after}`,
  );
  await other.locator(".mms-home-button").click();
  await other.locator("[data-create]").waitFor();
  await other.waitForTimeout(800);
  if (process.argv[3]) {
    await other.screenshot({ path: `${process.argv[3]}/home-phone.png` });
    await other.locator("[data-create]").click();
    await other.screenshot({ path: `${process.argv[3]}/home-phone-new.png` });
  }
  await other.context().close();

  // the last tab to open a document has it
  await card("Ders defteri").locator(".mms-card__open").click();
  await canvas().waitFor();
  await draw();
  await page.waitForTimeout(900);
  const second = await context.newPage();
  second.setDefaultTimeout(15000);
  await second.goto(url, { waitUntil: "commit" });
  await second.locator("[data-create]").waitFor();
  check("a second tab leaves the first alone", (await canvas().count()) === 1);
  await card("Ders defteri", second).locator(".mms-card__open").click();
  await canvas(second).waitFor();
  await page.locator(".mms-home [role=status]").waitFor();
  check("a document is open in one tab only", (await canvas().count()) === 0);
  await second.waitForTimeout(800);
  check("nothing of it got lost", (await readDocument(second)).length === 1);

  // a link that comes while a document is open
  await second.evaluate(() => {
    window.location.hash = "#room=0123456789abcdef0123,AAAAAAAAAAAAAAAAAAAAAA";
  });
  await second.waitForTimeout(3000);
  await second.locator(".mms-home-button").click();
  await second.locator("[data-create]").waitFor();
  await second.waitForTimeout(500);
  check(
    "a link gets a document of its own",
    (await names(second)).includes("Ortak çizim"),
    (await names(second)).join(),
  );
  await card("Ders defteri", second).locator(".mms-card__open").click();
  await canvas(second).waitFor();
  await second.waitForTimeout(800);
  check("and overwrites none", (await readDocument(second)).length === 1);
  check(
    "the session ended with it",
    (await second.evaluate(() => window.location.hash)) === "",
  );

  // who used the app before there were documents
  const old = await (
    await browser.newContext({ ...TABLET, locale: "tr-TR" })
  ).newPage();
  old.setDefaultTimeout(15000);
  await old.addInitScript((elements) => {
    if (!localStorage.getItem("excalidraw")) {
      localStorage.setItem("excalidraw", elements);
    }
  }, JSON.stringify(strokes));
  await old.goto(url, { waitUntil: "commit" });
  await old.locator("[data-create]").waitFor({ timeout: 60000 });
  check(
    "the drawing from before is there",
    (await names(old)).join() === "Çizimim",
  );
  await card("Çizimim", old).locator(".mms-card__open").click();
  await canvas(old).waitFor();
  await draw(300, old);
  await old.waitForTimeout(900);
  check(
    "and what was stored stays",
    (await readDocument(old)).length === 2 &&
      (await old.evaluate(
        () => JSON.parse(localStorage.getItem("excalidraw")).length,
      )) === 1,
  );

  // no room left: it says so, and doesn't throw the drawing away
  // an empty note speaks of itself, not of Excalidraw's service
  const fresh = await (
    await browser.newContext({ ...TABLET, locale: "tr-TR" })
  ).newPage();
  fresh.setDefaultTimeout(15000);
  await fresh.goto(url, { waitUntil: "commit" });
  await newCanvas(fresh);
  await fresh.locator(".main-menu-trigger").waitFor();
  check(
    "an empty note is empty",
    (await fresh
      .locator(".welcome-screen-center, .welcome-screen-decor")
      .count()) === 0,
  );
  await fresh.locator(".main-menu-trigger").click();
  await fresh.getByText("Tercihler").waitFor();
  const links = await fresh
    .locator('a[href*="plus.excalidraw"], a[href*="app.excalidraw"]')
    .evaluateAll((all) =>
      all.filter((link) => link.checkVisibility()).map((link) => link.href),
    );
  check("nothing leads to a service that isn't ours", !links.length, links);
  await fresh.keyboard.press("Escape");
  if (process.argv[3]) {
    await fresh.screenshot({ path: `${process.argv[3]}/welcome.png` });
  }

  const full = await (
    await browser.newContext({ ...TABLET, locale: "tr-TR" })
  ).newPage();
  full.setDefaultTimeout(15000);
  await full.goto(url, { waitUntil: "commit" });
  await newCanvas(full);
  await full.waitForTimeout(800);
  await full.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    window.makeRoom = () => {
      IDBObjectStore.prototype.put = put;
    };
    IDBObjectStore.prototype.put = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await draw(300, full);
  await full.locator(".Toast", { hasText: "kaydedilemiyor" }).waitFor();
  check("a full device is told", true);
  await full.evaluate(() => window.makeRoom());
  await full.waitForTimeout(4000);
  check(
    "and saved once there is room",
    (await readDocument(full)).length === 1,
  );
});
