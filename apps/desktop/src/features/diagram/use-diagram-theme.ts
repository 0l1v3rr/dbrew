import { useEffect, useState } from "react";
import { loadDiagramFonts } from "@/features/diagram/diagram-fonts.ts";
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
    void loadDiagramFonts().then(refresh);

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return theme;
}
