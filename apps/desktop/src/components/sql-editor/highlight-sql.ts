import { monaco, syntaxRules } from "@/components/sql-editor/monaco.ts";

export type SqlPart = { text: string; style: React.CSSProperties | undefined };
export type SqlHighlighter = (sql: string) => SqlPart[];
export type HighlightLanguage = "sql" | "redis";

function styleOf(type: string): React.CSSProperties | undefined {
  const rule = syntaxRules
    .filter(([token]) => type === token || type.startsWith(`${token}.`))
    .at(-1);
  return rule && { color: `var(--${rule[1]})`, fontStyle: rule[2] };
}

function highlight(sql: string, language: HighlightLanguage): SqlPart[] {
  const lines = sql.split(/\r\n|\r|\n/);
  return monaco.editor.tokenize(sql, language).flatMap((tokens, index) => {
    const line = lines[index] ?? "";
    const parts = tokens.map(({ offset, type }, position) => ({
      text: line.slice(offset, tokens[position + 1]?.offset),
      style: styleOf(type),
    }));
    return index === 0 ? parts : [{ text: "\n", style: undefined }, ...parts];
  });
}

/** Splits SQL or Redis commands into parts with the colors of the editor, once Monaco has loaded the language. */
export async function loadSqlHighlighter(language: HighlightLanguage): Promise<SqlHighlighter> {
  await monaco.editor.colorize("", language, {});
  return (sql) => highlight(sql, language);
}
