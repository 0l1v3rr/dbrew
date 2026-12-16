import { describe, expect, it } from "vitest";
import { type SqlTable, tableForQualifier } from "@/components/sql-editor/sql-completions.ts";

const tables: SqlTable[] = [
  { name: "customers", columns: [{ name: "id", type: "bigint" }] },
  { name: "orders", columns: [{ name: "customer_id", type: "bigint" }] },
];

describe("tableForQualifier", () => {
  it("resolves a table name used as qualifier", () => {
    expect(tableForQualifier("select orders.", "orders", tables)?.name).toBe("orders");
  });

  it.each([
    ["an alias", "select o. from orders o", "o", "orders"],
    ["an alias with as", "select c. from customers as c", "c", "customers"],
    ["a schema-qualified table", "select o. from public.orders o", "o", "orders"],
    [
      "a joined alias",
      "select c. from orders o join customers c on c.id = o.customer_id",
      "c",
      "customers",
    ],
  ])("resolves %s", (_, statement, qualifier, expected) => {
    expect(tableForQualifier(statement, qualifier, tables)?.name).toBe(expected);
  });

  it("does not treat a keyword after the table as an alias", () => {
    expect(tableForQualifier("select where. from orders where", "where", tables)).toBeUndefined();
  });

  it("returns nothing for an unknown qualifier", () => {
    expect(tableForQualifier("select x. from orders o", "x", tables)).toBeUndefined();
  });
});
