import { describe, expect, it } from "vitest";
import { MAX_ZOOM, MIN_ZOOM, drawnScale, pinchView, zoomAround, type CameraView, type Point } from "./graphCamera";

const worldAt = (view: CameraView, at: Point): Point => ({ x: (at.x - view.x) / view.k, y: (at.y - view.y) / view.k });

describe("zoomAround", () => {
  it("keeps the point under the cursor in place, also when the zoom stops at its limit", () => {
    const view = { k: 1, x: 30, y: -20 };
    const at = { x: 80, y: 60 };
    for (const factor of [1.5, 100, 0.001]) {
      const zoomed = zoomAround(view, factor, at);
      expect(worldAt(zoomed, at).x).toBeCloseTo(worldAt(view, at).x);
      expect(worldAt(zoomed, at).y).toBeCloseTo(worldAt(view, at).y);
    }
    expect(zoomAround(view, 100, at).k).toBe(MAX_ZOOM);
    expect(zoomAround(view, 0.001, at).k).toBe(MIN_ZOOM);
  });
});

describe("pinchView", () => {
  const start = { k: 0.5, x: 10, y: 5 };

  it("zooms by how far the fingers spread and keeps what was between them between them", () => {
    const view = pinchView(start, [{ x: -50, y: 0 }, { x: 50, y: 0 }], [{ x: -80, y: 40 }, { x: 120, y: 40 }]);
    expect(view.k).toBeCloseTo(1);
    const held = worldAt(start, { x: 0, y: 0 });
    expect(worldAt(view, { x: 20, y: 40 }).x).toBeCloseTo(held.x);
    expect(worldAt(view, { x: 20, y: 40 }).y).toBeCloseTo(held.y);
  });

  it("only moves when the fingers travel together", () => {
    expect(pinchView(start, [{ x: 0, y: 0 }, { x: 60, y: 0 }], [{ x: 7, y: 9 }, { x: 67, y: 9 }])).toEqual({ k: 0.5, x: 17, y: 14 });
  });

  it("survives two fingers on one spot", () => {
    expect(pinchView(start, [{ x: 0, y: 0 }, { x: 0, y: 0 }], [{ x: 0, y: 0 }, { x: 0, y: 0 }])).toEqual(start);
  });
});

describe("drawnScale", () => {
  it("draws shapes whole close up and smaller far out, down to a size that can still be tapped", () => {
    expect(drawnScale(1)).toBe(1);
    expect(drawnScale(0.45)).toBeCloseTo(0.75);
    expect(drawnScale(MIN_ZOOM)).toBe(0.55);
  });
});
