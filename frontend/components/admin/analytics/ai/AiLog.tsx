"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  WHOLE_LOG,
  fetchLog,
  groupColor,
  lineNote,
  lineTitle,
  resultOf,
  type LogLine,
  type UsageRow,
  type UsageView,
  type Went,
} from "../../../../lib/admin/aiUsage";
import { countText, stepText, waitText } from "../../../../lib/admin/figures";
import { formatDay } from "../../../../lib/dates";
import { Typeahead } from "../../../ui/Typeahead";
import LogPanel, { LogChips } from "../LogPanel";
import Segments from "../Segments";
import { useLogLines } from "../figuresHooks";
import AiLogDetail from "./AiLogDetail";

export const WENT: Record<Went, string> = { all: "All", badly: "Didn’t work", slowly: "Slow" };
/** Long enough not to ask at every key, short enough to feel live. */
const TYPING_MS = 250;

/** The lines the filters leave; the words and the model are the log's own, the range and who the page's. */
function useLog(view: UsageView, reloads: number) {
  const { range, who, went, model, day, hour, words } = view;
  // A new list at every render, with the same features in it.
  const features = view.features.join(",");
  const ask = useCallback(
    (after: LogLine | undefined, signal?: AbortSignal) => fetchLog({ range, who, went, model, day, hour, words, features: features.split(",").filter(Boolean) }, after?.at, signal),
    [range, who, went, model, day, hour, words, features],
  );
  return useLogLines(ask, reloads);
}

/** The log: a line for each thing that happened, narrowed from the page's address, and what one line was made of beside it. */
export default function AiLog({ view, show, reloads, features }: { view: UsageView; show: (change: Partial<UsageView>) => void; reloads: number; /** Those the range has requests of, for their names. */ features: UsageRow[] }) {
  const log = useLog(view, reloads);
  return (
    <LogPanel
      title="Requests"
      log={log}
      filters={<LogFilters view={view} show={show} features={features} lines={log.log?.lines ?? []} />}
      onShowEverything={() => show({ ...WHOLE_LOG, who: null })}
      line={(line) => <LineParts line={line} />}
      pickHint="Pick a line to see where its tokens went."
      detail={(line) => <AiLogDetail line={line} />}
    />
  );
}

function LogFilters({ view, show, features, lines }: { view: UsageView; show: (change: Partial<UsageView>) => void; features: UsageRow[]; lines: LogLine[] }) {
  const suggestions = useMemo(() => [...new Set([...features.map((row) => row.name), ...lines.flatMap((line) => line.title ?? [])])].map((value) => ({ value })), [features, lines]);
  const [words, setWords] = useState(view.words);
  // The address can change under the field: Show everything, or Back.
  const [seen, setSeen] = useState(view.words);
  if (view.words !== seen) {
    setSeen(view.words);
    setWords(view.words);
  }
  useEffect(() => {
    if (words.trim() === view.words) return;
    const timer = window.setTimeout(() => show({ words: words.trim() }), TYPING_MS);
    return () => window.clearTimeout(timer);
  }, [words, view.words, show]);

  const featureNames = view.features.map((key) => features.find((row) => row.key === key)?.name ?? key);
  const chips: { label: string; take: Partial<UsageView> }[] = [];
  if (featureNames.length > 0) chips.push({ label: featureNames.length > 2 ? `${featureNames.slice(0, 2).join(", ")} and ${featureNames.length - 2} more` : featureNames.join(", "), take: { features: [] } });
  if (view.model !== null) chips.push({ label: view.model || "Model not known", take: { model: null } });
  if (view.day) chips.push({ label: formatDay(view.day), take: { day: null } });
  if (view.hour) chips.push({ label: `${formatDay(view.hour, { local: true })}, from ${stepText(view.hour, "hour")}`, take: { hour: null } });

  return (
    <>
      <Typeahead className="k-inp" placeholder="Find a post or a feature" aria-label="Find in the log" items={suggestions} listsMatches value={words} onChange={setWords} />
      <div className="aiu-ctl">
        <Segments label="How it went" names={WENT} value={view.went} onChange={(went) => show({ went })} />
        <LogChips chips={chips} onTake={show} />
      </div>
    </>
  );
}

function LineParts({ line }: { line: LogLine }) {
  const result = resultOf(line);
  return (
    <>
      <span className="aiu-what">
        <b>{lineTitle(line)}</b>
        <small>
          <i className="aiu-dot" style={{ "--c": groupColor(line.group) } as CSSProperties} />
          {line.name} · {lineNote(line)}
        </small>
      </span>
      <span className="aiu-tk">{countText(line.sent + line.back)} tokens</span>
      <span className="aiu-wt">{waitText(line.took_ms)}</span>
      <span className="aiu-res" data-tone={result.tone}>
        {result.word}
      </span>
    </>
  );
}
