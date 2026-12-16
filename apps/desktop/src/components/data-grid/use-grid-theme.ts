import { useEffect, useState } from "react";
import { buildGridTheme, type GridTheme } from "@/components/data-grid/grid-theme.ts";
import { readTokenColor, subscribeTheme } from "@/lib/theme-tokens.ts";

function readGridTheme(): GridTheme {
  return buildGridTheme(readTokenColor);
}

export function useGridTheme(): GridTheme {
  const [theme, setTheme] = useState(readGridTheme);

  useEffect(() => {
    const refresh = (): void => {
      setTheme(readGridTheme());
    };
    const unsubscribe = subscribeTheme(refresh);

    let active = true;
    void Promise.all([
      document.fonts.load('12.5px "JetBrains Mono Variable"'),
      document.fonts.load('600 12px "Inter Variable"'),
    ]).then(() => {
      if (active) {
        refresh();
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return theme;
}
