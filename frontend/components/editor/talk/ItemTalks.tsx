"use client";

import { useEditorState } from "@tiptap/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { fieldProps } from "@/lib/fieldKinds";
import { linePart } from "../../../lib/editor/askCode";
import { previewChanges, type AskedPart } from "../../../lib/editor/askBlock";
import { flowParts, flowSuggestions, QUESTION_LIMIT, type FlowPart } from "../../../lib/editor/askFlow";
import { askPrompt, isPicture, lineSuggestions, type Suggestion } from "../../../lib/editor/askKinds";
import { looksLikeBoxes } from "../../../lib/editor/askSvg";
import { describeBlock } from "../../../lib/editor/blocks";
import { keepEverySentenceInstruction } from "../../../lib/editor/convert";
import type { Comparison } from "../../../lib/editor/clearer";
import { isFlowchart } from "../../../lib/editor/drawingRecipe";
import { quoted } from "../../../lib/editor/madeUp";
import { loadedRenderer } from "../../../lib/editor/renderWasm";
import { runningTextAround } from "../../../lib/editor/runningTextAround";
import { mixText, sentencesOf, togglePick, type Pick as Picked } from "../../../lib/editor/suggest";
import { answeredBy } from "../../../lib/ai/answeredBy";
import { inPost, isUndone, isWriting, textAt, versionName, type Ticks, type Turn } from "../../../lib/editor/talk";
import { Working } from "../../admin/assistant/Progress";
import { Checkbox } from "../../ui/Checkbox";
import CloseIcon from "../../ui/CloseIcon";
import ErrorNote from "../../ui/ErrorNote";
import LineIcon from "../../ui/LineIcon";
import { isAway, itemTalks, type Item, type Open } from "../extensions/itemTalks";
import { InlineMarkdown } from "../Rendered";
import type { EditorSession } from "../useEditorSession";
import { usePhoneEditor } from "../usePhoneEditor";
import { AskMenu } from "./AskMenu";
import { changedAs, nameOfItem } from "./answer";
import { focusField, isMouse } from "./focusField";
import { kindOfBlocks, PICTURE_TASKS, rewriteTask, THREE_VERSIONS } from "./itemTasks";
import type { Task } from "./task";
import { VersionFigure } from "./VersionFigure";

/**
 * The small chat under an item of the draft (board AskOnItem.html): what was asked and answered, every version, and the field that improves
 * the one that is looked at. It stands in a slot the editor leaves after the item (`extensions/itemTalks`); an item whose box is closed only
 * says that a version is ready or being written.
 */
export function ItemTalks({ session }: { session: EditorSession }) {
  const { editor } = session;
  const state = useEditorState({ editor, selector: ({ editor: e }) => itemTalks(e.state) });
  const [slots, setSlots] = useState<Record<string, HTMLElement>>({});

  // The slots are widgets the editor adds when it draws an item's box or mark; find them once it has.
  useLayoutEffect(() => {
    const found: Record<string, HTMLElement> = {};
    for (const slot of editor.view.dom.querySelectorAll<HTMLElement>("[data-talk]")) found[slot.dataset.talk ?? ""] = slot;
    setSlots((current) => {
      const isSame = Object.keys(found).length === Object.keys(current).length && Object.entries(found).every(([id, slot]) => current[id] === slot);
      return isSame ? current : found;
    });
  }, [editor, state]);

  return state.items.map((item) => {
    const slot = slots[item.id];
    if (!slot || item.gone) return null;
    const open = state.open?.id === item.id ? state.open : null;
    return createPortal(open ? <TalkBox session={session} item={item} open={open} slot={slot} /> : <Mark session={session} item={item} />, slot, item.id);
  });
}

/** What waits at an item whose box is closed. */
function Mark({ session, item }: { session: EditorSession; item: Item }) {
  const { talk } = item;
  return (
    <button type="button" className="it-mark" onClick={() => session.talks.reopen(item.id)}>
      {isWriting(talk) ? (
        <>
          <span className="dot" aria-hidden="true" />
          Writing it now
        </>
      ) : (
        <>
          <LineIcon name="star" />
          {versionName(talk.at || talk.versions.length)} is ready
        </>
      )}
    </button>
  );
}

