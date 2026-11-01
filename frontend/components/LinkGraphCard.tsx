"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getGraph, type CorpusGraph, type GraphEdgeKind, type GraphNode } from "../lib/api";

/** Neighbours drawn around the focused node — more than this and the ring reads as noise. */
const MAX_NEIGHBOURS = 5;

/** Radius of the neighbour ring inside the 260×120 viewBox. */
const RING = { cx: 130, cy: 60, rx: 92, ry: 44 };

type Neighbour = { node: GraphNode; kind: GraphEdgeKind; sharedTags: string[] };

/**
 * Why an edge exists, in the reader's words. The corpus graph keeps the four
 * kinds ranked (authored link > wiki chapter > series order > shared tags) and
 * only stores the strongest per pair, so each neighbour has exactly one reason.
 */
function reason({ kind, sharedTags }: Neighbour): string {
  switch (kind) {
    case "link":
      return "links to this";
    case "wiki":
      return "same book";
    case "series":
      return "same series thread";
    case "tag":
      return sharedTags.length > 0 ? `shared tags · ${sharedTags.join(", ")}` : "shared tags";
  }
}

/**
 * The focused document's neighbourhood, beside a set of search results.
 *
 * A result list answers "what matched"; this answers "what is this near", which
 * is the question a garden's reader asks next. It reads the same `/api/graph`
 * the full `/graph` page draws — no second endpoint, and no similarity measure
 * invented here that could disagree with the one the graph page shows.
 */
export function LinkGraphCard({ slug }: { slug: string | null }) {
  const [graph, setGraph] = useState<CorpusGraph | null>(null);

  useEffect(() => {
    let cancelled = false;
    // A failed fetch leaves the card empty: it is supplementary to the post.
    void getGraph().then((g) => {
      if (!cancelled) setGraph(g);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const { focus, neighbours } = useMemo(() => {
    if (!graph || !slug) return { focus: null, neighbours: [] as Neighbour[] };
    const bySlug = new Map(graph.nodes.map((n) => [n.slug, n]));
    const focusNode = bySlug.get(slug) ?? null;
    if (!focusNode) return { focus: null, neighbours: [] as Neighbour[] };

    const found: Neighbour[] = [];
    for (const edge of graph.edges) {
      const otherSlug =
        edge.from === slug ? edge.to : edge.to === slug ? edge.from : null;
      if (!otherSlug) continue;
      const node = bySlug.get(otherSlug);
      if (!node) continue;
      found.push({
        node,
        kind: edge.kind,
        sharedTags: node.tags.filter((t) => focusNode.tags.includes(t)),
      });
    }
    // Most-connected first: a hub neighbour tells you more about where you are
    // than a leaf does.
    found.sort((a, b) => b.node.degree - a.node.degree);
    return { focus: focusNode, neighbours: found.slice(0, MAX_NEIGHBOURS) };
  }, [graph, slug]);

  if (!slug) return null;

  return (
    <aside className="graph-card">
      <div className="gc-label">Link graph</div>
      {focus && <div className="gc-focus">{focus.title}</div>}

      {neighbours.length > 0 ? (
        <>
          <svg className="gc-svg" viewBox="0 0 260 120" role="img" aria-label={`${neighbours.length} connected documents`}>
            {neighbours.map((n, i) => {
              const angle = (i / neighbours.length) * Math.PI * 2 - Math.PI / 2;
              const x = RING.cx + Math.cos(angle) * RING.rx;
              const y = RING.cy + Math.sin(angle) * RING.ry;
              return (
                <g key={n.node.slug}>
                  <line x1={RING.cx} y1={RING.cy} x2={x} y2={y} stroke="var(--line)" strokeWidth="1" />
                  <circle cx={x} cy={y} r="4" fill="var(--dim)" />
                </g>
              );
            })}
            <circle cx={RING.cx} cy={RING.cy} r="7" fill="var(--section-acc, var(--acc))" />
          </svg>

          {neighbours.map((n) => (
            <Link key={n.node.slug} href={n.node.href} className="gc-item">
              <div className="gc-title">{n.node.title}</div>
              <div className="gc-why">{reason(n)}</div>
            </Link>
          ))}

          <Link className="gc-link" href="/graph">
            view full graph →
          </Link>
        </>
      ) : (
        <p className="gc-empty">
          {graph === null
            ? "loading…"
            : focus
              ? "No links, shared tags or series ties yet — this one stands alone."
              : "Not in the graph yet."}
        </p>
      )}
    </aside>
  );
}
