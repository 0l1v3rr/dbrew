import { describe, expect, it } from "vitest";
import { addToLayout } from "@/features/connections/add-to-layout.ts";

describe("addToLayout", () => {
  it("puts a new connection below the one it follows in the store", () => {
    const next = addToLayout({ shop: ["a", "b"] }, { shop: ["a", "new", "b"] });

    expect(next).toEqual({ shop: ["a", "new", "b"] });
  });

  it("keeps the order and the places the user is just changing", () => {
    const next = addToLayout({ shop: ["b"], blog: ["a"] }, { shop: ["a", "new", "b"], blog: [] });

    expect(next).toEqual({ shop: ["b", "new"], blog: ["a"] });
  });

  it("adds a new project with its connections", () => {
    const next = addToLayout({ shop: ["a"] }, { shop: ["a"], blog: ["c", "d"] });

    expect(next).toEqual({ shop: ["a"], blog: ["c", "d"] });
  });
});
