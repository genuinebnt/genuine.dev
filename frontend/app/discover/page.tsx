import type { Metadata } from "next";
import Link from "next/link";
import { getDiscovery, getGraph, getReadingPath } from "../../lib/api";
import { DiscoverInternalsPanel } from "../../components/DiscoverInternals";
import DiscoverSourcePicker from "../../components/DiscoverSourcePicker";
import { ReadingPathList, ReadingPathMethod } from "../../components/ReadingPathList";
import { PageHeader } from "../../components/ui/PageHeader";
import { topicColor } from "../../lib/topic";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Discover",
  description: "Related pages by meaning rather than by tag — and the numbers behind the search.",
};

/** Offered `k` values. Each one re-runs the real query, so recall actually moves. */
const K_CHOICES = [3, 5, 8, 12];

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; k?: string; mode?: string }>;
}) {
  const params = await searchParams;
  const k = K_CHOICES.includes(Number(params.k)) ? Number(params.k) : 5;
  // Two questions over the same corpus: "what else is about this" (neighbours)
  // and "what should I read before this" (path). Same picker, same shell.
  const mode = params.mode === "path" ? "path" : "neighbours";
  // No `from`: the backend picks, because it's the side that knows which
  // documents are embedded — landing on one that isn't would show the
  // fallback signal to a visitor who never asked for it.
  // The graph endpoint already returns every published page with its title,
  // kind, and topic — exactly the picker's list, without a second shape to
  // maintain.
  const [graph, discovery] = await Promise.all([getGraph(), getDiscovery(params.from, k)]);
  const from = discovery?.source.slug;
  const path = mode === "path" && from ? await getReadingPath(from, k + 1) : null;

  return (
    <div className="disc-page">
      <PageHeader eyebrow="Discover" title="Pages about the same thing" />

      {!discovery ? (
        <p className="muted">Nothing published yet — Discover needs a corpus to search.</p>
      ) : (
        <div className="disc-split">
          <DiscoverSourcePicker
            pages={graph?.nodes ?? []}
            current={discovery.source.slug}
            k={k}
            mode={mode}
          />

          <div className="disc-results">
            <div className="disc-source">
              <span className="eyebrow">Starting from</span>
              <h2 className="disc-source-title">
                <Link href={discovery.source.href}>{discovery.source.title}</Link>
              </h2>
              {discovery.source.summary && (
                <p className="disc-source-summary">{discovery.source.summary}</p>
              )}
            </div>

            <div className="disc-controls disc-modes" role="group" aria-label="What to show">
              <Link
                href={`/discover?from=${from}&k=${k}`}
                className={`disc-mode${mode === "neighbours" ? " is-active" : ""}`}
                scroll={false}
              >
                Neighbours
              </Link>
              <Link
                href={`/discover?from=${from}&k=${k}&mode=path`}
                className={`disc-mode${mode === "path" ? " is-active" : ""}`}
                scroll={false}
              >
                Reading path
              </Link>
            </div>

            {/* Only in neighbours mode: `k` is the recall dial for the vector
                search. A reading path's length is bounded by how many pages
                actually link to the target — usually one or two — so the control
                would sit there implying a lever that does not move. */}
            {mode === "neighbours" && (
            <div className="disc-controls">
              <span className="disc-controls-label">Show</span>
              {K_CHOICES.map((choice) => (
                <Link
                  key={choice}
                  href={`/discover?from=${from}&k=${choice}`}
                  className={`disc-k${choice === k ? " is-active" : ""}`}
                  scroll={false}
                >
                  {choice}
                </Link>
              ))}
              <span className="disc-controls-note">
                asking for more re-runs the search — watch recall move
              </span>
            </div>
            )}

            {mode === "path" ? (
              <ReadingPathList path={path} />
            ) : discovery.results.length === 0 ? (
              <p className="muted">No neighbours found for this page yet.</p>
            ) : (
              <ol className="disc-list">
                {discovery.results.map((result) => {
                  const accent = topicColor(result.topic || undefined);
                  return (
                    <li key={result.slug} className="disc-card">
                      <Link href={result.href} className="disc-card-link">
                        <div className="disc-card-top">
                          <span className="disc-card-title">{result.title}</span>
                          <span className="disc-mono">
                            {result.distance === null
                              ? `${result.shared_tags.length} shared`
                              : result.distance.toFixed(3)}
                          </span>
                        </div>
                        <span className="disc-card-bar">
                          <span
                            className="disc-card-fill"
                            style={{ width: `${result.score}%`, background: accent }}
                          />
                        </span>
                        {result.summary && <p className="disc-card-why">{result.summary}</p>}
                        <span className="disc-card-tags">
                          {result.topic && (
                            <span
                              className="disc-card-tag"
                              style={{
                                color: accent,
                                background: `color-mix(in srgb, ${accent} 16%, transparent)`,
                              }}
                            >
                              {result.topic}
                            </span>
                          )}
                          {result.shared_tags.map((tag) => (
                            <span key={tag} className="disc-card-shared">
                              #{tag}
                            </span>
                          ))}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            )}

          </div>

          {mode === "path" ? (
            <ReadingPathMethod path={path} />
          ) : (
            <DiscoverInternalsPanel internals={discovery.internals} />
          )}
        </div>
      )}
    </div>
  );
}
