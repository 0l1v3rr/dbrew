import { describe, expect, it } from "vitest";
import { copyName } from "@/features/connections/copy-name.ts";
import type { Connection } from "@/features/connections/types.ts";

function connection(database: string, name?: string): Connection {
  return {
    id: name ?? database,
    name,
    engine: "postgres",
    host: "localhost:5432",
    database,
    aiAccess: "read",
    config: {
      endpoint: { kind: "server", host: "localhost", port: 5432, ssh: null },
      authMethod: "password",
      values: { database },
      savedSecrets: [],
    },
    schema: [],
    status: "disconnected",
  };
}

describe("copyName", () => {
  it("adds copy to the name", () => {
    const original = connection("shop", "Shop Prod");

    expect(copyName(original, [original])).toBe("Shop Prod copy");
  });

  it("numbers the copy when the name is taken", () => {
    const original = connection("shop", "Shop Prod");
    const copies = [connection("shop", "Shop Prod copy"), connection("shop", "Shop Prod copy 2")];

    expect(copyName(original, [original, ...copies])).toBe("Shop Prod copy 3");
  });

  it("uses the database name of a connection without a name", () => {
    const original = connection("shop");

    expect(copyName(original, [original, connection("shop", "shop copy")])).toBe("shop copy 2");
  });
});
