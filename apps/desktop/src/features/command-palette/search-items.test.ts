import { describe, expect, it } from "vitest";
import { searchItems } from "@/features/command-palette/search-items.ts";

const items = [
  { label: "customer_orders", detail: "Shop / public" },
  { label: "orders_archive", detail: "Shop / public" },
  { label: "orders", detail: "Shop / public" },
  { label: "orders", detail: "Staging / audit" },
  { label: "products", detail: "Orders DB / public" },
];

function found(query: string, limit = 10): string[] {
  return searchItems(items, query, limit).map(({ label, detail }) => `${detail}: ${label}`);
}

describe("searchItems", () => {
  it("puts the exact name first, then names that start with it, then the rest", () => {
    expect(found("orders")).toEqual([
      "Shop / public: orders",
      "Staging / audit: orders",
      "Shop / public: orders_archive",
      "Shop / public: customer_orders",
      "Orders DB / public: products",
    ]);
  });

  it.each(["staging orders", "audit.orders", "ORDERS Staging"])(
    "finds a table by its connection or schema with %j",
    (query) => {
      expect(found(query)).toEqual(["Staging / audit: orders"]);
    },
  );

  it("gives the first items in their order without a query", () => {
    expect(found("", 2)).toEqual([
      "Shop / public: customer_orders",
      "Shop / public: orders_archive",
    ]);
  });

  it("finds nothing when a word is nowhere", () => {
    expect(found("orders nowhere")).toEqual([]);
  });
});
