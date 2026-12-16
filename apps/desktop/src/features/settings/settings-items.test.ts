import { describe, expect, it } from "vitest";
import { searchSettings } from "@/features/settings/settings-items.tsx";

describe("searchSettings", () => {
  it("finds settings by title, description or section", () => {
    expect(searchSettings("line numbers").map((item) => item.title)).toEqual(["Line Numbers"]);
    expect(searchSettings("github").map((item) => item.title)).toEqual(["Check for Updates"]);
    expect(searchSettings("editor").map((item) => item.title)).toEqual([
      "Font Size",
      "Line Numbers",
    ]);
  });

  it("returns nothing for an empty query", () => {
    expect(searchSettings("   ")).toEqual([]);
  });
});
