import { useEffect, useState } from "react";
import { buildDiagramTheme, type DiagramTheme } from "@/features/diagram/paint-diagram.ts";
import { readTokenColor, subscribeTheme } from "@/lib/theme-tokens.ts";

export function useDiagramTheme(): DiagramTheme {
  const [theme, setTheme] = useState(() => buildDiagramTheme(readTokenColor));

  useEffect(() => {
    let active = true;
    const refresh = (): void => {
      if (active) {
        setTheme(buildDiagramTheme(readTokenColor));
      }
    };
    const unsubscribe = subscribeTheme(refresh);
    void Promise.all([
      document.fonts.load('12px "Inter Variable"'),
      document.fonts.load('600 13px "Inter Variable"'),
      document.fonts.load('11px "JetBrains Mono Variable"'),
    ]).then(refresh);

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return theme;
}
