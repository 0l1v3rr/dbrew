import { useEffect, useState } from "react";
import type { SqlHighlighter } from "@/components/sql-editor/highlight-sql.ts";

export type SqlCodeProps = {
  children: string;
};

/** SQL to read, in the colors of the editor. It is plain text until those are there. */
export function SqlCode({ children }: SqlCodeProps): React.JSX.Element {
  const [highlighter, setHighlighter] = useState<{ highlight: SqlHighlighter } | null>(null);

  useEffect(() => {
    let active = true;
    import("@/components/sql-editor/highlight-sql.ts")
      .then(({ loadSqlHighlighter }) => loadSqlHighlighter())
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
  }, []);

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
