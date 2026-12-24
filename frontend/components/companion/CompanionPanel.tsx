"use client";

import { PageLine } from "../ui/ProgressLine";
import { fieldProps } from "@/lib/fieldKinds";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { isWithin, onOutsidePress } from "../../lib/outsidePress";
import { displayTitle } from "../../lib/displayTitle";
import type { Heading, PostNavItem } from "../../lib/api";
import { fetchCompanionState, type CompanionState } from "../../lib/companion/client";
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
import type { PillPosition } from "./usePlacement";
import AnswerSlot from "../ai/AnswerSlot";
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
  position,
  onJump,
  className = "rdl-panel",
}: {
  slug: string;
  title: string;
  headings: Heading[];
  readingMin?: number;
  seriesNext?: PostNavItem | null;
  picked: PickedPassage | null;
  onForgetPicked: () => void;
  /** Where the pill has been put; left out in a phone's sheet, which has no pill to put back. */
  position?: PillPosition;
  /** Goes to a section when the panel covers the page; left out, the link does it. */
  onJump?: (id: string) => void;
  className?: string;
}) {
  const progress = useScrollProgress(slug);
  const current = useCurrentSection(headings);
  const states = sectionStates(headings.length, current);
  const timer = useFocusTimer();
  const { answer, ask, stop, clear, open, links } = useCompanion();
  const [asked, setAsked] = useState("");
  const answerId = useId();
  const [ai, setAi] = useState<CompanionState>("off");
  const [terms, setTerms] = useState<GlossaryTerm[]>([]);
  const [listing, setListing] = useState(false);
  const jump = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!listing) return;
    return onOutsidePress((target) => isWithin(jump.current, target), () => setListing(false));
  }, [listing]);
  /** Escape puts the list away before it closes the panel, which leaves a key alone that was used here. */
  const onJumpKey = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !listing) return;
    event.preventDefault();
    setListing(false);
  };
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
    setAsked(text);
    void ask({ slug, task: "ask", question: text }, "Answer");
    setQuestion("");
  }
  const followUp = useCallback(
    (text: string) => {
      setAsked(text);
      void ask({ slug, task: "ask", question: text }, "Answer");
    },
    [ask, slug],
  );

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
    // Open while the reader selects text in the article, which is how they hand it a passage.
    <div className={`${className} cmp`} data-stays-open="" role="group" aria-label="Reading companion">
      <header className="cmp-head">
        <div className="cmp-prog">
          <b>{progress}%</b>
          <span className="k-cap">{progress >= 100 ? "finished" : left !== null ? `${left} min left` : "read"}</span>
        </div>
        {position && (
          <div className="cmp-move">
            <button type="button" disabled={!position.moved} aria-label="Put the pill back in its corner" data-tip="Put the pill back in its corner" onClick={position.reset}>
              <Icon>
                <path d="M3.5 8a4.5 4.5 0 1 0 1.5-3.4M3 2.5v3h3" />
              </Icon>
            </button>
          </div>
        )}
      </header>
      <PageLine />

      {headings.length > 0 && (
        <div ref={jump} className="cmp-jump" onKeyDown={onJumpKey}>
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
                  onClick={(event) => {
                    setListing(false);
                    if (!onJump) return;
                    event.preventDefault();
                    onJump(h.id);
                  }}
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
            <input {...fieldProps("chat")}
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
              onClick={() => {
                const label = current >= 0 ? "TL;DR so far" : "TL;DR";
                setAsked(label);
                void ask({ slug, task: "tldr", through }, label);
              }}
            >
              {current >= 0 ? "TL;DR so far" : "TL;DR"}
            </button>
            <button
              type="button"
              className="cmp-chip"
              disabled={askDisabled || !selection}
              data-tip={selection ? undefined : "Select a passage first"}
              onClick={() => {
                if (!selection) return;
                setAsked(`Explain: ${selection.slice(0, 80)}`);
                void ask({ slug, task: "explain", selection }, "Explained");
              }}
            >
              Explain selection
            </button>
          </div>
        </>
      )}
      <AnswerSlot id={answerId} about="Ask this post" question={asked} answer={answer} headings={headings} links={links} tone="acc" follow={followUp} stop={stop} clear={clear} openWith={open} />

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
              <input {...fieldProps("text")} type="text" value={note} autoFocus placeholder="Your note" aria-label="Note for this highlight" onChange={(e) => setNote(e.target.value)} />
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
          <b>{displayTitle(seriesNext.title)}</b>
        </Link>
      )}
    </div>
  );
}
