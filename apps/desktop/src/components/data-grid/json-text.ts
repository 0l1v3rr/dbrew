/** Strings, brackets, and everything else that stands on its own. Never parsed, so a number keeps every digit. */
const tokens = /"(?:\\.|[^"\\])*"|[{}[\],:]|[^\s{}[\],:"]+/g;

export function isJsonText(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

/** Valid JSON with one entry per line. Text that is not JSON stays as it is. */
export function formatJsonText(text: string): string {
  if (!isJsonText(text)) {
    return text;
  }

  const line = (depth: number): string => `\n${"  ".repeat(depth)}`;
  let depth = 0;
  let previous = "";
  let result = "";

  for (const [token] of text.matchAll(tokens)) {
    const closes = token === "}" || token === "]";
    const opened = previous === "{" || previous === "[";
    if (closes) {
      depth -= 1;
    }
    if (closes ? !opened : opened || previous === ",") {
      result += line(depth);
    }
    result += token === ":" ? ": " : token;
    if (token === "{" || token === "[") {
      depth += 1;
    }
    previous = token;
  }
  return result;
}

/** Valid JSON without the spaces and lines between its parts. */
export function compactJsonText(text: string): string {
  return isJsonText(text) ? [...text.matchAll(tokens)].map(([token]) => token).join("") : text;
}

/**
 * What to keep of an edit that was made on formatted text: the original when only the layout is
 * another one, and one line when the original had one.
 */
export function keepJsonLayout(edited: string, original: string | null): string {
  const compact = compactJsonText(edited);
  if (original !== null && compact === compactJsonText(original)) {
    return original;
  }
  return original?.includes("\n") ? edited : compact;
}
