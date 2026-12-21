import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDiscoverMap, getDiscovery, getGraph, getReadingPath, getSurprise } from "../../lib/api";
import { DISCOVER_MODES, K_CHOICES, discoverHref, parseDiscoverParams } from "../../lib/discover";
import { closeBy, surpriseCandidates, topicMap } from "../../lib/discoverFallback";
import DiscoverRail from "../../components/discover/DiscoverRail";
import OneRailLayout from "@/components/ui/OneRailLayout";
import { CountQuestion } from "../../components/discover/CountQuestion";
import { DiscoverFacts } from "../../components/discover/DiscoverFacts";
import { MeaningMap } from "../../components/discover/MeaningMap";
import { Passages } from "../../components/discover/Passages";
import { QuestionBox } from "../../components/discover/QuestionBox";
import MakePathCard from "../../components/companion/MakePathCard";
import { HideReadToggle, ReadFilterProvider } from "../../components/discover/ReadFilter";
import { ReadingPathView } from "../../components/discover/ReadingPathView";
import { SurpriseView } from "../../components/discover/SurpriseView";
import EmptyState from "../../components/ui/EmptyState";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Discover",
  description: "Find articles by meaning: ask a question or start from a page, and see the passages that answer it.",
};

const fnc = { "--c": "var(--fnc)" } as React.CSSProperties;

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const state = parseDiscoverParams(await searchParams);
  const [graph, discovery] = await Promise.all([
    getGraph(),
    getDiscovery({ from: state.from, question: state.question, k: state.k }),
  ]);
  if (!discovery && state.from) notFound();

  // Path and surprise start from a page; after a question, from its best match.
  const anchor = discovery?.source?.slug ?? discovery?.results[0]?.slug;
  const [path, map, surprise] = await Promise.all([
    state.mode === "path" && anchor ? getReadingPath(anchor, state.k + 1) : null,
    state.mode === "map" ? getDiscoverMap() : null,
    state.mode === "surprise" && anchor ? getSurprise(anchor, state.turn) : null,
  ]);
  const internals = discovery?.internals;

  // Nothing embedded yet: the same views, built from topics and shared tags.
  const pages = graph?.nodes ?? [];
  const anchorNode = pages.find((page) => page.slug === anchor);
  const topics = map ?? (state.mode === "map" && graph ? topicMap(graph.nodes) : null);
  const surpriseFallback = anchorNode
    ? { source: anchorNode, candidates: surpriseCandidates(anchorNode, pages), close: closeBy(anchorNode, pages), turn: state.turn }
    : null;

  return (
    <ReadFilterProvider>
      <div className="ly-page dsc">
        <div className="ly-head">
          <div className="ly-ttl">
            <div className="ly-crumb" style={fnc}>
              <span><Link href="/writing">Articles</Link></span>
              <i>/</i>
              <span>Discover</span>
            </div>
            <h1 className="ly-h1">
              Find by <em className="rgb">meaning.</em>
            </h1>
          </div>
          {internals && (
            <div className="ly-tiles">
              {internals.signal === "embeddings" ? (
                <>
                  <div className="ly-tl">
                    <em>Passages</em>
                    <strong>{internals.chunks_indexed.toLocaleString("en")}</strong>
                    <small>{internals.documents_indexed} pages</small>
                  </div>
                  <div className="ly-tl hot" style={fnc}>
                    <em>Recall @ {internals.k}</em>
                    <strong>{internals.recall_at_k.toFixed(2)}</strong>
                  </div>
                  <div className="ly-tl">
                    <em>Query</em>
                    <strong>
                      {(internals.approximate_micros / 1000).toFixed(1)}
                      <span> ms</span>
                    </strong>
                  </div>
                </>
              ) : (
                <>
                  <div className="ly-tl">
                    <em>Pages</em>
                    <strong>{internals.documents_scanned}</strong>
                  </div>
                  <div className="ly-tl hot" style={fnc}>
                    <em>Signal</em>
                    <strong>{internals.signal === "tags" ? "tags" : "words"}</strong>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <QuestionBox state={state} />
        <MakePathCard />
        <div className="k-kbar dsc-bar">
          <div className="k-seg" role="group" aria-label="View">
            {DISCOVER_MODES.map(({ mode, label, short, phone }) => (
              <Link
                key={mode}
                href={discoverHref(state, { mode })}
                scroll={false}
                className={`${mode === state.mode ? "on" : ""}${phone ? "" : " dsc-wide-only"}`}
                aria-current={mode === state.mode ? "true" : undefined}
                aria-label={label}
                style={fnc}
              >
                <span className="dsc-wide-only">{label}</span>
                <span className="dsc-phone-only" aria-hidden="true">
                  {short}
                </span>
              </Link>
            ))}
          </div>
          <span className="dsc-spacer" />
          <span className="k-lab">k</span>
          <div className="k-seg mono" role="group" aria-label="How many results">
            {K_CHOICES.map((k) => (
              <Link
                key={k}
                href={discoverHref(state, { k })}
                scroll={false}
                className={k === state.k ? "on" : undefined}
                aria-current={k === state.k ? "true" : undefined}
                style={fnc}
              >
                {k}
              </Link>
            ))}
          </div>
          <span className="dsc-vr" />
          <HideReadToggle className="k-chip sm" label="Exclude read" />
        </div>

        {!discovery ? (
          <EmptyState className="dsc-none" title="Nothing published yet" text="Discover searches the published articles, and there isn't any." />
        ) : (
          <OneRailLayout className="dsc-lay" label="Pages">
            <DiscoverRail pages={graph?.nodes ?? null} current={discovery.source?.slug} state={state} />
            <div className="ly-cp">
              {state.mode === "passages" && (
                <Passages
                  results={discovery.results}
                  fromPage={discovery.source !== null}
                  semantic={discovery.internals.signal === "embeddings"}
                />
              )}
              {state.mode === "path" && (
                <ReadingPathView path={path} anchor={anchorNode} results={discovery.results} pages={pages} count={state.k} />
              )}
              {state.mode === "map" && (
                <MeaningMap
                  map={topics}
                  source={discovery.source?.slug}
                  neighbours={discovery.results.map((result) => result.slug)}
                />
              )}
              {state.mode === "surprise" && (
                <SurpriseView surprise={surprise} fallback={surpriseFallback} anotherHref={discoverHref(state, { turn: state.turn + 1 })} />
              )}
            </div>
            <DiscoverFacts discovery={discovery} state={state} />
            {discovery.question && discovery.results[0] && (
              <CountQuestion question={discovery.question} nearest={discovery.results[0].slug} />
            )}
          </OneRailLayout>
        )}
      </div>
    </ReadFilterProvider>
  );
}
