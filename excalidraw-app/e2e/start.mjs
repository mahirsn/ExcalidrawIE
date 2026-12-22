/** Makes a new infinite canvas from the list of documents. */
export const newCanvas = async (page) => {
  await page.locator("[data-create]").click({ timeout: 90000 });
  await page.locator("[data-new=canvas]").click();
  await page.waitForSelector("canvas.interactive", { timeout: 60000 });
};

/** What is saved of the document opened last. */
export const readDocument = (page) =>
  page.evaluate(async () => {
    const result = (request) =>
      new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const db = await result(indexedDB.open("mms-documents"));
    const read = (name) => db.transaction(name).objectStore(name);
    const [last] = (await result(read("documents").getAll())).sort(
      (a, b) => b.openedAt - a.openedAt,
    );
    const scene = last && (await result(read("scenes").get(last.id)));
    db.close();
    return scene?.elements ?? [];
  });

/** A PDF with an A4 page and a landscape one, with text in a font it lacks. */
export const samplePdf = () => {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 2 /Kids [3 0 R 5 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F 7 0 R >> >> >>",
    "BT /F 48 Tf 60 700 Td (First page) Tj ET 1 0 0 rg 60 300 200 200 re f",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Contents 6 0 R /Resources << /Font << /F 7 0 R >> >> >>",
    "BT /F 48 Tf 60 400 Td (Second page) Tj ET",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let text = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const at = text.length;
    const stream = body.startsWith("BT");
    text += `${i + 1} 0 obj\n${
      stream ? `<< /Length ${body.length} >>\nstream\n${body}\nendstream` : body
    }\nendobj\n`;
    return at;
  });
  const xref = text.length;
  text += `xref\n0 8\n0000000000 65535 f \n${offsets
    .map((at) => `${String(at).padStart(10, "0")} 00000 n \n`)
    .join("")}trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(text, "latin1");
};
