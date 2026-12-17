import { Editor } from "@monaco-editor/react";
import { useEffect, useEffectEvent, useState } from "react";
import {
  baseEditorOptions,
  defineEditorTheme,
  editorTheme,
  monaco,
} from "@/components/sql-editor/monaco.ts";
import { cn } from "@/lib/utils.ts";

export type SqlFilterColumn = {
  name: string;
  insertText: string;
  detail: string;
};

export type SqlFilterInputProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  columns: readonly SqlFilterColumn[];
  placeholder?: string;
  fontSize?: number;
  height?: number;
  className?: string;
  "aria-label"?: string;
};

type CodeEditor = monaco.editor.IStandaloneCodeEditor;

const keywords = [
  "AND",
  "OR",
  "NOT",
  "IN",
  "LIKE",
  "BETWEEN",
  "IS NULL",
  "IS NOT NULL",
  "NULL",
  "TRUE",
  "FALSE",
  "EXISTS",
];

const lineBreaks = /\s*[\r\n]+\s*/g;

function registerCompletions(
  editor: CodeEditor,
  columns: readonly SqlFilterColumn[],
): monaco.IDisposable {
  return monaco.languages.registerCompletionItemProvider("sql", {
    provideCompletionItems(model, position) {
      const before = model.getValueInRange(
        new monaco.Range(position.lineNumber, 1, position.lineNumber, position.column),
      );
      const inString = before.split("'").length % 2 === 0;

      if (model !== editor.getModel() || inString) {
        return { suggestions: [] };
      }

      const word = model.getWordUntilPosition(position);
      const typed = word.word.toLowerCase();
      const completes = (text: string): boolean => text.toLowerCase() !== typed;
      const range = new monaco.Range(
        position.lineNumber,
        word.startColumn,
        position.lineNumber,
        word.endColumn,
      );

      return {
        incomplete: true,
        suggestions: [
          ...columns
            .filter((column) => completes(column.insertText))
            .map((column) => ({
              label: column.name,
              kind: monaco.languages.CompletionItemKind.Field,
              detail: column.detail,
              insertText: column.insertText,
              sortText: `a${column.name}`,
              range,
            })),
          ...keywords.filter(completes).map((keyword) => ({
            label: keyword,
            kind: monaco.languages.CompletionItemKind.Keyword,
            insertText: keyword,
            sortText: `z${keyword}`,
            range,
          })),
        ],
      };
    },
  });
}

export function SqlFilterInput({
  value,
  onChange,
  onSubmit,
  columns,
  placeholder,
  fontSize = 13,
  height = 32,
  className,
  "aria-label": ariaLabel = "Filter",
}: SqlFilterInputProps): React.JSX.Element {
  const [editor, setEditor] = useState<CodeEditor | null>(null);
  const submit = useEffectEvent(onSubmit);
  const lineHeight = fontSize + 7;

  useEffect(() => {
    if (!editor) {
      return;
    }

    const apply = editor.addAction({
      id: "dbrew.applyFilter",
      label: "Apply Filter",
      keybindings: [monaco.KeyCode.Enter],
      precondition: "!suggestWidgetVisible",
      run: () => {
        submit(editor.getValue());
      },
    });
    const noFind = editor.addAction({
      id: "dbrew.noFind",
      label: "Find",
      keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyF],
      run: () => undefined,
    });

    const singleLine = editor.onDidChangeModelContent(() => {
      const model = editor.getModel();
      if (model && model.getLineCount() > 1) {
        editor.executeEdits("single-line", [
          { range: model.getFullModelRange(), text: model.getValue().replace(lineBreaks, " ") },
        ]);
      }
    });

    return () => {
      apply.dispose();
      noFind.dispose();
      singleLine.dispose();
    };
  }, [editor]);

  useEffect(() => {
    if (!editor) {
      return;
    }

    const provider = registerCompletions(editor, columns);

    return () => {
      provider.dispose();
    };
  }, [editor, columns]);

  return (
    <div style={{ height }} className={cn("min-w-0 overflow-hidden", className)}>
      <Editor
        value={value}
        language="sql"
        theme={editorTheme}
        beforeMount={defineEditorTheme}
        onMount={setEditor}
        onChange={(next) => {
          onChange(next ?? "");
        }}
        loading={null}
        options={{
          ...baseEditorOptions,
          ariaLabel,
          placeholder,
          fontSize,
          lineHeight,
          padding: { top: Math.floor((height - lineHeight) / 2), bottom: 0 },
          lineNumbers: "off",
          lineNumbersMinChars: 0,
          lineDecorationsWidth: 0,
          renderLineHighlight: "none",
          scrollBeyondLastColumn: 0,
          scrollbar: {
            vertical: "hidden",
            horizontal: "hidden",
            useShadows: false,
            alwaysConsumeMouseWheel: false,
          },
          wordWrap: "off",
          wordBasedSuggestions: "off",
          occurrencesHighlight: "off",
          selectionHighlight: false,
          links: false,
          tabFocusMode: true,
        }}
      />
    </div>
  );
}
