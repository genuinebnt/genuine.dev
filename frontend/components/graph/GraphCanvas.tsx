"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import type { CorpusGraph, GraphEdgeKind, GraphNode } from "../../lib/api";
import { MAX_ZOOM, MIN_ZOOM, drawnScale, pinchView, zoomAround, type CameraView, type Point } from "../../lib/graphCamera";
import { LAYOUT_ALPHA_MIN, forcesFor, seedBodies, shakeBodies, stepLayout, type Body } from "../../lib/graphLayout";
import { CAMERA_EASE_MS, blend, renderFraction, HOVER_EASE_MS, easeToward, newClock, resetClock, stepsDue } from "../../lib/graphClock";
import type { NodeShape } from "../../lib/graphView";
import { ARROW_DIRECTION, nextInDirection } from "../../lib/graphKeys";
import { plural } from "../../lib/plural";

/** What the canvas should show; the workspace owns it, the canvas only draws it. */
export type GraphPaint = {
  colourOf: (node: GraphNode) => string;
  shapeOf: (node: GraphNode) => NodeShape;
  visibleKinds: Set<GraphEdgeKind>;
  /** Removed from the picture (a topic switched off, a read page hidden). */
  hidden: (node: GraphNode) => boolean;
  selected: string | null;
  /** Pages that stay bright; everything else recedes. Null means all of them. */
  lit: Set<string> | null;
  path: { nodes: Set<string>; hops: [string, string][] } | null;
  /** Semantic neighbours of the selected page ("similar means: meaning"). */
  semantic: [string, string][];
  /** Pages marked with a pulsing halo (the "where to start" picks). */
  halos: Set<string>;
  /** Pages an insight is about, by the severity colour variable their ring is drawn in (owner only, "Show insights"). */
  rings: Map<string, string>;
  labelsAll: boolean;
  clusters: boolean;
};

export type GraphCanvasHandle = {
  /** Frames `slugs` (or every visible page) in the part of the canvas no panel covers. */
  fit: (slugs?: Set<string>) => void;
  /** Moves the view so `slug` is drawn between two heights of the canvas, when something covers the rest. */
  reveal: (slug: string, from: number, to: number) => void;
  /** Puts the view back where `reveal` found it, unless it was moved since. */
  unreveal: () => void;
  zoomBy: (factor: number) => void;
  reheat: () => void;
  shake: () => void;
};

/** How far outside a shape a press still means it, in screen pixels; a finger is wider than a pointer. */
const REACH_PX = { mouse: 6, touch: 16 };

const CLOSEST_ON_PHONE = 2;
const LABEL_ROOM = 26;
/** The least time between two pictures while only the dashes and halos move. They go about a pixel in it, so more pictures would look the
 *  same, and the whole map is drawn for each. A hair under two frames of a 60 Hz screen. */
const FLOW_FRAME_MS = 1000 / 30 - 2;

/** Below this many pixels of movement a press is a click, not a drag. */
const CLICK_SLOP = 4;

/**
 * Shortens a headline from the middle: a series numbers its parts at the end, so tail
 * truncation would collapse every part to the same label.
 */
function shorten(title: string): string {
  if (title.length <= 26) return title;
  return `${title.slice(0, 14).trimEnd()}…${title.slice(-10).trimStart()}`;
}

/**
 * Canvas can't read `var(--x)`; resolve it, and cache per frame. Topic colours arrive as
 * `var(--t-rust, var(--dim))`, so a fallback that is itself a `var()` is followed too: a
 * value left unresolved is an invalid canvas colour, which paints black.
 */
function colourResolver() {
  const style = getComputedStyle(document.documentElement);
  const cache = new Map<string, string>();
  const resolve = (value: string, depth: number): string => {
    const match = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/.exec(value.trim());
    if (!match) return value.trim();
    const own = style.getPropertyValue(match[1]).trim();
    if (own) return depth > 0 ? resolve(own, depth - 1) : own;
    return match[2] && depth > 0 ? resolve(match[2], depth - 1) : "#888";
  };
  return (value: string) => {
    const hit = cache.get(value);
    if (hit) return hit;
    const resolved = resolve(value, 4);
    cache.set(value, resolved);
    return resolved;
  };
}

