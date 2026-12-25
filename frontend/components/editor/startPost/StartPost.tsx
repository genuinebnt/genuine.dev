"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { useEditorState } from "@tiptap/react";
import { runAction } from "../../../lib/actions/registry";
import { checkPromise, PROMISE_EXAMPLES, PROMISE_LIMIT, summaryFromPromise } from "../../../lib/editor/startPost/promise";
import { changeFor, changeProblem, MAX_EXTRA_NEEDS, MAX_HEADINGS } from "../../../lib/editor/startPost/recipeChanges";
import { doneMeter, presentCount, RECIPES, type NeedResult, type PostKindId, type Recipe } from "../../../lib/editor/startPost/recipes";
import { currentSection, factKey, liveFacts, mixChoices, MAX_PIECES, pieceProblem, questionsAsked, STEPS, stepStatuses, type Fact, type FlowState, type Piece, type Step } from "../../../lib/editor/startPost/flow";
import { INTERVIEW_QUESTIONS } from "../../../lib/editor/startPost/interview";
import { fromWire } from "../../../lib/codeProject/codec";
import { sourceFromDrop, sourceFromFiles, type ImportSource } from "../../../lib/codeProject/importRead";
import { MAX_FILE_BYTES } from "../../../lib/codeProject/importScan";
import { codebaseSources } from "../../../lib/editor/codeBlocks";
import { loadedRenderer } from "../../../lib/editor/renderWasm";
import { addDropped, addPostCode, nextNumber, unusedPostCode, type Dropped } from "../../../lib/editor/startPost/codeImport";
import type { EditorSession } from "../useEditorSession";
import { Working } from "../../admin/assistant/Progress";
import FillBar from "../../ui/FillBar";
import type { Busy } from "./useStartPost";
import { failureWords } from "../../../lib/failureWords";
import { plural } from "../../../lib/plural";
import CloseIcon from "../../ui/CloseIcon";
import ErrorNote from "../../ui/ErrorNote";
import LineIcon from "../../ui/LineIcon";

/**
 * "Start a post" (docs/redesign/StartPost1-Flow, StartPost2-Draft, StartPost3-Phone): the entry card on an empty draft, the progress
 * strip and promise bar above the page, the panel that holds each step, and the card for the section being proposed. The markup
 * and the `sp-*` classes are the boards'; behaviour is `useStartPost`.
 */

const STEP_NAME: Record<Step, string> = { kind: "Kind", promise: "Promise", material: "Material", outline: "Outline", draft: "Draft" };

/** True for a draft with nothing in it, which is the only time the entry card is offered. */
export function isBlankDraft(session: EditorSession): boolean {
  return session.fields.title.trim() === "" && session.fields.body.trim() === "" && session.markdown().trim() === "";
}

