import { flatten, mix, toRgb, type TokenReader } from "@/components/data-grid/grid-theme.ts";
import {
  type ColumnBadge,
  columnBadges,
  columnId,
  rowCount,
} from "@/features/diagram/diagram-model.ts";
import {
  type Anchor,
  edgeCurve,
  HEADER_HEIGHT,
  type Highlight,
  ROW_HEIGHT,
  type Scene,
  type SceneEdge,
  type SceneTable,
} from "@/features/diagram/diagram-scene.ts";
import type { Size, Viewport } from "@/features/diagram/viewport.ts";
import type { Rgba } from "@/lib/theme-tokens.ts";

export type DiagramTheme = {
  background: string;
  dot: string;
  card: string;
  header: string;
  border: string;
  accent: string;
  text: string;
  mutedText: string;
  primaryKey: string;
  foreignKey: string;
  uniqueKey: string;
  nullText: string;
  edge: string;
  dimmedEdge: string;
  highlightedRow: string;
};

export type PaintOptions = {
  view: Viewport;
  size: Size;
  ratio: number;
  theme: DiagramTheme;
  highlight: Highlight;
  dots: boolean;
};

const sans = '"Inter Variable", system-ui, sans-serif';
const mono = '"JetBrains Mono Variable", ui-monospace, monospace';

const RADIUS = 8;
const ACCENT_HEIGHT = 3;
const PADDING = 12;
const BADGE_STEP = 16;
const BADGE_GAP = 6;
const DOT_GAP = 24;
const MIN_DOT_GAP = 10;
const MIN_TEXT_ZOOM = 0.3;

export function buildDiagramTheme(read: TokenReader): DiagramTheme {
  const background = flatten(read("background"), [0, 0, 0, 1]);
  const card = flatten(read("card"), background);
  const over = (token: string): Rgba => flatten(read(token), card);
  const mutedText = over("muted-foreground");
  const primary = over("primary");

  return {
    background: toRgb(background),
    dot: toRgb(mix(mutedText, background, 0.3)),
    card: toRgb(card),
    header: toRgb(mix(over("muted"), card, 0.6)),
    border: toRgb(over("border")),
    accent: toRgb(primary),
    text: toRgb(over("foreground")),
    mutedText: toRgb(mutedText),
    primaryKey: toRgb(over("primary-key")),
    foreignKey: toRgb(over("foreign-key")),
    uniqueKey: toRgb(over("unique-key")),
    nullText: toRgb(mix(mutedText, card, 0.65)),
    edge: toRgb(mix(mutedText, background, 0.75)),
    dimmedEdge: toRgb(mix(mutedText, background, 0.3)),
    highlightedRow: toRgb(mix(primary, card, 0.18)),
  };
}

function fitText(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) {
    return text;
  }
  let low = 0;
  let high = text.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (ctx.measureText(`${text.slice(0, middle)}...`).width <= width) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return `${text.slice(0, low)}...`;
}

function roundedRect(ctx: CanvasRenderingContext2D, table: SceneTable): void {
  const { x, y, width, height } = table;
  ctx.beginPath();
  ctx.moveTo(x + RADIUS, y);
  ctx.arcTo(x + width, y, x + width, y + height, RADIUS);
  ctx.arcTo(x + width, y + height, x, y + height, RADIUS);
  ctx.arcTo(x, y + height, x, y, RADIUS);
  ctx.arcTo(x, y, x + width, y, RADIUS);
  ctx.closePath();
}

