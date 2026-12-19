export type Point = { x: number; y: number };

export type Size = { width: number; height: number };

export type Rect = Point & Size;

export type Viewport = { x: number; y: number; zoom: number };

export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 2.5;
export const START_ZOOM = 0.85;

const FIT_PADDING = 48;

export function toWorld(view: Viewport, point: Point): Point {
  return { x: (point.x - view.x) / view.zoom, y: (point.y - view.y) / view.zoom };
}

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

export function zoomAt(view: Viewport, factor: number, point: Point): Viewport {
  const zoom = clampZoom(view.zoom * factor);
  const world = toWorld(view, point);
  return { x: point.x - world.x * zoom, y: point.y - world.y * zoom, zoom };
}

export function fitViewport(bounds: Rect | null, size: Size): Viewport {
  if (bounds === null || size.width === 0 || size.height === 0) {
    return { x: 0, y: 0, zoom: 1 };
  }
  const zoom = clampZoom(
    Math.min(
      1,
      (size.width - FIT_PADDING * 2) / bounds.width,
      (size.height - FIT_PADDING * 2) / bounds.height,
    ),
  );
  return {
    x: (size.width - bounds.width * zoom) / 2 - bounds.x * zoom,
    y: (size.height - bounds.height * zoom) / 2 - bounds.y * zoom,
    zoom,
  };
}

/** How a diagram opens: fitted, unless that makes it smaller than START_ZOOM. Then at START_ZOOM, from its top left corner. */
export function startViewport(bounds: Rect | null, size: Size): Viewport {
  const fit = fitViewport(bounds, size);
  if (bounds === null || fit.zoom >= START_ZOOM) {
    return fit;
  }
  return {
    x: FIT_PADDING - bounds.x * START_ZOOM,
    y: FIT_PADDING - bounds.y * START_ZOOM,
    zoom: START_ZOOM,
  };
}