/** Standing in for `prefers-reduced-motion`: no entrance, flow, pulse or eased camera. */
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/** Convex hull (Andrew's monotone chain), for the cluster outlines. */
function convexHull(points: { x: number; y: number }[]): { x: number; y: number }[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const build = (list: { x: number; y: number }[]) => {
    const out: { x: number; y: number }[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...build(sorted), ...build(sorted.reverse())];
}

function traceShape(ctx: CanvasRenderingContext2D, shape: NodeShape, x: number, y: number, r: number) {
  ctx.beginPath();
  if (shape === "circle") {
    ctx.arc(x, y, r, 0, Math.PI * 2);
  } else if (shape === "square") {
    ctx.roundRect(x - r, y - r, r * 2, r * 2, r * 0.45);
  } else {
    ctx.moveTo(x, y - r * 1.25);
    ctx.lineTo(x + r * 1.25, y);
    ctx.lineTo(x, y + r * 1.25);
    ctx.lineTo(x - r * 1.25, y);
    ctx.closePath();
  }
}

export const GraphCanvas = forwardRef<
  GraphCanvasHandle,
  {
    graph: CorpusGraph;
    paint: GraphPaint;
    onSelect: (slug: string | null) => void;
    onZoom?: (zoom: number) => void;
    minimapRef?: React.RefObject<HTMLCanvasElement | null>;
    /**
     * On a phone's page: how much of the canvas its find field and its card cover, so the pages are framed in what is left. A
     * finger there always moves the view; a page stays where the layout put it.
     */
    covered?: { top: number; bottom: number };
  }
>(function GraphCanvas({ graph, paint, onSelect, onZoom, minimapRef, covered }, handle) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Everything a frame touches lives in refs: a React render per frame would be sixty
  // reconciliations a second to move pixels the canvas draws anyway.
  const bodiesRef = useRef<Body[]>([]);
  // Built once per layout: the simulation resolves every edge each frame.
  const bodyBySlugRef = useRef(new Map<string, Body>());
  const alphaRef = useRef(1);
  const frameRef = useRef(0);
  const viewRef = useRef<CameraView>({ k: 1, x: 0, y: 0 });
  // The camera eases toward this; direct manipulation (pan, drag) moves both at once.
  const viewTargetRef = useRef<CameraView>({ k: 1, x: 0, y: 0 });
  // While true the view frames the layout as it settles.
  const followRef = useRef(true);
  // The pages the view was last asked to frame, all of them without `slugs`; null once the reader has moved it themselves.
  const framedRef = useRef<{ slugs?: Set<string> } | null>({});
  const coveredRef = useRef(covered);
  // Nothing moves, or uses the battery, while the canvas is off the screen (another of a phone's pages, a scrolled one).
  const seenRef = useRef(false);
  // Only the dashes and halos move: `FLOW_FRAME_MS`.
  const strollingRef = useRef(false);
  const bornRef = useRef(0);
  const clockRef = useRef(newClock());
  const hasStepped = useRef(false);
  const lastZoomPercentRef = useRef(-1);
  const frameAtRef = useRef<number | null>(null);
  // Positions before the latest physics step, so a frame between two steps can draw in between.
  const previousRef = useRef<Float64Array | null>(null);
  const hoverAmountRef = useRef(new Map<string, number>());
  const tooltipRef = useRef<HTMLDivElement>(null);
  const paintRef = useRef(paint);
  const hoveredRef = useRef<Body | null>(null);
  const pressRef = useRef<{ body: Body | null; startX: number; startY: number; lastX: number; lastY: number; moved: boolean } | null>(
    null,
  );
  // Every finger (or the mouse button) on the canvas, and what two of them held when the second came down.
  const pointersRef = useRef(new Map<number, Point>());
  const pinchRef = useRef<{ view: CameraView; from: readonly [Point, Point] } | null>(null);
  /** The view `reveal` left and the one it went to. */
  const revealedRef = useRef<{ before: CameraView; after: CameraView } | null>(null);

  const peakRank = useMemo(() => Math.max(...graph.nodes.map((n) => n.rank), Number.MIN_VALUE), [graph.nodes]);

  const size = () => {
    const stage = stageRef.current;
    return { w: stage?.clientWidth ?? 800, h: stage?.clientHeight ?? 600 };
  };

  const toWorld = (sx: number, sy: number) => {
    const { w, h } = size();
    const v = viewRef.current;
    return { x: (sx - w / 2 - v.x) / v.k, y: (sy - h / 2 - v.y) / v.k };
  };

  /** The page nearest to a point of the canvas, of those within reach of it. */
  const nodeAt = (sx: number, sy: number, slack = REACH_PX.mouse): Body | null => {
    const { x, y } = toWorld(sx, sy);
    const k = viewRef.current.k;
    let nearest: Body | null = null;
    let least = Infinity;
    for (const body of bodiesRef.current) {
      if (paintRef.current.hidden(body)) continue;
      const away = Math.hypot(x - body.x, y - body.y);
      if (away > (body.s / 2 + slack) / k || away >= least) continue;
      nearest = body;
      least = away;
    }
    return nearest;
  };

  /** The reader moved the view: from here on it stays where they put it. */
  const takeOver = () => {
    followRef.current = false;
    framedRef.current = null;
  };

  const tick = useCallback(() => {
    const { w, h } = size();
    alphaRef.current = stepLayout(bodiesRef.current, graph.edges, bodyBySlugRef.current, forcesFor(w, h), {
      alpha: alphaRef.current,
      pinned: pressRef.current?.body ?? null,
      visibleKinds: paintRef.current.visibleKinds,
    });
  }, [graph.edges]);

  const drawMinimap = useCallback(
    (colour: (v: string) => string) => {
      const mini = minimapRef?.current;
      const ctx = mini?.getContext("2d");
      const bodies = bodiesRef.current.filter((b) => !paintRef.current.hidden(b));
      if (!mini || !ctx || bodies.length === 0) return;
      const ratio = window.devicePixelRatio || 1;
      const mw = mini.clientWidth;
      const mh = mini.clientHeight;
      if (mini.width !== mw * ratio) {
        mini.width = mw * ratio;
        mini.height = mh * ratio;
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, mw, mh);
      const xs = bodies.map((b) => b.x);
      const ys = bodies.map((b) => b.y);
      const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const scale = Math.min((mw - 16) / Math.max(maxX - minX, 1), (mh - 16) / Math.max(maxY - minY, 1));
      const ox = (mw - (maxX - minX) * scale) / 2 - minX * scale;
      const oy = (mh - (maxY - minY) * scale) / 2 - minY * scale;
      for (const body of bodies) {
        ctx.fillStyle = colour(paintRef.current.colourOf(body));
        ctx.beginPath();
        ctx.arc(body.x * scale + ox, body.y * scale + oy, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      // The part of the world the main canvas shows right now.
      const { w, h } = size();
      const tl = toWorld(0, 0);
      const br = toWorld(w, h);
      const fnc = colour("var(--fnc)");
      ctx.strokeStyle = fnc;
      ctx.lineWidth = 1.5;
      ctx.fillStyle = `color-mix(in oklab, ${fnc} 8%, transparent)`;
      ctx.beginPath();
      ctx.roundRect(tl.x * scale + ox, tl.y * scale + oy, (br.x - tl.x) * scale, (br.y - tl.y) * scale, 4);
      ctx.fill();
      ctx.stroke();
    },
    // `size`/`toWorld` read refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [minimapRef],
  );

  const draw = useCallback(
    (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      const { w, h } = size();
      const ratio = window.devicePixelRatio || 1;
      const p = paintRef.current;
      const v = viewRef.current;
      const colour = colourResolver();
      const bg = colour("var(--bg)");
      const mut = colour("var(--mut)");

      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.translate(w / 2 + v.x, h / 2 + v.y);
      ctx.scale(v.k, v.k);
      const px = 1 / v.k; // one screen pixel, in world units
      const scale = drawnScale(v.k);

      const bodies = bodiesRef.current.filter((b) => !p.hidden(b));
      const at = new Map(bodies.map((b) => [b.slug, b]));
      const motion = !reducedMotion();
      const isLit = (slug: string) => !p.lit || p.lit.has(slug);
      const born = (index: number) => (motion ? easeOutCubic(Math.min(1, Math.max(0, (now - bornRef.current - index * 14) / 650))) : 1);

      if (p.clusters) {
        const groups = new Map<string, Body[]>();
        for (const b of bodies) groups.set(b.topic || "untagged", [...(groups.get(b.topic || "untagged") ?? []), b]);
        ctx.lineJoin = "round";
        for (const members of groups.values()) {
          if (members.length < 2) continue;
          const c = colour(p.colourOf(members[0]));
          const hull = members.length > 2 ? convexHull(members) : members;
          ctx.beginPath();
          hull.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
          ctx.closePath();
          // A wide round-joined stroke inflates the hull into a soft territory around its pages.
          ctx.globalAlpha = 0.07;
          ctx.fillStyle = c;
          ctx.strokeStyle = c;
          ctx.lineWidth = 44 * px;
          ctx.fill();
          ctx.stroke();
          ctx.globalAlpha = 0.16;
          ctx.setLineDash([2 * px, 5 * px]);
          ctx.lineWidth = 1.2 * px;
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.globalAlpha = 1;
      }

      for (const edge of graph.edges) {
        if (!p.visibleKinds.has(edge.kind)) continue;
        const a = at.get(edge.from);
        const b = at.get(edge.to);
        if (!a || !b) continue;
        const incident = p.selected !== null && (edge.from === p.selected || edge.to === p.selected);
        const dim = p.path ? true : !(isLit(edge.from) && isLit(edge.to));
        ctx.globalAlpha = (dim ? 0.1 : 1) * Math.min(born(0), 1);
        if (incident && !p.path) {
          ctx.strokeStyle = colour("var(--fg)");
          ctx.lineWidth = 2 * px;
          // Energy runs along the selected page's links.
          ctx.setLineDash(motion ? [6 * px, 5 * px] : []);
          ctx.lineDashOffset = motion ? (-(now / 1000) * 20 * px) % (11 * px) : 0;
        } else {
          ctx.lineDashOffset = 0;
          ctx.lineWidth = 1.4 * px;
          ctx.setLineDash(edge.kind === "tag" ? [4 * px, 4 * px] : []);
          ctx.strokeStyle =
            edge.kind === "series"
              ? `color-mix(in oklab, ${colour("var(--vio)")} 65%, transparent)`
              : edge.kind === "wiki"
                ? `color-mix(in oklab, ${colour("var(--grn)")} 60%, transparent)`
                : `color-mix(in oklab, ${mut} 38%, transparent)`;
        }
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.lineDashOffset = 0;

      ctx.strokeStyle = `color-mix(in oklab, ${colour("var(--vio)")} 75%, transparent)`;
      ctx.lineWidth = 1.6 * px;
      ctx.setLineDash([5 * px, 4 * px]);
      for (const [from, to] of p.semantic) {
        const a = at.get(from);
        const b = at.get(to);
        if (!a || !b) continue;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      if (p.path) {
        // A flowing dash shows direction along the traced route.
        ctx.strokeStyle = colour("var(--fnc)");
        ctx.lineWidth = 3.2 * px;
        ctx.setLineDash([8 * px, 6 * px]);
        ctx.lineDashOffset = (-(now / 1000) * 22 * px) % (14 * px);
        for (const [from, to] of p.path.hops) {
          const a = at.get(from);
          const b = at.get(to);
          if (!a || !b) continue;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        ctx.lineDashOffset = 0;
      }
      ctx.setLineDash([]);

      const ranked = [...bodies].sort((a, b) => b.rank - a.rank);
      const bigCutoff = ranked[Math.max(0, Math.floor(ranked.length * 0.15) - 1)]?.rank ?? Infinity;
      const pulse = (now % 1600) / 1600;

      const dark = getComputedStyle(document.documentElement).colorScheme !== "light";
      const hoverAmounts = hoverAmountRef.current;
      bodies.forEach((body, index) => {
        const onPath = p.path?.nodes.has(body.slug) ?? false;
        const dim = p.path ? !onPath : !isLit(body.slug);
        const shape = p.shapeOf(body);
        const fill = colour(p.colourOf(body));
        const hover = hoverAmounts.get(body.slug) ?? 0;
        const arrival = born(index);
        const r = (body.s / 2) * scale * (1 + 0.25 * hover) * (0.4 + 0.6 * arrival) * px;
        const base = (dim ? 0.16 : 1) * arrival;
        ctx.globalAlpha = base;

        if (p.halos.has(body.slug) && !dim) {
          ctx.globalAlpha = 0.7 * (1 - pulse);
          ctx.strokeStyle = fill;
          ctx.lineWidth = 1.5 * px;
          ctx.beginPath();
          ctx.arc(body.x, body.y, ((body.s / 2) * scale + 7) * (0.85 + pulse * 0.65) * px, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = base;
        }
        const insightRing = p.rings.get(body.slug);
        if (insightRing) {
          // A ring is the point of the switch, so a page that recedes keeps a visible one.
          ctx.globalAlpha = Math.max(base, 0.7 * arrival);
          ctx.strokeStyle = colour(insightRing);
          ctx.lineWidth = 2 * px;
          ctx.beginPath();
          ctx.arc(body.x, body.y, ((body.s / 2) * scale + 9) * px, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = base;
        }
        const ring = body.slug === p.selected ? fill : onPath ? colour("var(--fnc)") : null;
        if (ring) {
          ctx.fillStyle = ring;
          traceShape(ctx, shape, body.x, body.y, r + 6 * px);
          ctx.fill();
        }
        ctx.fillStyle = bg;
        traceShape(ctx, shape, body.x, body.y, r + 3 * px);
        ctx.fill();
        ctx.fillStyle = fill;
        // A soft glow reads as light on the dark canvas; on a light theme it would only smudge.
        if (!dim && dark) {
          ctx.shadowColor = fill;
          ctx.shadowBlur = (8 + 14 * hover + (body.slug === p.selected ? 10 : 0)) * ratio;
        }
        traceShape(ctx, shape, body.x, body.y, r);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.shadowColor = "transparent";
      });
      ctx.globalAlpha = 1;

      // Labels: the selected and hovered page always; then by rank, skipping any that collide.
      const fontSize = (coveredRef.current ? 12.5 : 11) * px;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const placed: { l: number; r: number; t: number; b: number }[] = [];
      const order = [...bodies].sort((a, b) => {
        const pri = (x: Body) => (x.slug === p.selected || x === hoveredRef.current ? Infinity : x.rank);
        return pri(b) - pri(a);
      });
      for (const body of order) {
        const always = body.slug === p.selected || body === hoveredRef.current;
        const dim = p.path ? !p.path.nodes.has(body.slug) : !isLit(body.slug);
        // On a phone the neighbours of the page on the card are what it shows, so each of them says its name.
        const near = coveredRef.current !== undefined && p.lit !== null;
        if (!always && (dim || (!near && !p.labelsAll && body.degree < 2 && v.k < 1.4))) continue;
        const selected = body.slug === p.selected;
        const big = body.rank >= bigCutoff;
        ctx.font = `${selected ? 700 : big ? 600 : 500} ${fontSize}px Inter, system-ui, sans-serif`;
        const text = shorten(body.title);
        const tw = ctx.measureText(text).width;
        const cy = body.y + ((body.s / 2) * scale + 6) * px + fontSize;
        const box = { l: body.x - tw / 2 - 7 * px, r: body.x + tw / 2 + 7 * px, t: cy - fontSize * 0.75, b: cy + fontSize * 0.75 };
        if (!always && placed.some((o) => box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t)) continue;
        // A label that would sit on another page's shape hides the shape; the page is labelled once there is room (zoomed in).
        if (!always && bodies.some((o) => {
          if (o === body || (near && !isLit(o.slug))) return false;
          const reach = ((o.s / 2) * scale + 2) * px;
          return o.x + reach > box.l && o.x - reach < box.r && o.y + reach > box.t && o.y - reach < box.b;
        })) continue;
        placed.push(box);
        ctx.fillStyle = selected ? colour("var(--panel)") : `color-mix(in oklab, ${bg} 72%, transparent)`;
        ctx.beginPath();
        ctx.roundRect(box.l, box.t, box.r - box.l, box.b - box.t, 6 * px);
        ctx.fill();
        if (selected) {
          ctx.strokeStyle = colour("var(--line)");
          ctx.lineWidth = 1 * px;
          ctx.stroke();
        }
        ctx.fillStyle = selected || big ? colour("var(--fg)") : mut;
        ctx.fillText(text, body.x, cy);
      }

      drawMinimap(colour);
    },
    // `size` reads a ref only.
     
    [graph.edges, drawMinimap],
  );

  /** The workspace shows a rounded percentage; telling it only when that changes keeps React out of the frame. */
  const reportZoom = useCallback(() => {
    const percent = Math.round(viewRef.current.k * 100);
    if (percent === lastZoomPercentRef.current) return;
    lastZoomPercentRef.current = percent;
    onZoomRef.current?.(viewRef.current.k);
  }, []);

  /** Moves the camera and each node's hover amount a step toward where they are headed; true while any still travels. */
  const easeFrame = useCallback((elapsedMs: number) => {
    const quick = reducedMotion();
    const v = viewRef.current;
    const t = viewTargetRef.current;
    let moving = false;
    if (Math.abs(t.k - v.k) > 0.0005 || Math.abs(t.x - v.x) > 0.3 || Math.abs(t.y - v.y) > 0.3) {
      const ease = (from: number, to: number) => (quick ? to : easeToward(from, to, elapsedMs, CAMERA_EASE_MS));
      viewRef.current = { k: ease(v.k, t.k), x: ease(v.x, t.x), y: ease(v.y, t.y) };
      moving = !quick;
      reportZoom();
    } else if (v !== t && (v.k !== t.k || v.x !== t.x || v.y !== t.y)) {
      viewRef.current = { ...t };
    }
    const amounts = hoverAmountRef.current;
    const hovered = hoveredRef.current?.slug;
    for (const body of bodiesRef.current) {
      const now = amounts.get(body.slug) ?? 0;
      const goal = body.slug === hovered ? 1 : 0;
      if (now === goal) continue;
      const next = quick || Math.abs(goal - now) < 0.02 ? goal : easeToward(now, goal, elapsedMs, HOVER_EASE_MS);
      if (next === 0) amounts.delete(body.slug);
      else amounts.set(body.slug, next);
      moving ||= next !== goal;
    }
    return moving;
  }, [reportZoom]);

  /** The view that shows `slugs` (or every visible page) in the part of the canvas no control covers. */
  const framing = useCallback((slugs?: Set<string>): CameraView | null => {
    const bodies = bodiesRef.current.filter((b) => !paintRef.current.hidden(b) && (!slugs || slugs.has(b.slug)));
    if (bodies.length === 0) return null;
    const { w, h } = size();
    const pad = coveredRef.current ? 72 : w < 600 ? 28 : 80;
    // A label hangs about 70px either side of its node (90 in the larger type over a phone's card), so the edge nodes need that room.
    const padX = coveredRef.current ? 96 : w < 600 ? 76 : pad;
    const xs = bodies.map((b) => b.x);
    const ys = bodies.map((b) => b.y);
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const free = Math.max(w, 200);
    // The legend and the control bar cover strips of the canvas; on a phone the legend wraps to two rows, so it covers more.
    const { top, bottom } = coveredRef.current ?? { top: w < 600 ? 84 : 24, bottom: 64 };
    // A page and its two neighbours do not fill a phone's screen: their names would run into each other.
    const closest = coveredRef.current ? CLOSEST_ON_PHONE : MAX_ZOOM;
    const k = Math.min(closest, Math.max(MIN_ZOOM, Math.min((free - padX * 2) / Math.max(maxX - minX, 1), (h - top - bottom - pad) / Math.max(maxY - minY, 1))));
    // Centre the content in the uncovered area, not the whole canvas.
    // Above a phone's card the lowest page keeps its label, which hangs below it, clear of the card.
    const labels = coveredRef.current ? LABEL_ROOM : 0;
    return { k, x: -((minX + maxX) / 2) * k, y: (top - bottom - labels) / 2 - ((minY + maxY) / 2) * k };
  }, []);

  // One loop for everything that moves: the simulation while it settles, plus the path's
  // flowing dash and the start halos, which are animations by design. It stops otherwise.
  const loop = useCallback(
    (now: number) => {
      if (!seenRef.current) {
        frameRef.current = 0;
        frameAtRef.current = null;
        return;
      }
      const p = paintRef.current;
      const simulating = alphaRef.current > LAYOUT_ALPHA_MIN || pressRef.current?.body;
      if (strollingRef.current && !simulating && frameAtRef.current !== null && now - frameAtRef.current < FLOW_FRAME_MS) {
        frameRef.current = requestAnimationFrame(loop);
        return;
      }
      const elapsed = frameAtRef.current === null ? 16.7 : Math.min(now - frameAtRef.current, 100);
      frameAtRef.current = now;
      // Fixed physics steps by elapsed time: a 120 Hz display runs the same simulation, not a double-speed one.
      const bodies = bodiesRef.current;
      if (simulating) {
        for (let steps = stepsDue(clockRef.current, now); steps > 0; steps -= 1) {
          const before = previousRef.current?.length === bodies.length * 2 ? previousRef.current : (previousRef.current = new Float64Array(bodies.length * 2));
          bodies.forEach((b, i) => {
            before[i * 2] = b.x;
            before[i * 2 + 1] = b.y;
          });
          tick();
          hasStepped.current = true;
        }
      } else resetClock(clockRef.current);
      if (followRef.current) {
        viewTargetRef.current = framing(framedRef.current?.slugs) ?? viewTargetRef.current;
        if (!simulating) followRef.current = false;
      }
      const easing = easeFrame(elapsed);
      // Draw between the last two steps; the true positions are put back right after, as hit-testing and physics own them.
      const before = previousRef.current;
      const fraction = simulating ? renderFraction(clockRef.current) : 1;
      const pinned = pressRef.current?.body;
      const truth = fraction < 1 && hasStepped.current && before?.length === bodies.length * 2 ? bodies.map((b) => [b.x, b.y] as const) : null;
      if (truth && before) {
        bodies.forEach((b, i) => {
          if (b === pinned) return;
          b.x = blend(before[i * 2], b.x, fraction);
          b.y = blend(before[i * 2 + 1], b.y, fraction);
        });
      }
      draw(now);
      if (truth) bodies.forEach((b, i) => {
        b.x = truth[i][0];
        b.y = truth[i][1];
      });
      const entering = !reducedMotion() && now - bornRef.current < 650 + graph.nodes.length * 14;
      const flowing = !reducedMotion() && (p.selected !== null || p.path !== null || p.halos.size > 0);
      strollingRef.current = flowing && !easing && !entering;
      if (simulating || easing || entering || flowing) {
        frameRef.current = requestAnimationFrame(loop);
      } else {
        frameRef.current = 0;
        frameAtRef.current = null;
      }
    },
    [draw, tick, easeFrame, framing, graph.nodes.length],
  );

  const wake = useCallback(() => {
    strollingRef.current = false;
    if (seenRef.current && !frameRef.current) frameRef.current = requestAnimationFrame(loop);
  }, [loop]);

  const reheat = useCallback(
    (to = 0.55) => {
      alphaRef.current = Math.max(alphaRef.current, to);
      wake();
    },
    [wake],
  );

  const onZoomRef = useRef(onZoom);
  useEffect(() => {
    onZoomRef.current = onZoom;
  }, [onZoom]);

  const fit = useCallback(
    (slugs?: Set<string>) => {
      framedRef.current = { slugs };
      followRef.current = true;
      wake();
    },
    [wake],
  );

  // What covers the canvas changed (a card with a longer title), so what is framed is framed again.
  const coveredTop = covered?.top;
  const coveredBottom = covered?.bottom;
  useEffect(() => {
    coveredRef.current = coveredTop === undefined || coveredBottom === undefined ? undefined : { top: coveredTop, bottom: coveredBottom };
    if (framedRef.current) followRef.current = true;
    wake();
  }, [coveredTop, coveredBottom, wake]);

  const zoomAt = useCallback(
    (factor: number, sx?: number, sy?: number) => {
      const { w, h } = size();
      takeOver();
      viewTargetRef.current = zoomAround(viewTargetRef.current, factor, { x: (sx ?? w / 2) - w / 2, y: (sy ?? h / 2) - h / 2 });
      wake();
    },
    [wake],
  );

  const reveal = useCallback(
    (slug: string, from: number, to: number) => {
      const body = bodyBySlugRef.current.get(slug);
      if (!body) return;
      const { h } = size();
      const v = viewTargetRef.current;
      const drawnAt = h / 2 + v.y + body.y * v.k;
      // Room for the shape above and its label below.
      if (drawnAt >= from + 24 && drawnAt <= to - 40) return;
      takeOver();
      const moved = { ...v, y: v.y + (from + to) / 2 - drawnAt };
      revealedRef.current = { before: v, after: moved };
      viewTargetRef.current = moved;
      wake();
    },
    [wake],
  );

  const unreveal = useCallback(() => {
    const revealed = revealedRef.current;
    revealedRef.current = null;
    // Every other move writes a view of its own, so the same one is still an untouched one.
    if (!revealed || viewTargetRef.current !== revealed.after) return;
    viewTargetRef.current = revealed.before;
    wake();
  }, [wake]);

  useImperativeHandle(handle, () => ({ fit, reveal, unreveal, zoomBy: (f) => zoomAt(f), reheat: () => reheat(0.6), shake: () => { shakeBodies(bodiesRef.current); reheat(0.9); } }), [fit, reveal, unreveal, zoomAt, reheat]);

  useEffect(() => {
    paintRef.current = paint;
    wake();
  }, [paint, wake]);

  // Seed positions on a ring by topic, so the layout starts as clusters rather than a
  // blob that has to push itself apart. The layout settles in front of the reader, framed from its first frame.
  useEffect(() => {
    const { w, h } = size();
    bodiesRef.current = seedBodies(graph.nodes, w, h, peakRank);
    bodyBySlugRef.current = new Map(bodiesRef.current.map((b) => [b.slug, b]));
    alphaRef.current = 1;
    bornRef.current = performance.now();
    hasStepped.current = false;
    followRef.current = true;
    framedRef.current = {};
    viewRef.current = framing() ?? viewRef.current;
    wake();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph.nodes, peakRank, tick]);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = stage.clientWidth * ratio;
      canvas.height = stage.clientHeight * ratio;
      canvas.style.width = `${stage.clientWidth}px`;
      canvas.style.height = `${stage.clientHeight}px`;
      if (framedRef.current) followRef.current = true;
      wake();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    let first = true;
    const watcher = new IntersectionObserver(([entry]) => {
      seenRef.current = entry.isIntersecting;
      if (first && entry.isIntersecting) {
        // The entrance and the first framing belong to the moment the graph is first seen, not to when it was made.
        first = false;
        bornRef.current = performance.now();
        viewRef.current = framing(framedRef.current?.slugs) ?? viewRef.current;
      }
      wake();
    });
    watcher.observe(stage);
    return () => {
      watcher.disconnect();
      observer.disconnect();
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    };
  }, [wake, framing]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const local = (e: { clientX: number; clientY: number }) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    /** The two fingers holding the graph, measured from its centre as the camera is. */
    const twoFingers = (): readonly [Point, Point] | null => {
      if (pointersRef.current.size !== 2) return null;
      const { w, h } = size();
      const [a, b] = [...pointersRef.current.values()].map((p) => ({ x: p.x - w / 2, y: p.y - h / 2 }));
      return [a, b];
    };
    const onDown = (e: PointerEvent) => {
      const { x, y } = local(e);
      canvas.setPointerCapture(e.pointerId);
      pointersRef.current.set(e.pointerId, { x, y });
      const held = twoFingers();
      if (held) {
        // The second finger turns a press or a drag into a pinch.
        if (pressRef.current?.body) reheat(0.3);
        pressRef.current = null;
        takeOver();
        pinchRef.current = { view: viewRef.current, from: held };
      } else if (pointersRef.current.size === 1) pressRef.current = { body: nodeAt(x, y, e.pointerType === "touch" ? REACH_PX.touch : REACH_PX.mouse), startX: x, startY: y, lastX: x, lastY: y, moved: false };
    };
    const onMove = (e: PointerEvent) => {
      const { x, y } = local(e);
      if (pointersRef.current.has(e.pointerId)) pointersRef.current.set(e.pointerId, { x, y });
      const pinch = pinchRef.current;
      const fingers = twoFingers();
      if (pinch && fingers) {
        viewRef.current = viewTargetRef.current = pinchView(pinch.view, pinch.from, fingers);
        reportZoom();
        wake();
        return;
      }
      const press = pressRef.current;
      if (!press) {
        const hit = nodeAt(x, y);
        if (hit !== hoveredRef.current) {
          hoveredRef.current = hit;
          wake();
        }
        const tip = tooltipRef.current;
        if (tip) {
          tip.style.opacity = hit ? "1" : "0";
          if (hit) {
            tip.textContent = `${hit.title} · ${hit.topic || "untagged"} · ${plural(hit.degree, "link")}`;
            tip.style.transform = `translate(${Math.min(x + 14, size().w - 260)}px, ${y + 16}px)`;
          }
        }
        canvas.style.cursor = hit ? "pointer" : "grab";
        return;
      }
      if (Math.hypot(x - press.startX, y - press.startY) > CLICK_SLOP) press.moved = true;
      // A finger is never quite still: until it has clearly moved, it is a tap.
      if (!press.moved) return;
      takeOver();
      if (coveredRef.current) press.body = null;
      if (press.body) {
        const world = toWorld(x, y);
        press.body.x = world.x;
        press.body.y = world.y;
        alphaRef.current = Math.max(alphaRef.current, 0.3);
      } else {
        const dx = x - press.lastX;
        const dy = y - press.lastY;
        viewRef.current = { ...viewRef.current, x: viewRef.current.x + dx, y: viewRef.current.y + dy };
        viewTargetRef.current = { ...viewTargetRef.current, x: viewTargetRef.current.x + dx, y: viewTargetRef.current.y + dy };
        canvas.style.cursor = "grabbing";
      }
      press.lastX = x;
      press.lastY = y;
      wake();
    };
    const onUp = (e: PointerEvent) => {
      pointersRef.current.delete(e.pointerId);
      if (pinchRef.current) {
        // One of three lifted: the two that stay start a pinch of their own.
        const held = twoFingers();
        pinchRef.current = held && { view: viewRef.current, from: held };
        if (held) return;
        // The finger still down goes on moving the view from where it is; lifting it is not a tap.
        const [rest] = pointersRef.current.values();
        if (rest) pressRef.current = { body: null, startX: rest.x, startY: rest.y, lastX: rest.x, lastY: rest.y, moved: true };
        return;
      }
      const press = pressRef.current;
      pressRef.current = null;
      canvas.style.cursor = "grab";
      if (press && !press.moved && e.type === "pointerup") onSelect(press.body?.slug ?? null);
      if (press?.body) reheat(0.3);
    };
    const onLeave = () => {
      if (pressRef.current) return;
      hoveredRef.current = null;
      if (tooltipRef.current) tooltipRef.current.style.opacity = "0";
      wake();
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { x, y } = local(e);
      zoomAt(Math.exp(-e.deltaY * 0.0015), x, y);
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
    };
    // `nodeAt`/`toWorld` read refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onSelect, reheat, reportZoom, wake, zoomAt]);

  return (
    <div ref={stageRef} style={{ position: "absolute", inset: 0 }}>
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="application"
        aria-label="Graph of published pages. Arrow keys move between pages, Escape clears the selection, plus and minus zoom."
        onKeyDown={(event) => {
          if (event.metaKey || event.ctrlKey || event.altKey) return;
          if (event.key === "+" || event.key === "=" || event.key === "-") {
            event.preventDefault();
            zoomAt(event.key === "-" ? 1 / 1.25 : 1.25);
            return;
          }
          const direction = ARROW_DIRECTION[event.key];
          if (!direction) return;
          event.preventDefault();
          const shown = bodiesRef.current.filter((body) => !paintRef.current.hidden(body));
          const current = shown.find((body) => body.slug === paintRef.current.selected);
          // With nothing selected the first arrow lands on the best-connected page (the biggest dot).
          const next = current ? nextInDirection(current, shown, direction) : shown.reduce<Body | null>((top, body) => (!top || body.s > top.s ? body : top), null)?.slug;
          if (next) onSelect(next);
        }}
      />
      <div className="k-spoken" role="status" aria-live="polite">
        {paint.selected ? `Selected: ${graph.nodes.find((node) => node.slug === paint.selected)?.title ?? paint.selected}` : ""}
      </div>
      <div ref={tooltipRef} className="gtip" aria-hidden="true" />
    </div>
  );
});
