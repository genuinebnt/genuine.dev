"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { CorpusGraph, GraphEdgeKind, GraphNode } from "../../lib/api";
import { adjacencyOf, EDGE_LABELS, neighbourhood, nodeShape, seriesMembersOf } from "../../lib/graphView";
import { graphNodeSuggestions } from "../../lib/search/suggestSources";
import { useReadSlugs } from "../../lib/readHistory";
import { topicColor } from "../../lib/topic";
import { FindField } from "../phone/FindField";
import TopicPill from "../ui/TopicPill";
import { kindOf } from "./ExplorePages";
import { GraphCanvas, type GraphCanvasHandle, type GraphPaint } from "./GraphCanvas";

/** The page on the card. `near`: the reader asked for it, so its neighbours are lit and framed and the rest recedes. */
export type MapPick = { slug: string; near: boolean };

const EVERY_KIND = new Set(Object.keys(EDGE_LABELS) as GraphEdgeKind[]);
/** The find field with the space around it. */
const FIND_PX = 72;
const CARD_GAP_PX = 10;
/** A drag of the card's handle this long opens or closes it. */
const PULL_PX = 20;

const colourOf = (node: GraphNode) => topicColor(node.topic || undefined);

/** The graph as a phone's whole page: a finger moves it, two zoom it, a tap brings a page and its neighbours to the middle. */
export function GraphMap({ graph, pick, onPick, labelOf }: { graph: CorpusGraph; pick: MapPick; onPick: (pick: MapPick) => void; labelOf: (node: GraphNode) => string }) {
  const canvas = useRef<GraphCanvasHandle>(null);
  const card = useRef<HTMLElement>(null);
  const read = useReadSlugs();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  /** How tall the card is without its list of neighbours, which is what the graph and the zoom buttons keep clear of. */
  const [cardHeight, setCardHeight] = useState(230);

  const bySlug = useMemo(() => new Map(graph.nodes.map((node) => [node.slug, node])), [graph.nodes]);
  const adjacency = useMemo(() => adjacencyOf(graph), [graph]);
  const inSeries = useMemo(() => seriesMembersOf(graph.edges), [graph.edges]);
  const suggestions = useMemo(() => graphNodeSuggestions(graph.nodes), [graph.nodes]);
  const lit = useMemo(() => (pick.near ? neighbourhood(adjacency, pick.slug, 1) : null), [adjacency, pick]);

  const paint = useMemo<GraphPaint>(
    () => ({
      colourOf,
      shapeOf: (node) => nodeShape(node, inSeries),
      visibleKinds: EVERY_KIND,
      hidden: () => false,
      selected: pick.slug,
      lit,
      path: null,
      semantic: [],
      halos: new Set(),
      rings: new Map(),
      labelsAll: false,
      clusters: false,
    }),
    [inSeries, pick.slug, lit],
  );

  useEffect(() => canvas.current?.fit(lit ?? undefined), [lit]);

  const node = bySlug.get(pick.slug);
  useEffect(() => {
    const box = card.current;
    if (!box) return;
    // The list may be on its way in or out, so its height at this moment is taken off.
    const observer = new ResizeObserver(() => setCardHeight(box.offsetHeight - (box.querySelector<HTMLElement>(".xp-fold")?.offsetHeight ?? 0)));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const show = (slug: string) => {
    setOpen(false);
    onPick({ slug, near: true });
  };
  const find = (text: string) => {
    const wanted = text.trim().toLowerCase();
    const found = wanted && (graph.nodes.find(({ title }) => title.toLowerCase() === wanted) ?? graph.nodes.find(({ title }) => title.toLowerCase().includes(wanted)));
    if (!found) return;
    show(found.slug);
    setQuery("");
    (document.activeElement as HTMLElement | null)?.blur();
  };

  return (
    <div className="xp-map" style={{ "--card": `${cardHeight}px` } as CSSProperties}>
      <h1 className="k-spoken">Graph</h1>
      <div className="xp-canvas" data-own-drag>
        <GraphCanvas ref={canvas} graph={graph} paint={paint} covered={{ top: FIND_PX, bottom: cardHeight + CARD_GAP_PX }} onSelect={(slug) => (slug ? show(slug) : onPick({ ...pick, near: false }))} />
      </div>
      <div className="xp-find">
        <FindField value={query} onChange={setQuery} onSubmit={find} items={suggestions} recentScope="graph" placeholder="Find a page on the graph" aria-label="Find a page on the graph" />
      </div>
      <div className="xp-zoom" role="group" aria-label="Zoom">
        <button type="button" aria-label="Zoom in" onClick={() => canvas.current?.zoomBy(1.4)}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <path d="M8 4v8M4 8h8" />
          </svg>
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => canvas.current?.zoomBy(1 / 1.4)}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <path d="M4 8h8" />
          </svg>
        </button>
        <button type="button" aria-label="Show the whole graph" onClick={() => (pick.near ? onPick({ ...pick, near: false }) : canvas.current?.fit())}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3.500 6V3.500H6M12.500 6V3.500H10M3.500 10v2.500H6M12.500 10v2.500H10" />
          </svg>
        </button>
      </div>
      {node && <PageCard ref={card} node={node} read={read.has(node.slug)} label={labelOf(node)} links={[...(adjacency.get(node.slug) ?? [])]} bySlug={bySlug} open={open} onOpen={setOpen} onShow={show} />}
    </div>
  );
}

/** The page in the middle of the graph: what it is and the way to it, with its neighbours folded away above the buttons. */
function PageCard({
  ref,
  node,
  read,
  label,
  links,
  bySlug,
  open,
  onOpen,
  onShow,
}: {
  ref: React.Ref<HTMLElement>;
  node: GraphNode;
  read: boolean;
  label: string;
  links: [string, GraphEdgeKind][];
  bySlug: Map<string, GraphNode>;
  open: boolean;
  onOpen: (open: boolean) => void;
  onShow: (slug: string) => void;
}) {
  const pull = useRef<{ from: number; done: boolean } | null>(null);
  const topics = new Set(links.map(([slug]) => bySlug.get(slug)?.topic)).size;
  return (
    <section ref={ref} className="xp-card" aria-label={node.title}>
      <button
        type="button"
        className="xp-pull"
        aria-label="More about this page"
        aria-expanded={open}
        onPointerDown={(event) => {
          pull.current = { from: event.clientY, done: false };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!pull.current || pull.current.done || Math.abs(event.clientY - pull.current.from) < PULL_PX) return;
          pull.current.done = true;
          onOpen(event.clientY < pull.current.from);
        }}
        onClick={() => {
          // A pull has done its work before the finger lifts.
          if (!pull.current?.done) onOpen(!open);
          pull.current = null;
        }}
      />
      <p className="xp-is">
        <TopicPill label={label} color={colourOf(node)} />
        <span>
          {kindOf(node)}, {read ? "read" : "not read yet"}
        </span>
      </p>
      <h2>{node.title}</h2>
      {node.summary && <p>{node.summary}</p>}
      <div className="xp-fold" data-open={open || undefined} inert={!open}>
        <div>
          <dl>
            <div>
              <dt>Links</dt>
              <dd>{links.length}</dd>
            </div>
            <div>
              <dt>Topics</dt>
              <dd>{Math.max(1, topics)}</dd>
            </div>
            <div>
              <dt>Read</dt>
              <dd>{node.reading_min} min</dd>
            </div>
          </dl>
          {links.length === 0 && <p>Nothing links here yet.</p>}
          <ul>
            {links.map(([slug, kind]) => {
              const other = bySlug.get(slug);
              return (
                other && (
                  <li key={slug}>
                    <button type="button" style={{ "--c": colourOf(other) } as CSSProperties} onClick={() => onShow(slug)}>
                      <b>{other.title}</b>
                      <small>{HOW[kind]}</small>
                    </button>
                  </li>
                )
              );
            })}
          </ul>
        </div>
      </div>
      <div className="xp-acts">
        <Link className="k-btn go" href={node.href}>
          Open
        </Link>
        <button type="button" className="k-btn" aria-expanded={open} onClick={() => onOpen(!open)}>
          {open ? "Less" : "Neighbours"}
        </button>
      </div>
    </section>
  );
}

/** What joins two pages, in a reader's words. */
const HOW: Record<GraphEdgeKind, string> = { link: "linked", tag: "shared tags", series: "same series", wiki: "same book" };
