import { useEffect, useState } from "react";
import type { HighlightLanguage, SqlHighlighter } from "@/components/sql-editor/highlight-sql.ts";

export type SqlCodeProps = {
  children: string;
  language?: HighlightLanguage;
};

/** SQL, or Redis commands, to read, in the colors of the editor. It is plain text until those are there. */
export function SqlCode({ children, language = "sql" }: SqlCodeProps): React.JSX.Element {
  const [highlighter, setHighlighter] = useState<{ highlight: SqlHighlighter } | null>(null);

  useEffect(() => {
    let active = true;
    import("@/components/sql-editor/highlight-sql.ts")
      .then(({ loadSqlHighlighter }) => loadSqlHighlighter(language))
      .then(
        (highlight) => {
          if (active) {
            setHighlighter({ highlight });
          }
        },
        () => undefined,
      );
    return () => {
      active = false;
    };
  }, [language]);

  if (!highlighter) {
    return <>{children}</>;
  }
  return (
    <>
      {highlighter.highlight(children).map(({ text, style }, index) => (
        <span key={index} style={style}>
          {text}
        </span>
      ))}
    </>
  );
}
