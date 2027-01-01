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
  /** Fills its parent and numbers the lines, for a source that is read on its own. */
  fill?: boolean;
  className?: string;
  autoFocus?: boolean;
  /** Makes the text editable. */
  onChange?: (value: string) => void;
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
  fill = false,
  className,
  autoFocus = false,
  onChange,
  "aria-label": ariaLabel = "Code",
}: CodeViewerProps): React.JSX.Element {
  const [height, setHeight] = useState(Math.min(maxHeight, 120));

  return (
    <div
      className={cn(
        "overflow-hidden bg-background",
        fill ? "h-full" : "rounded-md border",
        className,
      )}
      style={fill ? undefined : { height }}
    >
      <Editor
        value={value}
        language={language}
        theme={editorTheme}
        beforeMount={defineEditorTheme}
        onChange={(next) => {
          onChange?.(next ?? "");
        }}
        onMount={(editor) => {
          const fit = (): void => {
            setHeight(Math.min(editor.getContentHeight(), maxHeight));
          };

          editor.onDidContentSizeChange(fit);
          fit();
          if (autoFocus) {
            editor.focus();
          }
        }}
        loading={<Skeleton className="size-full rounded-none" />}
        options={{
          ...viewerOptions,
          lineNumbers: fill ? "on" : "off",
          readOnly: onChange === undefined,
          domReadOnly: onChange === undefined,
          ariaLabel,
        }}
      />
    </div>
  );
}
