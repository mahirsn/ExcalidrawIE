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
export const samplePdf = (
  more = "",
  first = "BT /F 48 Tf 60 700 Td (First page) Tj ET 1 0 0 rg 60 300 200 200 re f",
) => {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 2 /Kids [3 0 R 5 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F 7 0 R >> >> " +
      `${more} >>`,
    first,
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

/** The same, with links: to the second page, to the web and to a script. */
export const linkedPdf = () => {
  const link = (y, action) =>
    `<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [60 ${y} 300 ${
      y + 50
    }] ${action} >>`;
  return samplePdf(
    `/Annots [${[
      link(690, "/Dest [5 0 R /XYZ 0 440 null]"),
      link(600, "/A << /S /URI /URI (https://example.com/kitap) >>"),
      link(510, "/A << /S /URI /URI (javascript:window.hacked=1) >>"),
    ].join(" ")}]`,
  );
};

/** Waits until so many pages of the sample PDF are drawn: its red square. */
export const drawnPdf = (page, count) =>
  page.waitForFunction(
    (count) =>
      [...document.querySelectorAll(".mms-page__pdf canvas")].filter(
        (canvas) => {
          const { width, height } = canvas;
          const [r, g] = canvas
            .getContext("2d")
            .getImageData(width * 0.25, height * 0.55, 1, 1).data;
          return r > 200 && g < 60;
        },
      ).length >= count,
    count,
  );

/** A PDF with `count` pages of text and lines, as a book has them. */
export const bookPdf = (count) => {
  const parts = ["%PDF-1.4\n"];
  const offsets = [];
  let length = parts[0].length;
  const add = (body) => {
    const text = `${offsets.length + 1} 0 obj\n${body}\nendobj\n`;
    offsets.push(length);
    length += text.length;
    parts.push(text);
  };
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(
    `<< /Type /Pages /Count ${count} /Kids [${Array.from(
      { length: count },
      (_, i) => `${4 + i * 2} 0 R`,
    ).join(" ")}] >>`,
  );
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  for (let i = 0; i < count; i++) {
    const lines = Array.from(
      { length: 45 },
      (_, n) =>
        `(Page ${i + 1} line ${
          n + 1
        }: the period of a pendulum depends on its length and on gravity) Tj T*`,
    ).join("\n");
    const curves = Array.from(
      { length: 60 },
      (_, n) => `${60 + n * 8} 60 m ${64 + n * 8} ${70 + ((n * 7) % 30)} l S`,
    ).join("\n");
    const stream = `BT /F 10 Tf 15 TL 60 780 Td\n${lines}\nET\n0.2 0.4 0.9 RG\n${curves}`;
    add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${
        5 + i * 2
      } 0 R /Resources << /Font << /F 3 0 R >> >> >>`,
    );
    add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  }
  const xref = length;
  parts.push(
    `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets
      .map((at) => `${String(at).padStart(10, "0")} 00000 n \n`)
      .join("")}trailer\n<< /Size ${
      offsets.length + 1
    } /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
  );
  return Buffer.from(parts.join(""), "latin1");
};
