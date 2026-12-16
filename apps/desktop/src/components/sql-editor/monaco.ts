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

let canvasContext: CanvasRenderingContext2D | null = null;

function toHex(color: string, alpha: number): string {
  canvasContext ??= document.createElement("canvas").getContext("2d", {
    willReadFrequently: true,
  });

  if (!canvasContext) {
    return "#00000000";
  }

  canvasContext.globalCompositeOperation = "copy";
  canvasContext.fillStyle = color;
  canvasContext.fillRect(0, 0, 1, 1);
  const [red = 0, green = 0, blue = 0, opacity = 0] = canvasContext.getImageData(0, 0, 1, 1).data;
  const channels = [red, green, blue, Math.round(opacity * alpha)];

  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

function readToken(styles: CSSStyleDeclaration, name: string, alpha = 1): string {
  return toHex(styles.getPropertyValue(`--${name}`).trim(), alpha);
}

function isDark(): boolean {
  return document.documentElement.classList.contains("dark");
}

const syntaxRules: [token: string, color: string, fontStyle?: string][] = [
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
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string, alpha?: number): string => readToken(styles, name, alpha);
  const rule = (name: string): string => token(name).slice(1, 7);
  const dark = isDark();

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
      "editor.background": token("background"),
      "editor.foreground": token("syntax-plain"),
      "editorGutter.background": token("background"),
      "editorLineNumber.foreground": token("muted-foreground", 0.5),
      "editorLineNumber.activeForeground": token("foreground"),
      "editor.lineHighlightBackground": token("muted", 0.5),
      "editor.lineHighlightBorder": "#00000000",
      "editor.selectionBackground": token("chart-2", 0.3),
      "editor.inactiveSelectionBackground": token("chart-2", 0.15),
      "editor.selectionHighlightBackground": token("chart-2", 0.12),
      "editor.wordHighlightBackground": token("chart-2", 0.12),
      "editor.findMatchBackground": token("warning", 0.35),
      "editor.findMatchHighlightBackground": token("warning", 0.18),
      "editorCursor.foreground": token("syntax-function"),
      "editorBracketMatch.background": token("chart-2", 0.15),
      "editorBracketMatch.border": "#00000000",
      "editorWhitespace.foreground": token("muted-foreground", 0.3),
      "editorWidget.background": token("popover"),
      "editorWidget.foreground": token("popover-foreground"),
      "editorWidget.border": token("border"),
      "editorHoverWidget.background": token("popover"),
      "editorHoverWidget.border": token("border"),
      "editorSuggestWidget.background": token("popover"),
      "editorSuggestWidget.border": token("border"),
      "editorSuggestWidget.foreground": token("popover-foreground"),
      "editorSuggestWidget.selectedBackground": token("accent"),
      "editorSuggestWidget.selectedForeground": token("accent-foreground"),
      "editorSuggestWidget.highlightForeground": token("chart-2"),
      "editorSuggestWidget.focusHighlightForeground": token("chart-2"),
      "input.background": token("background"),
      "input.border": token("input"),
      focusBorder: token("ring"),
      "scrollbarSlider.background": token("muted-foreground", 0.2),
      "scrollbarSlider.hoverBackground": token("muted-foreground", 0.3),
      "scrollbarSlider.activeBackground": token("muted-foreground", 0.4),
      "diffEditor.insertedTextBackground": token("success", 0.15),
      "diffEditor.removedTextBackground": token("destructive", 0.15),
      "diffEditor.insertedLineBackground": token("success", 0.08),
      "diffEditor.removedLineBackground": token("destructive", 0.08),
      "diffEditor.diagonalFill": token("border"),
    },
  });
}

new MutationObserver(() => {
  defineEditorTheme();
  monaco.editor.setTheme(editorTheme);
}).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

void document.fonts.load(`13px ${editorFont.fontFamily ?? "monospace"}`).then(() => {
  monaco.editor.remeasureFonts();
});
