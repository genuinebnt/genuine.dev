import type { Metadata } from "next";
import { getGraph } from "../../lib/api";
import CorpusGraphView from "../../components/CorpusGraph";
import { PageHeader } from "../../components/ui/PageHeader";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Graph",
  description: "Every published page and how it connects — wikilinks, books, series, and tags.",
};

export default async function GraphPage() {
  const graph = await getGraph();

  return (
    <div className="graph-page">
      <PageHeader eyebrow="Graph" title="How the writing connects" accent="var(--purple)" />
      <p className="graph-lede muted">
        Nodes are published pages, sized by how many things connect to them. Solid lines are
        links actually written into a page; dashed ones are inferred from shared tags.
      </p>
      <CorpusGraphView graph={graph} />
    </div>
  );
}
