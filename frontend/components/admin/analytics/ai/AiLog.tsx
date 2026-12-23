"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  WHOLE_LOG,
  countText,
  dayHeading,
  fetchLog,
  groupColor,
  lineNote,
  lineTitle,
  resultOf,
  stepText,
  waitText,
  type LogLine,
  type UsageLog,
  type UsageRow,
  type UsageView,
  type Went,
} from "../../../../lib/admin/aiUsage";
import { formatDay, formatTime } from "../../../../lib/dates";
import { failureWords } from "../../../../lib/failureWords";
import { usePhone } from "../../../../lib/phone";
import EmptyState from "../../../ui/EmptyState";
import Sheet from "../../../ui/Sheet";
import { Typeahead } from "../../../ui/Typeahead";
import AiLogDetail from "./AiLogDetail";

const fnc = { "--c": "var(--fnc)" } as CSSProperties;
const WENT: Record<Went, string> = { all: "All", badly: "Didn’t work", slowly: "Slow" };
/** Long enough not to ask at every key, short enough to feel live. */
const TYPING_MS = 250;

const NOTHING: UsageLog = { lines: [], more: false };

/** The lines the filters leave, and older ones as they are asked for. The old lines stay on screen while new ones load. */
function useLog(view: UsageView, reloads: number) {
  const [log, setLog] = useState<UsageLog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const asked = useRef(0);
  const { range, who, went, model, day, hour, words } = view;
  const features = view.features.join(",");
  const filter = { range, who, went, model, day, hour, words, features: features.split(",").filter(Boolean) };

  useEffect(() => {
    const controller = new AbortController();
    const turn = ++asked.current;
    fetchLog(filter, undefined, controller.signal).then(
      (next) => {
        if (turn !== asked.current) return;
        setLog(next);
        setError(null);
      },
      (problem: unknown) => {
        if (controller.signal.aborted) return;
        setLog((shown) => shown ?? NOTHING);
        setError(failureWords(problem, "The log could not be loaded."));
      },
    );
    return () => controller.abort();
    // `filter` is made of exactly these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, who, went, model, day, hour, words, features, reloads]);

  async function older() {
    const last = log?.lines.at(-1);
    if (!log || !last) return;
    const turn = asked.current;
    setLoadingOlder(true);
    try {
      const next = await fetchLog(filter, last.at);
      if (turn === asked.current) setLog({ lines: [...log.lines, ...next.lines], more: next.more });
    } catch (problem) {
      setError(failureWords(problem, "The older lines could not be loaded."));
    } finally {
      setLoadingOlder(false);
    }
  }
  return { log, error, older, loadingOlder };
}

/** The log: a line for each thing that happened, narrowed from the page's address, and what one line was made of beside it. */
export default function AiLog({ view, show, reloads, features }: { view: UsageView; show: (change: Partial<UsageView>) => void; reloads: number; /** Those the range has requests of, for their names. */ features: UsageRow[] }) {
  const { log, error, older, loadingOlder } = useLog(view, reloads);
  const [picked, setPicked] = useState<number | null>(null);
  const phone = usePhone();
  const line = log?.lines.find((each) => each.id === picked) ?? null;
  const detail = line ? <AiLogDetail line={line} /> : null;

  return (
    <>
      <div className="k-ly-cp" data-panel-main>
        <section className="k-pn aiu-log">
          <h5 className="k-pnh">
            <span>Requests</span>
            <span className="ax-note">newest first</span>
          </h5>
          <LogFilters view={view} show={show} features={features} lines={log?.lines ?? NOTHING.lines} />
          {error && (
            <p className="k-help err" role="alert">
              {error}
            </p>
          )}
          {log && log.lines.length > 0 && <Lines lines={log.lines} picked={picked} onPick={setPicked} />}
          {log && log.lines.length === 0 && !error && (
            <EmptyState
              title="Nothing matches"
              text="Take a filter away, or pick a longer range."
              action={
                <button type="button" className="k-btn" onClick={() => show({ ...WHOLE_LOG, who: null })}>
                  Show everything
                </button>
              }
            />
          )}
          {log?.more && (
            <button type="button" className="aiu-lk aiu-older" disabled={loadingOlder} aria-busy={loadingOlder} onClick={() => void older()}>
              {loadingOlder ? "Loading…" : "Show older"}
            </button>
          )}
        </section>
      </div>
      {phone ? (
        <Sheet open={line !== null} onClose={() => setPicked(null)} title={line ? `${formatTime(line.at, { local: true })}, ${dayHeading(line.at, new Date())}` : ""}>
          {detail}
        </Sheet>
      ) : (
        <aside className="k-ly-rp" data-panel="right">
          <section className="k-pn aiu-detail" aria-label="The picked line">
            {detail ?? <p>Pick a line to see where its tokens went.</p>}
          </section>
        </aside>
      )}
    </>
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
        <div className="k-seg" role="group" aria-label="How it went">
          {(Object.keys(WENT) as Went[]).map((went) => (
            <button key={went} type="button" className={went === view.went ? "on" : ""} aria-pressed={went === view.went} style={fnc} onClick={() => show({ went })}>
              {WENT[went]}
            </button>
          ))}
        </div>
        {chips.map((chip) => (
          <button key={chip.label} type="button" className="k-chip on" style={fnc} aria-label={`Take away ${chip.label}`} onClick={() => show(chip.take)}>
            {chip.label}
            <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        ))}
      </div>
    </>
  );
}

function Lines({ lines, picked, onPick }: { lines: LogLine[]; picked: number | null; onPick: (id: number) => void }) {
  const now = new Date();
  return (
    <div className="aiu-lines">
      {lines.map((line, index) => {
        const heading = dayHeading(line.at, now);
        const result = resultOf(line);
        return [
          (index === 0 || heading !== dayHeading(lines[index - 1].at, now)) && (
            <h6 key={`day ${heading}`} className="aiu-day">
              {heading}
            </h6>
          ),
          <button key={line.id} type="button" className="aiu-lr" aria-pressed={line.id === picked} onClick={() => onPick(line.id)}>
            <time dateTime={line.at}>{formatTime(line.at, { local: true })}</time>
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
          </button>,
        ];
      })}
    </div>
  );
}
