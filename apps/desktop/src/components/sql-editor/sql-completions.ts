export type SqlColumn = {
  name: string;
  type: string;
};

export type SqlTable = {
  name: string;
  columns: readonly SqlColumn[];
};

const tableReference =
  /\b(?:from|join|update|into)\s+([A-Za-z_][\w.]*)(?:\s+(?:as\s+)?([A-Za-z_]\w*))?/gi;

const notAliases = new Set([
  "cross",
  "full",
  "group",
  "having",
  "inner",
  "join",
  "left",
  "limit",
  "natural",
  "on",
  "order",
  "outer",
  "right",
  "set",
  "union",
  "using",
  "values",
  "where",
]);

function findTable(tables: readonly SqlTable[], name: string): SqlTable | undefined {
  const bare = name.split(".").at(-1)?.toLowerCase();

  return tables.find((table) => table.name.toLowerCase() === bare);
}

export function tableForQualifier(
  statement: string,
  qualifier: string,
  tables: readonly SqlTable[],
): SqlTable | undefined {
  const direct = findTable(tables, qualifier);

  if (direct) {
    return direct;
  }

  const wanted = qualifier.toLowerCase();

  for (const match of statement.matchAll(tableReference)) {
    const [, tableName, alias] = match;
    const normalizedAlias = alias?.toLowerCase();

    if (tableName && normalizedAlias === wanted && !notAliases.has(normalizedAlias)) {
      return findTable(tables, tableName);
    }
  }

  return undefined;
}
