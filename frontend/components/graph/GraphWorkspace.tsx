"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from "react";
import { getConnection, getDiscovery, type ConnectRoute, type CorpusGraph, type GraphEdgeKind } from "../../lib/api";
import {
  EDGE_LABELS,
  adjacencyOf,
  colourFor,
  edgeKindsFor,
  linkCounts,
  looksOff,
  neighbourhood,
  nodeShape,
  seriesMembersOf,
  startCandidates,
  topicMix,
  type ColourBy,
  type GraphMode,
  type Similarity,
} from "../../lib/graphView";
import { initialInteraction, interact, routeEnds } from "../../lib/graphInteraction";
import { READ_HISTORY_EVENT, readSlugs } from "../../lib/readHistory";
import { topicColor } from "../../lib/topic";
import GraphEmpty, { MIN_GRAPH_PAGES } from "./GraphEmpty";
import { GraphCanvas, type GraphCanvasHandle, type GraphPaint } from "./GraphCanvas";

const MODES: { id: GraphMode; label: string; key: string }[] = [
  { id: "start", label: "Start", key: "1" },
  { id: "neighbours", label: "Neighbours", key: "2" },
  { id: "path", label: "Path", key: "3" },
];
const WHY: Record<GraphEdgeKind, string> = { link: "[[link]]", tag: "shared tag", series: "series", wiki: "chapter" };
const EDGE_SWATCH: Record<GraphEdgeKind, string> = { link: "", tag: "d", series: "s", wiki: "w" };
/** Below this width the panels would cover the canvas, so only one is open at a time. */
const NARROW = "(max-width: 900px)";

/** How far a floating piece sits from the canvas edge when the panel beside it is open. */
const LEFT_PANEL_EDGE = 314;
const RIGHT_PANEL_EDGE = 344;
const EDGE_GAP = 12;
/** Widths of the legend and minimap, so the control bar can centre in the space between. */
const LEGEND_WIDTH = 206;
const MINIMAP_WIDTH = 150;

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
}

function PanelIcon({ side }: { side: "left" | "right" }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <rect x="1.5" y="2.5" width="13" height="11" rx="2" />
      <rect className="fillp" x={side === "left" ? 2.5 : 9.5} y="3.5" width="4" height="9" rx="1" fill="currentColor" stroke="none" />
      <path d={side === "left" ? "M6.5 2.5v11" : "M9.5 2.5v11"} />
    </svg>
  );
}

/** The Start / Neighbours / Path switch: in the left panel, or over the canvas on a phone. */
function ModeSwitch({ mode, onPick, phone = false }: { mode: GraphMode; onPick: (mode: GraphMode) => void; phone?: boolean }) {
  return (
    <div className={`gr-modes${phone ? " gphone" : ""}`} role="group" aria-label="Mode">
      {MODES.map((m) => (
        <button key={m.id} type="button" className={mode === m.id ? "on" : ""} aria-pressed={mode === m.id} onClick={() => onPick(m.id)}>
          {m.label}
          <kbd>{m.key}</kbd>
        </button>
      ))}
    </div>
  );
}

