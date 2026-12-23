import { describe, expect, it } from "vitest";

import { rememberCopied } from "./clipboard";

describe("what was copied", () => {
  it("is pasted where the clipboard may not be read", async () => {
    const refused = new Error("NotAllowedError");
    const clipboard = {
      writeText: () => Promise.reject(refused),
      readText: () => Promise.reject(refused),
    };
    rememberCopied(clipboard);
    await expect(clipboard.readText()).rejects.toBe(refused);
    await expect((clipboard as any).writeText("ink")).rejects.toBe(refused);
    await expect(clipboard.readText()).resolves.toBe("ink");
  });

  it("gives way to the real clipboard", async () => {
    const clipboard = {
      writeText: () => Promise.resolve(),
      readText: () => Promise.resolve("from elsewhere"),
    };
    rememberCopied(clipboard);
    await (clipboard as any).writeText("ink");
    await expect(clipboard.readText()).resolves.toBe("from elsewhere");
  });
});
