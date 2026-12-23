"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type CSSProperties } from "react";
import type { CorpusGraph, GraphNode } from "../../lib/api";
import { startCandidates } from "../../lib/graphView";
import { ALSO_HERE_HREF, alsoInExplore, PUBLIC_AREAS, START_HERE_HREF } from "../../lib/navigation";
import { readPhonePages } from "../../lib/phonePages";
import { useReadSlugs } from "../../lib/readHistory";
import { topicColor, type Topic } from "../../lib/topic";
import { PageHead } from "../phone/PageHead";
import { PhonePages } from "../phone/PhonePages";
import TopicPill from "../ui/TopicPill";
import { GraphMap, type MapPick } from "./GraphMap";

const STARTS_SHOWN = 8;
const KIND: Record<string, string> = { post: "article", wiki: "wiki", til: "TIL" };
export const kindOf = (node: GraphNode) => KIND[node.kind] ?? node.kind;

/** Explore on a phone (Refresh board 55): where to start, the graph filling the screen, and the rest of the area as links. */
export function ExplorePages({ graph, topics }: { graph: CorpusGraph; topics: Topic[] }) {
  const params = useSearchParams();
  const asked = params.get("at");
  const node = params.get("node");
  const pages = [START_HERE_HREF, "/graph", ALSO_HERE_HREF];
  const at = asked === "start" ? 0 : asked === "more" ? 2 : 1;
  const known = (slug: string | null) => (slug !== null && graph.nodes.some((entry) => entry.slug === slug) ? slug : null);
  // The graph opens with its best-connected page on the card and nothing dimmed, until one is asked for.
  const [pick, setPick] = useState<MapPick>(() => {
    const wanted = known(node);
    return { slug: wanted ?? startCandidates(graph.nodes, 1)[0].slug, near: wanted !== null };
  });
  const labels = new Map(topics.map(({ key, label }) => [key, label]));
  const labelOf = (entry: GraphNode) => labels.get(entry.topic) ?? (entry.topic || "Untagged");
  const show = (slug: string) => {
    setPick({ slug, near: true });
    readPhonePages()?.go(1);
  };
  return (
    <PhonePages
      color={PUBLIC_AREAS.explore.color}
      at={at}
      pages={[
        { label: "Start here", href: pages[0], body: <StartHere nodes={graph.nodes} labelOf={labelOf} onShow={show} /> },
        { label: "Graph", href: pages[1], fills: true, body: <GraphMap graph={graph} pick={pick} onPick={setPick} labelOf={labelOf} /> },
        { label: "Also here", href: pages[2], body: <AlsoHere /> },
      ]}
    />
  );
}

function StartHere({ nodes, labelOf, onShow }: { nodes: GraphNode[]; labelOf: (node: GraphNode) => string; onShow: (slug: string) => void }) {
  const read = useReadSlugs();
  const unread = nodes.filter(({ slug }) => !read.has(slug));
  return (
    <>
      <PageHead note={<p>Ranked by links and citations. What you have read makes way for the next.</p>}>
        Start <em className="rgb">here.</em>
      </PageHead>
      {unread.length === 0 && <p className="pa-none">You have read every page there is. The graph still shows how they connect.</p>}
      {startCandidates(unread, STARTS_SHOWN).map((node) => (
        <article key={node.slug} className="pa-box xp-start">
          <p>
            <TopicPill label={labelOf(node)} color={topicColor(node.topic || undefined)} />
            <span>
              {kindOf(node)}, {node.reading_min} min
            </span>
          </p>
          <h2>{node.title}</h2>
          {node.summary && <p>{node.summary}</p>}
          <div>
            <Link className="k-btn" href={node.href} aria-label={`Read ${node.title}`}>
              Read it
            </Link>
            <button type="button" className="k-btn" onClick={() => onShow(node.slug)}>
              Show on graph
            </button>
          </div>
        </article>
      ))}
    </>
  );
}

function AlsoHere() {
  return (
    <div className="xp-more">
      <PageHead>
        Also <em className="rgb">here.</em>
      </PageHead>
      {alsoInExplore().map(({ label, href, note }) => (
        <Link key={href} className="pa-box" href={href} style={{ "--c": "var(--s)" } as CSSProperties}>
          <span>
            <b>{label}</b>
            {note}
          </span>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m6 3.500 4.500 4.500L6 12.500" />
          </svg>
        </Link>
      ))}
    </div>
  );
}
