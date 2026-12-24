import { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor/editor";
import "monaco-editor/features/register.all";
import "monaco-editor/languages/definitions/mysql/register";
import "monaco-editor/languages/definitions/pgsql/register";
import "monaco-editor/languages/definitions/redis/register";
import "monaco-editor/languages/definitions/sql/register";
import "monaco-editor/languages/features/json/register";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
import JsonWorker from "monaco-editor/languages/features/json/json.worker?worker";
import { isDarkTheme, readTokenColor, subscribeTheme } from "@/lib/theme-tokens.ts";

export { monaco };

export const editorTheme = "dbrew";

export const editorFont: Pick<
  monaco.editor.IEditorOptions,
  "fontFamily" | "fontSize" | "lineHeight"
> = {
  fontFamily: "'JetBrains Mono Variable', ui-monospace, monospace",
  fontSize: 13,
  lineHeight: 20,
};

export const baseEditorOptions: monaco.editor.IStandaloneEditorConstructionOptions = {
  ...editorFont,
  automaticLayout: true,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  overviewRulerLanes: 0,
  overviewRulerBorder: false,
  hideCursorInOverviewRuler: true,
  lineNumbersMinChars: 3,
  lineDecorationsWidth: 10,
  glyphMargin: false,
  folding: false,
  renderLineHighlight: "line",
  cursorBlinking: "smooth",
  cursorSmoothCaretAnimation: "on",
  smoothScrolling: true,
  stickyScroll: { enabled: false },
  guides: { indentation: false },
  padding: { top: 12, bottom: 12 },
  scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10, useShadows: false },
  fixedOverflowWidgets: true,
  tabSize: 2,
};

self.MonacoEnvironment = {
  getWorker(_workerId, label) {
    return label === "json" ? new JsonWorker() : new EditorWorker();
  },
};

loader.config({ monaco });

function readToken(name: string, alpha = 1): string {
  const [red, green, blue, opacity] = readTokenColor(name);
  const channels = [red, green, blue, Math.round(opacity * 255 * alpha)];
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

export const syntaxRules: [token: string, color: string, fontStyle?: string][] = [
  ["comment", "syntax-comment", "italic"],
  ["keyword", "syntax-keyword"],
  ["operator", "syntax-operator"],
  ["predefined", "syntax-function"],
  ["type", "syntax-type"],
  ["string", "syntax-string"],
  ["number", "syntax-number"],
  ["delimiter", "syntax-plain"],
  ["identifier", "syntax-plain"],
  ["identifier.quote", "syntax-variable"],
];

export function defineEditorTheme(): void {
  const rule = (name: string): string => readToken(name).slice(1, 7);
  const dark = isDarkTheme();

  monaco.editor.defineTheme(editorTheme, {
    base: dark ? "vs-dark" : "vs",
    inherit: true,
    rules: [
      { token: "", foreground: rule("syntax-plain") },
      ...syntaxRules.flatMap(([token, color, fontStyle]) =>
        ["", ".sql", ".redis"].map((postfix) => ({
          token: `${token}${postfix}`,
          foreground: rule(color),
          fontStyle,
        })),
      ),
      { token: "string.key.json", foreground: rule("syntax-variable") },
      { token: "string.value.json", foreground: rule("syntax-string") },
      { token: "number.json", foreground: rule("syntax-number") },
      { token: "keyword.json", foreground: rule("syntax-number") },
    ],
    colors: {
      "editor.background": readToken("background"),
      "editor.foreground": readToken("syntax-plain"),
      "editorGutter.background": readToken("background"),
      "editorLineNumber.foreground": readToken("muted-foreground", 0.5),
      "editorLineNumber.activeForeground": readToken("foreground"),
      "editor.lineHighlightBackground": readToken("muted", 0.5),
      "editor.lineHighlightBorder": "#00000000",
      "editor.selectionBackground": readToken("chart-2", 0.3),
      "editor.inactiveSelectionBackground": readToken("chart-2", 0.15),
      "editor.selectionHighlightBackground": readToken("chart-2", 0.12),
      "editor.wordHighlightBackground": readToken("chart-2", 0.12),
      "editor.findMatchBackground": readToken("warning", 0.35),
      "editor.findMatchHighlightBackground": readToken("warning", 0.18),
      "editorCursor.foreground": readToken("syntax-function"),
      "editorBracketMatch.background": readToken("chart-2", 0.15),
      "editorBracketMatch.border": "#00000000",
      "editorWhitespace.foreground": readToken("muted-foreground", 0.3),
      "editorWidget.background": readToken("popover"),
      "editorWidget.foreground": readToken("popover-foreground"),
      "editorWidget.border": readToken("border"),
      "editorHoverWidget.background": readToken("popover"),
      "editorHoverWidget.border": readToken("border"),
      "editorSuggestWidget.background": readToken("popover"),
      "editorSuggestWidget.border": readToken("border"),
      "editorSuggestWidget.foreground": readToken("popover-foreground"),
      "editorSuggestWidget.selectedBackground": readToken("accent"),
      "editorSuggestWidget.selectedForeground": readToken("accent-foreground"),
      "editorSuggestWidget.highlightForeground": readToken("chart-2"),
      "editorSuggestWidget.focusHighlightForeground": readToken("chart-2"),
      "input.background": readToken("background"),
      "input.border": readToken("input"),
      focusBorder: readToken("ring"),
      "scrollbarSlider.background": readToken("muted-foreground", 0.2),
      "scrollbarSlider.hoverBackground": readToken("muted-foreground", 0.3),
      "scrollbarSlider.activeBackground": readToken("muted-foreground", 0.4),
      "diffEditor.insertedTextBackground": readToken("success", 0.15),
      "diffEditor.removedTextBackground": readToken("destructive", 0.15),
      "diffEditor.insertedLineBackground": readToken("success", 0.08),
      "diffEditor.removedLineBackground": readToken("destructive", 0.08),
      "diffEditor.diagonalFill": readToken("border"),
    },
  });
}

subscribeTheme(() => {
  defineEditorTheme();
  monaco.editor.setTheme(editorTheme);
});

void document.fonts.load(`13px ${editorFont.fontFamily ?? "monospace"}`).then(() => {
  monaco.editor.remeasureFonts();
});
