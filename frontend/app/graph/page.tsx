import type { Metadata } from "next";
import { Suspense } from "react";
import GraphUnavailable from "../../components/graph/GraphUnavailable";
import GraphScreen from "../../components/graph/GraphScreen";
import { getGraph } from "../../lib/api";
import { fetchTopics } from "../../lib/topic";
import { timed } from "../../lib/speed/timed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Graph",
  description: "Every published page and how it connects: wikilinks, books, series and tags.",
};

export default timed(async function GraphPage() {
  const [graph, topics] = await Promise.all([getGraph(), fetchTopics()]);
  if (!graph) return <GraphUnavailable />;
  return (
    // Both screens read the address (`?at=`, `?from=&to=`), which needs a suspense boundary.
    <Suspense>
      <GraphScreen graph={graph} topics={topics} />
    </Suspense>
  );
});
