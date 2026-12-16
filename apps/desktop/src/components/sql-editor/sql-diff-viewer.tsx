import { DiffEditor } from "@monaco-editor/react";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import {
  baseEditorOptions,
  defineEditorTheme,
  editorTheme,
} from "@/components/sql-editor/monaco.ts";
import type { SqlLanguage } from "@/components/sql-editor/sql-editor.tsx";
import { cn } from "@/lib/utils.ts";

export type SqlDiffViewerProps = {
  original: string;
  modified: string;
  language?: SqlLanguage;
  sideBySide?: boolean;
  className?: string;
};

export function SqlDiffViewer({
  original,
  modified,
  language = "sql",
  sideBySide = true,
  className,
}: SqlDiffViewerProps): React.JSX.Element {
  return (
    <div className={cn("min-h-0 overflow-hidden bg-background", className)}>
      <DiffEditor
        original={original}
        modified={modified}
        language={language}
        theme={editorTheme}
        beforeMount={defineEditorTheme}
        loading={<Skeleton className="size-full rounded-none" />}
        options={{
          ...baseEditorOptions,
          readOnly: true,
          domReadOnly: true,
          originalEditable: false,
          renderSideBySide: sideBySide,
          useInlineViewWhenSpaceIsLimited: true,
          renderOverviewRuler: false,
          renderIndicators: true,
          diffWordWrap: "on",
          hideUnchangedRegions: { enabled: true },
        }}
      />
    </div>
  );
}
