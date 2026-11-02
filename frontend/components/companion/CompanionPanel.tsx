"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { Heading, PostNavItem } from "../../lib/api";
import { answerParts, type AnswerState } from "../../lib/companion/answer";
import { fetchCompanionState, type CompanionState } from "../../lib/companion/client";
import type { DockSide } from "../../lib/companion/dock";
import { canListen, listen, stopListening } from "../../lib/companion/listen";
import { termsIn } from "../../lib/companion/terms";
import { postPath } from "../../lib/cmsPages";
import { mmss, toggleTimer, useFocusTimer } from "../../lib/focusTimer";
import { fetchGlossary, type GlossaryTerm } from "../../lib/glossary";
import { addHighlight, updateHighlight } from "../../lib/highlights";
import { minutesLeft, sectionStates } from "../../lib/postOutline";
import { useCurrentSection, useScrollProgress } from "../../lib/useReadingPosition";
import { articleBlocks } from "../post/highlightDom";
import type { PickedPassage } from "./useArticleSelection";
import { useCompanion } from "./useCompanion";

const MAX_SELECTION = 2000;

/** The article's text from `headingId` to the end, or the whole article when there is no section yet. */
function articleTextFrom(headingId: string | undefined): string {
  const root = document.querySelector<HTMLElement>(".px-body");
  if (!root) return "";
  const blocks = articleBlocks(root);
  const heading = headingId ? document.getElementById(headingId)?.closest("h2, h3") : null;
  const start = heading ? Math.max(0, blocks.indexOf(heading as HTMLElement)) : 0;
  return blocks
    .slice(start)
    .map((block) => block.textContent ?? "")
    .join(" ");
}

let glossaryCache: Promise<GlossaryTerm[]> | null = null;
const loadGlossary = () => (glossaryCache ??= fetchGlossary());

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

/** What stands where the answer will be: the waiting dots, the streamed text, or the reason there is none. */
function AnswerView({ answer, headings, onStop, onClear }: { answer: AnswerState; headings: Heading[]; onStop: () => void; onClear: () => void }) {
  if (answer.phase === "idle") return null;
  if (answer.phase === "failed" && answer.reason !== "failed" && !answer.partial) {
    return (
      <p className="cmp-note" role="status">
        {answer.reason === "paused"
          ? "This month's AI budget is used up. The rest of the companion still works, and the AI is back next month."
          : answer.reason === "limited"
            ? answer.message
            : "The AI companion is switched off."}
      </p>
    );
  }
  const text = answer.phase === "waiting" ? "" : answer.phase === "failed" ? answer.partial : answer.text;
  const busy = answer.phase === "waiting" || answer.phase === "streaming";
  const label = answer.phase === "failed" ? "Answer" : answer.label;
  return (
    <div className="cmp-answer" aria-live="polite" aria-busy={busy}>
      <div className="cmp-answer-h">
        <span className="k-lab">{label}</span>
        {busy ? (
          <button type="button" className="cmp-link" onClick={onStop}>
            stop
          </button>
        ) : (
          <button type="button" className="cmp-link" onClick={onClear}>
            clear
          </button>
        )}
      </div>
      {answer.phase === "waiting" && (
        <span className="cmp-dots" role="status" aria-label="Thinking">
          <i />
          <i />
          <i />
        </span>
      )}
      {text && (
        <p className="cmp-text">
          {answerParts(text, headings).map((part, i) =>
            "cite" in part ? (
              <a key={i} className="cmp-cite" href={`#${part.id}`}>
                § {part.cite}
              </a>
            ) : (
              <span key={i}>{part.text}</span>
            ),
          )}
          {answer.phase === "streaming" && <span className="cmp-caret" aria-hidden />}
        </p>
      )}
      {answer.phase === "failed" && (
        <p className="cmp-err" role="alert">
          {answer.message}
        </p>
      )}
    </div>
  );
}

/**
 * The expanded reading pill: progress and time left, a jump to any section, the AI helpers (ask, TL;DR,
 * explain a selected passage) when the owner has them on, and the tools that need no AI (define, highlight,
 * listen, focus timer, next in series). Only the post's own text, the question and the selected passage
 * ever leave the browser, and only for the AI helpers.
 */
