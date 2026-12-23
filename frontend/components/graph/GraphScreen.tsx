"use client";

import type { CorpusGraph } from "../../lib/api";
import { PHONE_QUERY, useMediaQuery } from "../../lib/phone";
import type { Topic } from "../../lib/topic";
import { ExplorePages } from "./ExplorePages";
import GraphEmpty, { MIN_GRAPH_PAGES } from "./GraphEmpty";
import GraphWorkspace from "./GraphWorkspace";

/**
 * The graph in the layout the screen has room for. The server does not know the screen, so it sends both and the stylesheet shows
 * one; in the browser only that one is there, as each runs a layout of its own.
 */
export default function GraphScreen({ graph, topics }: { graph: CorpusGraph; topics: Topic[] }) {
  const phone = useMediaQuery(PHONE_QUERY);
  const larger = useMediaQuery(`not all and ${PHONE_QUERY}`);
  if (graph.nodes.length < MIN_GRAPH_PAGES) return <GraphEmpty graph={graph} />;
  return (
    <>
      {!larger && <ExplorePages graph={graph} topics={topics} />}
      {!phone && <GraphWorkspace graph={graph} />}
    </>
  );
}
