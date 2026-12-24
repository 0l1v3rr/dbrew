export type SqlTextProps = {
  children: string;
};

const tokens =
  /(?<name>"[^"]*"|`[^`]*`)|(?<string>'(?:[^']|'')*')|(?<number>\b\d+(?:\.\d+)?\b)|(?<keyword>\b(?:and|between|current_date|current_time|current_timestamp|false|in|is|like|not|null|or|regexp|true)\b)|(?<call>\w+(?=\())|(?<operator>[<>=!~:]+)/gi;

const colors: Record<string, string> = {
  string: "text-syntax-string",
  number: "text-syntax-number",
  keyword: "text-syntax-keyword",
  call: "text-syntax-function",
  operator: "text-syntax-operator",
};

/** One short expression in the colors of the SQL editor, for a cell where that is too much. */
export function SqlText({ children }: SqlTextProps): React.JSX.Element {
  const parts: React.ReactNode[] = [];
  let end = 0;
  for (const match of children.matchAll(tokens)) {
    const kind = Object.keys(colors).find((name) => match.groups?.[name]);
    parts.push(
      children.slice(end, match.index),
      <span key={match.index} className={kind && colors[kind]}>
        {match[0]}
      </span>,
    );
    end = match.index + match[0].length;
  }
  return (
    <>
      {parts}
      {children.slice(end)}
    </>
  );
}