export function CompanionPanel({
  slug,
  title,
  headings,
  readingMin,
  seriesNext,
  picked,
  onForgetPicked,
  side,
  onMove,
}: {
  slug: string;
  title: string;
  headings: Heading[];
  readingMin?: number;
  seriesNext?: PostNavItem | null;
  picked: PickedPassage | null;
  onForgetPicked: () => void;
  side: DockSide;
  onMove: (side: DockSide) => void;
}) {
  const progress = useScrollProgress(slug);
  const current = useCurrentSection(headings);
  const states = sectionStates(headings.length, current);
  const timer = useFocusTimer();
  const { answer, ask, stop, clear } = useCompanion();
  const [ai, setAi] = useState<CompanionState>("off");
  const [terms, setTerms] = useState<GlossaryTerm[]>([]);
  const [listing, setListing] = useState(false);
  const [listening, setListening] = useState(false);
  const [noting, setNoting] = useState(false);
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(false);
  const [question, setQuestion] = useState("");

  useEffect(() => {
    let live = true;
    void fetchCompanionState().then((state) => live && setAi(state));
    void loadGlossary().then((list) => live && setTerms(list));
    return () => {
      live = false;
    };
  }, []);

  useEffect(
    () => () => {
      stopListening();
    },
    [],
  );

  const aiReady = ai === "ready";
  const through = current >= 0 ? headings[current]?.text : undefined;
  const selection = picked?.quote.trim().slice(0, MAX_SELECTION);
  const defined = selection ? termsIn(selection, terms) : [];

  function submitQuestion(e: FormEvent) {
    e.preventDefault();
    const text = question.trim();
    if (!text || !aiReady) return;
    void ask({ slug, task: "ask", question: text }, "Answer");
    setQuestion("");
  }

  function toggleListening() {
    if (listening) {
      stopListening();
      setListening(false);
      return;
    }
    setListening(true);
    listen(articleTextFrom(current >= 0 ? headings[current]?.id : undefined).slice(0, 30000), () => setListening(false));
  }

  function saveHighlight(withNote: string) {
    if (!picked) return;
    const made = addHighlight({ slug, title, href: window.location.pathname, block: picked.block, offset: picked.offset, quote: picked.quote, colour: "y" });
    if (withNote) updateHighlight(made.id, { note: withNote });
    setNote("");
    setNoting(false);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1600);
  }

  const left = readingMin ? minutesLeft(readingMin, progress) : null;
  const askDisabled = !aiReady || answer.phase === "waiting" || answer.phase === "streaming";

  return (
    <div className={`rdl-panel cmp ${side}`} role="group" aria-label="Reading companion">
      <header className="cmp-head">
        <div className="cmp-prog">
          <b>{progress}%</b>
          <span className="k-cap">{progress >= 100 ? "finished" : left !== null ? `${left} min left` : "read"}</span>
        </div>
        <div className="cmp-move" role="group" aria-label="Move the pill">
          <button type="button" className={side === "left" ? "on" : ""} aria-pressed={side === "left"} aria-label="Dock bottom left" onClick={() => onMove("left")}>
            <Icon>
              <rect x="2.5" y="3" width="11" height="10" rx="2" />
              <path d="M4.5 10.5h3" />
            </Icon>
          </button>
          <button type="button" className={side === "right" ? "on" : ""} aria-pressed={side === "right"} aria-label="Dock bottom right" onClick={() => onMove("right")}>
            <Icon>
              <rect x="2.5" y="3" width="11" height="10" rx="2" />
              <path d="M8.5 10.5h3" />
            </Icon>
          </button>
        </div>
      </header>
      <div className="cmp-bar" aria-hidden>
        <u style={{ width: `${progress}%` }} />
      </div>

      {headings.length > 0 && (
        <div className="cmp-jump">
          <button type="button" className="cmp-sel" aria-expanded={listing} onClick={() => setListing((o) => !o)}>
            <span className="k-lab">Section</span>
            <span className="cmp-sel-v">{through ?? "Top of the post"}</span>
            <span className="cmp-chev" aria-hidden>
              ▾
            </span>
          </button>
          {listing && (
            <nav className="cmp-list" aria-label="Jump to a section">
              {headings.map((h, i) => (
                <a
                  key={h.id}
                  href={`#${h.id}`}
                  className={[h.level === 3 && "l3", states[i] !== "ahead" && states[i]].filter(Boolean).join(" ") || undefined}
                  aria-current={states[i] === "on" ? "location" : undefined}
                  onClick={() => setListing(false)}
                >
                  {h.text}
                </a>
              ))}
            </nav>
          )}
        </div>
      )}

      {ai !== "off" && (
        <>
          <form className="cmp-ask" onSubmit={submitQuestion}>
            <input
              type="text"
              value={question}
              maxLength={500}
              placeholder="Ask about this post"
              aria-label="Ask about this post"
              disabled={ai === "paused"}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <button type="submit" className="k-btn xs" disabled={askDisabled || !question.trim()}>
              Ask
            </button>
          </form>
          <div className="cmp-chips">
            <button
              type="button"
              className="cmp-chip"
              disabled={askDisabled}
              onClick={() => void ask({ slug, task: "tldr", through }, current >= 0 ? "TL;DR so far" : "TL;DR")}
            >
              {current >= 0 ? "TL;DR so far" : "TL;DR"}
            </button>
            <button
              type="button"
              className="cmp-chip"
              disabled={askDisabled || !selection}
              data-tip={selection ? undefined : "Select a passage first"}
              onClick={() => selection && void ask({ slug, task: "explain", selection }, "Explained")}
            >
              Explain selection
            </button>
          </div>
        </>
      )}
      <AnswerView answer={answer} headings={headings} onStop={stop} onClear={clear} />

      {selection && (
        <div className="cmp-pick">
          <div className="cmp-pick-h">
            <span className="k-lab">Selected</span>
            <button type="button" className="cmp-link" onClick={onForgetPicked}>
              dismiss
            </button>
          </div>
          <q>{selection.length > 140 ? `${selection.slice(0, 140)}…` : selection}</q>
          {defined.map((t) => (
            <p key={t.id} className="cmp-def">
              <b>{t.term}</b> {t.definition}
            </p>
          ))}
          {noting ? (
            <form
              className="cmp-ask"
              onSubmit={(e) => {
                e.preventDefault();
                saveHighlight(note.trim());
              }}
            >
              <input type="text" value={note} autoFocus placeholder="Your note" aria-label="Note for this highlight" onChange={(e) => setNote(e.target.value)} />
              <button type="submit" className="k-btn xs">
                Save
              </button>
            </form>
          ) : (
            <div className="cmp-chips">
              <button type="button" className="cmp-chip" onClick={() => saveHighlight("")}>
                {saved ? "Saved" : "Highlight"}
              </button>
              <button type="button" className="cmp-chip" onClick={() => setNoting(true)}>
                Add a note
              </button>
            </div>
          )}
        </div>
      )}

      <div className="cmp-tools">
        {canListen() && (
          <button type="button" className={`cmp-chip${listening ? " on" : ""}`} aria-pressed={listening} onClick={toggleListening}>
            <Icon>
              <path d="M3 6.5v3h2.5L9 12V4L5.5 6.5zM11.5 5.5a3.5 3.5 0 0 1 0 5" />
            </Icon>
            {listening ? "Stop listening" : current >= 0 ? "Listen from here" : "Listen"}
          </button>
        )}
        <button type="button" className={`cmp-chip${timer.state.running ? " on" : ""}`} aria-pressed={timer.state.running} onClick={toggleTimer}>
          <Icon>
            <circle cx="8" cy="9" r="4.5" />
            <path d="M8 6.5V9l1.5 1M6.5 2.5h3" />
          </Icon>
          {timer.state.running ? `Focus ${mmss(timer.state.secs)}` : "Start focus timer"}
        </button>
      </div>

      {seriesNext && (
        <Link className="cmp-next" href={postPath(seriesNext.slug)}>
          <small>Next in the series →</small>
          <b>{seriesNext.title}</b>
        </Link>
      )}
    </div>
  );
}
