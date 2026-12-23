/* eslint-disable no-script-url */
import { safeUrl, urlLabel } from "./linkUrl";

describe("where links may lead", () => {
  it("is the web, a mail or a call", () => {
    expect(safeUrl("https://example.com/a")).toBe("https://example.com/a");
    expect(safeUrl("mailto:a@example.com")).toBe("mailto:a@example.com");
    expect(safeUrl("tel:+901234")).toBe("tel:+901234");
  });

  it("is nothing that runs or reads files", () => {
    for (const address of [
      "javascript:alert(1)",
      " JaVaScript:alert(1)",
      "data:text/html,hi",
      "file:///etc/passwd",
      "intent://x#Intent;end",
      "blob:https://example.com/1",
      "chapter 2",
      "",
      undefined,
    ]) {
      expect(safeUrl(address)).toBe(null);
    }
  });

  it("can be read before it is opened", () => {
    expect(urlLabel("https://example.com/")).toBe("example.com");
    expect(urlLabel("https://good.com@bad.com/")).toBe("bad.com");
    expect(urlLabel("mailto:a@example.com")).toBe("a@example.com");
    expect(urlLabel(`https://example.com/${"x".repeat(50)}`)).toBe(
      `example.com/${"x".repeat(22)}…`,
    );
    expect(urlLabel("https://example.com/%E0%A4%A")).toBe(
      "example.com/%E0%A4%A",
    );
  });
});
