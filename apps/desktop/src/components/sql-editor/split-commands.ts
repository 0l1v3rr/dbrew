import type { SqlStatement } from "@/components/sql-editor/statement-at-cursor.ts";

// A comment, or a command up to the end of its line. A quoted text may go over several lines.
const line = /#[^\n]*|(?=\S)(?:"(?:\\[^]|[^"\\])*"|'(?:\\'|[^'])*'|[^\n])+/g;

/** The Redis commands of a text: one per line, without the lines that start with `#`. */
export function splitCommands(text: string): SqlStatement[] {
  return [...text.matchAll(line)]
    .filter(([found]) => !found.startsWith("#"))
    .map((match) => {
      const command = match[0].trimEnd();
      return { text: command, start: match.index, end: match.index + command.length };
    });
}
