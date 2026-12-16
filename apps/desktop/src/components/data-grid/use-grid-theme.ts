import { useEffect, useState } from "react";
import { buildGridTheme, type GridTheme, type Rgba } from "@/components/data-grid/grid-theme.ts";

function createTokenReader(): (token: string) => Rgba {
  const styles = getComputedStyle(document.documentElement);
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });

  return (token) => {
    if (!context) {
      return [0, 0, 0, 1];
    }

    context.clearRect(0, 0, 1, 1);
    context.fillStyle = styles.getPropertyValue(`--${token}`).trim() || "#000";
    context.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0, a = 255] = context.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
}

function readGridTheme(): GridTheme {
  return buildGridTheme(createTokenReader());
}

export function useGridTheme(): GridTheme {
  const [theme, setTheme] = useState(readGridTheme);

  useEffect(() => {
    const refresh = (): void => {
      setTheme(readGridTheme());
    };
    const observer = new MutationObserver(refresh);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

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
      observer.disconnect();
    };
  }, []);

  return theme;
}
