export type Rgba = readonly [number, number, number, number];

let canvasContext: CanvasRenderingContext2D | null = null;

export function readTokenColor(token: string): Rgba {
  canvasContext ??= document.createElement("canvas").getContext("2d", {
    willReadFrequently: true,
  });

  if (!canvasContext) {
    return [0, 0, 0, 1];
  }

  const value = getComputedStyle(document.documentElement).getPropertyValue(`--${token}`).trim();
  canvasContext.globalCompositeOperation = "copy";
  canvasContext.fillStyle = value || "#000";
  canvasContext.fillRect(0, 0, 1, 1);
  const [red = 0, green = 0, blue = 0, alpha = 255] = canvasContext.getImageData(0, 0, 1, 1).data;
  return [red, green, blue, alpha / 255];
}

export function isDarkTheme(): boolean {
  return document.documentElement.classList.contains("dark");
}

export function subscribeTheme(listener: () => void): () => void {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => {
    observer.disconnect();
  };
}
