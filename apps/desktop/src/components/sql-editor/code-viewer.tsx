import { Editor } from "@monaco-editor/react";
import { useState } from "react";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import {
  baseEditorOptions,
  defineEditorTheme,
  editorTheme,
  type monaco,
} from "@/components/sql-editor/monaco.ts";
import { cn } from "@/lib/utils.ts";

export type CodeViewerProps = {
  value: string;
  language: "json" | "sql" | "pgsql" | "mysql" | "redis" | "plaintext";
  maxHeight?: number;
  className?: string;
  "aria-label"?: string;
};

const viewerOptions: monaco.editor.IStandaloneEditorConstructionOptions = {
  ...baseEditorOptions,
  readOnly: true,
  domReadOnly: true,
  lineNumbers: "off",
  lineDecorationsWidth: 12,
  folding: true,
  showFoldingControls: "mouseover",
  renderLineHighlight: "none",
  contextmenu: false,
  wordWrap: "on",
  padding: { top: 10, bottom: 10 },
  scrollbar: { ...baseEditorOptions.scrollbar, alwaysConsumeMouseWheel: false },
};

export function CodeViewer({
  value,
  language,
  maxHeight = 320,
  className,
  "aria-label": ariaLabel = "Code",
}: CodeViewerProps): React.JSX.Element {
  const [height, setHeight] = useState(Math.min(maxHeight, 120));

  return (
    <div
      className={cn("overflow-hidden rounded-md border bg-background", className)}
      style={{ height }}
    >
      <Editor
        value={value}
        language={language}
        theme={editorTheme}
        beforeMount={defineEditorTheme}
        onMount={(editor) => {
          const fit = (): void => {
            setHeight(Math.min(editor.getContentHeight(), maxHeight));
          };

          editor.onDidContentSizeChange(fit);
          fit();
        }}
        loading={<Skeleton className="size-full rounded-none" />}
        options={{ ...viewerOptions, ariaLabel }}
      />
    </div>
  );
}
