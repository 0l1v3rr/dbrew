import { describe, expect, it } from "vitest";
import { readIconFile } from "@/features/connections/read-icon-file.ts";

describe("readIconFile", () => {
  it("reads an image as a data URL", async () => {
    const file = new File(["<svg/>"], "icon.svg", { type: "image/svg+xml" });

    await expect(readIconFile(file)).resolves.toMatch(/^data:image\/svg\+xml;base64,/);
  });

  it("rejects files that are not images", async () => {
    const file = new File(["hello"], "notes.txt", { type: "text/plain" });

    await expect(readIconFile(file)).rejects.toThrow("Pick an image file.");
  });

  it("rejects images larger than 512 KB", async () => {
    const file = new File([new Uint8Array(512 * 1024 + 1)], "big.png", { type: "image/png" });

    await expect(readIconFile(file)).rejects.toThrow("The icon must be 512 KB or smaller.");
  });
});