/** The graph page (docs/redesign Graph board): a full-bleed canvas between two floating panels. */
export default function GraphWorkspace({ graph }: { graph: CorpusGraph }) {
  const canvasRef = useRef<GraphCanvasHandle>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);
  const findRef = useRef<HTMLInputElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const searchParams = useSearchParams();

  const starts = useMemo(() => startCandidates(graph.nodes, 3), [graph.nodes]);
  const [interaction, dispatch] = useReducer(interact, starts[0]?.slug ?? null, initialInteraction);
  const { mode, selected, pathFrom, pathTo, picking } = interaction;
  const [depth, setDepth] = useState(1);
  const [similarity, setSimilarity] = useState<Similarity>("links");
  const [colourBy, setColourBy] = useState<ColourBy>("topic");
  const [labelsAll, setLabelsAll] = useState(false);
  const [hideRead, setHideRead] = useState(false);
  const [clusters, setClusters] = useState(false);
  const [hiddenTopics, setHiddenTopics] = useState<Set<string>>(new Set());
  const [hiddenEdges, setHiddenEdges] = useState<Set<GraphEdgeKind>>(new Set());
  const [query, setQuery] = useState("");
  const [left, setLeft] = useState(true);
  const [right, setRight] = useState(true);
  const leftRef = useRef(left);
  const rightRef = useRef(right);
  useEffect(() => {
    leftRef.current = left;
    rightRef.current = right;
  }, [left, right]);
  const [zoom, setZoom] = useState(1);
  const [read, setRead] = useState<Set<string>>(new Set());
  const [route, setRoute] = useState<ConnectRoute | null>(null);
  const [tracing, setTracing] = useState(false);
  const [semantic, setSemantic] = useState<string[]>([]);

  const bySlug = useMemo(() => new Map(graph.nodes.map((n) => [n.slug, n])), [graph.nodes]);
  const kinds = useMemo(() => edgeKindsFor(similarity), [similarity]);
  const adjacency = useMemo(() => adjacencyOf(graph, kinds), [graph, kinds]);
  const seriesMembers = useMemo(() => seriesMembersOf(graph.edges), [graph.edges]);
  const sortedTitles = useMemo(() => [...graph.nodes].sort((a, b) => a.title.localeCompare(b.title)), [graph.nodes]);

  useEffect(() => {
    const sync = () => setRead(readSlugs());
    sync();
    window.addEventListener(READ_HISTORY_EVENT, sync);
    return () => window.removeEventListener(READ_HISTORY_EVENT, sync);
  }, []);

  // `?from=a&to=b` opens a traced route, so a route is a link worth sending to someone.
  useEffect(() => {
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    if (from && to) dispatch({ type: "set-route", from, to });
  }, [searchParams]);

  // The route is a function of its two ends; a newer pick supersedes a slower answer.
  const ends = routeEnds(interaction);
  const endsFrom = ends?.from;
  const endsTo = ends?.to;
  useEffect(() => {
    if (!endsFrom || !endsTo) {
      setRoute(null);
      setTracing(false);
      return;
    }
    let current = true;
    setTracing(true);
    getConnection(endsFrom, endsTo).then((found) => {
      if (!current) return;
      setRoute(found);
      setTracing(false);
    });
    return () => {
      current = false;
    };
  }, [endsFrom, endsTo]);

  // "Similar means: meaning" asks Discover for the selected page's semantic neighbours.
  useEffect(() => {
    if (similarity !== "meaning" || !selected) {
      setSemantic([]);
      return;
    }
    let cancelled = false;
    getDiscovery({ from: selected, k: 6 }).then((found) => {
      if (!cancelled) setSemantic((found?.results ?? []).map((r) => r.slug).filter((slug) => bySlug.has(slug)));
    });
    return () => {
      cancelled = true;
    };
  }, [similarity, selected, bySlug]);

  const topics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of graph.nodes) counts.set(n.topic || "untagged", (counts.get(n.topic || "untagged") ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [graph.nodes]);
  const edgeCounts = useMemo(() => {
    const counts = new Map<GraphEdgeKind, number>();
    for (const e of graph.edges) counts.set(e.kind, (counts.get(e.kind) ?? 0) + 1);
    return counts;
  }, [graph.edges]);

  const pathNodes = useMemo(
    () => (route && route.hops.length > 0 ? new Set([route.from, ...route.hops.map((h) => h.to)]) : null),
    [route],
  );

  const lit = useMemo(() => {
    const q = query.trim().toLowerCase();
    let set: Set<string> | null = null;
    if (mode === "neighbours" && selected) {
      set = neighbourhood(adjacency, selected, depth);
      for (const slug of semantic) set.add(slug);
    }
    if (q) {
      const matches = graph.nodes.filter((n) => n.title.toLowerCase().includes(q) || n.slug.includes(q)).map((n) => n.slug);
      set = set ? new Set(matches.filter((s) => set!.has(s))) : new Set(matches);
    }
    return set;
  }, [mode, selected, adjacency, depth, semantic, query, graph.nodes]);

  const paint = useMemo<GraphPaint>(
    () => ({
      colourOf: (node) => colourFor(node, colourBy, read),
      shapeOf: (node) => nodeShape(node, seriesMembers),
      visibleKinds: new Set([...kinds].filter((k) => !hiddenEdges.has(k))),
      hidden: (node) => hiddenTopics.has(node.topic || "untagged") || (hideRead && read.has(node.slug)),
      selected,
      lit,
      path:
        mode === "path" && pathNodes && route
          ? { nodes: pathNodes, hops: route.hops.map((h): [string, string] => [h.from, h.to]) }
          : null,
      semantic: selected ? semantic.map((slug): [string, string] => [selected, slug]) : [],
      halos: mode === "start" ? new Set(starts.map((n) => n.slug)) : new Set(),
      labelsAll,
      clusters,
    }),
    [colourBy, read, seriesMembers, kinds, hiddenEdges, hiddenTopics, hideRead, selected, lit, mode, pathNodes, route, semantic, starts, labelsAll, clusters],
  );

  const insets = useMemo(
    () => ({ left: left ? LEFT_PANEL_EDGE + LEGEND_WIDTH : 0, right: right ? RIGHT_PANEL_EDGE : 0 }),
    [left, right],
  );

  // The first fit assumed open panels; once the phone layout closes them, fit again.
  useEffect(() => {
    if (!refitRef.current) return;
    refitRef.current = false;
    canvasRef.current?.fit();
  }, [insets]);

  // A traced route is the answer, so frame it.
  useEffect(() => {
    if (pathNodes) canvasRef.current?.fit(pathNodes);
  }, [pathNodes]);

  // On a phone the canvas comes first: both panels start closed, and opening one closes the other.
  const narrowRef = useRef(false);
  const refitRef = useRef(false);
  useEffect(() => {
    narrowRef.current = window.matchMedia(NARROW).matches;
    if (narrowRef.current) {
      refitRef.current = true;
      setLeft(false);
      setRight(false);
    }
  }, []);
  const showPanel = useCallback((side: "left" | "right", open: boolean) => {
    (side === "left" ? setLeft : setRight)(open);
    if (open && narrowRef.current) (side === "left" ? setRight : setLeft)(false);
  }, []);

  const select = useCallback(
    (slug: string | null) => {
      dispatch({ type: "select", slug });
      if (slug) showPanel("right", true);
    },
    [showPanel],
  );

  // `?node=slug` (from the search palette's "Show in the graph") opens on that page.
  const wanted = searchParams.get("node");
  useEffect(() => {
    if (!wanted || !bySlug.has(wanted)) return;
    dispatch({ type: "mode", mode: "neighbours" });
    dispatch({ type: "select", slug: wanted });
    setRight(true);
  }, [wanted, bySlug]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        if (e.altKey) showPanel("right", !rightRef.current);
        else showPanel("left", !leftRef.current);
        return;
      }
      if (e.key === "Escape") {
        setQuery("");
        dispatch({ type: "clear" });
        findRef.current?.blur();
        return;
      }
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "/") {
        // The graph's own find takes `/` here, ahead of the site-wide search.
        e.preventDefault();
        findRef.current?.focus();
        return;
      }
      const picked = MODES.find((m) => m.key === e.key);
      if (picked) {
        e.preventDefault();
        dispatch({ type: "mode", mode: picked.id });
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [showPanel]);

  const toggle = <T,>(set: Set<T>, value: T) => {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    return next;
  };

  const fullScreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void shellRef.current?.requestFullscreen();
  };

  if (graph.nodes.length < MIN_GRAPH_PAGES) return <GraphEmpty graph={graph} />;

  const node = selected ? bySlug.get(selected) : undefined;
  const neighbours = selected ? [...(adjacency.get(selected)?.entries() ?? [])] : [];
  const counts = selected ? linkCounts(graph.edges, selected) : null;
  const mix = selected ? topicMix([...neighbours.map(([slug]) => slug), ...semantic], bySlug) : [];
  const odd = looksOff(graph);
  const canvasOnly = !left && !right;

  return (
    <div className="gfull" ref={shellRef}>
      <aside className={`gside l${left ? "" : " gone"}`} aria-label="Graph controls" aria-hidden={!left}>
        <ModeSwitch mode={mode} onPick={(m) => dispatch({ type: "mode", mode: m })} />

        <section className="k-pn">
          {mode === "start" && (
            <>
              <h4 className="gr-h">Where to start</h4>
              <ul className="gr-nb">
                {starts.map((n) => (
                  <li key={n.slug}>
                    <button type="button" onClick={() => select(n.slug)}>
                      <i style={{ background: topicColor(n.topic || undefined) }} />
                      <span>{n.title}</span>
                      <em>{n.degree} links</em>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {mode === "neighbours" && (
            <>
              <h4 className="gr-h">Neighbours</h4>
              <div className="k-fld">
                <span className="k-fld-l">Depth</span>
                <div className="k-seg mono wide" role="group" aria-label="Depth">
                  {[1, 2, 3].map((hops) => (
                    <button key={hops} type="button" className={depth === hops ? "on" : ""} aria-pressed={depth === hops} onClick={() => setDepth(hops)}>
                      {hops} {hops === 1 ? "hop" : "hops"}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          {mode === "path" && (
            <>
              <h4 className="gr-h">Path between two pages</h4>
              <div className="k-fld">
                <label htmlFor="g-from">From</label>
                <select
                  id="g-from"
                  className="k-select"
                  value={pathFrom}
                  onChange={(e) => {
                    dispatch({ type: "set-route", from: e.target.value, to: pathTo });
                  }}
                >
                  <option value="">Choose a page…</option>
                  {sortedTitles.map((n) => (
                    <option key={n.slug} value={n.slug}>{n.title}</option>
                  ))}
                </select>
              </div>
              <div className="k-fld">
                <label htmlFor="g-to">To</label>
                <select
                  id="g-to"
                  className="k-select"
                  value={pathTo}
                  onChange={(e) => {
                    dispatch({ type: "set-route", from: pathFrom, to: e.target.value });
                  }}
                >
                  <option value="">Choose a page…</option>
                  {sortedTitles.map((n) => (
                    <option key={n.slug} value={n.slug}>{n.title}</option>
                  ))}
                </select>
              </div>
              <button type="button" className="k-btn xs" onClick={() => dispatch({ type: "pick-route" })}>
                {picking === "from" ? "Click the first page…" : picking === "to" ? "Now click the second page…" : "Pick on the graph"}
              </button>
              {tracing && <span className="k-cap">Tracing…</span>}
              {ends && !route && !tracing && <span className="k-cap">Couldn&rsquo;t trace a route. Try again.</span>}
              {route && route.hops.length === 0 && !tracing && <span className="k-cap">No route between these two.</span>}
              {route && route.hops.length > 0 && (
                <ol className="k-path" style={{ "--c": "var(--fnc)" } as CSSProperties}>
                  <li>
                    <span className="k-step done"><i /><div><b>{route.from_title}</b><span>start</span></div></span>
                  </li>
                  {route.hops.map((hop, i) => (
                    <li key={hop.to}>
                      <Link className={`k-step ${i === route.hops.length - 1 ? "cur" : "done"}`} href={hop.to_href}>
                        <i />
                        <div>
                          <b>{hop.to_title}</b>
                          <span>
                            {hop.hop === "authored" ? "[[wikilink]]" : hop.hop === "tag" ? "shared tag" : "similar meaning"}
                            {i === route.hops.length - 1 ? ` · ${route.hops.length} ${route.hops.length === 1 ? "hop" : "hops"}` : ""}
                          </span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </>
          )}
        </section>

        <section className="k-pn">
          <h5 className="k-pnh"><span>Similar means</span></h5>
          <div className="gr-sim" role="group" aria-label="Similar means">
            {(["links", "tags", "meaning"] as Similarity[]).map((s) => (
              <button key={s} type="button" className={similarity === s ? "on" : ""} aria-pressed={similarity === s} onClick={() => setSimilarity(s)}>
                {s[0].toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
        </section>

        <section className="k-pn">
          <h5 className="k-pnh"><span>Colour by</span></h5>
          <div className="k-seg wide" role="group" aria-label="Colour by" style={{ "--c": "var(--fnc)" } as CSSProperties}>
            {(["topic", "kind", "read"] as ColourBy[]).map((c) => (
              <button key={c} type="button" className={colourBy === c ? "on" : ""} aria-pressed={colourBy === c} onClick={() => setColourBy(c)}>
                {c[0].toUpperCase() + c.slice(1)}
              </button>
            ))}
          </div>
          <button type="button" className="k-switch" role="switch" aria-checked={labelsAll} onClick={() => setLabelsAll((v) => !v)}>
            <span className="k-track" />
            Labels for every node
          </button>
          <button type="button" className="k-switch" role="switch" aria-checked={hideRead} onClick={() => setHideRead((v) => !v)}>
            <span className="k-track" />
            Hide pages I&rsquo;ve read
          </button>
        </section>
      </aside>

      <div className="gcanvas">
        <GraphCanvas
          ref={canvasRef}
          graph={graph}
          paint={paint}
          onSelect={select}
          onZoom={setZoom}
          minimapRef={minimapRef}
          insets={insets}
        />

        <div className="gr-legend gfloat" style={{ left: left ? LEFT_PANEL_EDGE : 12 }}>
          <span className="k-cap gr-count">
            <b>{graph.nodes.length}</b> pages · <b>{graph.edges.length}</b> links
          </span>
          <span className="gr-lh">Topics · click to filter</span>
          {topics.map(([topic, count]) => (
            <button
              key={topic}
              type="button"
              className={`gr-li${hiddenTopics.has(topic) ? " off" : ""}`}
              aria-pressed={!hiddenTopics.has(topic)}
              onClick={() => setHiddenTopics((s) => toggle(s, topic))}
            >
              <span className="gr-sw" style={{ background: topicColor(topic === "untagged" ? undefined : topic) }} />
              {topic}
              <em>{count}</em>
            </button>
          ))}
          <span className="gr-lh">Edges</span>
          {(Object.keys(EDGE_LABELS) as GraphEdgeKind[])
            .filter((k) => edgeCounts.has(k))
            .map((k) => (
              <button
                key={k}
                type="button"
                className={`gr-li${hiddenEdges.has(k) ? " off" : ""}`}
                aria-pressed={!hiddenEdges.has(k)}
                onClick={() => setHiddenEdges((s) => toggle(s, k))}
              >
                <span className={`gr-esw ${EDGE_SWATCH[k]}`} />
                {EDGE_LABELS[k]}
                <em>{edgeCounts.get(k)}</em>
              </button>
            ))}
          <span className="gr-lh">Shapes</span>
          <span className="gr-li static"><span className="gr-sw" style={{ background: "var(--mut)" }} />post</span>
          <span className="gr-li static"><span className="gr-sw di" style={{ background: "var(--mut)" }} />series</span>
          <span className="gr-li static"><span className="gr-sw sq" style={{ background: "var(--mut)" }} />wiki</span>
        </div>

        <div className="gtop">
          <div className="k-lay">
            <button type="button" className={left ? "on" : ""} onClick={() => showPanel("left", !left)} aria-label="Toggle left panel" title="Toggle left panel ⌘B">
              <PanelIcon side="left" />
            </button>
          </div>
          <label className="gfind">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <circle cx="7" cy="7" r="4.5" />
              <path d="M10.5 10.5 14 14" />
            </svg>
            <input ref={findRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a page on the graph…" aria-label="Find a page" />
            <kbd>/</kbd>
          </label>
          <div className="k-lay">
            <button type="button" className={right ? "on" : ""} onClick={() => showPanel("right", !right)} aria-label="Toggle right panel" title="Toggle right panel ⌥⌘B">
              <PanelIcon side="right" />
            </button>
            <button
              type="button"
              className={canvasOnly ? "on" : ""}
              onClick={() => {
                showPanel("left", canvasOnly);
                if (!narrowRef.current) showPanel("right", canvasOnly);
              }}
              aria-label="Canvas only"
              title="Canvas only"
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                <path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />
              </svg>
            </button>
          </div>
        </div>

        {/* On a phone the modes sit over the canvas (Mobile2 board), not in the folded panel. */}
        <ModeSwitch mode={mode} onPick={(m) => dispatch({ type: "mode", mode: m })} phone />

        <div
          className="gr-ctl gfloat"
          // Centred in the free strip between the legend and the minimap, so neither covers it.
          style={{
            left: `calc((${(left ? LEFT_PANEL_EDGE : EDGE_GAP) + LEGEND_WIDTH + EDGE_GAP}px + 100% - ${(right ? RIGHT_PANEL_EDGE : EDGE_GAP) + MINIMAP_WIDTH + EDGE_GAP}px) / 2)`,
          }}
        >
          <button type="button" aria-label="Zoom out" onClick={() => canvasRef.current?.zoomBy(1 / 1.25)}>−</button>
          <button type="button" onClick={() => canvasRef.current?.fit()} title="Fit all">{Math.round(zoom * 100)}%</button>
          <button type="button" aria-label="Zoom in" onClick={() => canvasRef.current?.zoomBy(1.25)}>+</button>
          <i />
          <button type="button" onClick={() => canvasRef.current?.fit()}>Fit</button>
          <button type="button" className="gr-opt" onClick={() => canvasRef.current?.reheat()}>Reheat</button>
          <button type="button" className="gr-opt" onClick={() => canvasRef.current?.shake()}>Shake</button>
          <i />
          <button type="button" className={`gr-opt${labelsAll ? " on" : ""}`} aria-pressed={labelsAll} onClick={() => setLabelsAll((v) => !v)}>Labels</button>
          <button type="button" className={`gr-opt${clusters ? " on" : ""}`} aria-pressed={clusters} onClick={() => setClusters((v) => !v)}>Clusters</button>
          <i />
          <button type="button" aria-label="Full screen" onClick={fullScreen}>
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
              <path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />
            </svg>
          </button>
        </div>

        <div className="gmini gfloat" aria-hidden="true" style={{ right: right ? RIGHT_PANEL_EDGE : 12 }}>
          <canvas ref={minimapRef} />
        </div>
      </div>

      <aside className={`gside r${right ? "" : " gone"}`} aria-label="Selected page" aria-hidden={!right}>
        {/* On a phone this panel is a bottom sheet; its grab bar closes it. */}
        <button type="button" className="gr-grab" aria-label="Close" onClick={() => showPanel("right", false)} />
        {node && counts && (
          <>
            <section className="k-pn" style={{ "--c": topicColor(node.topic || undefined) } as CSSProperties}>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                {node.topic && <span className="k-tp">{node.topic}</span>}
                <span className="k-pill">{node.kind}</span>
              </div>
              <h4 className="gr-h" style={{ fontSize: 18 }}>{node.title}</h4>
              {node.summary && <p>{node.summary}</p>}
              <div className="gr-ird">
                <div><span>Links in</span><b>{counts.into}</b></div>
                <div><span>Links out</span><b>{counts.out}</b></div>
                <div><span>Read</span><b>{node.reading_min}m</b></div>
              </div>
              {mix.length > 0 && (
                <>
                  <div className="k-lab">Neighbours by topic</div>
                  <div className="gr-mix">
                    {mix.map((m) => (
                      <span key={m.topic} title={`${m.topic} · ${m.count}`} style={{ flex: m.count, background: topicColor(m.topic === "untagged" ? undefined : m.topic) }} />
                    ))}
                  </div>
                </>
              )}
              <div className="gr-acts">
                <Link className="k-btn go xs" href={node.href}>Open</Link>
                <button
                  type="button"
                  className="k-btn xs"
                  onClick={() => {
                    dispatch({ type: "route-from", slug: node.slug });
                    showPanel("left", true);
                  }}
                >
                  Path from here
                </button>
                <Link className="k-btn xs" href={`/discover?from=${node.slug}`}>Similar by meaning</Link>
              </div>
            </section>
            <section className="k-pn">
              <h5 className="k-pnh"><span>Connected · {neighbours.length + semantic.length}</span></h5>
              <ul className="gr-nb">
                {neighbours.map(([slug, kind]) => {
                  const other = bySlug.get(slug);
                  if (!other) return null;
                  return (
                    <li key={slug}>
                      <button type="button" onClick={() => select(slug)}>
                        <i style={{ background: topicColor(other.topic || undefined) }} />
                        <span>{other.title}</span>
                        <em>{WHY[kind]}</em>
                      </button>
                    </li>
                  );
                })}
                {semantic
                  .filter((slug) => !adjacency.get(node.slug)?.has(slug))
                  .map((slug) => {
                    const other = bySlug.get(slug);
                    if (!other) return null;
                    return (
                      <li key={`m-${slug}`}>
                        <button type="button" onClick={() => select(slug)}>
                          <i style={{ background: topicColor(other.topic || undefined) }} />
                          <span>{other.title}</span>
                          <em>meaning</em>
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </section>
          </>
        )}
        {odd.length > 0 && (
          <section className="k-pn">
            <h5 className="k-pnh"><span>What looks off</span></h5>
            <ul className="gr-nb">
              {odd.map((o) => (
                <li key={o.slug}>
                  {o.href ? (
                    <Link href={o.href}>
                      <i style={{ background: o.tone === "warn" ? "var(--warn)" : "var(--dim)" }} />
                      <span>{o.label}</span>
                      <em>{o.why}</em>
                    </Link>
                  ) : (
                    <button type="button" onClick={() => select(o.linkedFrom)} disabled={!o.linkedFrom}>
                      <i style={{ background: "var(--warn)" }} />
                      <span>{o.label}</span>
                      <em>{o.why}</em>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>
    </div>
  );
}
