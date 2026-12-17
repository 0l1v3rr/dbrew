import { useEffect, useState } from "react";
import { buildGridTheme, type GridTheme } from "@/components/data-grid/grid-theme.ts";
import { readTokenColor, subscribeTheme } from "@/lib/theme-tokens.ts";

export function useGridTheme(fontSize: number): GridTheme {
  const [version, setVersion] = useState(0);
  const [built, setBuilt] = useState(() => ({
    version,
    fontSize,
    theme: buildGridTheme(readTokenColor, fontSize),
  }));

  if (built.version !== version || built.fontSize !== fontSize) {
    setBuilt({ version, fontSize, theme: buildGridTheme(readTokenColor, fontSize) });
  }

  useEffect(() => {
    const refresh = (): void => {
      setVersion((current) => current + 1);
    };
    const unsubscribe = subscribeTheme(refresh);

    let active = true;
    void Promise.all([
      document.fonts.load(`${String(fontSize)}px "JetBrains Mono Variable"`),
      document.fonts.load(`600 ${String(fontSize - 1)}px "Inter Variable"`),
    ]).then(() => {
      if (active) {
        refresh();
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [fontSize]);

  useEffect(() => {
    const refresh = (): void => {
      setVersion((current) => current + 1);
    };
    const density = window.matchMedia(`(resolution: ${String(window.devicePixelRatio)}dppx)`);
    density.addEventListener("change", refresh);

    return () => {
      density.removeEventListener("change", refresh);
    };
  }, [version]);

  return built.theme;
}
