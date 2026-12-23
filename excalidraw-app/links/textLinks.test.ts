/* eslint-disable no-script-url */
import { findLinks, unwrap } from "./textLinks";

const urls = (text: string) => findLinks(text).map(({ url }) => url);

describe("addresses in what was typed", () => {
  it("are of the web", () => {
    expect(
      urls("Bak: https://example.com/a?b=1, sonra (www.test.org)."),
    ).toEqual(["https://example.com/a?b=1", "https://www.test.org/"]);
    expect(urls("example.com ve mail.example.com.tr/x")).toEqual([
      "https://example.com/",
      "https://mail.example.com.tr/x",
    ]);
    expect(urls("https://tr.wikipedia.org/wiki/Ay_(uydu)")).toEqual([
      "https://tr.wikipedia.org/wiki/Ay_(uydu)",
    ]);
  });

  it("are of mail, and to call", () => {
    expect(urls("https://a.com@b.com/")).toEqual(["https://a.com@b.com/"]);
    expect(urls("Yaz: ali@example.com!")).toEqual(["mailto:ali@example.com"]);
    expect(urls("0212 555 01 01 veya +90 (532) 555-0101")).toEqual([
      "tel:02125550101",
      "tel:+905325550101",
    ]);
  });

  it("aren't files, sums, dates or sentences", () => {
    for (const text of [
      "main.py ve index.html",
      "v1.2.3",
      "3.14159265358979",
      "01.02.2026",
      "2026-12-23",
      "1234567890123",
      "bitti.Sonra",
      "javascript:alert(1)",
    ]) {
      expect(urls(text)).toEqual([]);
    }
  });

  it("are found where the line was broken", () => {
    const typed = "bak https://example.com/uzun son";
    const wrapped = "bak\nhttps://exam\nple.com/uzun\nson";
    const [link] = findLinks(typed);
    const at = unwrap(wrapped, wrapped.indexOf("ple.com"), typed);
    expect(typed.slice(at, at + 7)).toBe("ple.com");
    expect(at >= link.from && at < link.to).toBe(true);
    expect(unwrap(wrapped, wrapped.indexOf("son"), typed) < link.to).toBe(
      false,
    );
  });
});
