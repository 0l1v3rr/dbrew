import { lazy, Suspense, useMemo } from "react";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import type { KeyText } from "@/features/keys/api.ts";
import { isJson } from "@/features/keys/key-model.ts";
import { formatBytes } from "@/features/structure/structure-model.ts";

const CodeViewer = lazy(async () => ({
  default: (await import("@/components/sql-editor/code-viewer.tsx")).CodeViewer,
}));

export type KeyTextContentProps = {
  name: string;
  content: KeyText;
};

export function KeyTextContent({ name, content }: KeyTextContentProps): React.JSX.Element {
  const { text, length, truncated } = content;
  const json = useMemo(() => isJson(text), [text]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1">
        <Suspense fallback={<Skeleton className="m-3 h-24" />}>
          <CodeViewer
            value={text}
            language={json ? "json" : "plaintext"}
            fill
            aria-label={`Value of ${name}`}
          />
        </Suspense>
      </div>
      {truncated && (
        <p className="flex h-9 shrink-0 items-center border-t px-3 text-xs text-warning">
          Only the start is shown: the whole value has {formatBytes(length ?? 0)}.
        </p>
      )}
    </div>
  );
}
