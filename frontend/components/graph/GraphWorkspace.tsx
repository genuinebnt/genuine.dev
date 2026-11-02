"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { getConnection, getDiscovery, type ConnectRoute, type CorpusGraph, type DiscoverResult, type GraphEdgeKind, type GraphNode } from "../../lib/api";
import {
  EDGE_LABELS,
  adjacencyOf,
  alikeBySurroundings,
  alikeByTags,
  colourFor,
  linkCounts,
  nodeShape,
  seriesMembersOf,
  startCandidates,
  topicMix,
  type Alike,
  type ColourBy,
  type GraphMode,
  type Similarity,
} from "../../lib/graphView";
import { initialInteraction, interact, routeEnds } from "../../lib/graphInteraction";
import { READ_HISTORY_EVENT, readSlugs } from "../../lib/readHistory";
import { topicColor } from "../../lib/topic";
import GraphEmpty, { MIN_GRAPH_PAGES } from "./GraphEmpty";
import { GraphCanvas, type GraphCanvasHandle, type GraphPaint } from "./GraphCanvas";
import { Typeahead } from "@/components/ui/Typeahead";
import { graphNodeSuggestions } from "@/lib/search/suggestSources";

// Copy, panels and controls follow anneal's graph page (anneal.genuinebasil.dev/dsa/graph) as closely as the data allows.
const MODES: { id: GraphMode; label: string; key: string }[] = [
  { id: "start", label: "Start", key: "L" },
  { id: "like", label: "Looks like", key: "S" },
  { id: "path", label: "Path", key: "P" },
];
const SIMILARITIES: { id: Similarity; label: string }[] = [
  { id: "tags", label: "Shared tags" },
  { id: "graph", label: "Surroundings" },
  { id: "meaning", label: "Meaning" },
];
const COLOUR_BY: { id: ColourBy; label: string }[] = [
  { id: "topic", label: "Topic" },
  { id: "kind", label: "Kind" },
  { id: "read", label: "My progress" },
];
const EDGE_SWATCH: Record<GraphEdgeKind, string> = { link: "", tag: "d", series: "s", wiki: "w" };
const NEIGHBOURS_SHOWN = 8;
/** Below this width the panels would cover the canvas, so only one is open at a time. */
const NARROW = "(max-width: 900px)";

/** How far a floating piece sits from the canvas edge when the panel beside it is open. */
const LEFT_PANEL_EDGE = 314;
const RIGHT_PANEL_EDGE = 344;
const EDGE_GAP = 12;
/** Width of the legend, which a fit frames around. */
const LEGEND_WIDTH = 206;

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

/** The Start / Looks like / Path switch: in the left panel, or over the canvas on a phone. */
function ModeSwitch({ mode, onPick, phone = false }: { mode: GraphMode; onPick: (mode: GraphMode) => void; phone?: boolean }) {
  return (
    <div className={`gr-modes${phone ? " gphone" : ""}`} role="tablist" aria-label="Modes">
      {MODES.map((m) => (
        <button key={m.id} type="button" role="tab" aria-selected={mode === m.id} className={mode === m.id ? "on" : ""} onClick={() => onPick(m.id)}>
          {m.label}
          <kbd>{m.key}</kbd>
        </button>
      ))}
    </div>
  );
}

/** A list card: a title with a short note, a bar for how strong it is, and a line of why. */
function ListCard({ index, title, note, weight, colour, text, on, onClick }: { index: number; title: string; note: string; weight: number; colour: string; text: ReactNode; on?: boolean; onClick: () => void }) {
  const style = { "--i": index, "--w": `${Math.max(0, Math.min(100, weight * 100))}%`, "--c": colour } as CSSProperties;
  return (
    <button type="button" className={`ly-it${on ? " on" : ""}`} style={style} onClick={onClick}>
      <div className="ly-itt">
        <h5>{title}</h5>
        <span>{note}</span>
      </div>
      <i className="ly-itb" />
      <p>{text}</p>
    </button>
  );
}

