import { CodeBlock } from "@/components/code-block.tsx";
import { SqlCode, type SqlCodeProps } from "@/components/sql-code.tsx";
import { Alert, AlertDescription } from "@/components/ui/alert.tsx";
import { cn } from "@/lib/utils.ts";

const longest = 10_000;

export type ChangePreviewProps = {
  /** The SQL or the commands. */
  text: string | null;
  error: string | null;
  language?: SqlCodeProps["language"];
  /** The text is of the change before, until the next one is there. */
  outdated?: boolean;
  /** What to show while there is neither. */
  fallback: React.ReactNode;
};

/** What a change will run, or why it cannot, in the dialog that asks for it. */
export function ChangePreview({
  text,
  error,
  language,
  outdated = false,
  fallback,
}: ChangePreviewProps): React.JSX.Element {
  return (
    <>
      {error !== null && (
        <Alert variant="destructive" className="border-transparent bg-destructive/10">
          <AlertDescription className="font-mono text-xs break-words whitespace-pre-wrap">
            {error}
          </AlertDescription>
        </Alert>
      )}
      {text !== null ? (
        <CodeBlock className={cn("max-h-40", outdated && "opacity-60")}>
          <SqlCode language={language}>{text.slice(0, longest)}</SqlCode>
          {text.length > longest &&
            `\n... ${(text.length - longest).toLocaleString("en-US")} more characters`}
        </CodeBlock>
      ) : (
        error === null && fallback
      )}
    </>
  );
}
