"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { addMemory, MAX_MEMORY_CHARS, patchMemory } from "../../../lib/agent/memory";
import { decideRule, habitWords, REASONS, undoRule, type DecidedRule, type Rating, type Reason, type RuleStanding } from "../../../lib/agent/ratings";
import { failureWords } from "../../../lib/failureWords";
import { fieldProps } from "../../../lib/fieldKinds";
import { Icon } from "./icons";

/** The two thumbs under an answer. Pressing the one that is pressed takes it back. */
export function Thumbs({ rating, onPress }: { rating: Rating | undefined; onPress: (good: boolean) => void }) {
  return (
    <>
      <button className="k-btn xs ghost th" type="button" aria-label="Good answer" aria-pressed={rating?.good === true} onClick={() => onPress(true)}>
        <Icon name="thumb" size={16} />
      </button>
      <button className="k-btn xs ghost th off" type="button" aria-label="Not good" aria-pressed={rating?.good === false} onClick={() => onPress(false)}>
        <Icon name="thumb" size={16} />
      </button>
    </>
  );
}

type Decision = DecidedRule & { kept: boolean };

type Props = {
  rating: Rating;
  /** Changes what is thought of the answer; says how the rule behind the reason stands. */
  onRate: (rating: Rating) => Promise<RuleStanding | null>;
  onClose: () => void;
};

/**
 * Why the thumb (board ReplyRateSearch.html): one press on a reason, which can then become a rule for new chats. Nothing becomes one
 * until the owner says so, and a bare thumb only marks the answer.
 */
