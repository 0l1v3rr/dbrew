export type SqlStatement = {
  text: string;
  start: number;
  end: number;
};

const dollarQuoteTag = /^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/;

function skipQuoted(sql: string, from: number, quote: string): number {
  let index = from + 1;

  while (index < sql.length) {
    if (sql.charAt(index) === quote) {
      if (sql.charAt(index + 1) !== quote) {
        return index + 1;
      }
      index += 2;
    } else {
      index += 1;
    }
  }

  return sql.length;
}

function isBlankLineAfter(sql: string, newline: number): boolean {
  let index = newline + 1;

  while (index < sql.length && " \t\r".includes(sql.charAt(index))) {
    index += 1;
  }

  return sql.charAt(index) === "\n";
}

export function splitStatements(sql: string): SqlStatement[] {
  const statements: SqlStatement[] = [];
  let start = -1;
  let end = -1;
  let index = 0;

  const flush = (): void => {
    if (start !== -1) {
      statements.push({ text: sql.slice(start, end), start, end });
    }
    start = -1;
    end = -1;
  };

  while (index < sql.length) {
    const char = sql.charAt(index);
    const next = sql.charAt(index + 1);

    if (char === "-" && next === "-") {
      const newline = sql.indexOf("\n", index);
      index = newline === -1 ? sql.length : newline;
      continue;
    }

    if (char === "/" && next === "*") {
      const close = sql.indexOf("*/", index + 2);
      index = close === -1 ? sql.length : close + 2;
      continue;
    }

    if (char === ";") {
      flush();
      index += 1;
      continue;
    }

    if (char === "\n" && start !== -1 && isBlankLineAfter(sql, index)) {
      flush();
      index += 1;
      continue;
    }

    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    if (start === -1) {
      start = index;
    }

    if (char === "'" || char === '"' || char === "`") {
      index = skipQuoted(sql, index, char);
    } else if (char === "$" && dollarQuoteTag.test(sql.slice(index))) {
      const tag = dollarQuoteTag.exec(sql.slice(index))?.[0] ?? "$$";
      const close = sql.indexOf(tag, index + tag.length);
      index = close === -1 ? sql.length : close + tag.length;
    } else {
      index += 1;
    }

    end = index;
  }

  flush();
  return statements;
}

export function statementAtCursor(
  sql: string,
  offset: number,
  split: (sql: string) => SqlStatement[] = splitStatements,
): SqlStatement | null {
  const statements = split(sql);
  const containing = statements.find(
    (statement) => statement.start <= offset && offset <= statement.end,
  );

  if (containing) {
    return containing;
  }

  const previous = statements.filter((statement) => statement.end < offset).at(-1);

  if (previous && !sql.slice(previous.end, offset).includes("\n")) {
    return previous;
  }

  const following = statements.find((statement) => statement.start > offset);

  if (following && !/\n[ \t\r]*\n/.test(sql.slice(offset, following.start))) {
    return following;
  }

  return previous ?? following ?? null;
}
