"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getConnection } from "../lib/api";
import type {
  ConnectRoute,
  CorpusGraph,
  GraphEdge,
  GraphEdgeKind,
  GraphNode,
} from "../lib/api";
import { topicColor } from "../lib/topic";

/** A node with the simulation's mutable state hung off it. */
/** Overlay modes. `structure` is plain exploration; the rest are analyses run
 *  over the same layout. Only the two that exist are listed — Marginal's bar
 *  also carries components, cycles, blast radius, wavefront and topology, which
 *  belong here as they are built. */
type GraphMode = "structure" | "path";

const GRAPH_MODES: { id: GraphMode; label: string }[] = [
  { id: "structure", label: "Structure" },
  { id: "path", label: "Shortest path" },
];

type Body = GraphNode & { x: number; y: number; vx: number; vy: number; r: number };

const EDGE_LABELS: Record<GraphEdgeKind, string> = {
  link: "[[wikilink]]",
  wiki: "book chapter",
  series: "series order",
  tag: "shared tags",
};

const SPRING_STIFFNESS = 0.02;
const CENTERING = 0.0016;
const DAMPING = 0.86;

/**
 * Spring length and repulsion, derived from the room the stage actually has.
 *
 * Fixed constants make the layout ignore its container: the same clump sits in
 * the middle of a phone and of a 27-inch display, wasting the width on one and
 * overflowing the other. Deriving a target spacing from area-per-node ties the
 * layout to the space, so widening the stage spreads the graph instead of just
 * adding margins. Clamped at both ends — below the floor labels collide no
 * matter how they're placed, above the ceiling a small corpus flies apart.
 */
function forcesFor(width: number, height: number, nodeCount: number) {
  const spacing = Math.min(
    150,
    Math.max(52, Math.sqrt((width * height) / Math.max(nodeCount, 1)) * 0.55),
  );
  return { springLength: spacing, repulsion: spacing * spacing * 0.18 };
}

/**
 * The simulation stops. `alpha` decays every tick and the loop exits below
 * `ALPHA_MIN`, so a settled layout costs nothing — a graph still redrawing at
 * 60fps on a picture that isn't moving is a bug you can't see, and on a laptop
 * it's a fan that never stops.
 */
const ALPHA_MIN = 0.004;
const ALPHA_DECAY = 0.988;

/** Deterministic, so the same corpus lays out the same way on every load. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
}

/**
 * Labels, placed most-connected first, skipping any that would collide with
 * one already drawn.
 *
 * Titles here are article headlines, not the short page names a graph demo
 * uses, so labelling every node produces an unreadable pile. The hovered or
 * selected node always wins its slot — whatever the reader is pointing at must
 * be named — and everything else competes by rank, which is the same thing
 * that sizes the node.
 */
/**
 * Shortens a headline from the middle, not the end.
 *
 * Tail truncation is the obvious choice and the wrong one here: a series
 * numbers its parts at the end, so "Crafting a parser, part 3: designing the
 * AST" and its seven siblings all collapse to the same "Crafting a parser,
 * pa…" and the graph labels stop identifying anything. Keeping both ends is
 * the same reason file paths elide their middle.
 */
function shorten(title: string): string {
  const LIMIT = 26;
  if (title.length <= LIMIT) return title;
  const head = title.slice(0, 14).trimEnd();
  const tail = title.slice(-10).trimStart();
  return `${head}…${tail}`;
}

function drawLabels(
  context: CanvasRenderingContext2D,
  bodies: Body[],
  ink: string,
  view: { focus: string | null; hovered: Body | null; isDimmed: (body: Body) => boolean },
) {
  const priority = (body: Body) =>
    body === view.hovered || body.slug === view.focus ? Infinity : body.rank;

  const candidates = bodies.filter((body) => !view.isDimmed(body)).sort((a, b) => priority(b) - priority(a));

  context.font = "500 11.5px Inter, system-ui, sans-serif";
  context.textAlign = "center";
  context.fillStyle = ink;

  const placed: { left: number; right: number; top: number; bottom: number }[] = [];
  for (const body of candidates) {
    const always = body === view.hovered || body.slug === view.focus;
    // Below this, a node is peripheral enough that its name costs more clutter
    // than it adds — it's one hover away regardless.
    if (!always && body.degree < 2) continue;

    const text = shorten(body.title);
    const width = context.measureText(text).width;
    const baseline = body.y - body.r - 7;
    const box = {
      left: body.x - width / 2 - 3,
      right: body.x + width / 2 + 3,
      top: baseline - 11,
      bottom: baseline + 3,
    };
    const collides = placed.some(
      (other) =>
        box.left < other.right &&
        box.right > other.left &&
        box.top < other.bottom &&
        box.bottom > other.top,
    );
    if (collides && !always) continue;

    placed.push(box);
    context.fillText(text, body.x, baseline);
  }
}