/** A press on the box leaves the item selected, or the browser would put the cursor in the text beside it; a field still takes the focus. */
const keepSelection = (event: MouseEvent) => {
  if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
};

/** The last turns stay in sight; the ones before them are a press away. */
const SHOWN_TURNS = 2;

function TalkBox({ session, item, open, slot }: { session: EditorSession; item: Item; open: Open; slot: HTMLElement }) {
  const { talks } = session;
  const phone = usePhoneEditor();
  const [showsAll, setShowsAll] = useState(false);
  const [mix, setMix] = useState<Picked[] | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const { talk } = item;
  const posted = inPost(talk, item.now) ?? 0;
  const writing = isWriting(talk);
  const version = talk.versions[talk.at - 1];
  const settled = talks.settled[item.id];
  const decides = !writing && !settled && talk.at !== posted;
  const beside = phone ? null : open.beside;
  const name = nameOfItem(talks.parse, item.now, (block) => describeBlock(block).name);
  const cut = showsAll ? 0 : Math.max(0, talk.turns.length - SHOWN_TURNS);
  const isEmpty = isUndone(version);

  // A step that replaces the button just pressed would drop the focus to the page; the box takes it instead.
  useEffect(() => {
    const active = document.activeElement;
    if (active === null || active === document.body) box.current?.focus({ preventScroll: true });
  }, [writing, settled, talk.at]);
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest" });
  }, [talk.turns.length, writing]);
  useEffect(() => setMix(null), [talk.versions.length]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && decides && !isEmpty) {
      event.preventDefault();
      event.stopPropagation();
      talks.keep();
      return;
    }
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    if (writing) return talks.stop();
    talks.close();
    session.editor.view.focus();
  };

  return (
    <div className="it" onMouseDown={keepSelection} onKeyDown={onKeyDown} contentEditable={false}>
      <Frame session={session} item={item} slot={slot} />
      {isAway(item, { ...open, beside }) && (
        <div className="it-see">
          {beside === null ? (
            <VersionFigure markdown={textAt(talk, talk.at)} base={item.now} ticks={version?.ticks} showsGone parse={talks.parse} picked={open.part?.id} onPick={(part, focus) => pickPart(session, open, part, focus)} />
          ) : (
            <Pair session={session} item={item} left={beside} />
          )}
        </div>
      )}
      <div ref={box} className="it-box" role="group" aria-label={`Ask about this ${name.toLowerCase()}`} tabIndex={-1}>
        <div className="bh">
          <LineIcon name="star" />
          <span>{name}</span>
          <button type="button" className="x" aria-label="Close" onClick={() => (talks.close(), session.editor.view.focus())}>
            <CloseIcon size={14} />
          </button>
        </div>
        {talk.turns.length > 0 && (
          <div className="talk">
            {cut > 0 && (
              <button type="button" className="early" onClick={() => setShowsAll(true)}>
                Show {cut} earlier
              </button>
            )}
            {talk.turns.slice(cut).map((turn) => (
              <Line key={turn.id} turn={turn} step={item.step} isLast={turn === talk.turns.at(-1)} session={session} id={item.id} />
            ))}
          </div>
        )}
        {talk.versions.length > 0 && mix === null && (
          <div className="vers">
            {beside === null && <Versions item={item} at={talk.at} label="Version" onChange={talks.lookAt} />}
            {!phone && (
              <button type="button" className="k-btn" aria-pressed={beside !== null} onClick={() => talks.set({ beside: beside === null ? (talk.at > 1 ? talk.at - 1 : 0) : null })}>
                {beside === null ? "Compare" : "Stop comparing"}
              </button>
            )}
          </div>
        )}
        {mix !== null && <Mix versions={talk.versions.map(({ markdown }) => markdown)} picks={mix} onPicks={setMix} onUse={talks.mix} />}
        {decides && mix === null && version && (
          <>
            {version.ticks && <TickList ticks={version.ticks} onTick={talks.tick} />}
            {version.compared && !isEmpty && <Compared {...version.compared} />}
            {version.notes.map((note) => (
              <ErrorNote key={note} tone="warn">
                {note}
              </ErrorNote>
            ))}
            {version.lost.map((sentence) => (
              <div key={sentence} className="lost">
                <span>
                  Left out: “<InlineMarkdown markdown={sentence} />”
                </span>
                <button type="button" className="k-btn xs ghost" onClick={() => talks.putBack(sentence)}>
                  Put it back
                </button>
              </div>
            ))}
            {version.lost.length > 0 && (
              <button type="button" className="k-btn sm ghost whole" disabled={!session.aiModel} onClick={() => talks.go({ asked: "Keep every sentence", instruction: keepEverySentenceInstruction(version.lost), keepsWords: true })}>
                Try again with every sentence
              </button>
            )}
          </>
        )}
        {settled && !writing && (
          <div className="done" role="status">
            <span>{settled.said}</span>
            {settled.undo && (
              <button type="button" className="k-btn ghost" onClick={talks.undo}>
                Undo
              </button>
            )}
          </div>
        )}
        {decides && mix === null && (
          <div className="acts">
            <button type="button" className="k-btn go" disabled={isEmpty} onClick={talks.keep}>
              {talk.at > 0 ? `Keep ${versionName(talk.at).toLowerCase()}` : "Go back to yours"}
            </button>
            <button type="button" className="k-btn" onClick={talks.discard}>
              Discard
            </button>
          </div>
        )}
        <SectionNote session={session} item={item} />
        <Field session={session} item={item} open={open} name={name} />
        <Suggestions session={session} item={item} open={open} onMix={mix === null && beside === null && talk.versions.length > 1 && item.blocks.length <= 1 && canMix(session, item) ? () => setMix([]) : undefined} />
      </div>
    </div>
  );
}

