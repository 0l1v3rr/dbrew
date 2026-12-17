import type { CellValue } from "@/components/data-grid/types.ts";

const needsQuotes = /["\t\n\r]/;

function quote(value: CellValue): string {
  const text = value ?? "";
  return needsQuotes.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toClipboardText(rows: readonly (readonly CellValue[])[]): string {
  return rows.map((row) => row.map(quote).join("\t")).join("\n");
}

export function fromClipboardText(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let index = 0;

  while (index < text.length) {
    const char = text.charAt(index);
    index += 1;

    if (quoted) {
      if (char !== '"') {
        field += char;
      } else if (text.charAt(index) === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = false;
      }
    } else if (char === '"' && field === "") {
      quoted = true;
    } else if (char === "\t") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text.charAt(index) === "\n") {
        index += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}
