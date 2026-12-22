"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { STAGE_TOOLS } from "../../lib/editor/stages";
import { TOOLS } from "../../lib/editor/tools";
import { withFolded, without, type AiResult } from "./aiResults";
import { ChoreographyCard } from "./ChoreographyCard";
import { ClaimsCard } from "./ClaimsCard";
import { CodeToolCard } from "./CodeToolCard";
import { ContradictionsCard } from "./ContradictionsCard";
import { CutCard } from "./CutCard";
import { DefineCard } from "./DefineCard";
import { DiagramCard } from "./DiagramCard";
import { ImagesCard } from "./ImagesCard";
import { LinksCard } from "./LinksCard";
import { MetadataCard } from "./MetadataCard";
import { ReaderQuestionsCard } from "./ReaderQuestionsCard";
import { RepurposeCard } from "./RepurposeCard";
import { ResultContext, type ResultStatus } from "./ResultHead";
import { PhotoCard } from "./PhotoCard";
import { READERS, ReviewCard } from "./ReviewCard";
import { SeriesCard } from "./SeriesCard";
import { SvgCleanCard } from "./SvgCleanCard";
import { TightenCard } from "./TightenCard";
import { TitleLabCard } from "./TitleLabCard";
import { TldrCard } from "./TldrCard";
import type { EditorSession } from "./useEditorSession";

/** The results of the AI tab's own tools, whose rows name them; every other result is a registry tool's, found by its handler. */
const ROW_OF: Partial<Record<AiResult["kind"], string>> = { images: "pictures", "photo-drawing": "photo-drawing", questions: "reader-questions", series: "series-continuity", tighten: "tighten-section" };
const ROWS = Object.values(STAGE_TOOLS).flat();

function nameOf(result: AiResult): string {
  if (result.kind === "reader") return `Read as ${READERS[result.reader].label}`;
  if (result.kind === "define") return `Define “${result.term}”`;
  const handler = result.kind === "code-tool" ? result.tool : result.kind;
  const row = ROW_OF[result.kind] ?? result.kind;
  return (ROWS.find((tool) => tool.id === row) ?? TOOLS.find((tool) => tool.handler === handler))?.label ?? "Result";
}

function cardFor(result: AiResult, session: EditorSession, close: () => void): ReactNode {
  switch (result.kind) {
    case "review":
      return <ReviewCard session={session} />;
    case "reader":
      return <ReviewCard session={session} reader={result.reader} />;
    case "tighten":
      return <TightenCard session={session} section={result.section} heading={result.heading} onClose={close} />;
    case "links":
      return <LinksCard session={session} />;
    case "claims":
      return <ClaimsCard session={session} />;
    case "contradictions":
      return <ContradictionsCard session={session} />;
    case "metadata":
      return <MetadataCard session={session} />;
    case "cut":
      return <CutCard session={session} />;
    case "images":
      return <ImagesCard session={session} onClose={close} />;
    case "questions":
      return <ReaderQuestionsCard session={session} />;
    case "series":
      return session.continuity && <SeriesCard session={session} context={session.continuity} />;
    case "title-lab":
      return <TitleLabCard session={session} />;
    case "tldr":
      return <TldrCard session={session} onClose={close} />;
    case "repurpose":
      return <RepurposeCard session={session} />;
    case "code-tool":
      return <CodeToolCard session={session} tool={result.tool} code={result.code} onClose={close} />;
    case "diagram-spec":
      return <DiagramCard session={session} source={result.source} after={result.after} onClose={close} />;
    case "photo-drawing":
      return <PhotoCard session={session} place={result.place} onClose={close} />;
    case "animate-diagram":
      return <ChoreographyCard session={session} svg={result.svg} block={result.block} source={result.source} onClose={close} />;
    case "clean-svg":
      return <SvgCleanCard session={session} block={result.block} markdown={result.markdown} onClose={close} />;
    case "define":
      return <DefineCard session={session} term={result.term} after={result.after} definition={result.definition} onClose={close} />;
  }
}

/** One answer: its card, or while folded one line that says where it stands. The card stays mounted either way, so its work goes on. */
function Result({ result, session, onStatus }: { result: AiResult; session: EditorSession; onStatus: (run: number, status: ResultStatus) => void }) {
  const { setAiResults } = session;
  const { run, folded } = result;
  const [line, setLine] = useState("");
  const place = useMemo(
    () => ({
      fold: () => setAiResults((all) => withFolded(all, run, true)),
      close: () => setAiResults((all) => without(all, new Set([run]))),
      report: (status: ResultStatus) => {
        setLine(status.line);
        onStatus(run, status);
      },
    }),
    [run, setAiResults, onStatus],
  );
  return (
    <>
      {folded && (
        <button type="button" className="ed-res-fold" onClick={() => setAiResults((all) => withFolded(all, run, false))}>
          <b>{nameOf(result)}</b>
          <span>{line}</span>
          <em>open</em>
        </button>
      )}
      <div hidden={folded}>
        <ResultContext value={place}>{cardFor(result, session, place.close)}</ResultContext>
      </div>
    </>
  );
}

/** The answers waiting in the AI tab, newest first, each kept until it is closed. */
export function AiResults({ session }: { session: EditorSession }) {
  const { aiResults, setAiResults } = session;
  const [finished, setFinished] = useState<ReadonlySet<number>>(new Set());
  const onStatus = useCallback((run: number, status: ResultStatus) => {
    setFinished((runs) => {
      if (runs.has(run) === status.finished) return runs;
      const next = new Set(runs);
      if (status.finished) next.add(run);
      else next.delete(run);
      return next;
    });
  }, []);
  if (aiResults.length === 0) return null;
  return (
    <div className="ed-results" role="group" aria-label="Results">
      <div className="ed-res-h">
        <span className="ed-tools-group">Results · {aiResults.length}</span>
        {aiResults.some((result) => finished.has(result.run)) && (
          <button type="button" className="cap" onClick={() => setAiResults((all) => without(all, finished))}>
            Clear finished
          </button>
        )}
      </div>
      {aiResults.map((result) => (
        <Result key={result.run} result={result} session={session} onStatus={onStatus} />
      ))}
    </div>
  );
}