export function WhyRated({ rating, onRate, onClose }: Props) {
  const [standing, setStanding] = useState<RuleStanding | null>(null);
  const [decided, setDecided] = useState<Decision | null>(null);
  const [ownWords, setOwnWords] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(0);
  const { good, reason } = rating;
  const chosen = ownWords ? null : reason;

  // What a press adds goes below, where the message box could hide it.
  useEffect(() => {
    box.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [chosen, ownWords, standing, decided]);

  /** Runs `work`, and shows what went wrong with it here, beside what was pressed. */
  const attempt = async (work: () => Promise<void>, otherwise: string) => {
    setFailed(null);
    try {
      await work();
    } catch (error) {
      setFailed(failureWords(error, otherwise));
    }
  };

  const choose = (next: Reason | null) => {
    const press = ++latest.current;
    setOwnWords(next === null);
    setStanding(null);
    setDecided(null);
    if (next === reason && next === null) return;
    void attempt(async () => {
      const now = await onRate({ good, reason: next, note: "" });
      if (press === latest.current) setStanding(now);
    }, "That could not be kept. Try again.");
  };

  const decide = (kept: boolean) =>
    chosen && void attempt(async () => setDecided({ ...(await decideRule(chosen, kept ? "keep" : "refuse")), kept }), "The rule could not be changed. Try again.");

  const takeBack = () =>
    decided &&
    void attempt(async () => {
      await undoRule(decided);
      setDecided(null);
    }, "That could not be undone. Try again.");

  const instead = decided?.replaced && ` It takes the place of “${decided.replaced}”`;

  return (
    <div
      className="ag-why"
      ref={box}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      <div className="q">
        <p>{good ? "What was good about it?" : "What was off about it?"}</p>
        <button className="x" type="button" aria-label="Close the reasons" onClick={onClose}>
          <Icon name="close" size={14} />
        </button>
      </div>
      <div className="rs" role="group" aria-label="Reason" data-cloud="">
        {(good ? REASONS.good : REASONS.off).map((one) => (
          <button key={one.reason} type="button" aria-pressed={chosen === one.reason} onClick={() => choose(one.reason)}>
            {one.label}
          </button>
        ))}
        <button type="button" aria-pressed={ownWords} onClick={() => choose(null)}>
          Something else…
        </button>
      </div>
      {ownWords && <OwnWords key="own" label="Your reason" placeholder="Say it in your own words" always autoFocus />}
      {chosen === "wrong" && (
        <OwnWords key="wrong" label="What was wrong" placeholder="What was wrong? (optional)" said={rating.note} lead="Correction: " onSaid={(note) => void attempt(async () => void (await onRate({ ...rating, note })), "Your words could not be kept. Try again.")}>
          Marked wrong. The question is kept as a test, so you can ask it again later.
        </OwnWords>
      )}
      {chosen && !decided && standing?.state === "offered" && (
        <div className="rw">
          <p role="status">Noted on this answer.</p>
          <button className="k-btn xs go" type="button" onClick={() => decide(true)}>
            Do this from now on
          </button>
        </div>
      )}
      {chosen && !decided && standing?.state === "in_use" && (
        <p role="status">
          Noted on this answer. It is a rule already: <b>{standing.text}</b>
        </p>
      )}
      {chosen && !decided && standing?.state === "asked" && (
        <div className="rule" role="group" aria-label="Make it a rule">
          <q>{standing.text}</q>
          <small role="status">{habitWords(standing)}</small>
          <div className="rw">
            <button className="k-btn xs go" type="button" onClick={() => decide(true)}>
              Make it a rule
            </button>
            <button className="k-btn xs" type="button" onClick={() => decide(false)}>
              No, and don’t ask again
            </button>
          </div>
        </div>
      )}
      {decided && standing?.state === "offered" && (
        <div className="rw">
          <p role="status">
            <b>From now on:</b> {decided.text}
            {instead}
          </p>
          <button className="k-btn xs" type="button" onClick={takeBack}>
            Undo
          </button>
        </div>
      )}
      {decided && standing?.state === "asked" && (
        <div className="rule">
          {decided.kept && <q>{decided.text}</q>}
          <small role="status">
            {decided.kept ? "Used in new answers from now on. You can edit or remove it on the Memory page." : "It won’t ask about this again."}
            {instead}
          </small>
          <div className="rw">
            <button className="k-btn xs" type="button" onClick={takeBack}>
              Undo
            </button>
          </div>
        </div>
      )}
      {failed && (
        <p className="bad" role="alert">
          {failed}
        </p>
      )}
    </div>
  );
}

type OwnWordsProps = {
  label: string;
  placeholder: string;
  /** What was said before. */
  said?: string;
  /** Goes before the words where they are remembered. */
  lead?: string;
  /** Remembered words count whatever the question is. */
  always?: boolean;
  autoFocus?: boolean;
  /** The words were changed and left. */
  onSaid?: (words: string) => void;
  /** What stands under the field until there is something in it. */
  children?: ReactNode;
};

/** The owner's own words about an answer, which they can have the assistant remember. */
function OwnWords({ label, placeholder, said = "", lead = "", always = false, autoFocus = false, onSaid, children }: OwnWordsProps) {
  const [words, setWords] = useState(said);
  const [kept, setKept] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const last = useRef(said);
  useEffect(() => {
    if (autoFocus) field.current?.focus({ preventScroll: true });
  }, [autoFocus]);
  const text = words.trim();
  const started = text !== "";
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (started) row.current?.scrollIntoView({ block: "nearest" });
  }, [started]);

  const tell = () => {
    if (text === last.current) return;
    last.current = text;
    onSaid?.(text);
  };

  const remember = async () => {
    tell();
    setFailed(null);
    try {
      setKept((await addMemory(`${lead}${text}`, always)).id);
    } catch (error) {
      setFailed(failureWords(error, "That could not be remembered. Try again."));
    }
  };

  const forget = async (id: string) => {
    try {
      await patchMemory(id, { trashed: true });
      setKept(null);
    } catch (error) {
      setFailed(failureWords(error, "That could not be undone. Try again."));
    }
  };

  return (
    <form
      className="own"
      // Pressing a button here says the words itself, and must find the button where it was.
      onBlur={(event) => event.currentTarget.contains(event.relatedTarget) || tell()}
      onSubmit={(event) => {
        event.preventDefault();
        tell();
      }}
    >
      <input
        {...fieldProps("text")}
        ref={field}
        className="fld"
        aria-label={label}
        placeholder={placeholder}
        maxLength={MAX_MEMORY_CHARS - lead.length}
        value={words}
        onChange={(event) => {
          setWords(event.target.value);
          setKept(null);
        }}
      />
      {children && <p>{children}</p>}
      {started && (
        <div className="rw" ref={row}>
          <p role="status">{kept ? "Remembered. You can edit or remove it on the Memory page." : "It can remember this, in your words."}</p>
          <button className="k-btn xs" type="button" onClick={() => void (kept ? forget(kept) : remember())}>
            {kept ? "Undo" : "Remember it"}
          </button>
        </div>
      )}
      {failed && (
        <p className="bad" role="alert">
          {failed}
        </p>
      )}
    </form>
  );
}