function cssVar(name: string): string {
  if (typeof window === "undefined") return "#888";
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888";
}

export default function CorpusGraphView({ graph }: { graph: CorpusGraph }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [hiddenTopics, setHiddenTopics] = useState<Set<string>>(new Set());
  const [hiddenEdges, setHiddenEdges] = useState<Set<GraphEdgeKind>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);
  // Six degrees: two endpoints and the route between them. Null means the mode
  // is off — the graph is back to plain exploration.
  const [connectFrom, setConnectFrom] = useState("");
  const [connectTo, setConnectTo] = useState("");
  const [route, setRoute] = useState<ConnectRoute | null>(null);
  const [tracing, setTracing] = useState(false);
  const [picking, setPicking] = useState(false);
  const [mode, setMode] = useState<GraphMode>("structure");
  const searchParams = useSearchParams();

  const trace = useCallback(async (from: string, to: string) => {
    setMode("path");
    setPicking(false);
    setTracing(true);
    setConnectFrom(from);
    setConnectTo(to);
    setSelected(null);
    setRoute(await getConnection(from, to));
    setTracing(false);
  }, []);

  // `?from=a&to=b` traces on load, so a route is a link you can send someone —
  // "here is how these two connect" is exactly the kind of thing worth sharing,
  // and it would be lost in client state otherwise.
  useEffect(() => {
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    if (!from || !to || from === to) return;
    void trace(from, to);
  }, [searchParams, trace]);
  const [settled, setSettled] = useState(false);

  const topics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const node of graph.nodes) {
      const topic = node.topic || "untagged";
      counts.set(topic, (counts.get(topic) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [graph.nodes]);

  const edgeKinds = useMemo(() => {
    const counts = new Map<GraphEdgeKind, number>();
    for (const edge of graph.edges) counts.set(edge.kind, (counts.get(edge.kind) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [graph.edges]);

  const adjacency = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const node of graph.nodes) map.set(node.slug, new Set());
    for (const edge of graph.edges) {
      map.get(edge.from)?.add(edge.to);
      map.get(edge.to)?.add(edge.from);
    }
    return map;
  }, [graph]);

  const bySlug = useMemo(
    () => new Map(graph.nodes.map((node) => [node.slug, node])),
    [graph.nodes],
  );

  // Everything the animation frame touches lives in refs, not state: a React
  // re-render per frame would be sixty reconciliations a second to move some
  // pixels the canvas is drawing anyway.
  const bodiesRef = useRef<Body[]>([]);
  const alphaRef = useRef(1);
  const runningRef = useRef(false);
  const draggingRef = useRef<Body | null>(null);
  const hoveredRef = useRef<Body | null>(null);
  const filterRef = useRef({
    query: "",
    hiddenTopics: new Set<string>(),
    selected: null as string | null,
    path: null as Set<string> | null,
  });
  const hiddenEdgesRef = useRef(new Set<GraphEdgeKind>());
  // The draw loop reads the route from a ref for the same reason as everything
  // else here — it runs per frame, outside React's render.
  const routeRef = useRef<ConnectRoute | null>(null);

  useEffect(() => {
    filterRef.current = {
      query: query.trim().toLowerCase(),
      hiddenTopics,
      selected,
      path: route ? new Set([route.from, ...route.hops.map((hop) => hop.to)]) : null,
    };
  }, [query, hiddenTopics, selected, route]);
  useEffect(() => {
    hiddenEdgesRef.current = hiddenEdges;
  }, [hiddenEdges]);

  const isDimmed = useCallback(
    (body: Body) => {
      const { query: q, hiddenTopics: hidden, selected: focus, path } = filterRef.current;
      // A traced route is the whole answer, so everything off it recedes —
      // otherwise the chain is invisible in a graph of 47 nodes.
      if (path) return !path.has(body.slug);
      if (hidden.has(body.topic || "untagged")) return true;
      if (q && !body.title.toLowerCase().includes(q) && !body.slug.includes(q)) return true;
      if (focus && focus !== body.slug && !adjacency.get(focus)?.has(body.slug)) return true;
      return false;
    },
    [adjacency],
  );

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    const stage = stageRef.current;
    if (!canvas || !context || !stage) return;

    const width = stage.clientWidth;
    const height = stage.clientHeight;
    context.clearRect(0, 0, width, height);

    const line = cssVar("--border2");
    const ink = cssVar("--text");
    const accent = cssVar("--acc");
    const bodies = bodiesRef.current;
    const positions = new Map(bodies.map((body) => [body.slug, body]));
    const focus = filterRef.current.selected;

    for (const edge of graph.edges) {
      if (hiddenEdgesRef.current.has(edge.kind)) continue;
      const from = positions.get(edge.from);
      const to = positions.get(edge.to);
      if (!from || !to) continue;
      const dim =
        isDimmed(from) || isDimmed(to) || (focus && edge.from !== focus && edge.to !== focus);
      context.globalAlpha = dim ? 0.16 : edge.kind === "tag" ? 0.3 : 0.6;
      context.strokeStyle = dim ? line : edge.kind === "link" ? accent : ink;
      // A tag edge is inferred, not authored, so it's drawn as a dashed hint
      // rather than a statement.
      context.setLineDash(edge.kind === "tag" ? [3, 4] : []);
      context.lineWidth = edge.kind === "link" ? 1.4 : 1;
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
      context.stroke();
    }
    context.setLineDash([]);
    context.globalAlpha = 1;

    const routed = routeRef.current;
    if (routed) {
      for (const hop of routed.hops) {
        const from = positions.get(hop.from);
        const to = positions.get(hop.to);
        if (!from || !to) continue;
        context.globalAlpha = 1;
        context.strokeStyle = hop.hop === "semantic" ? cssVar("--purple") : accent;
        // Dashed for a hop nobody wrote, solid for one someone did — the same
        // distinction the legend already makes for tag edges.
        context.setLineDash(hop.hop === "authored" ? [] : [5, 4]);
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(from.x, from.y);
        context.lineTo(to.x, to.y);
        context.stroke();
      }
      context.setLineDash([]);
      context.globalAlpha = 1;
    }

    for (const body of bodies) {
      const dim = isDimmed(body);
      const focused = body.slug === focus || body === hoveredRef.current;
      context.globalAlpha = dim ? 0.18 : 1;
      context.beginPath();
      context.arc(body.x, body.y, body.r, 0, Math.PI * 2);
      context.fillStyle = topicColor(body.topic || undefined);
      context.fill();
      if (focused) {
        context.lineWidth = 2.2;
        context.strokeStyle = ink;
        context.stroke();
      }
      context.globalAlpha = 1;
    }

    drawLabels(context, bodies, ink, {
      focus,
      hovered: hoveredRef.current,
      isDimmed,
    });
  }, [graph.edges, isDimmed]);

  // Repaint when the route changes so it appears immediately on a settled
  // graph, rather than waiting for the next simulation tick.
  useEffect(() => {
    routeRef.current = route;
    draw();
  }, [route, draw]);



  const tick = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const bodies = bodiesRef.current;
    const alpha = alphaRef.current;
    const { springLength, repulsion } = forcesFor(width, height, bodies.length);

    // Pairwise repulsion — O(n²). Honest at this size (a personal corpus is
    // hundreds of nodes, not millions) and named here as the exact place a
    // Barnes–Hut quadtree would go if it ever isn't.
    for (let i = 0; i < bodies.length; i += 1) {
      for (let j = i + 1; j < bodies.length; j += 1) {
        const a = bodies[i];
        const b = bodies[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const distanceSquared = dx * dx + dy * dy || 0.01;
        const distance = Math.sqrt(distanceSquared);
        const force = repulsion / distanceSquared;
        const fx = (dx / distance) * force;
        const fy = (dy / distance) * force;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }
    }

    const positions = new Map(bodies.map((body) => [body.slug, body]));
    for (const edge of graph.edges) {
      const from = positions.get(edge.from);
      const to = positions.get(edge.to);
      if (!from || !to) continue;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const distance = Math.hypot(dx, dy) || 0.01;
      const force = (distance - springLength) * SPRING_STIFFNESS;
      const fx = (dx / distance) * force;
      const fy = (dy / distance) * force;
      from.vx += fx;
      from.vy += fy;
      to.vx -= fx;
      to.vy -= fy;
    }

    for (const body of bodies) {
      body.vx += (width / 2 - body.x) * CENTERING;
      body.vy += (height / 2 - body.y) * CENTERING;
      if (body === draggingRef.current) {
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

  const loop = useCallback(() => {
    runningRef.current = true;
    if (alphaRef.current > ALPHA_MIN || draggingRef.current) {
      tick();
      draw();
      requestAnimationFrame(loop);
    } else {
      draw();
      runningRef.current = false;
      setSettled(true);
    }
  }, [draw, tick]);

  const reheat = useCallback(
    (to = 0.55) => {
      alphaRef.current = Math.max(alphaRef.current, to);
      setSettled(false);
      if (!runningRef.current) loop();
    },
    [loop],
  );

  // Seed positions in a ring by topic so the layout starts as clusters rather
  // than one blob that has to push itself apart.
  // Radii are relative to the busiest page, so the size range fills whatever the
  // corpus is — ranks sum to 1, so their absolute values shrink as it grows.
  const peakRank = useMemo(
    () => Math.max(...graph.nodes.map((node) => node.rank), Number.MIN_VALUE),
    [graph.nodes],
  );

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const random = seededRandom(20260808);
    const topicKeys = topics.map(([topic]) => topic);
    const width = stage.clientWidth || 800;
    const height = stage.clientHeight || 600;

    bodiesRef.current = graph.nodes.map((node) => {
      const index = Math.max(0, topicKeys.indexOf(node.topic || "untagged"));
      const base = (index / Math.max(1, topicKeys.length)) * Math.PI * 2;
      const angle = base + (random() - 0.5) * 0.9;
      // Proportional to the stage, so a wide canvas starts spread out rather
      // than starting as a knot the simulation then has to push apart.
      const radius = (0.18 + random() * 0.22) * Math.min(width, height * 1.6);
      return {
        ...node,
        x: width / 2 + Math.cos(angle) * radius,
        y: height / 2 + Math.sin(angle) * radius,
        vx: 0,
        vy: 0,
        // Square-rooted so the *area* tracks rank rather than the radius: a
        // page with twice the rank should look twice as big, and a linear
        // radius would make it look four times as big.
        r: 4.5 + Math.sqrt(node.rank / peakRank) * 9,
      };
    });
    reheat(1);
  }, [graph.nodes, topics, reheat, peakRank]);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    const resize = () => {
      const context = canvas.getContext("2d");
      if (!context) return;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = stage.clientWidth * ratio;
      canvas.height = stage.clientHeight * ratio;
      canvas.style.width = `${stage.clientWidth}px`;
      canvas.style.height = `${stage.clientHeight}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      reheat(0.3);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [reheat]);

  // Filter/legend changes only alter what's drawn, not where anything is, so
  // they repaint rather than reheat — toggling a topic must not throw the
  // layout the reader was just reading.
  useEffect(() => {
    if (!runningRef.current) draw();
  }, [query, hiddenTopics, hiddenEdges, selected, draw]);

  const nodeAt = (x: number, y: number): Body | null => {
    const bodies = bodiesRef.current;
    for (let i = bodies.length - 1; i >= 0; i -= 1) {
      const body = bodies[i];
      if ((x - body.x) ** 2 + (y - body.y) ** 2 <= (body.r + 5) ** 2) return body;
    }
    return null;
  };

  const pointer = (event: { clientX: number; clientY: number }) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      if (!canvasRef.current) return;
      const { x, y } = pointer(event);
      if (draggingRef.current) {
        draggingRef.current.x = x;
        draggingRef.current.y = y;
        return;
      }
      const hit = nodeAt(x, y);
      if (hit !== hoveredRef.current) {
        hoveredRef.current = hit;
        if (!runningRef.current) draw();
      }
      canvasRef.current.style.cursor = hit ? "pointer" : "grab";
    };
    const onUp = () => {
      if (draggingRef.current) {
        draggingRef.current = null;
        reheat(0.2);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [draw, reheat]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "/" && document.activeElement !== searchRef.current) {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key === "Escape") {
        setQuery("");
        setSelected(null);
        searchRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggleTopic = (topic: string) =>
    setHiddenTopics((previous) => {
      const next = new Set(previous);
      if (next.has(topic)) next.delete(topic);
      else next.add(topic);
      return next;
    });

  const toggleEdgeKind = (kind: GraphEdgeKind) =>
    setHiddenEdges((previous) => {
      const next = new Set(previous);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next;
    });

  const selectedNode = selected ? bySlug.get(selected) : undefined;
  const selectedNeighbours = selected ? [...(adjacency.get(selected) ?? [])] : [];

  if (graph.nodes.length === 0) {
    return <p className="muted">Nothing published yet — the graph fills in as posts go live.</p>;
  }

  return (
    <div className="graph-stage" ref={stageRef}>
      <canvas
        ref={canvasRef}
        className="graph-canvas"
        onPointerDown={(event) => {
          const { x, y } = pointer(event);
          const hit = nodeAt(x, y);
          if (hit) {
            draggingRef.current = hit;
            reheat(0.3);
          }
        }}
        onClick={(event) => {
          const { x, y } = pointer(event);
          const hit = nodeAt(x, y);
          if (picking) {
            // Clicking empty canvas while picking cancels, which is the escape
            // hatch people reach for before they look for a button.
            if (!hit) {
              setPicking(false);
              setConnectFrom("");
              return;
            }
            if (!connectFrom) {
              setConnectFrom(hit.slug);
              return;
            }
            if (hit.slug !== connectFrom) void trace(connectFrom, hit.slug);
            return;
          }
          setSelected(hit ? hit.slug : null);
        }}
      />

      <div className="graph-panel graph-search">
        <input
          ref={searchRef}
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter pages…"
          aria-label="Filter pages"
        />
        <kbd>/</kbd>
      </div>

      <div className={`graph-panel graph-legend${mode === "path" && route ? " is-short" : ""}`}>
        <div className="graph-legend-h">Topics</div>
        {topics.map(([topic, count]) => (
          <button
            key={topic}
            type="button"
            className={`graph-legend-item${hiddenTopics.has(topic) ? " is-off" : ""}`}
            onClick={() => toggleTopic(topic)}
            aria-pressed={!hiddenTopics.has(topic)}
          >
            <span className="graph-sw" style={{ background: topicColor(topic) }} />
            {topic}
            <span className="graph-count">{count}</span>
          </button>
        ))}

        <div className="graph-legend-h">Connections</div>
        {edgeKinds.map(([kind, count]) => (
          <button
            key={kind}
            type="button"
            className={`graph-legend-item${hiddenEdges.has(kind) ? " is-off" : ""}`}
            onClick={() => toggleEdgeKind(kind)}
            aria-pressed={!hiddenEdges.has(kind)}
          >
            <span className={`graph-edge-sw is-${kind}`} />
            {EDGE_LABELS[kind]}
            <span className="graph-count">{count}</span>
          </button>
        ))}
        {mode === "path" && (
          <span className="graph-mode-hint">
            {connectFrom ? "now click the second node" : "trace nodes — click two"}
          </span>
        )}
      </div>


      {/* Overlay modes, after `marginal/docs/ui-mockups/graph-algorithms.html`.
          One bar, one active mode, and the analyses that are not built yet are
          absent rather than present-and-dead — a disabled button that never
          becomes enabled is a promise the page cannot keep. */}
      <div className="graph-modes" role="group" aria-label="Overlay">
        {GRAPH_MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`graph-mode${mode === item.id ? " is-active" : ""}`}
            aria-pressed={mode === item.id}
            onClick={() => {
              setMode(item.id);
              setRoute(null);
              setConnectFrom("");
              setSelected(null);
              setPicking(item.id === "path");
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {mode === "path" && route && (
        <div className="graph-panel graph-connect">
          <div className="gc-readout">
            {route.hops.length === 0 ? (
              <span className="gc-empty">
                No route — these two share no links, tags or close wording.
              </span>
            ) : (
              <>
                <span className="gc-chain">
                  <b>
                    {route.hops.length} hop{route.hops.length === 1 ? "" : "s"}
                  </b>{" "}
                  — <span className="gc-node">{route.from_title}</span>
                  {route.hops.map((hop) => (
                    <span key={`${hop.from}-${hop.to}`}>
                      <span className={`gc-hop is-${hop.hop}`}>
                        {hop.hop === "authored" ? "link" : hop.hop === "tag" ? "tags" : "similar"}
                      </span>
                      <Link href={hop.to_href} className="gc-node">
                        {hop.to_title}
                      </Link>
                    </span>
                  ))}
                </span>
                <span className="gc-cost">
                  {route.hops.filter((h) => h.hop === "authored").length} written,{" "}
                  {route.hops.filter((h) => h.hop === "semantic").length} inferred
                  {route.semantic
                    ? " · a written link costs less to cross than a resemblance, so a route someone actually wrote wins whenever one exists"
                    : " · nothing is embedded, so only written links were available"}
                </span>
              </>
            )}
            {route && (
              <button
                type="button"
                className="gc-clear"
                onClick={() => {
                  setRoute(null);
                  setConnectFrom("");
                  setPicking(true);
                }}
              >
                trace another
              </button>
            )}
          </div>
        </div>
      )}

      <div className="graph-panel graph-stats">
        <span>
          <b>{graph.nodes.length}</b> pages
        </span>
        <span>
          <b>{graph.edges.length}</b> connections
        </span>
        {/* β₀ and β₁. Shown as plain language rather than the symbols: "3 islands"
            is the fact, "β₀ = 3" is the notation for it. */}
        {graph.stats.components > 1 && (
          <span title="Groups of pages with no path between them (β₀)">
            <b>{graph.stats.components}</b> islands
          </span>
        )}
        <span title="Independent loops — links you could cut before the corpus splits (β₁)">
          <b>{graph.stats.loops}</b> loops
        </span>
        <span className="graph-alpha">{settled ? "settled" : "settling…"}</span>
      </div>

      {selectedNode && (
        <aside className="graph-panel graph-detail">
          <span
            className="graph-detail-tag"
            style={{
              color: topicColor(selectedNode.topic || undefined),
              background: `color-mix(in srgb, ${topicColor(selectedNode.topic || undefined)} 16%, transparent)`,
            }}
          >
            {selectedNode.topic || selectedNode.kind}
          </span>
          <h2 className="graph-detail-title">{selectedNode.title}</h2>
          <p className="graph-detail-meta">
            {selectedNeighbours.length} connection{selectedNeighbours.length === 1 ? "" : "s"} ·{" "}
            {selectedNode.reading_min} min read
          </p>
          <div className="graph-detail-links">
            <div className="graph-legend-h">Connected pages</div>
            {selectedNeighbours.slice(0, 8).map((slug) => (
              <button
                key={slug}
                type="button"
                className="graph-detail-link"
                onClick={() => setSelected(slug)}
              >
                {bySlug.get(slug)?.title ?? slug}
              </button>
            ))}
            {selectedNeighbours.length > 8 && (
              <p className="muted graph-detail-more">+{selectedNeighbours.length - 8} more</p>
            )}
          </div>
          <div className="graph-detail-actions">
            <Link href={selectedNode.href} className="graph-detail-open">
              Open page
            </Link>
            <Link href={`/discover?from=${selectedNode.slug}`} className="graph-detail-secondary">
              Discover similar
            </Link>
          </div>
        </aside>
      )}

      <p className="graph-hint">
        Drag a node to move it · click to focus its neighbourhood · <kbd>/</kbd> to filter
      </p>
    </div>
  );
}
