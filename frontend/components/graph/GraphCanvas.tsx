"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import type { CorpusGraph, GraphEdgeKind, GraphNode } from "../../lib/api";
import type { NodeShape } from "../../lib/graphView";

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
  labelsAll: boolean;
  clusters: boolean;
};

/** Screen space covered by floating panels, which a fit should frame around. */
export type Insets = { left: number; right: number };

export type GraphCanvasHandle = {
  /** Frames `slugs` (or every visible page) in the part of the canvas no panel covers. */
  fit: (slugs?: Set<string>) => void;
  zoomBy: (factor: number) => void;
  reheat: () => void;
};

type Body = GraphNode & { x: number; y: number; vx: number; vy: number; s: number };

const SPRING_STIFFNESS = 0.02;
const CENTERING = 0.0016;
const DAMPING = 0.86;
const ALPHA_MIN = 0.004;
const ALPHA_DECAY = 0.988;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 3;
/** Below this many pixels of movement a press is a click, not a drag. */
const CLICK_SLOP = 4;

/**
 * Spring length and repulsion from the room the stage has: deriving spacing from area per
 * node spreads the graph on a wide screen instead of only adding margins. Clamped at both
 * ends: below the floor labels collide, above the ceiling a small corpus flies apart.
 */
function forcesFor(width: number, height: number, nodeCount: number) {
  const spacing = Math.min(150, Math.max(52, Math.sqrt((width * height) / Math.max(nodeCount, 1)) * 0.55));
  return { springLength: spacing, repulsion: spacing * spacing * 0.18 };
}

/** Deterministic, so the same corpus lays out the same way on every load. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
}

/**
 * Shortens a headline from the middle: a series numbers its parts at the end, so tail
 * truncation would collapse every part to the same label.
 */
function shorten(title: string): string {
  if (title.length <= 26) return title;
  return `${title.slice(0, 14).trimEnd()}…${title.slice(-10).trimStart()}`;
}

/** Canvas can't read `var(--x)`; resolve it, and cache per frame. */
function colourResolver() {
  const style = getComputedStyle(document.documentElement);
  const cache = new Map<string, string>();
  return (value: string) => {
    const hit = cache.get(value);
    if (hit) return hit;
    const match = /^var\((--[\w-]+)\)$/.exec(value.trim());
    const resolved = match ? style.getPropertyValue(match[1]).trim() || "#888" : value;
    cache.set(value, resolved);
    return resolved;
  };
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
    onZoom: (zoom: number) => void;
    minimapRef: React.RefObject<HTMLCanvasElement | null>;
    insets: Insets;
  }
