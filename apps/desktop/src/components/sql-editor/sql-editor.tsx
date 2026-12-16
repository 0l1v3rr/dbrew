import { Editor } from "@monaco-editor/react";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import {
  baseEditorOptions,
  defineEditorTheme,
  editorTheme,
  monaco,
} from "@/components/sql-editor/monaco.ts";
import { type SqlTable, tableForQualifier } from "@/components/sql-editor/sql-completions.ts";
import { statementAtCursor } from "@/components/sql-editor/statement-at-cursor.ts";
import { cn } from "@/lib/utils.ts";

export type SqlLanguage = "sql" | "pgsql" | "mysql" | "redis";

export type SqlEditorHandle = {
  run: () => void;
  focus: () => void;
};

export type SqlEditorProps = {
  ref?: React.Ref<SqlEditorHandle>;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  onRun?: (statement: string) => void;
  language?: SqlLanguage;
  readOnly?: boolean;
  schema?: readonly SqlTable[];
  className?: string;
  "aria-label"?: string;
};

type CodeEditor = monaco.editor.IStandaloneCodeEditor;

function statementToRun(
  editor: monaco.editor.ICodeEditor,
): { text: string; range: monaco.IRange } | null {
  const model = editor.getModel();
  const selection = editor.getSelection();

  if (!model || !selection) {
    return null;
  }

  if (!selection.isEmpty()) {
    return { text: model.getValueInRange(selection), range: selection };
  }

  const statement = statementAtCursor(model.getValue(), model.getOffsetAt(selection.getPosition()));

  if (!statement) {
    return null;
  }

  const start = model.getPositionAt(statement.start);
  const end = model.getPositionAt(statement.end);

  return {
    text: statement.text,
    range: new monaco.Range(start.lineNumber, start.column, end.lineNumber, end.column),
  };
}

function registerSchemaCompletions(
  editor: CodeEditor,
  language: SqlLanguage,
  schema: readonly SqlTable[],
): monaco.IDisposable {
  return monaco.languages.registerCompletionItemProvider(language, {
    triggerCharacters: ["."],
    provideCompletionItems(model, position) {
      if (model !== editor.getModel()) {
        return { suggestions: [] };
      }

      const word = model.getWordUntilPosition(position);
      const range = new monaco.Range(
        position.lineNumber,
        word.startColumn,
        position.lineNumber,
        word.endColumn,
      );
      const linePrefix = model.getLineContent(position.lineNumber).slice(0, word.startColumn - 1);
      const qualifier = /([A-Za-z_]\w*)\.$/.exec(linePrefix)?.[1];

      if (qualifier) {
        const statement =
          statementAtCursor(model.getValue(), model.getOffsetAt(position))?.text ?? "";
        const table = tableForQualifier(statement, qualifier, schema);

        return {
          suggestions: (table?.columns ?? []).map((column) => ({
            label: column.name,
            kind: monaco.languages.CompletionItemKind.Field,
            detail: column.type,
            insertText: column.name,
            range,
          })),
        };
      }

      return {
        suggestions: [
          ...schema.map((table) => ({
            label: table.name,
            kind: monaco.languages.CompletionItemKind.Struct,
            detail: "table",
            insertText: table.name,
            range,
          })),
          ...schema.flatMap((table) =>
            table.columns.map((column) => ({
              label: { label: column.name, description: table.name },
              kind: monaco.languages.CompletionItemKind.Field,
              detail: column.type,
              insertText: column.name,
              sortText: `z${column.name}`,
              range,
            })),
          ),
        ],
      };
    },
  });
}

const runActionId = "dbrew.run-statement";

export function SqlEditor({
  ref,
  value,
  defaultValue,
  onChange,
  onRun,
  language = "sql",
  readOnly = false,
  schema,
  className,
  "aria-label": ariaLabel = "SQL editor",
}: SqlEditorProps): React.JSX.Element {
  const [editor, setEditor] = useState<CodeEditor | null>(null);
  const onRunRef = useRef(onRun);

  useEffect(() => {
    onRunRef.current = onRun;
  }, [onRun]);

  useEffect(() => {
    if (!editor) {
      return;
    }

    const decorations = editor.createDecorationsCollection();
    let flashTimer: ReturnType<typeof setTimeout> | undefined;

    const action = editor.addAction({
      id: runActionId,
      label: "Run Statement",
      keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter],
      contextMenuGroupId: "navigation",
      contextMenuOrder: 0,
      run: () => {
        const statement = statementToRun(editor);

        if (!statement?.text.trim()) {
          return;
        }

        decorations.set([{ range: statement.range, options: { className: "bg-primary/25" } }]);
        clearTimeout(flashTimer);
        flashTimer = setTimeout(() => {
          decorations.clear();
        }, 400);
        onRunRef.current?.(statement.text);
      },
    });

    return () => {
      clearTimeout(flashTimer);
      action.dispose();
    };
  }, [editor]);

  useImperativeHandle(
    ref,
    () => ({
      run: () => {
        void editor?.getAction(runActionId)?.run();
      },
      focus: () => {
        editor?.focus();
      },
    }),
    [editor],
  );

  useEffect(() => {
    if (!editor || !schema) {
      return;
    }

    const provider = registerSchemaCompletions(editor, language, schema);

    return () => {
      provider.dispose();
    };
  }, [editor, language, schema]);

  return (
    <div className={cn("min-h-0 overflow-hidden bg-background", className)}>
      <Editor
        value={value}
        defaultValue={defaultValue}
        language={language}
        theme={editorTheme}
        beforeMount={defineEditorTheme}
        onMount={setEditor}
        onChange={(next) => {
          onChange?.(next ?? "");
        }}
        loading={<Skeleton className="size-full rounded-none" />}
        options={{ ...baseEditorOptions, readOnly, ariaLabel }}
      />
    </div>
  );
}