function paintDots(ctx: CanvasRenderingContext2D, { view, size, theme }: PaintOptions): void {
  const gap = DOT_GAP * view.zoom;
  if (gap < MIN_DOT_GAP) {
    return;
  }
  ctx.fillStyle = theme.dot;
  for (let x = ((view.x % gap) + gap) % gap; x < size.width; x += gap) {
    for (let y = ((view.y % gap) + gap) % gap; y < size.height; y += gap) {
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
  }
}

function paintEnd(
  ctx: CanvasRenderingContext2D,
  { x, y, side }: Anchor,
  end: "many" | "one" | "exactlyOne" | "zeroOrOne",
  background: string,
): void {
  const bar = (distance: number): void => {
    ctx.moveTo(x + side * distance, y - 6);
    ctx.lineTo(x + side * distance, y + 6);
  };
  ctx.beginPath();
  if (end === "many") {
    ctx.moveTo(x, y - 6);
    ctx.lineTo(x + side * 12, y);
    ctx.lineTo(x, y + 6);
  } else {
    bar(8);
  }
  if (end === "exactlyOne") {
    bar(13);
  }
  ctx.stroke();
  if (end === "zeroOrOne") {
    ctx.beginPath();
    ctx.arc(x + side * 16, y, 4, 0, Math.PI * 2);
    ctx.fillStyle = background;
    ctx.fill();
    ctx.stroke();
  }
}

function paintEdge(
  ctx: CanvasRenderingContext2D,
  edge: SceneEdge,
  color: string,
  width: number,
  background: string,
): void {
  const [start, first, second, end] = edgeCurve(edge);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(edge.from.x, edge.from.y);
  ctx.lineTo(start.x, start.y);
  ctx.bezierCurveTo(first.x, first.y, second.x, second.y, end.x, end.y);
  ctx.lineTo(edge.to.x, edge.to.y);
  ctx.stroke();
  paintEnd(ctx, edge.from, edge.key.unique ? "one" : "many", background);
  paintEnd(ctx, edge.to, edge.key.nullable ? "zeroOrOne" : "exactlyOne", background);
}

function badgeColor(badge: ColumnBadge, theme: DiagramTheme): string {
  switch (badge) {
    case "PK":
      return theme.primaryKey;
    case "FK":
      return theme.foreignKey;
    case "UK":
      return theme.uniqueKey;
    case "IX":
      return theme.mutedText;
  }
}

function paintTable(
  ctx: CanvasRenderingContext2D,
  table: SceneTable,
  { theme, highlight, view }: PaintOptions,
): void {
  const { x, y, width } = table;
  const { id, name, schema, rows, columns } = table.table;

  roundedRect(ctx, table);
  ctx.fillStyle = theme.card;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = theme.header;
  ctx.fillRect(x, y, width, HEADER_HEIGHT);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(x, y, width, ACCENT_HEIGHT);
  ctx.fillStyle = theme.border;
  ctx.fillRect(x, y + HEADER_HEIGHT - 1, width, 1);
  ctx.fillStyle = theme.highlightedRow;
  columns.forEach((column, index) => {
    if (highlight.columns.has(columnId(id, column.name))) {
      ctx.fillRect(x, y + HEADER_HEIGHT + index * ROW_HEIGHT, width, ROW_HEIGHT);
    }
  });
  ctx.restore();
  roundedRect(ctx, table);
  ctx.strokeStyle = highlight.tables.has(id) ? theme.accent : theme.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textBaseline = "middle";
  const right = x + width - PADDING;
  const headerY = y + (HEADER_HEIGHT + ACCENT_HEIGHT) / 2;
  let nameWidth = width - PADDING * 2;
  const about = [schema, rowCount(rows)].filter((part) => part !== null).join(" · ");
  if (about !== "") {
    ctx.font = `11px ${mono}`;
    ctx.textAlign = "right";
    ctx.fillStyle = theme.mutedText;
    const label = fitText(ctx, about, width * 0.6);
    ctx.fillText(label, right, headerY);
    nameWidth -= ctx.measureText(label).width + PADDING;
  }
  ctx.font = `600 13px ${sans}`;
  ctx.textAlign = "left";
  ctx.fillStyle = theme.text;
  ctx.fillText(fitText(ctx, name, nameWidth), x + PADDING, headerY);

  if (view.zoom < MIN_TEXT_ZOOM) {
    return;
  }
  const badges = columns.map(columnBadges);
  const gutter =
    PADDING + Math.max(1, ...badges.map((list) => list.length)) * BADGE_STEP + BADGE_GAP;
  ctx.font = `700 9px ${mono}`;
  const nullSlot = columns.some((column) => column.nullable)
    ? ctx.measureText("NULL").width + BADGE_GAP
    : 0;
  columns.forEach((column, index) => {
    const rowY = y + HEADER_HEIGHT + index * ROW_HEIGHT + ROW_HEIGHT / 2;
    ctx.font = `700 9px ${mono}`;
    ctx.textAlign = "left";
    badges[index]?.forEach((badge, slot) => {
      ctx.fillStyle = badgeColor(badge, theme);
      ctx.fillText(badge, x + PADDING + slot * BADGE_STEP, rowY);
    });
    ctx.textAlign = "right";
    if (column.nullable) {
      ctx.fillStyle = theme.nullText;
      ctx.fillText("NULL", right, rowY);
    }
    ctx.font = `11px ${mono}`;
    ctx.fillStyle = theme.mutedText;
    const type = fitText(ctx, column.type, width * 0.4);
    ctx.fillText(type, right - nullSlot, rowY);
    const typeWidth = ctx.measureText(type).width;
    ctx.font = `12px ${sans}`;
    ctx.textAlign = "left";
    ctx.fillStyle = theme.text;
    ctx.fillText(
      fitText(ctx, column.name, width - gutter - PADDING * 2 - typeWidth - nullSlot),
      x + gutter,
      rowY,
    );
  });
}

function inView(table: SceneTable, { view, size }: PaintOptions): boolean {
  const left = -view.x / view.zoom;
  const top = -view.y / view.zoom;
  return (
    table.x + table.width >= left &&
    table.x <= left + size.width / view.zoom &&
    table.y + table.height >= top &&
    table.y <= top + size.height / view.zoom
  );
}

/** Draws the lines, the tables over them, then the highlighted lines over the tables. */
export function paintDiagram(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  options: PaintOptions,
): void {
  const { view, size, ratio, theme, highlight } = options;

  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, size.width, size.height);
  if (options.dots) {
    paintDots(ctx, options);
  }
  ctx.setTransform(ratio * view.zoom, 0, 0, ratio * view.zoom, ratio * view.x, ratio * view.y);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const quiet = highlight.edges.size > 0 ? theme.dimmedEdge : theme.edge;
  for (const edge of scene.edges) {
    if (!highlight.edges.has(edge.index)) {
      paintEdge(ctx, edge, quiet, 1.25, theme.background);
    }
  }
  for (const table of scene.tables) {
    if (inView(table, options)) {
      paintTable(ctx, table, options);
    }
  }
  for (const edge of scene.edges) {
    if (highlight.edges.has(edge.index)) {
      paintEdge(ctx, edge, theme.accent, 2, theme.background);
    }
  }
}
