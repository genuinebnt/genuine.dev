import type { Metadata } from "next";
import { Suspense } from "react";
import GraphUnavailable from "../../components/graph/GraphUnavailable";
import GraphWorkspace from "../../components/graph/GraphWorkspace";
import { getGraph } from "../../lib/api";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Graph",
  description: "Every published page and how it connects: wikilinks, books, series and tags.",
};

export default async function GraphPage() {
  const graph = await getGraph();
  if (!graph) return <GraphUnavailable />;
  return (
    // The workspace reads `?from=&to=` (a shared route), which needs a suspense boundary.
    <Suspense>
      <GraphWorkspace graph={graph} />
    </Suspense>
  );
}