/** Says plainly where a list came from, with a few facts. */
function HowFound({ title = "How these were found", text, rows }: { title?: string; text: string; rows?: [string, string | number][] }) {
  return (
    <section className="ly-pn ly-how">
      <h5>{title}</h5>
      <p>{text}</p>
      {rows && (
        <dl className="ly-dl">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

/** The graph page: a full-bleed canvas between two floating panels, with anneal's panels, legend and controls. */
export default function GraphWorkspace({ graph }: { graph: CorpusGraph }) {
  const canvasRef = useRef<GraphCanvasHandle>(null);
  const findRef = useRef<HTMLInputElement>(null);
  const searchParams = useSearchParams();

  const starts = useMemo(() => startCandidates(graph.nodes, 5), [graph.nodes]);
  const [interaction, dispatch] = useReducer(interact, starts[0]?.slug ?? null, initialInteraction);
  const { mode, selected, picking } = interaction;
  const [similarity, setSimilarity] = useState<Similarity>("tags");
  const [colourBy, setColourBy] = useState<ColourBy>("topic");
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
  const [read, setRead] = useState<Set<string>>(new Set());
  const [route, setRoute] = useState<ConnectRoute | null>(null);
  const [tracing, setTracing] = useState(false);
  const [semantic, setSemantic] = useState<DiscoverResult[]>([]);

  const nodeSuggestions = useMemo(() => graphNodeSuggestions(graph.nodes), [graph.nodes]);
  const bySlug = useMemo(() => new Map(graph.nodes.map((n) => [n.slug, n])), [graph.nodes]);
  const adjacency = useMemo(() => adjacencyOf(graph), [graph]);
  const seriesMembers = useMemo(() => seriesMembersOf(graph.edges), [graph.edges]);
  const peakRank = useMemo(() => Math.max(...graph.nodes.map((n) => n.rank), Number.MIN_VALUE), [graph.nodes]);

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

  // "Looks like: Meaning" asks Discover for the selected page's semantic neighbours.
  const askingMeaning = mode === "like" && similarity === "meaning" && !!selected;
  useEffect(() => {
    if (!askingMeaning || !selected) {
      setSemantic([]);
      return;
    }
    let cancelled = false;
    getDiscovery({ from: selected, k: 6 }).then((found) => {
      if (!cancelled) setSemantic((found?.results ?? []).filter((r) => bySlug.has(r.slug)));
    });
    return () => {
      cancelled = true;
    };
  }, [askingMeaning, selected, bySlug]);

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
    if (!q) return null;
    return new Set(graph.nodes.filter((n) => n.title.toLowerCase().includes(q) || n.slug.includes(q)).map((n) => n.slug));
  }, [query, graph.nodes]);

  const visibleKinds = useMemo(() => new Set((Object.keys(EDGE_LABELS) as GraphEdgeKind[]).filter((k) => !hiddenEdges.has(k))), [hiddenEdges]);

  const paint = useMemo<GraphPaint>(
    () => ({
      colourOf: (node) => colourFor(node, colourBy, read),
      shapeOf: (node) => nodeShape(node, seriesMembers),
      visibleKinds,
      hidden: (node) => hiddenTopics.has(node.topic || "untagged"),
      selected,
      lit,
      path:
        mode === "path" && pathNodes && route
          ? { nodes: pathNodes, hops: route.hops.map((h): [string, string] => [h.from, h.to]) }
          : null,
      semantic: askingMeaning && selected ? semantic.map((r): [string, string] => [selected, r.slug]) : [],
      halos: mode === "start" ? new Set(starts.map((n) => n.slug)) : new Set(),
    }),
    [colourBy, read, seriesMembers, visibleKinds, hiddenTopics, selected, lit, mode, pathNodes, route, semantic, askingMeaning, starts],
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
    dispatch({ type: "select", slug: wanted });
    setRight(true);
  }, [wanted, bySlug]);

  // Keys, as anneal's graph: L start, S looks like, P path, / find, Esc clear.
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
      const picked = MODES.find((m) => m.key.toLowerCase() === e.key.toLowerCase());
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

  const node = selected ? bySlug.get(selected) : undefined;
  const neighbours = useMemo(() => [...(selected ? (adjacency.get(selected)?.entries() ?? []) : [])], [adjacency, selected]);
  const alike = useMemo<Alike[]>(() => {
    if (!node) return [];
    if (similarity === "tags") return alikeByTags(node, graph.nodes);
    if (similarity === "graph") return alikeBySurroundings(node, graph.nodes, adjacency);
    return semantic.map((r, i) => ({ node: bySlug.get(r.slug)!, score: r.score, note: r.shared_tags.join(" · ") || `#${i + 1} by meaning` }));
  }, [node, similarity, graph.nodes, adjacency, semantic, bySlug]);

  if (graph.nodes.length < MIN_GRAPH_PAGES) return <GraphEmpty graph={graph} />;

  const counts = node ? linkCounts(graph.edges, node.slug) : null;
  const mix = node ? topicMix(neighbours.map(([slug]) => slug), bySlug) : [];
  const readCount = graph.nodes.filter((n) => read.has(n.slug)).length;
  const centreLeft = `calc((${(left ? LEFT_PANEL_EDGE : EDGE_GAP)}px + 100% - ${right ? RIGHT_PANEL_EDGE : EDGE_GAP}px) / 2)`;
  const colourOfTopic = (topic: string) => topicColor(topic === "untagged" ? undefined : topic);
  const openPick = () => {
    dispatch({ type: "pick-route" });
    showPanel("left", true);
  };

  return (
    <div className="gfull">
      <aside className={`gside l${left ? "" : " gone"}`} aria-label="Graph modes" aria-hidden={!left}>
        <ModeSwitch mode={mode} onPick={(m) => dispatch({ type: "mode", mode: m })} />

        {mode === "start" && (
          <section className="ly-pn">
            <h5 className="ly-pnh"><span>Ranked from the graph</span></h5>
            <h3 className="gr-h">Where to start</h3>
            <p>Ranked from what the graph already holds: how many pages link to a page, how much it is cited, and what you have read nearby. A lead says where to look; it is never a verdict.</p>
            <div className="ly-cards">
              {starts.map((n, i) => (
                <ListCard
                  key={n.slug}
                  index={i}
                  title={n.title}
                  note={String(n.degree)}
                  weight={n.rank / peakRank}
                  colour={colourOfTopic(n.topic || "untagged")}
                  on={selected === n.slug}
                  onClick={() => select(n.slug)}
                  text={
                    <span className="gr-why">
                      <span>{n.degree} link{n.degree === 1 ? "" : "s"}</span>
                      <span>{read.has(n.slug) ? "you have read it" : `${n.reading_min} min read, not read yet`}</span>
                    </span>
                  }
                />
              ))}
              {starts.length === 0 && <p>There is nothing to start from yet.</p>}
            </div>
          </section>
        )}

        {mode === "like" && (
          <>
            <section className="ly-pn">
              <h5 className="ly-pnh"><span>Starting from</span></h5>
              <h3 className="gr-h">{node ? node.title : "Pick a page"}</h3>
              <div className="gr-sim" role="radiogroup" aria-label="Alike by">
                {SIMILARITIES.map((s) => (
                  <button key={s.id} type="button" role="radio" aria-checked={similarity === s.id} className={similarity === s.id ? "on" : ""} onClick={() => setSimilarity(s.id)}>
                    {s.label}
                  </button>
                ))}
              </div>
              {!node && <p>Click a page in the graph, or a lead, to see what looks like it.</p>}
              {node && alike.length === 0 && <p className="gr-soon">{similarity === "meaning" ? "Comparing every page…" : "Nothing else shares enough with this page."}</p>}
              {alike.length > 0 && (
                <div className="ly-cards">
                  {alike.map((a, i) => (
                    <ListCard
                      key={a.node.slug}
                      index={i}
                      title={a.node.title}
                      note={a.score.toFixed(2)}
                      weight={a.score}
                      colour={colourOfTopic(a.node.topic || "untagged")}
                      text={a.note}
                      onClick={() => select(a.node.slug)}
                    />
                  ))}
                </div>
              )}
            </section>
            {node && (
              <HowFound
                text={
                  similarity === "tags"
                    ? "Pages whose tags overlap most with this one. Exact: every page is compared."
                    : similarity === "graph"
                      ? "Pages whose place in the graph looks most like this one's: the same neighbours. Computed from the links alone."
                      : "Pages whose text means the most nearly the same as this one, from Discover's embeddings."
                }
                rows={[["Compared", `${graph.nodes.length} pages`], ["Ranked by", similarity === "tags" ? "shared tags" : similarity === "graph" ? "shared neighbours" : "meaning"]]}
              />
            )}
          </>
        )}

        {mode === "path" && (
          <>
            <section className="ly-pn">
              <h5 className="ly-pnh"><span>How to get there</span></h5>
              <h3 className="gr-h">{route && route.hops.length > 0 ? `${route.from_title} → ${route.to_title}` : "Pick two pages"}</h3>
              <button type="button" className="k-btn xs" onClick={openPick}>
                {picking === "from" ? "Click the first page…" : picking === "to" ? "Now click the second page…" : "Pick two pages"}
              </button>
              {tracing && <p>Tracing…</p>}
              {ends && !route && !tracing && <p>Couldn&rsquo;t trace a route. Try again.</p>}
              {route && route.hops.length === 0 && !tracing && <p>No path joins those two.</p>}
              {route && route.hops.length > 0 && (
                <ol className="ly-path" style={{ "--c": "var(--fnc)" } as CSSProperties}>
                  <li>
                    <button type="button" className="ly-ps done" onClick={() => select(route.from)}>
                      <i />
                      <div><b>{route.from_title}</b><span>start</span></div>
                    </button>
                  </li>
                  {route.hops.map((hop, i) => (
                    <li key={hop.to}>
                      <button type="button" className={`ly-ps ${i === route.hops.length - 1 ? "cur" : "done"}`} onClick={() => select(hop.to)}>
                        <i />
                        <div>
                          <b>{hop.to_title}</b>
                          <span>{hop.hop === "authored" ? "[[wikilink]]" : hop.hop === "tag" ? "shared tag" : "similar meaning"}</span>
                        </div>
                        {i === route.hops.length - 1 && <em>here</em>}
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </section>
            <HowFound text="The fewest links between the two, through wikilinks, series, shared tags and similar meaning." />
          </>
        )}
      </aside>

      <div className="gcanvas">
        <GraphCanvas ref={canvasRef} graph={graph} paint={paint} onSelect={select} insets={insets} />

        <div className="gr-legend gfloat" style={{ left: left ? LEFT_PANEL_EDGE : 12 }}>
          {colourBy !== "topic" && (
            <>
              <div className="gr-lh">{colourBy === "read" ? "My progress" : "Kind"}</div>
              {(colourBy === "read"
                ? ([["read", "read", "var(--grn)", readCount], ["unread", "not read yet", "var(--dim)", graph.nodes.length - readCount]] as const)
                : ([["post", "post", "var(--acc)", graph.nodes.filter((n) => n.kind !== "wiki").length], ["wiki", "wiki", "var(--grn)", graph.nodes.filter((n) => n.kind === "wiki").length]] as const)
              ).map(([key, label, colour, count]) => (
                <span key={key} className="gr-li is-key"><span className="gr-sw" style={{ background: colour }} />{label}<em>{count}</em></span>
              ))}
            </>
          )}
          <div className="gr-lh">Topics</div>
          {topics.map(([topic]) => (
            <button key={topic} type="button" className="gr-li" aria-pressed={!hiddenTopics.has(topic)} onClick={() => setHiddenTopics((s) => toggle(s, topic))}>
              <span className="gr-sw" style={{ background: colourOfTopic(topic) }} />{topic}
            </button>
          ))}
          <div className="gr-lh">Links</div>
          {(Object.keys(EDGE_LABELS) as GraphEdgeKind[])
            .filter((k) => edgeCounts.has(k))
            .map((k) => (
              <button key={k} type="button" className="gr-li" aria-pressed={!hiddenEdges.has(k)} onClick={() => setHiddenEdges((s) => toggle(s, k))}>
                <span className={`gr-esw ${EDGE_SWATCH[k]}`} />{EDGE_LABELS[k]}<em>{edgeCounts.get(k)}</em>
              </button>
            ))}
          {picking !== null && <p className="gr-hint">{picking === "from" ? "Click the first page" : "Now click the second page"}</p>}
        </div>

        <div className="gr-stat gfloat" style={{ right: right ? RIGHT_PANEL_EDGE : 12 }}>
          <b>{graph.nodes.length}</b> pages · <b>{graph.edges.length}</b> links
        </div>

        <div className="gtop">
          <div className="k-lay">
            <button type="button" className={left ? "on" : ""} onClick={() => showPanel("left", !left)} aria-label="Toggle left panel" data-tip="Toggle left panel ⌘B">
              <PanelIcon side="left" />
            </button>
          </div>
          <label className="gfind">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <circle cx="7" cy="7" r="4.5" />
              <path d="M10.5 10.5 14 14" />
            </svg>
            <Typeahead ref={findRef} value={query} onChange={setQuery} items={nodeSuggestions} recentScope="graph" placeholder="Find a page on the graph…" aria-label="Find in the graph" />
            <kbd>/</kbd>
          </label>
          <div className="k-seg" role="radiogroup" aria-label="Colour by">
            {COLOUR_BY.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={colourBy === c.id} className={colourBy === c.id ? "on" : ""} onClick={() => setColourBy(c.id)}>
                {c.label}
              </button>
            ))}
          </div>
          <div className="k-lay">
            <button type="button" className={right ? "on" : ""} onClick={() => showPanel("right", !right)} aria-label="Toggle right panel" data-tip="Toggle right panel ⌥⌘B">
              <PanelIcon side="right" />
            </button>
          </div>
        </div>

        {/* On a phone the modes sit over the canvas (Mobile2 board), not in the folded panel. */}
        <ModeSwitch mode={mode} onPick={(m) => dispatch({ type: "mode", mode: m })} phone />

        <div className="gr-ctl gfloat" style={{ left: centreLeft }}>
          <button type="button" aria-label="Zoom in" onClick={() => canvasRef.current?.zoomBy(1.2)}>+</button>
          <button type="button" aria-label="Zoom out" onClick={() => canvasRef.current?.zoomBy(1 / 1.2)}>−</button>
          <i />
          <button type="button" className="gr-opt" onClick={() => canvasRef.current?.reheat()}>Arrange</button>
          <button type="button" className="gr-opt" onClick={() => canvasRef.current?.shake()}>Shake</button>
          <button type="button" onClick={() => canvasRef.current?.fit()}>Fit view</button>
        </div>
        <p className="gr-keys gfloat" style={{ left: centreLeft }}>
          click a page to inspect · drag to pan or move · scroll to zoom · <kbd>/</kbd> find · <kbd>L</kbd> start · <kbd>S</kbd> looks like · <kbd>P</kbd> path · <kbd>Esc</kbd> clear
        </p>
      </div>

      <aside className={`gside r${right ? "" : " gone"}`} aria-label="Selected page" aria-hidden={!right}>
        {/* On a phone this panel is a bottom sheet; its grab bar closes it. */}
        <button type="button" className="gr-grab" aria-label="Close" onClick={() => showPanel("right", false)} />
        <section className="ly-pn">
          <h5 className="ly-pnh">
            <span>Selected</span>
            {node && <button type="button" onClick={() => select(null)}>clear</button>}
          </h5>
          {!node || !counts ? (
            <p>Click a page in the graph to see its links, the topics around it and what to do next.</p>
          ) : (
            <div className="gr-insp">
              <span className="ly-lab">{node.kind}</span>
              <h3 className="gr-h">{node.title}</h3>
              <div className="gr-ird">
                <div><span>Links</span><b>{neighbours.length}</b></div>
                <div><span>State</span><b>{read.has(node.slug) ? "read" : "new"}</b></div>
                <div><span>Tags</span><b>{node.tags.length}</b></div>
              </div>
              {mix.length > 0 && (
                <>
                  <span className="ly-lab">Topics around it</span>
                  <div className="gr-mix">
                    {mix.map((m) => (
                      <i key={m.topic} data-tip={`${m.topic}: ${m.count}`} style={{ flex: m.count, background: colourOfTopic(m.topic) }} />
                    ))}
                  </div>
                </>
              )}
              <span className="ly-lab">Neighbours</span>
              <ul className="gr-nb">
                {neighbours.slice(0, NEIGHBOURS_SHOWN).map(([slug, kind]) => {
                  const other = bySlug.get(slug) as GraphNode | undefined;
                  if (!other) return null;
                  return (
                    <li key={slug}>
                      <button type="button" onClick={() => select(slug)}>
                        <i style={{ background: colourOfTopic(other.topic || "untagged") }} />
                        <span>{other.title}</span>
                        <em>{EDGE_LABELS[kind]}</em>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="gr-acts">
                <Link className="k-btn xs" href={node.href}>Open</Link>
                <button type="button" className="k-btn xs" onClick={() => dispatch({ type: "mode", mode: "like" })}>Looks like</button>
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
              </div>
            </div>
          )}
        </section>
        <HowFound
          title="What the graph holds"
          text="Every published page and how they connect: wikilinks, series order, book chapters and shared tags. Nothing is stored for the graph: it is drawn from the corpus and what you have read."
          rows={[["Pages", graph.nodes.length], ["Links", graph.edges.length], ["Read", readCount], ["Topics", topics.length]]}
        />
      </aside>
    </div>
  );
}