/** The card in an empty editor (board A1, "Entry"), and the pick-up card when the flow was left half way. */
export function StartEntry({ session }: { session: EditorSession }) {
  const { startPost, aiModel, editor } = session;
  const { flow, dispatch } = startPost;
  const [blank, setBlank] = useState(true);
  useEffect(() => {
    if (!editor) return;
    const look = () => setBlank(isBlankDraft(session));
    look();
    editor.on("update", look);
    return () => void editor.off("update", look);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, session.fields.title]);
  if (!aiModel || flow.active || !blank) return null;
  const half = flow.kind !== null || flow.pieces.length > 0;
  const open = () => {
    dispatch({ type: "begin" });
    runAction("editor.openPanel", { panel: "start" });
  };
  if (half) {
    const where = flow.way === "interview" ? `Interview, question ${questionsAsked(flow)}` : STEP_NAME[flow.step];
    return (
      <div className="ab-card v" role="group" aria-label="Pick up where you left off" data-tile="start-post-resume">
        <b>Pick up where you left off</b>
        <p>
          {where}. {flow.kind && flow.promise ? "Kind and promise kept." : flow.kind ? "Kind kept." : ""}
        </p>
        <div className="ab-btns">
          <button type="button" className="ab-btn sm pri" onClick={open}>
            Continue
          </button>
          <button type="button" className="ab-btn sm ghost" onClick={() => dispatch({ type: "reset" })}>
            Start over
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="ab-card v sp-entry" role="group" aria-label="Start a post" data-tile="start-post-entry">
      <span className="sp-mk" aria-hidden="true">
        ✦
      </span>
      <div className="sp-entry-text">
        <b>Start a post</b>
        <span>Pick a kind, say what the reader gets, then bring material or be asked questions. Nothing is written without a source.</span>
      </div>
      <button type="button" className="ab-btn pri" onClick={open}>
        Start a post
      </button>
    </div>
  );
}

const stepNote = (session: EditorSession, step: Step): string => {
  const { flow, recipe } = session.startPost;
  switch (step) {
    case "kind":
      return recipe?.name ?? "No kind";
    case "promise":
      return flow.promise ? "One sentence" : "Not written";
    case "material":
      return flow.way === "interview" ? `Interview, question ${questionsAsked(flow)} of about ${INTERVIEW_QUESTIONS}` : flow.pieces.length ? `${plural(flow.pieces.length, "piece")} of material` : "Paste or interview";
    case "outline":
      return flow.outline ? `${flow.outline.length} sections` : "Pick a shape";
    case "draft": {
      const done = flow.sectionStates.filter((each) => each === "accepted").length;
      return flow.outline ? `${done} of ${flow.outline.length} accepted` : "Section by section";
    }
  }
};

/** The strip above the page while the flow runs (board A1, "Progress strip"). */
export function StartStrip({ session }: { session: EditorSession }) {
  const { flow, dispatch } = session.startPost;
  useEffect(() => {
    if (!flow.active) return;
    // Esc leaves the flow from inside it; the editor's own cards keep Esc for themselves.
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && (event.target as HTMLElement | null)?.closest?.(".sp-panel, .sp-strip")) dispatch({ type: "leave" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flow.active, dispatch]);
  if (!flow.active) return null;
  const status = stepStatuses(flow);
  return (
    <div className="sp-strip" data-tile="start-post-strip">
      <div className="sp-flow" role="list" aria-label="Start a post, five steps">
        {STEPS.map((step, at) => {
          const state = status[step];
          return (
            <div key={step} role="listitem" aria-current={state === "on" ? "step" : undefined} className={state === "done" || state === "skipped" ? "done" : state === "on" ? "on" : undefined}>
              <span className={`ab-k ${state === "on" ? "a" : state === "todo" ? "" : "g"}`}>
                {state === "done" ? <LineIcon name="check" size={11} /> : state === "skipped" ? "– " : ""}
                {at + 1}
              </span>
              <b>{STEP_NAME[step]}</b>
              <span>{stepNote(session, step)}</span>
            </div>
          );
        })}
      </div>
      <div className="ab-row">
        <button type="button" className="ab-btn ghost sm" onClick={() => dispatch({ type: "skip" })} disabled={flow.step === "draft"}>
          Skip this step
        </button>
        <button type="button" className="ab-btn ghost sm" onClick={() => dispatch({ type: "back" })} disabled={flow.step === "kind"}>
          Back
        </button>
        <span className="ab-m r">Esc leaves the flow; what you gave is kept in this browser</span>
      </div>
      <div className="ab-row" style={{ marginTop: 6 }}>
        <span className="ab-chip">Skipped steps show as a dash, not a failure</span>
        <span className="ab-chip">Reload keeps your place</span>
      </div>
    </div>
  );
}

/** The promise, kept above the page while the flow runs (board A2). */
export function PromiseBar({ session }: { session: EditorSession }) {
  const { flow, dispatch } = session.startPost;
  if (!flow.active || !flow.promise.trim()) return null;
  const summary = summaryFromPromise(flow.promise);
  const seeds = summary !== null && !session.fields.summary.trim();
  return (
    <div className="ab-card sp-promise" data-tile="start-post-promise">
      <div className="ab-row">
        <span className="ab-k">Promise</span>
        <span>{flow.promise}</span>
        {seeds && (
          <button type="button" className="ab-btn ghost sm" onClick={() => runAction("editor.setFields", { fields: { summary }, notice: { text: "Summary set" } })}>
            Use as summary
          </button>
        )}
        <button type="button" className="ab-btn ghost sm r" onClick={() => dispatch({ type: "goto", step: "promise" })}>
          Edit
        </button>
      </div>
    </div>
  );
}

function DoneMeter({ results, name }: { results: NeedResult[]; name: string }) {
  const present = presentCount(results);
  return (
    <div className="ab-card" data-tile="start-post-meter">
      <div className="ab-row">
        <span className="ab-k">Done meter · {name}</span>
        <span className="ab-m r">
          {present} of {results.length}
        </span>
      </div>
      <FillBar fraction={results.length ? present / results.length : 0} label={`Done meter: ${present} of ${results.length}`} />
      <div className="sp-checks">
        {results.map((result) => (
          <div key={result.need.id} className="ab-ck">
            <i className={result.state === "present" ? "y" : result.state === "partial" ? "p" : "n"}>{result.state === "present" ? <LineIcon name="check" size={11} /> : result.state === "partial" ? "·" : ""}</i>
            <span>{result.need.label}</span>
            <span className="ab-m">{result.state === "present" ? (result.where ?? "") : result.state === "partial" ? "draft" : result.state === "unchecked" ? "not checked" : "missing"}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Edit this recipe (board A1): the outline's headings and the extra things the kind needs, saved for every draft. */
function RecipeEditor({ session, recipe, onClose }: { session: EditorSession; recipe: Recipe; onClose: () => void }) {
  const { changeRecipe } = session.startPost;
  const shipped = RECIPES.find((candidate) => candidate.id === recipe.id) ?? recipe;
  const [skeleton, setSkeleton] = useState<string[]>(recipe.skeleton);
  const [needs, setNeeds] = useState<string[]>(recipe.needs.filter((need) => need.id.startsWith("extra:")).map((need) => need.label));
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const problem = changeProblem(skeleton, needs);
  const save = async (change: ReturnType<typeof changeFor>) => {
    setSaving(true);
    setFailure(null);
    try {
      await changeRecipe(recipe.id, change);
      onClose();
    } catch (error) {
      setFailure(failureWords(error, "Could not save the recipe"));
    } finally {
      setSaving(false);
    }
  };
  const lines = (values: string[], set: (next: string[]) => void, label: string, limit: number) => (
    <div className="sp-recipe-lines">
      {values.map((value, at) => (
        <div className="ab-row" key={at}>
          <input {...fieldProps("text")} className="sp-box" aria-label={`${label} ${at + 1}`} value={value} onChange={(event) => set(values.map((line, i) => (i === at ? event.target.value : line)))} />
          <button type="button" className="ab-btn ghost sm" aria-label={`Remove ${label.toLowerCase()} ${at + 1}`} onClick={() => set(values.filter((_, i) => i !== at))}>
            Remove
          </button>
        </div>
      ))}
      {values.length < limit && (
        <button type="button" className="ab-btn ghost sm" onClick={() => set([...values, ""])}>
          Add
        </button>
      )}
    </div>
  );
  return (
    <div className="ab-card" role="group" aria-label={`Edit the ${recipe.name} recipe`} data-tile="start-post-recipe-editor">
      <span className="ab-k">Edit the {recipe.name} recipe · saved for every draft</span>
      <b>Outline headings</b>
      {lines(skeleton, setSkeleton, "Heading", MAX_HEADINGS)}
      <b>Also needs</b>
      <span className="ab-m">Each is met by a heading that says it, and shows in the done meter.</span>
      {lines(needs, setNeeds, "Extra need", MAX_EXTRA_NEEDS)}
      {(problem || failure) && <ErrorNote>{failure ?? problem}</ErrorNote>}
      <div className="ab-btns">
        <button type="button" className="ab-btn pri sm" disabled={saving || problem !== null} onClick={() => void save(changeFor(shipped, skeleton, needs))}>
          {saving ? "Saving…" : "Save recipe"}
        </button>
        <button type="button" className="ab-btn ghost sm" data-tip="Back to the shipped recipe" disabled={saving} onClick={() => void save(null)}>
          Reset
        </button>
        <button type="button" className="ab-btn ghost sm" disabled={saving} onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function KindStep({ session }: { session: EditorSession }) {
  const { flow, dispatch, recipes } = session.startPost;
  const [editing, setEditing] = useState(false);
  const chosen = flow.kind;
  const chosenRecipe = recipes.find((recipe) => recipe.id === chosen);
  return (
    <>
      <p className="sp-lead">What kind of post is it? Each kind is a recipe: a skeleton, and a list of what that kind needs.</p>
      <div className="sp-kinds">
        {recipes.map((recipe) => {
          const on = chosen === recipe.id;
          return (
            <button key={recipe.id} type="button" className={`ab-card sp-kind${on ? " on" : ""}`} aria-pressed={on} onClick={() => dispatch({ type: "chooseKind", kind: recipe.id as PostKindId })}>
              <div className="ab-row">
                <b>{recipe.name}</b>
                {on ? <span className="ab-chip a r">Chosen</span> : recipe.needsCopy ? <span className="ab-chip r">1 skeleton</span> : null}
              </div>
              <p>{recipe.blurb}</p>
              {recipe.needsCopy && (
                <div className="sp-needs">
                  <span className={`ab-k${on ? " a" : ""}`}>This kind needs</span>
                  {recipe.needsCopy.map((line) => (
                    <span key={line}>{line}</span>
                  ))}
                </div>
              )}
            </button>
          );
        })}
      </div>
      <div className="ab-btns stack">
        <button type="button" className="ab-btn pri" disabled={!chosen} onClick={() => dispatch({ type: "next" })}>
          {chosenRecipe ? `Use ${chosenRecipe.name}` : "Pick a kind"}
        </button>
        {chosenRecipe && (
          <button type="button" className="ab-btn ghost" aria-expanded={editing} onClick={() => setEditing(!editing)}>
            Edit this recipe
          </button>
        )}
        <button type="button" className="ab-btn ghost" onClick={() => dispatch({ type: "skip" })}>
          No kind, just a blank outline
        </button>
      </div>
      {editing && chosenRecipe && <RecipeEditor key={chosenRecipe.id} session={session} recipe={chosenRecipe} onClose={() => setEditing(false)} />}
      <span className="ab-m">The kind is one field on the draft; change it any time from the done meter.</span>
    </>
  );
}

function PromiseStep({ session }: { session: EditorSession }) {
  const { flow, dispatch } = session.startPost;
  const check = checkPromise(flow.promise);
  const example = flow.kind ? PROMISE_EXAMPLES[flow.kind] : undefined;
  return (
    <>
      <div className="ab-k">After this post, the reader can…</div>
      <textarea {...areaProps("text")} className="sp-box foc sp-promise-field" rows={3} aria-label="After this post, the reader can" placeholder={example} value={flow.promise} onChange={(event) => dispatch({ type: "setPromise", promise: event.target.value.replace(/\n/g, " ") })} />
      <div className="ab-row">
        {check.good && <span className="ab-chip g">One claim ✓</span>}
        <span className="ab-chip">
          {check.chars} of about {PROMISE_LIMIT} characters
        </span>
      </div>
      {check.nudge && (
        <div className="ab-card" style={{ background: "var(--inset)" }}>
          <span className="ab-k">{check.good ? "Good" : "Not yet a promise"}</span>
          <p>{check.nudge}</p>
        </div>
      )}
      <p className="ab-m">One sentence, kept with the draft. It later seeds the TL;DR and the meta description and is the yardstick for the promise check.</p>
      <div className="ab-btns">
        <button type="button" className="ab-btn pri" onClick={() => dispatch({ type: "next" })}>
          Next
        </button>
        <button type="button" className="ab-btn ghost" onClick={() => dispatch({ type: "skip" })}>
          Skip
        </button>
      </div>
    </>
  );
}

const linesOf = (fact: Fact) => (fact.end && fact.end > fact.line ? `lines ${fact.line}–${fact.end}` : `line ${fact.line}`);

function FactRow({ fact, struck, session }: { fact: Fact; struck: boolean; session: EditorSession }) {
  const { dispatch, flow } = session.startPost;
  const piece = flow.pieces.find((each) => each.id === fact.source);
  const where = piece?.question !== undefined ? `answer ${fact.source.slice(1)}` : fact.path ? `${fact.path}, ${linesOf(fact)}` : `paste ${fact.source.slice(1)}, line ${fact.line}`;
  const key = factKey(fact);
  return (
    <div style={struck ? { opacity: 0.5 } : undefined}>
      <span className={`ab-chip ${fact.class === "answer" ? "a" : "f"}`}>{fact.class}</span>
      <span style={struck ? { textDecoration: "line-through" } : undefined}>{fact.text}</span>
      <span className="ab-m r">{struck ? "struck by you" : where}</span>
      <button type="button" className="ab-btn ghost sm" onClick={() => dispatch({ type: struck ? "restore" : "strike", key })}>
        {struck ? "Restore" : "Strike"}
      </button>
    </div>
  );
}

function FactsList({ session }: { session: EditorSession }) {
  const { flow, dispatch, makeOutlines, busy, removed } = session.startPost;
  const live = liveFacts(flow);
  return (
    <>
      <div className="ab-k">
        Facts · {flow.facts.length} found in {plural(flow.pieces.length, "piece")} of material
      </div>
      {removed.length > 0 && (
        <div className="ab-card w">
          <span className="ab-k w">Scrubbed first</span>
          <p>
            {plural(removed.length, "secret")} removed from what you gave before anything left the server. <span className="ab-m">{removed.map((each) => each.preview).join(" ")}</span>
          </p>
        </div>
      )}
      <div className="ab-list">
        {flow.facts.map((fact) => (
          <FactRow key={`${fact.id}-${factKey(fact)}`} fact={fact} struck={flow.struck.includes(factKey(fact))} session={session} />
        ))}
        {flow.gaps.map((gap) => (
          <div key={gap}>
            <span className="ab-chip w">gap</span>
            <span>{gap}</span>
            <span className="ab-m r">no source</span>
            <button type="button" className="ab-btn sm" onClick={() => { dispatch({ type: "chooseWay", way: "interview" }); dispatch({ type: "askQuestion", question: `${gap.replace(/\?*$/, "")}?` }); }}>
              Answer
            </button>
          </div>
        ))}
      </div>
      <div className="ab-row">
        <span className="ab-chip g">Every command, number and snippet appears verbatim in your material ✓</span>
      </div>
      <div className="ab-btns">
        <button type="button" className="ab-btn pri sm" disabled={live.length === 0 || busy !== null} onClick={() => void makeOutlines()}>
          {busy === "outlines" ? "Making outlines…" : "Make outline"}
        </button>
      </div>
    </>
  );
}

/** Read this source (board A1, N3): research notes from pasted text, a web page or an arXiv id, private to this draft. */
function SourceReader({ session }: { session: EditorSession }) {
  const { flow, dispatch, readSource, addSourceAsReference, unread, busy } = session.startPost;
  const [text, setText] = useState("");
  const read = () => {
    const value = text.trim();
    if (!value) return;
    // A short single line is an id or an address; anything longer is the source itself.
    const isId = !value.includes("\n") && /^(https?:\/\/\S+|(arxiv:|doi:|\d{4}\.\d{4,5}|10\.\d{4,9}\/).{0,120})$/i.test(value);
    void readSource(isId ? { id: value } : { text: value }).then((kept) => kept && setText(""));
  };
  return (
    <div className="sp-tile-block" data-tile="start-post-source">
      <span className="ab-k">Read this source</span>
      <textarea {...areaProps("text")} className="sp-box" rows={3} aria-label="Source to read" placeholder="Paste text, a web address or an arXiv id…" value={text} onChange={(event) => setText(event.target.value)} />
      <div className="ab-btns">
        <button type="button" className="ab-btn sm" disabled={text.trim() === "" || busy !== null} onClick={read}>
          {busy === "source" ? "Reading…" : "Read it"}
        </button>
      </div>
      {unread && <span className="ab-m">{unread}</span>}
      {flow.sources.map((source) => (
        <div className="ab-card" key={source.id} role="group" aria-label={`Research notes: ${source.label}`}>
          <div className="ab-row">
            <span className="ab-k">Research notes · private to this draft</span>
            <button type="button" className="ab-btn ghost sm r" onClick={() => dispatch({ type: "sourceDropped", id: source.id })}>
              Remove
            </button>
          </div>
          <b>{source.label}</b>
          <div className="sp-source-notes">
            <span>
              <b>Claims</b> · {source.notes.claims.length}, each with where it sits
            </span>
            {source.notes.claims.map((claim) => (
              <span key={claim.quote} className="ab-m">
                {claim.text} · line {claim.line}
              </span>
            ))}
            {source.notes.definitions.length > 0 && (
              <span>
                <b>Definitions</b> · {source.notes.definitions.map((definition) => definition.term).join(", ")}
              </span>
            )}
            {source.notes.quotes.length > 0 && (
              <span>
                <b>Quotes</b> · {source.notes.quotes.length}, <span className="ab-chip g">exact match ✓</span>
              </span>
            )}
            {source.notes.quotes.map((quote) => (
              <span key={quote.text} className="ab-m">
                “{quote.text}” · line {quote.line}
              </span>
            ))}
            {source.notes.open_questions.length > 0 && (
              <span>
                <b>Open questions</b> · {source.notes.open_questions.length}
              </span>
            )}
            {source.notes.open_questions.map((question) => (
              <span key={question} className="ab-m">
                {question}
              </span>
            ))}
            {source.cut && <span className="ab-m">The page is longer than one reading holds, so these notes are of its first 30,000 characters.</span>}
            {source.notes.dropped > 0 && <span className="ab-m">{source.notes.dropped} proposed notes were left out because their text is not in the source.</span>}
          </div>
          {source.reference && (
            <div className="ab-btns">
              <button type="button" className="ab-btn sm" onClick={() => addSourceAsReference(source.reference!)}>
                Add as reference
              </button>
            </div>
          )}
        </div>
      ))}
      <span className="ab-m">A page that can&rsquo;t be read, such as one behind a sign-in, says so. Nothing is guessed.</span>
    </div>
  );
}

const pieceName = (piece: Piece) => piece.path ?? piece.name ?? piece.id;

/** The files of the draft's own `:::codebase` projects that are not in the material yet. */
function usePostCode(session: EditorSession) {
  const sources = useEditorState({ editor: session.editor, selector: ({ editor }) => (editor ? codebaseSources(editor.state.doc) : []) });
  const projects = useMemo(
    () =>
      (sources ?? []).flatMap((source) => {
        const parsed = loadedRenderer().parseCodebase(source);
        return parsed ? [fromWire(parsed).project] : [];
      }),
    [sources],
  );
  const { pieces } = session.startPost.flow;
  return useMemo(() => unusedPostCode(projects, pieces), [projects, pieces]);
}

function MaterialStep({ session }: { session: EditorSession }) {
  const { flow, dispatch, findFacts, askNext, busy, interviewDone } = session.startPost;
  const [paste, setPaste] = useState("");
  const [answer, setAnswer] = useState("");
  /** What was just added and left out, or removed; `undo` is the flow from before a removal. */
  const [said, setSaid] = useState<{ text: string; undo?: FlowState } | null>(null);
  const [over, setOver] = useState(false);
  const files = useRef<HTMLInputElement>(null);
  const choose = useRef<HTMLButtonElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const postCode = usePostCode(session);
  const asking = flow.way === "interview";
  const open = flow.turns.at(-1);
  const waiting = open && open.answer === null && !open.later && !interviewDone;
  const pasteProblem = paste.trim() ? pieceProblem(paste, flow.pieces) : null;
  const answerProblem = answer.trim() ? pieceProblem(answer, flow.pieces) : null;
  useEffect(() => {
    if (asking && flow.turns.length === 0 && busy === null && !interviewDone) void askNext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asking]);
  const addPaste = () => {
    dispatch({ type: "addPiece", piece: { id: `m${nextNumber(flow.pieces, "m")}`, text: paste } });
    setPaste("");
    setSaid(null);
  };
  const sort = () => {
    if (paste.trim()) addPaste();
    setSaid(null);
    void findFacts();
  };
  const take = (added: Dropped) => {
    dispatch({ type: "addFiles", pieces: added.pieces });
    setSaid({ text: added.note });
  };
  const takeFrom = (reading: Promise<ImportSource | null>) =>
    void reading
      .then(async (source) => {
        if (!source) return setSaid({ text: "Nothing to read in that drop. Drop files, a folder or a .zip." });
        take(await addDropped(source, session.startPost.flow.pieces));
      })
      .catch((failure: unknown) => setSaid({ text: failureWords(failure, "That could not be read.") }));
  const remove = (piece: Piece) => {
    setSaid({ text: `Removed ${pieceName(piece)}.`, undo: flow });
    dispatch({ type: "removePiece", id: piece.id });
  };
  const putBack = (from: FlowState) => {
    dispatch({ type: "restorePiece", from });
    setSaid(null);
    choose.current?.focus();
  };
  // The pressed ✕ is gone with its file, so the focus goes to what takes the removal back.
  useEffect(() => {
    if (said?.undo) undoButton.current?.focus();
  }, [said]);
  const dragOver = (event: DragEvent<HTMLTextAreaElement>) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    setOver(true);
  };
  const dropFiles = (event: DragEvent<HTMLTextAreaElement>) => {
    // Dragged text is left to the textarea.
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.stopPropagation();
    setOver(false);
    // The dropped entries can only be read while the event is being handled, so this is not put off.
    takeFrom(sourceFromDrop(event.dataTransfer));
  };
  const reply = (kind: "answer" | "skip" | "later") => {
    if (kind === "answer") dispatch({ type: "answer", text: answer.trim() });
    else dispatch({ type: kind === "skip" ? "skipQuestion" : "laterQuestion" });
    setAnswer("");
    void askNext();
  };
  return (
    <>
      <div className="ab-btns" role="tablist" aria-label="How to bring your material">
        <button type="button" role="tab" aria-selected={!asking} className={`ab-btn sm${asking ? " ghost" : " pri"}`} onClick={() => dispatch({ type: "chooseWay", way: "material" })}>
          Bring material
        </button>
        <button type="button" role="tab" aria-selected={asking} className={`ab-btn sm${asking ? " pri" : " ghost"}`} onClick={() => dispatch({ type: "chooseWay", way: "interview" })}>
          Interview me
        </button>
      </div>
      {!asking && (
        <>
          <textarea {...areaProps("code")} className={`sp-ta sp-paste${over ? " over" : ""}`} rows={4} aria-label="Material" placeholder="Paste notes, terminal output, numbers or a chat. Or drop files here." value={paste} onChange={(event) => setPaste(event.target.value)} onDragOver={dragOver} onDragLeave={() => setOver(false)} onDrop={dropFiles} />
          {flow.pieces.length > 0 && (
            <ul className="sp-files" aria-label="Material given">
              {flow.pieces.filter((piece) => piece.question === undefined).map((piece) => (
                <li key={piece.id}>
                  <span>{pieceName(piece)}</span>
                  <button type="button" aria-label={`Remove ${pieceName(piece)}`} disabled={busy !== null} onClick={() => remove(piece)}>
                    <CloseIcon size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {said && (
            <div className="ab-m sp-said" role="status">
              <span>{said.text}</span>
              {said.undo && (
                <button ref={undoButton} type="button" className="ab-btn sm ghost" onClick={() => putBack(said.undo!)}>
                  Undo
                </button>
              )}
            </div>
          )}
          {pasteProblem && <ErrorNote>{pasteProblem}</ErrorNote>}
          <div className="ab-btns">
            <button ref={choose} type="button" className="ab-btn" disabled={busy !== null} onClick={() => files.current?.click()}>
              Choose files
            </button>
            <input
              ref={files}
              type="file"
              hidden
              accept="*/*"
              multiple
              aria-label="Files"
              onChange={(event) => {
                if (event.target.files?.length) takeFrom(sourceFromFiles(Array.from(event.target.files)));
                // The same file can be chosen again after it changed.
                event.target.value = "";
              }}
            />
            {postCode.length > 0 && (
              <button type="button" className="ab-btn" disabled={busy !== null} onClick={() => take(addPostCode(postCode, flow.pieces))}>
                Use this post&rsquo;s code · {plural(postCode.length, "file")}
              </button>
            )}
            {paste.trim() !== "" && (
              <button type="button" className="ab-btn" disabled={pasteProblem !== null || busy !== null} onClick={addPaste}>
                Add more
              </button>
            )}
            <button type="button" className="ab-btn pri" disabled={(paste.trim() === "" && flow.pieces.length === 0) || pasteProblem !== null || busy !== null} onClick={sort}>
              {busy === "facts" ? "Sorting…" : "Sort it"}
            </button>
          </div>
          <span className="sp-note">
            Up to {MAX_PIECES} files of text or code, {MAX_FILE_BYTES / 1024} KB each. Keys and passwords in them are masked before anything is sent.
          </span>
        </>
      )}
      {asking && (
        <>
          {flow.pieces.filter((piece) => piece.question !== undefined).slice(-2).map((piece) => (
            <div key={piece.id} className="ab-q">
              “{piece.text.length > 140 ? `${piece.text.slice(0, 139)}…` : piece.text}”
              <br />
              <span className="ab-m" style={{ fontStyle: "normal" }}>
                your answer {piece.id.slice(1)}, kept as a quote
              </span>
            </div>
          ))}
          {waiting && (
            <>
              <div className="ab-card v">
                <div className="sp-gl">
                  <i>✦</i>
                  <b style={{ fontSize: 13.5 }}>
                    Question {questionsAsked(flow)} of about {INTERVIEW_QUESTIONS} · {open.question}
                  </b>
                </div>
              </div>
              <textarea {...areaProps("text")} className="sp-box sp-answer" rows={3} aria-label="Your answer" placeholder="Type your answer…" value={answer} onChange={(event) => setAnswer(event.target.value)} />
              {answerProblem && <ErrorNote>{answerProblem}</ErrorNote>}
              <div className="ab-btns">
                <button type="button" className="ab-btn sm pri" disabled={answer.trim() === "" || answerProblem !== null || busy !== null} onClick={() => reply("answer")}>
                  Answer
                </button>
                <button type="button" className="ab-btn sm ghost" disabled={busy !== null} onClick={() => reply("skip")}>
                  Skip
                </button>
                <button type="button" className="ab-btn sm ghost" disabled={busy !== null} onClick={() => reply("later")}>
                  Come back later
                </button>
              </div>
            </>
          )}
          {!waiting && busy !== "question" && (interviewDone || open) && <p className="ab-m">{interviewDone ? "That is enough to work from." : "Ask for the next question, or make the outline now."}</p>}
          {!waiting && busy === null && !interviewDone && (
            <button type="button" className="ab-btn sm" onClick={() => void askNext()}>
              {open ? "Next question" : "Ask the first question"}
            </button>
          )}
          <div className="ab-row">
            <span className="ab-m">
              Question {Math.max(questionsAsked(flow), 1)} of about {INTERVIEW_QUESTIONS}
            </span>
            <button type="button" className="ab-btn ghost sm r" disabled={flow.pieces.length === 0 || busy !== null} onClick={() => void findFacts()}>
              Enough, make an outline
            </button>
          </div>
        </>
      )}
      {flow.facts.length > 0 && <FactsList session={session} />}
    </>
  );
}

function OutlineStep({ session }: { session: EditorSession }) {
  const { flow, dispatch, makeOutlines, busy } = session.startPost;
  // By name: "Another shape" replaces the list, and may bring fewer of them.
  const [pickedName, setPickedName] = useState("");
  const picked = flow.shapes.find((shape) => shape.name === pickedName) ?? flow.shapes[0];
  const mix = flow.mix;
  const mixing = mix !== null;
  if (!picked) {
    return (
      <>
        <p className="sp-lead">Outlines are made from the facts you kept. Nothing is written until you pick one.</p>
        <button type="button" className="ab-btn pri" disabled={busy !== null || liveFacts(flow).length === 0} onClick={() => void makeOutlines()}>
          {busy === "outlines" ? "Making outlines…" : "Make outlines"}
        </button>
        {liveFacts(flow).length === 0 && <span className="ab-m">There are no facts yet: go back and bring material or answer some questions.</span>}
      </>
    );
  }
  return (
    <>
      <div className="sp-shapes">
        {flow.shapes.map((shape) => (
          <button key={shape.name} type="button" aria-pressed={!mixing && picked === shape} className={`ab-card sp-shape${!mixing && picked === shape ? " on" : ""}`} onClick={() => { setPickedName(shape.name); dispatch({ type: "setMixing", on: false }); }}>
            <div className="ab-row">
              <b>{shape.name}</b>
              {!mixing && picked === shape && <span className="ab-chip a r">Picked</span>}
            </div>
            <ol>
              {shape.sections.map((section) => (
                <li key={section.title}>{section.title}</li>
              ))}
            </ol>
            <span className="ab-k">Leaves out</span>
            <span className="sp-leaves">{shape.leavesOut || "Nothing it can name."}</span>
          </button>
        ))}
      </div>
      {mix && (
        <div className="ab-card" data-tile="start-post-mix">
          <span className="ab-k a">Your outline · {plural(mix.length, "section")}</span>
          <span className="ab-m">Tap sections in the order you want them; tap one again to take it out.</span>
          <div className="ab-chips">
            {mixChoices(flow.shapes).map((section) => {
              const at = mix.findIndex((taken) => taken.title === section.title);
              return (
                <button key={section.title} type="button" aria-pressed={at >= 0} className={`ab-chip${at >= 0 ? " a" : ""}`} onClick={() => dispatch({ type: "toggleMix", title: section.title })}>
                  {at >= 0 ? `${at + 1}.` : "+"} {section.title}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="ab-btns">
        {mix ? (
          <button type="button" className="ab-btn pri" disabled={mix.length < 2} onClick={() => dispatch({ type: "useOutline", sections: mix })}>
            Use these {mix.length} sections
          </button>
        ) : (
          <button type="button" className="ab-btn pri" onClick={() => dispatch({ type: "useOutline", sections: picked.sections })}>
            Use {picked.name}
          </button>
        )}
        <button type="button" className="ab-btn ghost" onClick={() => dispatch({ type: "setMixing", on: !mixing })}>
          {mixing ? "Pick a whole shape" : "Mix sections from several"}
        </button>
        <button type="button" className="ab-btn ghost" disabled={busy !== null} onClick={() => void makeOutlines()}>
          Another shape
        </button>
      </div>
      <span className="ab-m">One cheap call from the same facts list, so no new facts appear.</span>
    </>
  );
}

function DraftStep({ session }: { session: EditorSession }) {
  const { flow, draftSection, busy, checkPromise: runPromise, review, dispatch } = session.startPost;
  const at = currentSection(flow);
  const outline = flow.outline ?? [];
  const states = flow.sectionStates;
  return (
    <>
      <div className="ab-list">
        {outline.map((section, index) => (
          <div key={`${section.title}-${index}`}>
            <span className={`ab-chip ${states[index] === "accepted" ? "g" : states[index] === "proposed" ? "a" : ""}`}>
              {states[index] === "accepted" ? <LineIcon name="check" size={11} /> : states[index] === "skipped" ? "–" : "§"}
              {index + 1}
            </span>
            <span>{section.title}</span>
            <span className="ab-m r">{states[index] === "accepted" ? "accepted" : states[index] === "skipped" ? "skipped" : states[index] === "proposed" ? "waiting for your decision" : section.factIds.length ? "from your facts" : "needs your answer"}</span>
          </div>
        ))}
      </div>
      {at !== null && states[at] === "todo" && (
        <div className="ab-btns">
          <button type="button" className="ab-btn pri" disabled={busy !== null} onClick={() => void draftSection(at)}>
            {busy === "section" ? "Writing…" : `Write §${at + 1}, ${outline[at].title}`}
          </button>
          <button type="button" className="ab-btn ghost" onClick={() => dispatch({ type: "skipSection" })}>
            Skip it
          </button>
        </div>
      )}
      {at !== null && states[at] === "proposed" && <p className="ab-m">§{at + 1} is on the page. Accept, tweak or reject it there.</p>}
      <span className="ab-m">The flow only proposes the next section when you accept or skip this one.</span>
      {at === null && (
        <div className="ab-card" data-tile="start-post-finish">
          <span className="ab-k g">Finish</span>
          <p>Every section is accepted or skipped. The done meter shows what is still missing; the promise check reads the draft against your sentence.</p>
          <div className="ab-btns">
            <button type="button" className="ab-btn sm pri" disabled={busy !== null || !flow.promise.trim()} onClick={() => void runPromise()}>
              {busy === "promise" ? "Checking…" : "Check the promise"}
            </button>
            <button type="button" className="ab-btn sm ghost" onClick={() => dispatch({ type: "leave" })}>
              Leave the flow
            </button>
          </div>
          {!flow.promise.trim() && <span className="ab-m">Write the promise first: it is what the check reads against.</span>}
        </div>
      )}
      {review && (
        <div className="ab-card" data-tile="start-post-review">
          <span className="ab-k">Promise check · notes, never edits</span>
          {review.ending && <p>{review.ending.delivers ? "The ending delivers the promise." : `The ending does not deliver it yet. ${review.ending.why}`}</p>}
          {review.sections.filter((note) => note.verdict === "drifting").map((note) => (
            <div key={note.anchor} className="ab-q">
              {note.anchor}: drifting. {note.why}
              {note.quote && <> “{note.quote}”</>}
            </div>
          ))}
          {review.missing.length > 0 && (
            <>
              <span className="ab-k w">The reader needs, and never gets</span>
              <ul className="sp-missing">
                {review.missing.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            </>
          )}
          {review.sections.every((note) => note.verdict !== "drifting") && review.missing.length === 0 && <p>No section drifts, and nothing is missing.</p>}
        </div>
      )}
    </>
  );
}

const TITLE: Record<Step, string> = { kind: "Pick a kind", promise: "The promise", material: "Bring your material", outline: "Pick a shape", draft: "Draft, one section at a time" };

/** What Start a post is asking the model for, as its wait is said. */
const BUSY_WORDS: Record<NonNullable<Busy>, string> = {
  facts: "Sorting your material into facts",
  question: "Thinking of the next question",
  outlines: "Making outlines from your facts",
  section: "Writing the section",
  promise: "Checking the draft against the promise",
  source: "Reading the source",
};

/** The right-hand panel: the current step, the done meter, and what went wrong when something did. */
export function StartPanel({ session }: { session: EditorSession }) {
  const { startPost, aiModel, aiReason, aiSettings, editor } = session;
  const { flow, recipe, error, busy, cancel, dispatch } = startPost;
  const [markdown, setMarkdown] = useState("");
  useEffect(() => {
    if (!editor) return;
    let timer = 0;
    const look = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setMarkdown(session.markdown()), 400);
    };
    setMarkdown(session.markdown());
    editor.on("update", look);
    return () => {
      window.clearTimeout(timer);
      editor.off("update", look);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);
  const meter = recipe ? doneMeter(recipe, markdown, startPost.review?.ending ? { delivers: startPost.review.ending.delivers } : null) : [];
  const modelStep = flow.step === "material" || flow.step === "outline" || flow.step === "draft";

  if (!flow.active) {
    return (
      <div className="sp-panel" data-tile="start-post-panel">
        <div className="ab-card">
          <b>Start a post</b>
          <p>Pick a kind, say what the reader gets, then bring material or be asked questions. Nothing is written without a source.</p>
          <button type="button" className="ab-btn sm pri" onClick={() => dispatch({ type: "begin" })}>
            Start a post
          </button>
        </div>
      </div>
    );
  }
  const step = flow.step;
  const status = stepStatuses(flow);
  return (
    <div className="sp-panel" data-tile="start-post-panel">
      <div className="sp-phonebar" aria-hidden="true">
        <span className="ab-m">
          {STEPS.indexOf(step) + 1} of 5 · {STEP_NAME[step]}
        </span>
        <FillBar fraction={(STEPS.indexOf(step) + 1) / STEPS.length} />
      </div>
      {recipe && step !== "kind" && step !== "promise" && <DoneMeter results={meter} name={recipe.name} />}
      <div className="ab-k a">{TITLE[step]}</div>
      {!aiModel && modelStep && (
        <div className="ab-card">
          <b>Start a post is off</b>
          <p>Turn the assistant on in Settings → AI to use it. The empty editor stays as it is.{aiReason ? ` ${aiReason}` : ""}</p>
          <Link href={aiSettings} className="ab-btn sm">
            Open Settings → AI
          </Link>
        </div>
      )}
      {error?.cap && (
        <div className="ab-card w" role="alert">
          <b>This month&apos;s limit is used</b>
          <p>Steps 1 and 2 still work. The interview and drafting resume next month or when you raise the cap.</p>
          <Link href="/admin/settings/ai#set-ai-cap" className="ab-btn sm ghost">
            Raise the cap
          </Link>
        </div>
      )}
      {error && !error.cap && (
        <div className="ab-card w" role="alert">
          <b>That did not work</b>
          <p>{error.message}</p>
        </div>
      )}
      {step === "kind" && <KindStep session={session} />}
      {step === "promise" && <PromiseStep session={session} />}
      {step === "material" && (
        <>
          <MaterialStep session={session} />
          <SourceReader session={session} />
        </>
      )}
      {step === "outline" && <OutlineStep session={session} />}
      {step === "draft" && <DraftStep session={session} />}
      {busy !== null && (
        <>
          <Working label={BUSY_WORDS[busy]} />
          <button type="button" className="ab-btn ghost sm" onClick={cancel}>
            Stop
          </button>
        </>
      )}
      <div className="sp-dock">
        <button type="button" className="ab-btn ghost" disabled={step === "kind"} onClick={() => dispatch({ type: "back" })}>
          Back
        </button>
        <button type="button" className="ab-btn ghost" onClick={() => dispatch({ type: "leave" })}>
          Leave
        </button>
        {status[step] === "on" && step !== "kind" && step !== "draft" && (
          <button type="button" className="ab-btn ghost" onClick={() => dispatch({ type: "skip" })}>
            Skip
          </button>
        )}
      </div>
    </div>
  );
}

/** The section being proposed, under the last block of the page (board A2, "Section 2 of 5"). */
export function StartSectionCard({ session, column }: { session: EditorSession; column: HTMLElement | null }) {
  const { startPost, editor } = session;
  const { flow, accept, dispatch, draftSection } = startPost;
  const [tweak, setTweak] = useState<string | null>(null);
  const proposal = flow.active ? flow.proposal : null;
  useEffect(() => setTweak(null), [proposal?.index]);
  const card = useRef<HTMLDivElement>(null);
  // The card stands at the end of the draft, which is often out of sight when the section arrives.
  useEffect(() => {
    card.current?.scrollIntoView({ block: "nearest" });
  }, [proposal?.index, column]);
  if (!proposal || !editor || !column) return null;
  const outline = flow.outline ?? [];
  const section = outline[proposal.index];
  const { value } = proposal;
  const facts = new Map(flow.facts.map((fact) => [fact.id, fact]));
  const from = value.sources.map((id) => facts.get(id)).filter((fact): fact is Fact => fact !== undefined);
  const lines = (tweak ?? value.markdown).split("\n");
  const body = lines.filter((line, at) => !(at === 0 && line.startsWith("## "))).join("\n").trim();
  return (
    <div ref={card} className="ab-card v sp-section" role="group" aria-label="Proposed section" data-tile="start-post-section">
      <div className="ab-row">
        <span className="sp-mk" aria-hidden="true">
          ✦
        </span>
        <b style={{ fontSize: 13 }}>
          Section {proposal.index + 1} of {outline.length} · {section?.title}
        </b>
        <span className={`ab-chip ${value.refused.length === 0 ? "g" : "w"} r`}>{value.refused.length === 0 ? "Check passed" : `${value.refused.length} held back`}</span>
      </div>
      {tweak === null ? (
        <p className="sp-section-text">
          <span className="sp-add">{body}</span>
        </p>
      ) : (
        <textarea {...areaProps("text")} className="sp-box sp-tweak" rows={8} aria-label="Edit the section before accepting" value={tweak} onChange={(event) => setTweak(event.target.value)} />
      )}
      <div className="ab-row sp-sources">
        {from.map((fact) => (
          <span key={fact.id} className="ab-chip">
            {fact.class === "answer" ? `from your answer ${fact.source.slice(1)}` : `from ${fact.path ?? (fact.class === "log" ? "the log" : "your paste")}, ${linesOf(fact)}`}
          </span>
        ))}
        {value.todos.length > 0 && (
          <span className="ab-chip w">
            {plural(value.todos.length, "gap")}: <b>TODO: you</b>
          </span>
        )}
      </div>
      {value.refused.length > 0 && (
        <p className="ab-m">
          {value.refused.length} sentence{value.refused.length === 1 ? " was" : "s were"} held back and left as a note: {value.refused.map((each) => each.why).join("; ")}.
        </p>
      )}
      <div className="ab-btns">
        <button
          type="button"
          className="ab-btn sm pri"
          onClick={() => accept(tweak ?? value.markdown)}
        >
          Accept
        </button>
        <button type="button" className="ab-btn sm ghost" onClick={() => setTweak(tweak === null ? value.markdown : null)}>
          {tweak === null ? "Tweak" : "Stop editing"}
        </button>
        <button type="button" className="ab-btn sm ghost" onClick={() => { dispatch({ type: "discardProposal" }); }}>
          Reject
        </button>
        <button type="button" className="ab-btn sm ghost" onClick={() => { dispatch({ type: "discardProposal" }); void draftSection(proposal.index); }}>
          Try again
        </button>
        <span className="ab-m r">Nothing is written until you accept</span>
      </div>
    </div>
  );
}
