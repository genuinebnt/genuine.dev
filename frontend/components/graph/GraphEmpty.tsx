import Link from "next/link";
import type { CSSProperties } from "react";
import type { CorpusGraph } from "../../lib/api";
import { topicColor } from "../../lib/topic";
import EmptyState from "../ui/EmptyState";

/** Fewer pages than this and there is nothing to lay out (the Empty board's "Graph" cell). */
export const MIN_GRAPH_PAGES = 3;

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** What the graph shows until it has enough pages: a two-dot preview and how to grow it. */
export default function GraphEmpty({ graph }: { graph: CorpusGraph }) {
  const preview = graph.nodes.slice(0, 2);
  return (
    <div className="gfull">
      <div className="gcanvas gempty">
        <div className="gempty-card">
          <div className="gdots" aria-hidden="true">
            {preview.length === 2 && graph.edges.length > 0 && (
              <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                <line x1="38" y1="50" x2="62" y2="50" />
              </svg>
            )}
            {preview.map((node, i) => (
              <i key={node.slug} style={{ left: `${38 + i * 24}%`, top: "50%", "--c": topicColor(node.topic || undefined) } as CSSProperties} />
            ))}
          </div>
          <EmptyState
            title="The graph grows as pages link to each other"
            text={
              <>
                Use <code>[[wikilinks]]</code> or tags; {plural(graph.nodes.length, "page")} and {plural(graph.edges.length, "link")} so far.
              </>
            }
            action={
              <Link className="k-btn sm" href="/admin">
                Add a link in your draft
              </Link>
            }
          />
        </div>
      </div>
    </div>
  );
}
