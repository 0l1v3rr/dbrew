import type { Rectangle } from "@glideapps/glide-data-grid";

/** The room the arrow takes at the right end of a cell, which is also where a click follows it. */
const linkWidth = 26;
const iconSize = 13;

export function isOnReferenceLink(x: number, cellWidth: number): boolean {
  return x >= cellWidth - linkWidth;
}

/** Draws the cell in the room left of the arrow, then the arrow. */
export function drawReferenceLink(
  ctx: CanvasRenderingContext2D,
  { x, y, width, height }: Rectangle,
  options: { color: string; alignRight: boolean },
  drawContent: () => void,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width - linkWidth, height);
  ctx.clip();
  if (options.alignRight) {
    ctx.translate(10 - linkWidth, 0);
  }
  drawContent();
  ctx.restore();

  const scale = iconSize / 24;
  ctx.save();
  ctx.translate(x + width - (linkWidth + iconSize) / 2, y + (height - iconSize) / 2);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(7, 7);
  ctx.lineTo(17, 7);
  ctx.lineTo(17, 17);
  ctx.moveTo(7, 17);
  ctx.lineTo(17, 7);
  ctx.strokeStyle = options.color;
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}
