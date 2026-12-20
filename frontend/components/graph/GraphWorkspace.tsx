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
  looksOff,
  neighbourhood,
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
import { Select } from "@/components/ui/Select";
import { Typeahead } from "@/components/ui/Typeahead";
import { graphNodeSuggestions } from "@/lib/search/suggestSources";
import GraphEmpty, { MIN_GRAPH_PAGES } from "./GraphEmpty";
import { GraphCanvas, type GraphCanvasHandle, type GraphPaint } from "./GraphCanvas";
import { KeyHint } from "../KeyHint";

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
function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
}

/** The Start / Looks like / Path switch. */
function ModeSwitch({ mode, onPick }: { mode: GraphMode; onPick: (mode: GraphMode) => void }) {
  return (
    <div className="gr-modes" role="tablist" aria-label="Modes">
      {MODES.map((m) => (
        <button key={m.id} type="button" role="tab" aria-selected={mode === m.id} className={mode === m.id ? "on" : ""} onClick={() => onPick(m.id)}>
          {m.label}
          <KeyHint>{m.key}</KeyHint>
        </button>
      ))}
    </div>
  );
}

/** A list card: a title with a short note, a bar for how strong it is, and a line of why. */
function ListCard({ index, title, note, weight, colour, text, chips, on, onClick }: { index: number; title: string; note: string; weight: number; colour: string; text: ReactNode; chips?: ReactNode; on?: boolean; onClick: () => void }) {
  const style = { "--i": index, "--w": `${Math.max(0, Math.min(100, weight * 100))}%`, "--c": colour } as CSSProperties;
  return (
    <button type="button" className={`ly-it${on ? " on" : ""}`} style={style} onClick={onClick}>
      <div className="ly-itt">
        <h5>{title}</h5>
        <span>{note}</span>
      </div>
      <i className="ly-itb" />
      <p>{text}</p>
      {chips && <div className="ly-itm">{chips}</div>}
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
  const wrapRef = useRef<HTMLDivElement>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);
  const searchParams = useSearchParams();

  const starts = useMemo(() => startCandidates(graph.nodes, 5), [graph.nodes]);
  const [interaction, dispatch] = useReducer(interact, starts[0]?.slug ?? null, initialInteraction);
  const { mode, selected, picking, pathFrom, pathTo } = interaction;
  const [similarity, setSimilarity] = useState<Similarity>("tags");
  const [colourBy, setColourBy] = useState<ColourBy>("topic");
  const [hiddenTopics, setHiddenTopics] = useState<Set<string>>(new Set());
  const [hiddenEdges, setHiddenEdges] = useState<Set<GraphEdgeKind>>(new Set());
  const [query, setQuery] = useState("");
  const [depth, setDepth] = useState(1);
  const [labelsAll, setLabelsAll] = useState(false);
  const [clusters, setClusters] = useState(false);
  const [hideRead, setHideRead] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [panelOpen, setPanelOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [read, setRead] = useState<Set<string>>(new Set());
  const [route, setRoute] = useState<ConnectRoute | null>(null);
  const [tracing, setTracing] = useState(false);
  const [semantic, setSemantic] = useState<DiscoverResult[]>([]);

  const bySlug = useMemo(() => new Map(graph.nodes.map((n) => [n.slug, n])), [graph.nodes]);
  const adjacency = useMemo(() => adjacencyOf(graph), [graph]);
  const seriesMembers = useMemo(() => seriesMembersOf(graph.edges), [graph.edges]);
  const nodeSuggestions = useMemo(() => graphNodeSuggestions(graph.nodes), [graph.nodes]);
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
    let set: Set<string> | null = null;
    // A selected page keeps its neighbourhood bright and lets the rest recede, `depth` hops out.
    if (selected && !pathNodes) {
      set = neighbourhood(adjacency, selected, depth);
      for (const r of semantic) set.add(r.slug);
    }
    if (q) {
      const matches = graph.nodes.filter((n) => n.title.toLowerCase().includes(q) || n.slug.includes(q)).map((n) => n.slug);
      set = set ? new Set(matches.filter((slug) => set!.has(slug))) : new Set(matches);
    }
    return set;
  }, [query, selected, adjacency, depth, semantic, pathNodes, graph.nodes]);

  const visibleKinds = useMemo(() => new Set((Object.keys(EDGE_LABELS) as GraphEdgeKind[]).filter((k) => !hiddenEdges.has(k))), [hiddenEdges]);

  const paint = useMemo<GraphPaint>(
    () => ({
      colourOf: (node) => colourFor(node, colourBy, read),
      shapeOf: (node) => nodeShape(node, seriesMembers),
      visibleKinds,
      hidden: (node) => hiddenTopics.has(node.topic || "untagged") || (hideRead && read.has(node.slug)),
      selected,
      lit,
      path:
        mode === "path" && pathNodes && route
          ? { nodes: pathNodes, hops: route.hops.map((h): [string, string] => [h.from, h.to]) }
          : null,
      semantic: askingMeaning && selected ? semantic.map((r): [string, string] => [selected, r.slug]) : [],
      halos: mode === "start" ? new Set(starts.map((n) => n.slug)) : new Set(),
      labelsAll,
      clusters,
    }),
    [colourBy, read, seriesMembers, visibleKinds, hiddenTopics, selected, lit, mode, pathNodes, route, semantic, askingMeaning, starts, hideRead, labelsAll, clusters],
  );

  // A traced route is the answer, so frame it.
  useEffect(() => {
    if (pathNodes) canvasRef.current?.fit(pathNodes);
  }, [pathNodes]);

  const select = useCallback((slug: string | null) => {
    dispatch({ type: "select", slug });
    setSheet(slug !== null);
  }, []);

  // `?node=slug` (from the search palette's "Show in the graph") opens on that page.
  const wanted = searchParams.get("node");
  useEffect(() => {
    if (!wanted || !bySlug.has(wanted)) return;
    dispatch({ type: "select", slug: wanted });
  }, [wanted, bySlug]);

  // Keys, as anneal's graph: L start, S looks like, P path, / find, Esc clear.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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
  }, []);

  const toggle = <T,>(set: Set<T>, value: T) => {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    return next;
  };

  const fullScreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void wrapRef.current?.requestFullscreen();
  };
  const titleOptions = useMemo(() => [...graph.nodes].sort((a, b) => a.title.localeCompare(b.title)).map((n) => ({ value: n.slug, label: n.title })), [graph.nodes]);
  const odd = useMemo(() => looksOff(graph), [graph]);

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
  const colourOfTopic = (topic: string) => topicColor(topic === "untagged" ? undefined : topic);
  const openPick = () => dispatch({ type: "pick-route" });

  const startLead = starts[0];
  return (
    <div className="ly-page" style={{ "--c": "var(--fnc)" } as CSSProperties}>
      <div className="ly-head">
        <div className="ly-ttl">
          <div className="ly-crumb">
            <span><Link href="/discover">Explore</Link></span>
            <i>/</i>
            <span>Graph</span>
          </div>
          <h1 className="ly-h1">Graph</h1>
          <p className="ly-sub">Everything this blog knows, and how it connects. Start where the graph points.</p>
        </div>
        <div className="ly-tiles">
          <div className="ly-tl"><em>Pages</em><strong>{graph.nodes.length.toLocaleString()}</strong><small>posts, series parts, wiki pages</small></div>
          <div className="ly-tl"><em>Links</em><strong>{graph.edges.length.toLocaleString()}</strong><small>written · shared tags · series · chapters</small></div>
          {startLead && (
            <button type="button" className="ly-tl hot" style={{ "--c": "var(--fnc)" } as CSSProperties} onClick={() => { select(startLead.slug); dispatch({ type: "mode", mode: "start" }); }}>
              <em>Where to start</em>
              <strong className="gr-tlead" data-tip={startLead.title}>{startLead.title}</strong>
              <small>{startLead.degree} links</small>
            </button>
          )}
        </div>
      </div>

      <div className="ly-pbar">
        <button type="button" onClick={() => setPanelOpen(true)} aria-expanded={panelOpen}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <rect x="1.5" y="2.5" width="13" height="11" rx="2" />
            <path d="M6 2.5v11" />
          </svg>
          Panel
        </button>
        <span>Graph modes</span>
      </div>
      <div className={`ly-lay gr-lay${panelOpen ? " open" : ""}${sheet ? " sheet" : ""}`}>
        <aside className="ly-lp" aria-label="Graph modes" onClick={(e) => (e.target as HTMLElement).closest("button") && setPanelOpen(false)}>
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
                  chips={<><span className="ly-pat" style={{ "--c": colourOfTopic(n.topic || "untagged") } as CSSProperties}>{n.topic || "untagged"}</span><span className="gr-kind">{n.kind}</span></>}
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
              <div className="gr-fromto">
                <span className="ly-lab">Or choose them</span>
                <Select ariaLabel="From page" value={pathFrom} options={titleOptions} placeholder="From…" onChange={(v) => dispatch({ type: "set-route", from: v, to: pathTo })} />
                <Select ariaLabel="To page" value={pathTo} options={titleOptions} placeholder="To…" onChange={(v) => dispatch({ type: "set-route", from: pathFrom, to: v })} />
              </div>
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
        <section className="ly-pn gr-view">
          <h5 className="ly-pnh"><span>View</span></h5>
          <div className="gr-opt-row">
            <span className="ly-lab">Reach</span>
            <div className="k-seg" role="radiogroup" aria-label="How far a selection reaches">
              {[1, 2, 3].map((hops) => (
                <button key={hops} type="button" role="radio" aria-checked={depth === hops} className={depth === hops ? "on" : ""} onClick={() => setDepth(hops)}>
                  {hops} {hops === 1 ? "hop" : "hops"}
                </button>
              ))}
            </div>
          </div>
          <button type="button" className="k-switch" role="switch" aria-checked={labelsAll} onClick={() => setLabelsAll((v) => !v)}>
            <span className="k-track" />
            Labels for every page
          </button>
          <button type="button" className="k-switch" role="switch" aria-checked={hideRead} onClick={() => setHideRead((v) => !v)}>
            <span className="k-track" />
            Hide pages I&rsquo;ve read
          </button>
        </section>
        </aside>
        <div className="ly-scrim" onClick={() => setPanelOpen(false)} />

        <div className="ly-cp">
          <div className="gr-bar">
            <label className="gfind">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <circle cx="7" cy="7" r="4.5" />
                <path d="M10.5 10.5 14 14" />
              </svg>
              <Typeahead ref={findRef} value={query} onChange={setQuery} items={nodeSuggestions} recentScope="graph" placeholder="Find a page on the graph…" aria-label="Find in the graph" />
              <KeyHint>/</KeyHint>
            </label>
            <span className="gr-sp" />
            <div className="k-seg" role="radiogroup" aria-label="Colour by">
              {COLOUR_BY.map((c) => (
                <button key={c.id} type="button" role="radio" aria-checked={colourBy === c.id} className={colourBy === c.id ? "on" : ""} onClick={() => setColourBy(c.id)}>
                  {c.label}
                </button>
              ))}
            </div>
          </div>
          <div className="gr-wrap" ref={wrapRef}>
            <GraphCanvas ref={canvasRef} graph={graph} paint={paint} onSelect={select} onZoom={setZoom} minimapRef={minimapRef} />
        <div className="gr-legend">
          {colourBy !== "topic" && (
            <>
              <div className="gr-lh">{colourBy === "read" ? "My progress" : "Kind"}</div>
              {(colourBy === "read"
                ? ([["read", "read", "var(--grn)", readCount], ["unread", "not read yet", "var(--dim)", graph.nodes.length - readCount]] as const)
                : ([["post", "post", "var(--acc)", graph.nodes.filter((n) => n.kind === "post").length], ["wiki", "wiki", "var(--grn)", graph.nodes.filter((n) => n.kind === "wiki").length], ["til", "TIL", "var(--fnc)", graph.nodes.filter((n) => n.kind === "til").length]] as const)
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
          <div className="gr-lh">Shapes</div>
          <span className="gr-li is-key"><span className="gr-sw" />post</span>
          <span className="gr-li is-key"><span className="gr-sw di" />series</span>
          <span className="gr-li is-key"><span className="gr-sw sq" />wiki</span>
          {picking !== null && <p className="gr-hint">{picking === "from" ? "Click the first page" : "Now click the second page"}</p>}
        </div>

        <div className="gr-stat">
          <b>{graph.nodes.length}</b> pages · <b>{graph.edges.length}</b> links
        </div>


            <div className="gr-ctl">
              <button type="button" aria-label="Zoom in" onClick={() => canvasRef.current?.zoomBy(1.2)}>+</button>
              <button type="button" aria-label="Zoom out" onClick={() => canvasRef.current?.zoomBy(1 / 1.2)}>−</button>
              <button type="button" className="gr-zoom" aria-label={`${Math.round(zoom * 100)}%, fit all pages`} onClick={() => canvasRef.current?.fit()}>{Math.round(zoom * 100)}%</button>
              <i />
              <button type="button" className="gr-opt" onClick={() => canvasRef.current?.reheat()}>Arrange</button>
              <button type="button" className="gr-opt" onClick={() => canvasRef.current?.shake()}>Shake</button>
              <button type="button" onClick={() => canvasRef.current?.fit()}>Fit view</button>
              <i className="gr-opt" />
              <button type="button" className={`gr-opt${labelsAll ? " on" : ""}`} aria-pressed={labelsAll} onClick={() => setLabelsAll((v) => !v)}>Labels</button>
              <button type="button" className={`gr-opt${clusters ? " on" : ""}`} aria-pressed={clusters} onClick={() => setClusters((v) => !v)}>Clusters</button>
              <i />
              <button type="button" aria-label="Full screen" onClick={fullScreen}>
                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                  <path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />
                </svg>
              </button>
            </div>
            <div className="gmini" aria-hidden="true">
              <canvas ref={minimapRef} />
            </div>
          </div>
          <p className="gr-keys k-hint">
            click a page to inspect · drag to pan or move · scroll to zoom · <KeyHint>/</KeyHint> find · <KeyHint>L</KeyHint> start · <KeyHint>S</KeyHint> looks like · <KeyHint>P</KeyHint> path · <KeyHint>Esc</KeyHint> clear
          </p>
        </div>

        <aside className="ly-rp" aria-label="Selected page">
        {/* On a phone this column is a bottom sheet; its grab bar closes it. */}
        <button type="button" className="gr-grab" aria-label="Close" onClick={() => setSheet(false)} />
        <section className="ly-pn">
          <h5 className="ly-pnh">
            <span>Selected</span>
            {node && <button type="button" onClick={() => select(null)}>clear</button>}
          </h5>
          {!node || !counts ? (
            <p>Click a page in the graph to see its links, the topics around it and what to do next.</p>
          ) : (
            <div className="gr-insp" key={node.slug}>
              <div className="gr-badges">
                <span className="ly-pat" style={{ "--c": colourOfTopic(node.topic || "untagged") } as CSSProperties}>{node.topic || "untagged"}</span>
                <span className="gr-kind">{node.kind}</span>
                <span className={`gr-kind${read.has(node.slug) ? " is-read" : ""}`}>{read.has(node.slug) ? "read" : "not read yet"}</span>
              </div>
              <h3 className="gr-h gr-title">{node.title}</h3>
              {node.summary && <p className="gr-sum">{node.summary}</p>}
              <div className="gr-ird">
                <div><span>Links in</span><b>{counts.into}</b></div>
                <div><span>Links out</span><b>{counts.out}</b></div>
                <div><span>Read</span><b>{node.reading_min}m</b></div>
              </div>
              {node.tags.length > 0 && (
                <div className="gr-tags">
                  {node.tags.slice(0, 6).map((t) => (
                    <button key={t} type="button" onClick={() => setQuery(t)}>#{t}</button>
                  ))}
                </div>
              )}
              {mix.length > 0 && (
                <>
                  <span className="ly-lab">Topics around it · {neighbours.length}</span>
                  <div className="gr-mix">
                    {mix.map((m) => (
                      <i key={m.topic} data-tip={`${m.topic}: ${m.count}`} style={{ flex: m.count, background: colourOfTopic(m.topic) }} />
                    ))}
                  </div>
                </>
              )}
              {neighbours.length > 0 && <span className="ly-lab">Neighbours</span>}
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
              {neighbours.length > NEIGHBOURS_SHOWN && <span className="gr-more">+ {neighbours.length - NEIGHBOURS_SHOWN} more on the graph</span>}
              <div className="gr-acts">
                <Link className="k-btn go xs" href={node.href}>Open</Link>
                <button type="button" className="k-btn xs" onClick={() => dispatch({ type: "mode", mode: "like" })}>Looks like</button>
                <button type="button" className="k-btn xs" onClick={() => dispatch({ type: "route-from", slug: node.slug })}>Path from here</button>
              </div>
            </div>
          )}
        </section>
        {odd.length > 0 && (
          <section className="ly-pn">
            <h5 className="ly-pnh"><span>What looks off</span></h5>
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
                    <button type="button" onClick={() => o.linkedFrom && select(o.linkedFrom)} disabled={!o.linkedFrom}>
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
        <HowFound
          title="What the graph holds"
          text="Every published page and how they connect: wikilinks, series order, book chapters and shared tags. Nothing is stored for the graph: it is drawn from the corpus and what you have read."
          rows={[["Pages", graph.nodes.length], ["Links", graph.edges.length], ["Read", readCount], ["Topics", topics.length]]}
        />
        </aside>
      </div>
    </div>
  );
}
