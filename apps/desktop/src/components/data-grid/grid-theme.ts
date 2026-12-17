import type { Theme } from "@glideapps/glide-data-grid";
import type { CellStyles } from "@/components/data-grid/grid-cell.ts";
import type { Rgba } from "@/lib/theme-tokens.ts";

export type GridTheme = {
  theme: Partial<Theme>;
  keys: {
    primary: Partial<Theme>;
    foreign: Partial<Theme>;
  };
  cells: CellStyles;
  rows: {
    inserted: Partial<Theme>;
    deleted: Partial<Theme>;
  };
};

const monoFont = '"JetBrains Mono Variable", ui-monospace, monospace';
const sansFont = '"Inter Variable"';

export function mix(color: Rgba, base: Rgba, amount: number): Rgba {
  const channel = (index: 0 | 1 | 2): number =>
    Math.round(color[index] * amount + base[index] * (1 - amount));
  return [channel(0), channel(1), channel(2), 1];
}

export function flatten(color: Rgba, base: Rgba): Rgba {
  return mix(color, base, color[3]);
}

export function toRgb(color: Rgba): string {
  return `rgb(${String(color[0])}, ${String(color[1])}, ${String(color[2])})`;
}

export type TokenReader = (token: string) => Rgba;

export const defaultFontSize = 13;

export function buildGridTheme(read: TokenReader, fontSize = defaultFontSize): GridTheme {
  const background = flatten(read("background"), [0, 0, 0, 1]);
  const over = (token: string): Rgba => flatten(read(token), background);
  const foreground = over("foreground");
  const muted = over("muted");
  const mutedForeground = over("muted-foreground");
  const border = over("border");
  const primary = over("primary");
  const primaryForeground = over("primary-foreground");
  const success = over("success");
  const warning = over("warning");
  const destructive = over("destructive");
  const faintText = mix(mutedForeground, background, 0.7);

  return {
    theme: {
      accentColor: toRgb(primary),
      accentFg: toRgb(primaryForeground),
      accentLight: toRgb(mix(primary, background, 0.26)),
      textDark: toRgb(foreground),
      textMedium: toRgb(mutedForeground),
      textLight: toRgb(faintText),
      textBubble: toRgb(foreground),
      bgIconHeader: toRgb(mutedForeground),
      fgIconHeader: toRgb(background),
      textHeader: toRgb(mix(foreground, background, 0.85)),
      textHeaderSelected: toRgb(primaryForeground),
      bgCell: toRgb(background),
      bgCellMedium: toRgb(mix(muted, background, 0.5)),
      bgHeader: toRgb(mix(muted, background, 0.45)),
      bgHeaderHasFocus: toRgb(mix(muted, background, 0.8)),
      bgHeaderHovered: toRgb(muted),
      bgBubble: toRgb(muted),
      bgBubbleSelected: toRgb(background),
      bgSearchResult: toRgb(mix(warning, background, 0.3)),
      borderColor: toRgb(border),
      horizontalBorderColor: toRgb(mix(border, background, 0.6)),
      headerBottomBorderColor: toRgb(border),
      drilldownBorder: toRgb(border),
      linkColor: toRgb(primary),
      resizeIndicatorColor: toRgb(primary),
      cellHorizontalPadding: 10,
      cellVerticalPadding: 3,
      headerIconSize: 15,
      headerFontStyle: `600 ${String(fontSize - 1)}px ${sansFont},`,
      baseFontStyle: `${String(fontSize)}px`,
      markerFontStyle: `${String(fontSize - 2)}px`,
      fontFamily: monoFont,
      editorFontSize: `${String(fontSize)}px`,
      lineHeight: 1.4,
      roundingRadius: 4,
    },
    keys: {
      primary: { bgIconHeader: toRgb(over("primary-key")) },
      foreign: { bgIconHeader: toRgb(over("foreign-key")) },
    },
    cells: {
      null: { textDark: toRgb(faintText), baseFontStyle: `italic ${String(fontSize)}px` },
      edited: { bgCell: toRgb(mix(warning, background, 0.18)) },
    },
    rows: {
      inserted: { bgCell: toRgb(mix(success, background, 0.14)) },
      deleted: {
        bgCell: toRgb(mix(destructive, background, 0.14)),
        textDark: toRgb(mutedForeground),
      },
    },
  };
}
