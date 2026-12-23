import { composePdf, pageMatrix } from "./pdfCompose";
import { degrees, PDFDocument } from "./pdflib";

const apply = (
  [a, b, c, d, e, f]: ReturnType<typeof pageMatrix>,
  x: number,
  y: number,
) => [a * x + c * y + e, b * x + d * y + f];

const box = { x: 10, y: 20, width: 600, height: 800 };

describe("from the page as it is seen to where a PDF draws", () => {
  it("finds the corner at the top left, however the page is turned", () => {
    expect(apply(pageMatrix(box, 0, 300), 0, 0)).toEqual([10, 820]);
    expect(apply(pageMatrix(box, 90, 400), 0, 0)).toEqual([10, 20]);
    expect(apply(pageMatrix(box, 180, 300), 0, 0)).toEqual([610, 20]);
    expect(apply(pageMatrix(box, 270, 400), 0, 0)).toEqual([610, 820]);
  });

  it("and the one at the bottom right", () => {
    expect(apply(pageMatrix(box, 0, 300), 300, 400)).toEqual([610, 20]);
    expect(apply(pageMatrix(box, 90, 400), 400, 300)).toEqual([610, 820]);
    expect(apply(pageMatrix(box, 180, 300), 300, 400)).toEqual([10, 820]);
    expect(apply(pageMatrix(box, 270, 400), 400, 300)).toEqual([10, 20]);
  });
});

describe("a PDF from pages of others", () => {
  const source = async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage([600, 800]);
    pdf.addPage([400, 300]).setRotation(degrees(90));
    return pdf.save();
  };
  const ink = {
    kind: "ink",
    path: "M 0 0 L 10 0 L 10 10 Z",
    matrix: [1, 0, 0, 1, 50, 60],
    color: [1, 0, 0],
    opacity: 0.5,
  } as const;

  it("keeps their size and turns them, one of them twice", async () => {
    let opened = 0;
    const page = (number: number, rotation: number) =>
      ({ kind: "pdf", asset: "a", number, rotation } as const);
    const pdf = await composePdf(
      [
        page(2, 270),
        { kind: "paper", width: 800, height: 400, lines: null },
        page(1, 90),
        page(2, 0),
      ],
      () => {
        opened++;
        return source();
      },
    );
    for (let i = 0; i < 4; i++) {
      pdf.add({ width: 800, tint: i ? null : [1, 1, 0.9], layers: [ink] });
    }
    const saved = await PDFDocument.load(await pdf.save());
    expect(opened).toBe(1);
    expect(
      saved
        .getPages()
        .map((page) => [
          page.getWidth(),
          page.getHeight(),
          page.getRotation().angle,
        ]),
    ).toEqual([
      [400, 300, 0],
      [600, 300, 0],
      [600, 800, 90],
      [400, 300, 90],
    ]);
  });

  it("doesn't take what isn't a PDF", async () => {
    const page = { kind: "pdf", asset: "a", number: 1, rotation: 0 } as const;
    await expect(
      composePdf([page], async () => new Uint8Array([1, 2, 3])),
    ).rejects.toThrow();
  });
});
