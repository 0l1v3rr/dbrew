import { describe, expect, it } from "vitest";
import {
  fitViewport,
  MAX_ZOOM,
  START_ZOOM,
  startViewport,
  toWorld,
  zoomAt,
} from "@/features/diagram/viewport.ts";

describe("fitViewport", () => {
  it("shrinks a large diagram to fit and centers it", () => {
    const view = fitViewport(
      { x: 100, y: 50, width: 4000, height: 1000 },
      { width: 1096, height: 800 },
    );

    expect(view.zoom).toBe(0.25);
    expect(toWorld(view, { x: 548, y: 400 })).toEqual({ x: 2100, y: 550 });
  });

  it("never zooms in past 100% for a small diagram", () => {
    const view = fitViewport({ x: 0, y: 0, width: 260, height: 100 }, { width: 1000, height: 800 });

    expect(view).toEqual({ x: 370, y: 350, zoom: 1 });
  });

  it("stays at the origin without tables or before the size is known", () => {
    const origin = { x: 0, y: 0, zoom: 1 };

    expect(fitViewport(null, { width: 1000, height: 800 })).toEqual(origin);
    expect(fitViewport({ x: 5, y: 5, width: 10, height: 10 }, { width: 0, height: 0 })).toEqual(
      origin,
    );
  });
});

describe("zoomAt", () => {
  it("keeps the point under the pointer in place", () => {
    const view = { x: 40, y: -20, zoom: 0.5 };
    const pointer = { x: 300, y: 200 };

    const zoomed = zoomAt(view, 2, pointer);

    expect(zoomed.zoom).toBe(1);
    expect(toWorld(zoomed, pointer)).toEqual(toWorld(view, pointer));
  });

  it("stops at the largest zoom", () => {
    expect(zoomAt({ x: 0, y: 0, zoom: 2 }, 10, { x: 0, y: 0 }).zoom).toBe(MAX_ZOOM);
  });
});

describe("startViewport", () => {
  it("fits a diagram that fits at a readable zoom", () => {
    const bounds = { x: 0, y: 0, width: 800, height: 400 };
    const size = { width: 1096, height: 800 };

    expect(startViewport(bounds, size)).toEqual(fitViewport(bounds, size));
  });

  it("opens a large diagram at the start zoom from its top left corner", () => {
    const view = startViewport(
      { x: 100, y: 50, width: 4000, height: 1000 },
      { width: 1096, height: 800 },
    );

    expect(view.zoom).toBe(START_ZOOM);
    expect(toWorld(view, { x: 48, y: 48 })).toEqual({ x: 100, y: 50 });
  });
});