>(function GraphCanvas({ graph, paint, onSelect, onZoom, minimapRef, insets }, handle) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Everything a frame touches lives in refs: a React render per frame would be sixty
  // reconciliations a second to move pixels the canvas draws anyway.
  const bodiesRef = useRef<Body[]>([]);
  // Built once per layout: the simulation resolves every edge each frame.
  const bodyBySlugRef = useRef(new Map<string, Body>());
  const alphaRef = useRef(1);
  const frameRef = useRef(0);
  const viewRef = useRef({ k: 1, x: 0, y: 0 });
  const paintRef = useRef(paint);
  const hoveredRef = useRef<Body | null>(null);
  const pressRef = useRef<{ body: Body | null; startX: number; startY: number; lastX: number; lastY: number; moved: boolean } | null>(
    null,
  );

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

  const nodeAt = (sx: number, sy: number): Body | null => {
    const { x, y } = toWorld(sx, sy);
    const k = viewRef.current.k;
    const bodies = bodiesRef.current;
    for (let i = bodies.length - 1; i >= 0; i -= 1) {
      const body = bodies[i];
      if (paintRef.current.hidden(body)) continue;
      const reach = (body.s / 2 + 6) / k;
      if ((x - body.x) ** 2 + (y - body.y) ** 2 <= reach * reach) return body;
    }
    return null;
  };

  const tick = useCallback(() => {
    const { w, h } = size();
    const bodies = bodiesRef.current;
    const alpha = alphaRef.current;
    const { springLength, repulsion } = forcesFor(w, h, bodies.length);
    // Pairwise repulsion is O(n²): honest at a personal corpus' size, and the place a
    // Barnes–Hut quadtree would go if it ever isn't.
    for (let i = 0; i < bodies.length; i += 1) {
      for (let j = i + 1; j < bodies.length; j += 1) {
        const a = bodies[i];
        const b = bodies[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy || 0.01;
        const d = Math.sqrt(d2);
        const f = repulsion / d2;
        a.vx += (dx / d) * f;
        a.vy += (dy / d) * f;
        b.vx -= (dx / d) * f;
        b.vy -= (dy / d) * f;
      }
    }
    const at = bodyBySlugRef.current;
    for (const edge of graph.edges) {
      const from = at.get(edge.from);
      const to = at.get(edge.to);
      if (!from || !to) continue;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const d = Math.hypot(dx, dy) || 0.01;
      const f = (d - springLength) * SPRING_STIFFNESS;
      from.vx += (dx / d) * f;
      from.vy += (dy / d) * f;
      to.vx -= (dx / d) * f;
      to.vy -= (dy / d) * f;
    }
    const dragged = pressRef.current?.body;
    for (const body of bodies) {
      body.vx -= body.x * CENTERING;
      body.vy -= body.y * CENTERING;
      if (body === dragged) {
        body.vx = 0;
        body.vy = 0;
        continue;
      }
      body.vx *= DAMPING;
      body.vy *= DAMPING;
      body.x += body.vx * alpha;
      body.y += body.vy * alpha;
    }
    alphaRef.current = alpha * ALPHA_DECAY;
  }, [graph.edges]);

  const drawMinimap = useCallback(
    (colour: (v: string) => string) => {
      const mini = minimapRef.current;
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

      const bodies = bodiesRef.current.filter((b) => !p.hidden(b));
      const at = new Map(bodies.map((b) => [b.slug, b]));
      const isLit = (slug: string) => !p.lit || p.lit.has(slug);

      if (p.clusters) {
        const groups = new Map<string, Body[]>();
        for (const b of bodies) groups.set(b.topic || "untagged", [...(groups.get(b.topic || "untagged") ?? []), b]);
        for (const members of groups.values()) {
          if (members.length < 2) continue;
          const cx = members.reduce((s, b) => s + b.x, 0) / members.length;
          const cy = members.reduce((s, b) => s + b.y, 0) / members.length;
          const r = Math.max(...members.map((b) => Math.hypot(b.x - cx, b.y - cy))) + 30 * px;
          const c = colour(p.colourOf(members[0]));
          ctx.globalAlpha = 0.07;
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.18;
          ctx.strokeStyle = c;
          ctx.lineWidth = 1 * px;
          ctx.stroke();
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
        ctx.globalAlpha = dim ? 0.1 : 1;
        if (incident && !p.path) {
          ctx.strokeStyle = colour("var(--fg)");
          ctx.lineWidth = 2 * px;
          ctx.setLineDash([]);
        } else {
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

      for (const body of bodies) {
        const onPath = p.path?.nodes.has(body.slug) ?? false;
        const dim = p.path ? !onPath : !isLit(body.slug);
        const shape = p.shapeOf(body);
        const fill = colour(p.colourOf(body));
        const hovered = hoveredRef.current === body;
        const r = (body.s / 2) * (hovered ? 1.25 : 1) * px;
        ctx.globalAlpha = dim ? 0.16 : 1;

        if (p.halos.has(body.slug) && !dim) {
          ctx.globalAlpha = 0.7 * (1 - pulse);
          ctx.strokeStyle = fill;
          ctx.lineWidth = 1.5 * px;
          ctx.beginPath();
          ctx.arc(body.x, body.y, (body.s / 2 + 7) * (0.85 + pulse * 0.65) * px, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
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
        traceShape(ctx, shape, body.x, body.y, r);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Labels: the selected and hovered page always; then by rank, skipping any that collide.
      const fontSize = 11 * px;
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
        if (!always && (dim || (!p.labelsAll && body.degree < 2 && v.k < 1.4))) continue;
        const selected = body.slug === p.selected;
        const big = body.rank >= bigCutoff;
        ctx.font = `${selected ? 700 : big ? 600 : 500} ${fontSize}px Inter, system-ui, sans-serif`;
        const text = shorten(body.title);
        const tw = ctx.measureText(text).width;
        const cy = body.y + (body.s / 2 + 6) * px + fontSize;
        const box = { l: body.x - tw / 2 - 7 * px, r: body.x + tw / 2 + 7 * px, t: cy - fontSize * 0.75, b: cy + fontSize * 0.75 };
        if (!always && placed.some((o) => box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t)) continue;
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

  // One loop for everything that moves: the simulation while it settles, plus the path's
  // flowing dash and the start halos, which are animations by design. It stops otherwise.
  const loop = useCallback(
    (now: number) => {
      const p = paintRef.current;
      const simulating = alphaRef.current > ALPHA_MIN || pressRef.current?.body;
      if (simulating) tick();
      draw(now);
      if (simulating || p.path || p.halos.size > 0) {
        frameRef.current = requestAnimationFrame(loop);
      } else {
        frameRef.current = 0;
      }
    },
    [draw, tick],
  );

  const wake = useCallback(() => {
    if (!frameRef.current) frameRef.current = requestAnimationFrame(loop);
  }, [loop]);

  const reheat = useCallback(
    (to = 0.55) => {
      alphaRef.current = Math.max(alphaRef.current, to);
      wake();
    },
    [wake],
  );

  const insetsRef = useRef(insets);
  useEffect(() => {
    insetsRef.current = insets;
  }, [insets]);

  const fit = useCallback(
    (slugs?: Set<string>) => {
      const bodies = bodiesRef.current.filter((b) => !paintRef.current.hidden(b) && (!slugs || slugs.has(b.slug)));
      if (bodies.length === 0) return;
      const { w, h } = size();
      const { left, right } = insetsRef.current;
      const pad = 80;
      const xs = bodies.map((b) => b.x);
      const ys = bodies.map((b) => b.y);
      const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const free = Math.max(w - left - right, 200);
      // The find bar and the bottom row (controls, minimap) cover strips too.
      const top = 56;
      const bottom = 140;
      const k = Math.min(
        MAX_ZOOM,
        Math.max(
          MIN_ZOOM,
          Math.min((free - pad * 2) / Math.max(maxX - minX, 1), (h - top - bottom - pad) / Math.max(maxY - minY, 1)),
        ),
      );
      // Centre the content in the uncovered area, not the whole canvas.
      const shiftX = (left - right) / 2;
      const shiftY = (top - bottom) / 2;
      viewRef.current = { k, x: shiftX - ((minX + maxX) / 2) * k, y: shiftY - ((minY + maxY) / 2) * k };
      onZoom(k);
      wake();
    },
    [onZoom, wake],
  );

  const zoomAt = useCallback(
    (factor: number, sx?: number, sy?: number) => {
      const { w, h } = size();
      const v = viewRef.current;
      const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.k * factor));
      // Keep the world point under the cursor (or the centre) where it is.
      const cx = (sx ?? w / 2) - w / 2;
      const cy = (sy ?? h / 2) - h / 2;
      viewRef.current = { k, x: cx - ((cx - v.x) / v.k) * k, y: cy - ((cy - v.y) / v.k) * k };
      onZoom(k);
      wake();
    },
     
    [onZoom, wake],
  );

  useImperativeHandle(handle, () => ({ fit, zoomBy: (f) => zoomAt(f), reheat: () => reheat(0.8) }), [fit, zoomAt, reheat]);

  useEffect(() => {
    paintRef.current = paint;
    wake();
  }, [paint, wake]);

  // Seed positions on a ring by topic, so the layout starts as clusters rather than a
  // blob that has to push itself apart; settle, then fit once.
  useEffect(() => {
    const random = seededRandom(20260808);
    const topics = [...new Set(graph.nodes.map((n) => n.topic || "untagged"))];
    const { w, h } = size();
    bodiesRef.current = graph.nodes.map((node) => {
      const index = topics.indexOf(node.topic || "untagged");
      const angle = (index / Math.max(1, topics.length)) * Math.PI * 2 + (random() - 0.5) * 0.9;
      const radius = (0.18 + random() * 0.22) * Math.min(w, h * 1.6);
      return {
        ...node,
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        vx: 0,
        vy: 0,
        // Area tracks rank: twice the rank should look twice as big, not four times.
        s: 10 + Math.sqrt(node.rank / peakRank) * 12,
      };
    });
    bodyBySlugRef.current = new Map(bodiesRef.current.map((b) => [b.slug, b]));
    alphaRef.current = 1;
    // Settle off-screen first, so the reader sees a laid-out graph that then fits the view.
    for (let i = 0; i < 260 && alphaRef.current > ALPHA_MIN; i += 1) tick();
    fit();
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
      wake();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    return () => {
      observer.disconnect();
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    };
  }, [wake]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const local = (e: { clientX: number; clientY: number }) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const onDown = (e: PointerEvent) => {
      const { x, y } = local(e);
      pressRef.current = { body: nodeAt(x, y), startX: x, startY: y, lastX: x, lastY: y, moved: false };
      canvas.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      const { x, y } = local(e);
      const press = pressRef.current;
      if (!press) {
        const hit = nodeAt(x, y);
        if (hit !== hoveredRef.current) {
          hoveredRef.current = hit;
          wake();
        }
        canvas.style.cursor = hit ? "pointer" : "grab";
        return;
      }
      if (Math.hypot(x - press.startX, y - press.startY) > CLICK_SLOP) press.moved = true;
      if (press.body) {
        const world = toWorld(x, y);
        press.body.x = world.x;
        press.body.y = world.y;
        alphaRef.current = Math.max(alphaRef.current, 0.2);
      } else {
        viewRef.current = { ...viewRef.current, x: viewRef.current.x + x - press.lastX, y: viewRef.current.y + y - press.lastY };
        canvas.style.cursor = "grabbing";
      }
      press.lastX = x;
      press.lastY = y;
      wake();
    };
    const onUp = () => {
      const press = pressRef.current;
      pressRef.current = null;
      canvas.style.cursor = "grab";
      if (press && !press.moved) onSelect(press.body?.slug ?? null);
      if (press?.body) reheat(0.2);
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
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
    };
    // `nodeAt`/`toWorld` read refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onSelect, reheat, wake, zoomAt]);

  return (
    <div ref={stageRef} style={{ position: "absolute", inset: 0 }}>
      <canvas ref={canvasRef} aria-label="Graph of published pages" role="img" />
    </div>
  );
});
