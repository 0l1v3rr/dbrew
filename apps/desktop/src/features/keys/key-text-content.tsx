import { lazy, Suspense, useMemo } from "react";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import type { KeyText } from "@/features/keys/api.ts";
import { isJson } from "@/features/keys/key-model.ts";
import { formatBytes } from "@/features/structure/structure-model.ts";
import { PendingBar } from "@/features/users/pending-bar.tsx";

const CodeViewer = lazy(async () => ({
  default: (await import("@/components/sql-editor/code-viewer.tsx")).CodeViewer,
}));

export type KeyTextContentProps = {
  name: string;
  content: KeyText;
  /** What the user made of the text; null while it is as it was. */
  edited: string | null;
  onEdit: (text: string | null) => void;
  onReview: () => void;
};

function readOnlyReason({ truncated, binary, length }: KeyText): string | null {
  if (truncated) {
    return `Read only: this is the start of ${formatBytes(length ?? 0)}.`;
  }
  return binary ? "Read only: this value is not text." : null;
}

export function KeyTextContent({
  name,
  content,
  edited,
  onEdit,
  onReview,
}: KeyTextContentProps): React.JSX.Element {
  const { text } = content;
  const json = useMemo(() => isJson(text), [text]);
  const reason = readOnlyReason(content);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1">
        <Suspense fallback={<Skeleton className="m-3 h-24" />}>
          <CodeViewer
            key={name}
            value={edited ?? text}
            language={json ? "json" : "plaintext"}
            fill
            aria-label={`Value of ${name}`}
            onChange={
              reason === null
                ? (next) => {
                    onEdit(next === text ? null : next);
                  }
                : undefined
            }
          />
        </Suspense>
      </div>
      <PendingBar
        hint={reason ?? ""}
        count={edited === null ? 0 : 1}
        onReview={onReview}
        onCancel={() => {
          onEdit(null);
        }}
      />
    </div>
  );
}