/** Whether the versions are running text, whose sentences can be put together in another way. */
const canMix = (session: EditorSession, item: Item) => item.talk.versions.every(({ markdown }) => session.talks.parse(markdown).every((block) => block.type.name === "paragraph"));

function pickPart(session: EditorSession, open: Open, part: AskedPart, focus: boolean) {
  session.talks.set({ part: open.part?.id === part.id ? null : part, words: null });
  if (focus) focusField(session.editor);
}

/** The line round the item and its box. The item keeps its place and its width, so the frame is drawn outside of both. */
function Frame({ session, item, slot }: { session: EditorSession; item: Item; slot: HTMLElement }) {
  const [lead, setLead] = useState(0);
  const { from, blocks } = item;
  const { editor } = session;
  useLayoutEffect(() => {
    const first = blocks.length > 0 ? editor.view.nodeDOM(from) : null;
    if (!(first instanceof HTMLElement)) return setLead(0);
    const measure = () => {
      const { top, height } = first.getBoundingClientRect();
      setLead(height > 0 ? Math.max(0, Math.round(slot.getBoundingClientRect().top - top)) : 0);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    for (let node: Element | null = first; node && node !== slot; node = node.nextElementSibling) watch.observe(node);
    watch.observe(slot);
    return () => watch.disconnect();
  }, [editor, from, blocks, slot]);
  return <div className="it-frame" aria-hidden="true" style={{ "--lead": `${lead}px` } as CSSProperties} />;
}

function Line({ turn, step, isLast, session, id }: { turn: Turn; step?: string; isLast: boolean; session: EditorSession; id: string }) {
  const { talks } = session;
  const by = turn.by && answeredBy([...(turn.by.started ? [turn.by.started] : []), turn.by.model]);
  return (
    <>
      <div className="me">
        {turn.about && <small>{turn.about}</small>}
        {turn.asked}
      </div>
      {turn.state === "writing" ? (
        <div className="now">
          <Working label={step ?? "Writing it now"} />
          <button type="button" className="k-btn xs ghost" onClick={talks.stop}>
            Stop
          </button>
        </div>
      ) : turn.state === "failed" ? (
        <ErrorNote>
          {turn.said}
          {isLast && talks.canAskAgain(id) && (
            <button type="button" className="k-btn xs ghost" onClick={talks.again}>
              Ask again
            </button>
          )}
        </ErrorNote>
      ) : (
        turn.said && (
          <p className="ai" role={isLast ? "status" : undefined}>
            <InlineMarkdown markdown={turn.said} />
          </p>
        )
      )}
      {by && <small className="by">{by}</small>}
    </>
  );
}

/** Every version by its number, the author's own first. */
function Versions({ item, at, label, onChange }: { item: Item; at: number; label: string; onChange: (at: number) => void }) {
  const { talk, adds } = item;
  const first = adds && talk.yours === "" ? 1 : 0;
  return (
    <div className="seg" role="group" aria-label={label}>
      {Array.from({ length: talk.versions.length + 1 - first }, (_, index) => index + first).map((number) => (
        <button key={number} type="button" aria-pressed={number === at} aria-label={versionName(number)} onClick={() => onChange(number)}>
          {number || "Yours"}
        </button>
      ))}
    </div>
  );
}

/** Two versions in the item's place, each with its own choice. A side marks only what the other one lacks. */
function Pair({ session, item, left }: { session: EditorSession; item: Item; left: number }) {
  const { talks } = session;
  const { talk } = item;
  const [one, two] = [textAt(talk, left), textAt(talk, talk.at)];
  const isText = kindOfBlocks(talks.parse(two)) === "text";
  const side = (markdown: string, base: string, at: number, label: string, onChange: (at: number) => void) => (
    <div className="side">
      <Versions item={item} at={at} label={label} onChange={onChange} />
      <div className="see">
        <VersionFigure markdown={markdown} base={base} ticks={talk.versions[at - 1]?.ticks} showsGone={false} parse={talks.parse} />
      </div>
    </div>
  );
  return (
    <div className={isText ? "pair w" : "pair"}>
      {side(one, two, left, "Compared with", (beside) => talks.set({ beside }))}
      {side(two, one, talk.at, "Version", (at) => talks.lookAt(at))}
    </div>
  );
}

function TickList({ ticks, onTick }: { ticks: Ticks; onTick: (change: number, on: boolean) => void }) {
  const preview = useMemo(() => previewChanges(loadedRenderer(), ticks, new Set(ticks.on)), [ticks]);
  return (
    <div className="ticks">
      {ticks.changes.map(({ words }, index) => {
        const held = preview?.held.has(index) ?? false;
        const strange = ticks.notSaid[index] ?? [];
        return (
          <Checkbox key={index} checked={ticks.on.includes(index) && !held} disabled={held} onChange={(on) => onTick(index, on)}>
            <span>
              {words}
              {held && <small>needs one that is not ticked</small>}
              {strange.length > 0 && <small className="warn">{quoted(strange)} {strange.length > 1 ? "are" : "is"} not in the text around it. Check it.</small>}
            </span>
          </Checkbox>
        );
      })}
      {!preview && ticks.on.length > 0 && <ErrorNote tone="warn">What is left cannot be drawn. Tick one of them again.</ErrorNote>}
    </div>
  );
}

const BESIDE_YOURS = { better: "Compared with yours:", same: "About as clear as yours.", worse: "Yours may be the clearer one:" };
const MOST_LISTED = 2;
const listed = (points: string[]) =>
  `${points.slice(0, MOST_LISTED).map((point) => `“${point.replace(/\.$/, "")}”`).join(" and ")}${points.length > MOST_LISTED ? `, and ${points.length - MOST_LISTED} more` : ""}`;

/** What a reader who saw both versions said. */
function Compared({ verdict, why, wrong, gained, missing }: Comparison) {
  return (
    <>
      <p className="note">{verdict === "better" && gained.length > 0 ? `Compared with yours, it now also shows ${listed(gained)}.` : `${BESIDE_YOURS[verdict]} ${why}`}</p>
      {missing.length > 0 && <p className="note">Still only in the text: {listed(missing)}.</p>}
      {wrong.length > 0 && <ErrorNote tone="warn">Check this before you keep it: {wrong.join(" ")}</ErrorNote>}
    </>
  );
}

/** One more version, made of sentences the author taps in the order they want. */
function Mix({ versions, picks, onPicks, onUse }: { versions: string[]; picks: Picked[]; onPicks: (picks: Picked[] | null) => void; onUse: (markdown: string) => void }) {
  return (
    <div className="mix">
      <p className="note">Tap sentences in the order you want them.</p>
      {versions.map((version, number) => (
        <div key={number} className="row">
          <b>{number + 1}</b>
          {sentencesOf(version).map((sentence, index) => {
            const order = picks.findIndex((pick) => pick.version === number && pick.sentence === index);
            return (
              <button key={index} type="button" className={`k-chip${order >= 0 ? " on" : ""}`} aria-pressed={order >= 0} onClick={() => onPicks(togglePick(picks, { version: number, sentence: index }))}>
                {order >= 0 && <b>{order + 1}</b>} <InlineMarkdown markdown={sentence} />
              </button>
            );
          })}
        </div>
      ))}
      <div className="acts">
        <button type="button" className="k-btn go" disabled={picks.length === 0} onClick={() => onUse(mixText(versions, picks))}>
          Make it a version
        </button>
        <button type="button" className="k-btn" onClick={() => onPicks(null)}>
          Back
        </button>
      </div>
    </div>
  );
}

/** A figure can only be judged by the text it stands in, which a setting may keep from the assistant. */
function SectionNote({ session, item }: { session: EditorSession; item: Item }) {
  const { assist } = session.editor.storage.bridge;
  // The bridge is not React state, so what was just allowed is remembered here for the box to say so at once.
  const [said, setSaid] = useState<string | null>(null);
  const isFigure = item.blocks.length === 1 && changedAs(session.talks.parse, item.now) !== null;
  if (!isFigure || (!assist.hidesSection && !said)) return null;
  if (said) return <p className="note" role="status">{said}</p>;
  return (
    <div className="done">
      <span>It sees only this, not the text around it, so it can only guess what is missing.</span>
      <button
        type="button"
        className="k-btn xs ghost"
        onClick={() =>
          assist.showSection().then(
            () => setSaid("It reads the section too from now on. Settings → AI turns that off again."),
            (error: unknown) => assist.failed(error),
          )
        }
      >
        Let it read this section
      </button>
    </div>
  );
}

const toneOf = (part: AskedPart) => ({ "--c": `var(--${"tone" in part ? part.tone : "vio"})` }) as CSSProperties;

function Field({ session, item, open, name }: { session: EditorSession; item: Item; open: Open; name: string }) {
  const { talks } = session;
  const { part, words, wants } = open;
  const [line, setLine] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const writing = isWriting(item.talk);
  const unavailable = session.aiModel ? null : (session.aiReason ?? "No model is set up");

  // With a mouse the keyboard is at hand; on a touch screen it would cover what is asked about.
  useEffect(() => {
    if (isMouse()) field.current?.focus({ preventScroll: true });
  }, [part, words, wants]);
  useEffect(() => {
    if (wants?.line) setLine(wants.line);
  }, [wants]);

  const send = () => {
    const typed = line.trim();
    if (!typed || writing || unavailable) return;
    setLine("");
    talks.go(wants ? wants.task(typed) : { asked: typed });
  };
  const token = wants?.label ?? part?.name ?? (words ? `“${words}”` : null);
  const figure = changedAs(talks.parse, textAt(item.talk, item.talk.at));
  const placeholder =
    unavailable ?? wants?.placeholder ?? (token ? "What should change?" : item.talk.at > 0 ? `What next for version ${item.talk.at}?` : item.adds ? "Say what to add" : figure === "flow" ? "Tap a box, or ask" : figure ? askPrompt(figure) : "Change it, or ask about it");
  return (
    <form
      className="it-in"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      {token && (
        <button type="button" className="tok" style={part && !wants ? toneOf(part) : undefined} aria-label={`Not about ${token}`} onClick={() => talks.set(wants ? { wants: null } : { part: null, words: null })}>
          <span>{token}</span> <CloseIcon size={11} />
        </button>
      )}
      <input
        {...fieldProps("chat")}
        ref={field}
        value={line}
        maxLength={wants ? undefined : QUESTION_LIMIT}
        disabled={unavailable !== null}
        aria-label={wants ? wants.label : `Ask about this ${name.toLowerCase()}`}
        placeholder={placeholder}
        onChange={(event) => setLine(event.target.value)}
      />
      <button type="submit" className="go" aria-label="Send" disabled={!line.trim() || writing}>
        <LineIcon name="up" />
      </button>
    </form>
  );
}

type Chip = { label: string; why?: string | null; run: () => void };

/** What is worth asking of this item, read from the item itself, and the rest of what can be done with it. */
function Suggestions({ session, item, open, onMix }: { session: EditorSession; item: Item; open: Open; /** Set when the versions' sentences can be put together. */ onMix?: () => void }) {
  const { talks, editor } = session;
  const [menuAt, setMenuAt] = useState<HTMLElement | null>(null);
  const { talk, blocks } = item;
  const shown = textAt(talk, talk.at);
  const part = open.part;
  const found = useMemo((): { suggestions: Suggestion[]; parts: FlowPart[] } | null => {
    const figure = changedAs(talks.parse, shown);
    if (figure === null) return null;
    if (figure !== "flow") return { suggestions: lineSuggestions(figure, shown, figure === "code" ? "" : runningTextAround(editor.state.doc, item.from), part && "line" in part ? part : null), parts: [] };
    const read = loadedRenderer().editFlow(shown);
    if (!("ok" in read)) return { suggestions: [], parts: [] };
    const parts = flowParts(read.ok.spec, read.ok.drawn.wide.edges);
    return { suggestions: flowSuggestions(read.ok.spec, parts, part?.id ?? null), parts };
  }, [talks.parse, shown, part, editor, item.from]);

  if (isWriting(talk) || open.wants || session.aiModel === null) return null;
  const doing = (task: Task): Chip => ({ label: task.asked, run: () => talks.go(task) });
  const kind = kindOfBlocks(blocks);
  const chips: Chip[] = found
    ? [
        ...found.suggestions.map((one) => ({ label: one.ask, why: one.why, run: () => (one.tool ? withTool(session, item, one.tool, part) : talks.go({ asked: one.ask }, found.parts.find(({ id }) => id === one.part))) })),
        ...recipeChip(shown, changedAs(talks.parse, shown), part).map(({ label, why, task }) => ({ label, why, run: () => talks.go(task) })),
      ]
    : kind === "image"
      ? PICTURE_TASKS.map(doing)
      : kind === "text"
        ? [...(onMix ? [{ label: "Mix the versions", run: onMix }] : []), doing(THREE_VERSIONS), ...(["Shorten", "Rewrite", "Expand", "Fix tone"] as const).map((action) => doing(rewriteTask(action)))]
        : [];
  return (
    <div className="it-sugs" data-cloud="">
      {chips.map(({ label, why, run }) => (
        <button key={label} type="button" className="sug" onClick={run}>
          {label}
          {why && <small>{why}</small>}
        </button>
      ))}
      {kind && (
        <button type="button" className="sug all" aria-haspopup="menu" aria-expanded={menuAt !== null} onClick={(event) => setMenuAt(menuAt ? null : event.currentTarget)}>
          More <LineIcon name="unfold" size={12} />
        </button>
      )}
      {menuAt && kind && <AskMenu session={session} item={item} kind={kind} anchor={menuAt} onClose={() => setMenuAt(null)} />}
    </div>
  );
}

/** The tool's own card comes up at the end of the block, where the box is. */
function withTool(session: EditorSession, item: Item, tool: NonNullable<Suggestion["tool"]>, part: AskedPart | null) {
  const line = part && "line" in part ? part.line - linePart(0).line : null;
  session.talks.close();
  session.editor.storage.bridge.codeTool(tool, item.from, line);
}

/** What is offered for a drawing that could be stored as its boxes and arrows, and is not. */
function recipeChip(source: string, name: string | null, part: AskedPart | null): { label: string; why: string; task: Task }[] {
  if (part || !name) return [];
  if (isPicture(name) && looksLikeBoxes(source)) return [{ label: "Make each box tappable", why: "Writes down its boxes and arrows, and shows both versions", task: { asked: "Make each box tappable", recipe: true } }];
  if (name === "mermaid" && isFlowchart(source)) return [{ label: "Turn it into boxes and arrows", why: "To animate it, and you compare both first", task: { asked: "Turn it into boxes and arrows", recipe: true } }];
  return [];
}
