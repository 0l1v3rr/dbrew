import { type Scene, sceneBounds } from "@/features/diagram/diagram-scene.ts";
import { type DiagramTheme, paintDiagram } from "@/features/diagram/paint-diagram.ts";

const MARGIN = 40;
const MAX_SIDE = 8192;

/** The whole diagram as a PNG, whatever part of it is on screen. */
export async function renderDiagramImage(scene: Scene, theme: DiagramTheme): Promise<Blob> {
  const bounds = sceneBounds(scene.tables);
  if (bounds === null) {
    throw new Error("The diagram has no tables to save.");
  }
  const size = { width: bounds.width + MARGIN * 2, height: bounds.height + MARGIN * 2 };
  const ratio = Math.min(2, MAX_SIDE / size.width, MAX_SIDE / size.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(size.width * ratio);
  canvas.height = Math.round(size.height * ratio);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not draw the diagram.");
  }
  paintDiagram(ctx, scene, {
    view: { x: MARGIN - bounds.x, y: MARGIN - bounds.y, zoom: 1 },
    size,
    ratio,
    theme,
    highlight: { edges: new Set(), columns: new Set(), tables: new Set() },
    dots: false,
  });

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("Could not draw the diagram."));
      }
    }, "image/png");
  });
}
