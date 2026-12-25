"use client";

/**
 * Follows the assistant's run in the open draft and shows it, as the board "Assistant: motion and presence" draws it
 * (docs/redesign/AgentMotion.dc.html, docs/AGENT-PLAN.md §32). The run itself is the shared thread's; this only rings, marks,
 * moves and says what its actions do, and passes on Pause, Resume, Stop and Undo run.
 */

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useAssistantThread } from "../../admin/assistant/AssistantProvider";
import { nowDoing } from "../../admin/assistant/RunLine";
import { pauseRun, resumeRun } from "../../../lib/agent/client";
import { openAssistant } from "../../../lib/agent/dock";
import { changesOf, listJournal, undoChange, undoMany, type Change, type JournalEntry } from "../../../lib/agent/journal";
import { reworded } from "../../../lib/agent/reworded";
import { isGoing, waitingForOwner, type RunView } from "../../../lib/agent/reducer";
import { blocksOf, findPassage, headingOf, plainBlocks, textMap, wordsChanged, type Placed } from "../../../lib/agent/presence/blocks";
import { followDraft, onPresence, tellPresence } from "../../../lib/agent/presence/bus";
import { isCallOf } from "../../../lib/agent/presence/written";
import { diffBlocks, touched, type BlockDiff } from "../../../lib/agent/presence/diff";
import { BATCH_OVER, DWELL_MS, LEAD_MS, PresenceQueue } from "../../../lib/agent/presence/queue";
import { presenceSettings } from "../../../lib/agent/presence/settings";
import { registerStage } from "../../../lib/agent/presence/stage";
import { TARGETS, targetOf } from "../../../lib/agent/presence/targets";
import { announcementOf, changeSentence, doingWords, stopWords, type Phase, type Press } from "../../../lib/agent/presence/words";
import { cents, stepLabel } from "../../../lib/agent/steps";
import type { ToolCall } from "../../../lib/agent/wire";
import { runAction } from "../../../lib/actions/registry";
import { describeBlock } from "../../../lib/editor/blocks";
import { isLayerOpen } from "../../../lib/leaveMotion";
import { motionIsReduced } from "../../../lib/motion";
import { DURATION_MS } from "../../../lib/motionTokens";
import { diffWords } from "../../../lib/editor/wordDiff";
import { presence, stepOf, wordsOf, type Marked } from "../extensions/presence";
import type { EditorSession } from "../useEditorSession";
import { glideFrom, lookAt, showFor } from "./motion";
import type { CursorHandle } from "./PresenceCursor";
import { useWriting } from "./useWriting";
import { failureWords } from "../../../lib/failureWords";

/** The one tool that changes a draft's words; its arguments say where before it runs. */
const REWRITE_TOOL = "docs.replace_text";
/** How long a reduced-motion outline and a flash of the accepted or undone words stay. */
const OUTLINE_MS = 600;
/** How long the editor is given to take a save in after it was asked to look. */
const ARRIVAL_MS = 3000;
/** Between one block of an undo and the next, newest first (the board's 45 ms). */
const UNDO_STAGGER_MS = 45;

/** Kept while the app is open, so moving between drafts neither forgets a run nor brings a dismissed banner back. */
const watched = new Set<string>();
/** Questions seen before their run had an id: a quick run can be over by the next frame the screen draws. */
const askedHere = new Set<number>();
const dismissed = new Set<string>();

type Undo = {
  run: string;
  phase: Phase;
  /** What was taken back, so "Redo run" can put it in again; oldest first. */
  taken: string[];
  blockPos?: number;
};

type Rewrite = { slug: string; quote: string; replacement: string };

function rewriteOf(call: ToolCall): Rewrite | null {
  if (call.tool !== REWRITE_TOOL) return null;
  const { slug, quote, replacement } = (call.args ?? {}) as Partial<Rewrite>;
  return typeof slug === "string" && typeof quote === "string" && typeof replacement === "string" ? { slug, quote, replacement } : null;
}

/** The rewrites of one draft that wait for the owner, oldest first. */
const rewritesOn = (view: RunView, slug: string) =>
  waitingForOwner(view).flatMap((item) => {
    const rewrite = rewriteOf(item.call);
    return rewrite?.slug === slug ? [{ item, rewrite }] : [];
  });

const verbOf = ({ quote, replacement }: Rewrite) => (!replacement.trim() ? "Removing" : replacement.includes(quote) ? "Adding to" : "Rewriting");

const blockName = (block: Placed) => describeBlock(block.node).name.toLowerCase();

/** What counts as an edit of ours in the journal for one draft. */
const onDraft = (entry: JournalEntry, slug: string) => entry.target_kind === "document" && entry.target_id === slug;

const reshapesTree = (entry: JournalEntry) => Boolean(entry.after.drafts || entry.after.placements || entry.after.title || entry.before.document || entry.after.series);

export function usePresence(session: EditorSession, cursor: RefObject<CursorHandle | null>, phone: boolean) {
  const thread = useAssistantThread();
  const { editor } = session;
  const slug = session.initial.slug;
  const bots = thread.turns.filter((turn) => turn.role === "bot");
  const turn = bots.at(-1);
  const view: RunView | undefined = turn?.view;
  const runId = view?.runId;
  const runNumber = bots.length;
  if (turn && view && !runId && view.status === "streaming") askedHere.add(turn.id);
  if (runId && view && (isGoing(view) || askedHere.has(turn!.id))) watched.add(runId);
  const isWatched = Boolean(runId && watched.has(runId) && !dismissed.has(runId));

  const [pausedBy, setPausedBy] = useState<null | { by: "you" | "typing"; where?: string }>(null);
  const [changes, setChanges] = useState(0);
  const [batch, setBatch] = useState(0);
  /** While the ring round a large arrival is up, the queue's own clearing leaves it. */
  const groupRinged = useRef(false);
  const [doing, setDoing] = useState<string | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [playing, setPlaying] = useState(false);
  const [said, setSaid] = useState("");
  const [, redraw] = useState(0);
  useEffect(() => (slug && isWatched ? followDraft(slug) : undefined), [slug, isWatched]);

  // Read by listeners that outlive a render.
  const now = useRef({ session, thread, view, runId, turn, isWatched, phone });
  useEffect(() => {
    now.current = { session, thread, view, runId, turn, isWatched, phone };
  });

  const say = useCallback((text: string) => setSaid(text), []);

  const queue = useRef<PresenceQueue | null>(null);
  queue.current ??= new PresenceQueue(
    () => presenceSettings().fast,
    (size) => setBatch(size),
    (busy) => setPlaying(busy),
  );

  const pointing = useCallback(
    (element: HTMLElement) => {
      const settings = presenceSettings();
      if (!settings.pointer || settings.fast || motionIsReduced() || now.current.phone || !window.matchMedia("(pointer: fine)").matches) return;
      cursor.current?.moveTo(element);
    },
    [cursor],
  );

  // ── the words of a change while the model writes them ──
  const stepAside = useRef<number | undefined>(undefined);
  const pointAndStepAside = useCallback(
    (element: HTMLElement) => {
      pointing(element);
      window.clearTimeout(stepAside.current);
      // The new words arrive under the pointer, so once it has shown where, it leaves them readable.
      stepAside.current = window.setTimeout(() => cursor.current?.hide(), LEAD_MS + DWELL_MS.block);
    },
    [pointing, cursor],
  );
  useEffect(() => () => window.clearTimeout(stepAside.current), []);
  const { finish: finishWriting, finishCall, finishAll, draw: drawWriting } = useWriting({ session, view, runId, isWatched, isPaused: pausedBy !== null, onShown: pointAndStepAside, onDoing: setDoing });

  // ── looking for what the run saved ──
  const arrivals = useRef<(() => void)[]>([]);
  const mode = useRef<"assist" | "undo">("assist");
  const accepted = useRef(false);
  const lookAgain = useCallback(
    () =>
      new Promise<void>((resolve) => {
        if (!slug) return resolve();
        const done = () => {
          window.clearTimeout(timer);
          arrivals.current = arrivals.current.filter((other) => other !== done);
          resolve();
        };
        const timer = window.setTimeout(done, ARRIVAL_MS);
        arrivals.current.push(done);
        tellPresence({ t: "check", slug });
      }),
    [slug],
  );

  const proposed = useRef<{ id: string; turn: number; number: number } | null>(null);
  /** Counts up when the draft may have room for the next waiting change. */
  const [offers, setOffers] = useState(0);

  // ── what came in ──
  useEffect(() => {
    if (!editor || !slug) return;
    let before: { blocks: Placed[]; tops: number[]; title: string; summary: string } | null = null;
    let incoming = { title: "", summary: "" };

    const topOf = (pos: number): number => {
      const dom = editor.view.nodeDOM(pos);
      return dom instanceof HTMLElement ? dom.getBoundingClientRect().top : 0;
    };

    const later = (ms: number, act: () => void) => window.setTimeout(() => !editor.isDestroyed && act(), ms);

    /** `seen`: its words were watched being written, so they stay where they are instead of fading in again. */
    function show(was: Placed[], tops: number[], diff: BlockDiff, seen: boolean) {
      const blocks = blocksOf(editor!.state.doc);
      const undoing = mode.current === "undo";
      const still = motionIsReduced();
      const marked: Marked[] = [];
      const passing: string[] = [];
      const landed = [...diff.changed.map((pair) => pair.to), ...diff.inserted, ...diff.moved.map((pair) => pair.to)].sort((a, b) => a - b);
      if (undoing) presence.clear(editor!);

      // The words that changed stay marked until the banner is dismissed or the block is edited.
      if (!undoing && !accepted.current) {
        for (const { from, to } of diff.changed) {
          const block = blocks[to];
          const map = textMap(block.node, block.from);
          const ops = diffWords(was[from].text, map.text);
          const total = ops.reduce((sum, op) => sum + (op.op === "ins" ? wordsOf(op.text).length : 0), 0);
          let at = 0;
          let word = 0;
          for (const op of ops) {
            if (op.op === "del") marked.push({ kind: "gone-words", pos: map.at.slice(at).find((pos) => pos >= 0) ?? block.to - 1, text: op.text });
            else if (op.op === "keep") at += op.text.length;
            else {
              for (const piece of wordsOf(op.text)) {
                const places = map.at.slice(at, at + piece.length).filter((pos) => pos >= 0);
                if (places.length > 0) marked.push({ kind: "words", from: places[0], to: places[places.length - 1] + 1, step: seen ? undefined : stepOf(word, total) });
                at += piece.length;
                word += 1;
              }
            }
          }
        }
        for (const index of diff.inserted) marked.push({ kind: "added-block", span: blocks[index], label: blockName(blocks[index]) });
      }

      // A block that is gone shrinks away where it was; an undo takes back the newest first.
      diff.removed.forEach((from, order) => {
        const following = diff.kept.find((pair) => pair.from > from);
        const id = `gone-${from}-${Date.now()}`;
        passing.push(id);
        marked.push({ kind: "gone-block", pos: following ? blocks[following.to].from : editor!.state.doc.content.size, text: was[from].text.slice(0, 160), id });
        if (undoing) later(order * UNDO_STAGGER_MS, () => editor!.view.dom.querySelectorAll(".pr-gone").forEach((gone) => gone.classList.add("leave")));
      });

      if (undoing || accepted.current || still) {
        const tone = still ? "outline" : undoing ? "undo" : "accept";
        const order = undoing ? [...landed].reverse() : landed;
        order.forEach((index, place) => marked.push({ kind: "flash", span: blocks[index], delay: undoing && !still ? place * UNDO_STAGGER_MS : 0, tone }));
        later(OUTLINE_MS + order.length * UNDO_STAGGER_MS, () => presence.drop(editor!, ["flash"]));
      }

      presence.ring(editor!, null);
      cursor.current?.hide();
      presence.mark(editor!, marked);
      // The struck line goes once it has closed up.
      if (passing.length > 0) later(DURATION_MS.slow + (undoing ? passing.length * UNDO_STAGGER_MS : 0), () => presence.drop(editor!, passing));

      for (const pair of [...diff.kept, ...diff.moved]) {
        const dom = editor!.view.nodeDOM(blocks[pair.to].from);
        if (dom instanceof HTMLElement) glideFrom(dom, tops[pair.from]);
      }

      const many = touched(diff);
      if (many > BATCH_OVER && !undoing) {
        const first = blocks[landed[0] ?? 0];
        const last = blocks[landed.at(-1) ?? 0];
        setBatch(many);
        groupRinged.current = true;
        presence.ring(editor!, { from: first.from, to: last.to, still });
        later(1000, () => {
          groupRinged.current = false;
          setBatch(0);
          presence.ring(editor!, null);
        });
      }
      const at = landed[0];
      if (at !== undefined) {
        const dom = editor!.view.nodeDOM(blocks[at].from);
        if (dom instanceof HTMLElement) lookAt(dom);
      }
      if (undoing) return;
      if (accepted.current) return say("Change accepted.");
      if (many > BATCH_OVER) return say(`Applying ${many} changes.`);
      const first =
        diff.moved.length > 0 ? { kind: "moved" as const, index: diff.moved[0].to }
        : diff.inserted.length > 0 ? { kind: "inserted" as const, index: diff.inserted[0] }
        : diff.changed.length > 0 ? { kind: "changed" as const, index: diff.changed[0].to }
        : null;
      if (first) {
        const block = blocks[first.index];
        say(changeSentence({ kind: first.kind, block: blockName(block), section: block.type === "heading" ? undefined : headingOf(blocks, first.index), title: first.kind === "moved" && block.type === "heading" ? block.text : undefined }));
      } else if (diff.removed.length > 0) {
        say(changeSentence({ kind: "removed", block: blockName(was[diff.removed[0]]), section: headingOf(was, diff.removed[0]) }));
      }
    }

    return onPresence((event) => {
      if (event.t === "journal" && event.from === "card" && event.run === now.current.runId) {
        mode.current = "undo";
        void lookAgain().then(() => (mode.current = "assist"));
        return;
      }
      if ((event.t !== "arriving" && event.t !== "arrived") || event.slug !== slug || event.by !== "the assistant") return;
      if (event.t === "arriving") {
        // The assistant's own change is not the owner typing: the one drawn is taken off and drawn again where its passage is after.
        if (proposed.current) {
          proposed.current = null;
          presence.propose(editor, null);
        }
        const blocks = blocksOf(editor.state.doc);
        const { fields } = now.current.session;
        before = { blocks, tops: blocks.map((block) => topOf(block.from)), title: fields.title, summary: fields.summary };
        incoming = { title: event.title, summary: event.summary };
        return;
      }
      setOffers((n) => n + 1);
      if (!before) return;
      const was = before;
      before = null;
      // A run this editor never saw working is taken in without motion: it may have finished long ago.
      if (now.current.isWatched) {
        const made = now.current.view?.steps.filter((step) => step.state !== "running") ?? [];
        const seen = finishWriting((item) => made.some((step) => isCallOf(item, step.call)));
        show(was.blocks, was.tops, diffBlocks(was.blocks, blocksOf(editor.state.doc)), seen);
        // The next change of the same answer is drawn again where its passage is now.
        drawWriting();
        if (incoming.title !== was.title) showFor(document.querySelector<HTMLElement>(".ed-ws .ed-title"), "pr-named", OUTLINE_MS);
        if (incoming.summary !== was.summary) showFor(document.querySelector<HTMLElement>(".ed-ws .ed-dek"), "pr-named", OUTLINE_MS);
      }
      accepted.current = false;
      arrivals.current.forEach((done) => done());
    });
  }, [editor, slug, cursor, lookAgain, say, finishWriting, drawWriting]);

  const knownEntries = useRef(0);
  // A new run starts clean: the last one's marks, banner and pause are over. Before the run's calls are looked at,
  // which may come with its first frame: cleaning after them would wipe the change they drew.
  useEffect(() => {
    if (!runId) return;
    knownEntries.current = 0;
    setChanges(0);
    proposed.current = null;
    setUndo((current) => (current && current.run !== runId ? null : current));
    setPausedBy(null);
    queue.current!.resume();
    if (editor && !editor.isDestroyed && now.current.view && isGoing(now.current.view)) presence.clear(editor);
  }, [runId, editor]);

  // ── the run's own calls: ring the block before its change shows ──
  const seen = useRef(new Set<string>());
  const settled = useRef(new Map<string, () => void>());

  useEffect(() => {
    if (!editor || !view) return;
    // Calls answered since the last frame.
    for (const step of view.steps) {
      if (step.state !== "running") {
        settled.current.get(step.call.id)?.();
        settled.current.delete(step.call.id);
      }
    }
    const held = proposed.current;
    if (held && !view.pending.some((item) => item.call.id === held.id)) {
      // Allowed, here or in the panel: its words arrive as accepted. Otherwise it was refused and nothing changes.
      if (view.steps.some((step) => step.call.id === held.id)) accepted.current = true;
      proposed.current = null;
      if (!presence.state(editor.state).proposal?.stale) presence.propose(editor, null);
    }
    if (!isWatched) return;

    const justWritten = new Set(waitingForOwner(view).flatMap(({ call }) => (finishCall(call) ? [call.id] : [])));
    // One change at a time is drawn in the draft: the first that waits and whose passage is there. The next follows its answer.
    const waiting = rewritesOn(view, slug);
    const drawn = presence.state(editor.state).proposal;
    if (drawn && proposed.current && drawn.waiting !== waiting.length) presence.propose(editor, { ...drawn, waiting: waiting.length });
    for (const { item, rewrite } of proposed.current || drawn?.stale ? [] : waiting) {
      const blocks = blocksOf(editor.state.doc);
      const quote = plainBlocks(session.renderer.parse(rewrite.quote));
      const replacement = plainBlocks(session.renderer.parse(rewrite.replacement));
      const found = findPassage(blocks, quote);
      if (!found || !turn) continue;
      const block = blocks[found.first];
      proposed.current = { id: item.call.id, turn: turn.id, number: found.first + 1 };
      presence.propose(editor, {
        id: item.call.id,
        from: block.from,
        to: blocks[found.last].to,
        ops: found.first === found.last ? wordsChanged(block.node, quote, replacement) : null,
        replacement: replacement.join("\n"),
        number: found.first + 1,
        seen: justWritten.has(item.call.id),
        stale: false,
        waiting: waiting.length,
      });
      const dom = editor.view.nodeDOM(block.from);
      if (dom instanceof HTMLElement) lookAt(dom);
      break;
    }

    for (const step of view.steps) {
      const rewrite = rewriteOf(step.call);
      if (!rewrite || rewrite.slug !== slug || seen.current.has(step.call.id)) continue;
      seen.current.add(step.call.id);
      const done = new Promise<void>((resolve) => (step.state === "running" ? settled.current.set(step.call.id, resolve) : resolve()));
      queue.current!.add({
        kind: "block",
        show: (grouped) => {
          // Found when its turn comes: an earlier change may have moved it.
          const blocks = blocksOf(editor.state.doc);
          const found = findPassage(blocks, plainBlocks(now.current.session.renderer.parse(rewrite.quote)));
          if (!found) return () => undefined;
          const block = blocks[found.first];
          const verb = verbOf(rewrite);
          setDoing(`${verb} “${headingOf(blocks, found.first) ?? blockName(block)}”`);
          presence.ring(editor, { from: block.from, to: blocks[found.last].to, still: motionIsReduced(), tag: grouped ? undefined : `Assistant · ${verb.toLowerCase().replace(" to", "")}` });
          const dom = editor.view.nodeDOM(block.from);
          if (dom instanceof HTMLElement) {
            lookAt(dom);
            if (!grouped) pointing(dom);
          }
          return () => {
            setDoing(null);
            if (!editor.isDestroyed && !groupRinged.current) presence.ring(editor, null);
            cursor.current?.hide();
          };
        },
        run: async () => {
          await done;
          await lookAgain();
        },
      });
    }
  }, [editor, view, turn, isWatched, slug, session.renderer, pointing, lookAgain, cursor, finishCall, offers]);

  // ── what the run changed, from its journal ──
  const finished = view?.steps.filter((step) => step.state !== "running").length ?? 0;
  const status = view?.status;
  useEffect(() => {
    if (!runId || !isWatched || undo) return;
    const controller = new AbortController();
    void listJournal(runId, controller.signal)
      .then((entries) => {
        setChanges(changesOf(entries).filter((change) => change.inEffect).length);
        const fresh = entries.slice(knownEntries.current);
        knownEntries.current = entries.length;
        // Changes other tools made (the title, a series, a new draft): the rewrite tool's are looked for by its own step.
        if (fresh.some((entry) => onDraft(entry, slug) && entry.tool !== REWRITE_TOOL)) void lookAgain();
        if (fresh.some(reshapesTree)) {
          tellPresence({ t: "tree" });
          void now.current.session.refreshDocs();
          const made = fresh.flatMap((entry) => entry.after.drafts?.made ?? []);
          if (made.length > 0) say(`Assistant created the draft “${made[0].title}”.`);
          now.current.session.openDraftMadeForThis(fresh);
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [runId, isWatched, finished, status, undo, slug, lookAgain, say]);

  // ── pause, resume, yield ──
  const running = status === "streaming";
  // A run that ended while paused has nothing to resume; what it saved is still shown.
  useEffect(() => {
    if (status && status !== "streaming") queue.current!.resume();
  }, [status]);
  const pause = useCallback(
    (by: "you" | "typing", where?: string) => {
      const run = now.current.runId;
      if (!run || now.current.view?.status !== "streaming") return;
      setPausedBy({ by, where });
      queue.current!.pause();
      cursor.current?.hide();
      // It never writes over the owner's words; a pause of any other kind lets the sentence on screen stand.
      if (by === "typing") finishAll();
      const open = now.current.session.editor;
      if (open) presence.ring(open, null);
      void pauseRun(run).catch(() => {
        setPausedBy(null);
        queue.current!.resume();
      });
    },
    [cursor, finishAll],
  );
  const resume = useCallback(() => {
    const run = now.current.runId;
    if (!run) return;
    setPausedBy(null);
    queue.current!.resume();
    void resumeRun(run).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!editor || !running || !isWatched || pausedBy) return;
    const yieldIf = (pos: number) => {
      const ring = presence.state(editor.state).ring;
      if (!ring || pos < ring.from || pos > ring.to) return;
      pause("typing", `¶ ${editor.state.doc.resolve(Math.min(ring.from + 1, editor.state.doc.content.size)).index(0) + 1}`);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key.length === 1 || event.key === "Backspace" || event.key === "Delete" || event.key === "Enter") yieldIf(editor.state.selection.from);
    };
    const onPointer = (event: PointerEvent) => {
      const found = editor.view.posAtCoords({ left: event.clientX, top: event.clientY });
      if (found) yieldIf(found.pos);
    };
    const dom = editor.view.dom;
    dom.addEventListener("keydown", onKey, true);
    dom.addEventListener("pointerdown", onPointer, true);
    return () => {
      dom.removeEventListener("keydown", onKey, true);
      dom.removeEventListener("pointerdown", onPointer, true);
    };
  }, [editor, running, isWatched, pausedBy, pause]);

  // Esc pauses, as the banner says, unless a dialog, a menu or a one-line field is there to be closed first. Heard before
  // the editor, which would otherwise take Esc to select the block.
  useEffect(() => {
    if (!running || !isWatched || pausedBy) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.target instanceof HTMLInputElement) return;
      if (isLayerOpen("[aria-modal='true'], .ed-scrim, [role='menu'], [role='listbox']")) return;
      event.preventDefault();
      event.stopPropagation();
      pause("you");
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [running, isWatched, pausedBy, pause]);

  // ── browser actions: ringed, then run ──
  useEffect(() => {
    return registerStage(
      (action, args, perform, stopped) =>
        new Promise((resolve) => {
          const target = TARGETS[action];
          const heading = action === "editor.goTo";
          if (!target && !heading) return resolve(perform());
          let element: HTMLElement | null = null;
          queue.current!.add({
            kind: target?.kind ?? "block",
            dropped: () => resolve(stopped),
            show: (grouped) => {
              element = target ? targetOf(action, args) : null;
              if (!element) return () => undefined;
              const rung = element;
              lookAt(rung);
              rung.classList.add("pr-ring", "pr-ring-el");
              if (!grouped) pointing(rung);
              return () => {
                rung.classList.remove("pr-ring", "pr-ring-el");
                cursor.current?.hide();
              };
            },
            run: () => {
              const result = perform();
              resolve(result);
              if (target?.bumps) showFor(targetOf(action, args) ?? element, "k-bump", 500);
              const open = now.current.session.editor;
              if (heading && open) {
                const at = open.state.selection.$from;
                const from = at.depth > 0 ? at.before(1) : open.state.selection.from;
                const node = open.state.doc.nodeAt(from);
                if (node) {
                  presence.ring(open, { from, to: from + node.nodeSize, still: motionIsReduced() });
                  window.setTimeout(() => !open.isDestroyed && presence.ring(open, null), OUTLINE_MS);
                }
              }
            },
          });
        }),
    );
  }, [pointing, cursor]);

  // ── a proposed change, answered in the draft ──
  useEffect(() => {
    if (!editor) return;
    editor.storage.presence.presses = {
      accept: (id) => {
        const held = proposed.current;
        if (held?.id === id) void now.current.thread.decide(held.turn, id, true);
      },
      acceptAll: () => {
        const { thread: asked, view: open, turn: of } = now.current;
        if (!open || !of) return;
        void (async () => {
          for (const { item } of rewritesOn(open, slug)) {
            const { empty, words } = reworded(item.call);
            if (!empty && !(await asked.decide(of.id, item.call.id, true, words))) return;
          }
        })();
      },
      discard: (id) => {
        const held = proposed.current;
        if (held?.id === id && !presence.state(editor.state).proposal?.stale) void now.current.thread.decide(held.turn, id, false);
        presence.propose(editor, null);
        setOffers((n) => n + 1);
      },
      again: () => {
        presence.propose(editor, null);
        setOffers((n) => n + 1);
        void now.current.session.sendChat("I changed that paragraph. Read it again and propose the change once more.");
      },
    };
    // Typing in the block a change waits for makes it out of date: it is refused, so it never lands over the owner's words.
    let refused: string | null = null;
    const onTransaction = () => {
      const stale = presence.state(editor.state).proposal;
      const held = proposed.current;
      if (!stale?.stale || !held || held.id !== stale.id || refused === stale.id) return;
      refused = stale.id;
      // After this transaction: the answer redraws the card.
      window.setTimeout(() => {
        void now.current.thread.decide(held.turn, held.id, false);
        proposed.current = null;
        say(`Edit to paragraph ${held.number} not applied: you changed it.`);
      }, 0);
    };
    const onKey = (event: KeyboardEvent) => {
      const open = presence.state(editor.state).proposal;
      if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey) || !open || open.stale) return;
      event.preventDefault();
      event.stopPropagation();
      editor.storage.presence.presses?.accept(open.id);
    };
    editor.on("transaction", onTransaction);
    editor.view.dom.addEventListener("keydown", onKey, true);
    return () => {
      editor.off("transaction", onTransaction);
      if (!editor.isDestroyed) editor.view.dom.removeEventListener("keydown", onKey, true);
    };
  }, [editor, say, slug]);

  // ── undo and redo the run ──
  const undoRun = useCallback(async () => {
    const run = now.current.runId;
    if (!run) return;
    const number = runNumber;
    const step = (at: number, of: number, taken: string[] = []) => setUndo({ run, taken, phase: { kind: "undoing", run: number, at, of } });
    step(0, 1);
    try {
      // What the owner typed is saved first, so the server sees it and leaves that change alone.
      if (now.current.session.unsaved && now.current.session.autosaves) await now.current.session.persist(undefined, true);
      const entries = await listJournal(run);
      const inEffect = changesOf(entries).filter((change) => change.inEffect && change.canUndo);
      let at = 0;
      step(0, inEffect.length);
      const { done, skipped } = await undoMany(inEffect, async (head) => {
        step((at += 1), inEffect.length);
        return undoChange(head);
      });
      mode.current = "undo";
      await lookAgain();
      mode.current = "assist";
      tellPresence({ t: "journal", run, from: "banner" });
      const kept = skipped.length > 0 ? keptBlock(entries, skipped[0].change) : null;
      const taken = done.map((change) => change.slug + "\u0000" + change.at);
      setUndo({
        run,
        taken,
        blockPos: kept?.pos,
        phase:
          skipped.length === 0
            ? { kind: "undone", run: number, changes: done.length }
            : { kind: "partial", run: number, done: done.length, of: done.length + skipped.length, kept: kept ? { block: kept.number } : undefined, why: skipped[0].reason },
      });
    } catch (error) {
      setUndo(null);
      now.current.session.notify({ icon: "alert", tone: "var(--bad)", text: "Couldn't undo the run", detail: failureWords(error, "Try again in a moment.") });
    }

    /** The block a change was left alone in: where its words, or what the owner made of them, are now. */
    function keptBlock(entries: JournalEntry[], change: Change): { number: number; pos: number } | null {
      const root = entries.find((entry) => !entry.parent_id && entry.target_id === change.slug && entry.created_at === change.at);
      const open = now.current.session.editor;
      if (!open || !root?.after.text || change.slug !== slug) return null;
      const blocks = blocksOf(open.state.doc);
      const words = new Set(plainBlocks(now.current.session.renderer.parse(root.after.text)).join(" ").split(/\s+/).filter((word) => word.length > 3));
      let best = -1;
      let score = 0;
      blocks.forEach((block, index) => {
        const shared = block.text.split(/\s+/).filter((word) => words.has(word)).length;
        if (shared > score) [best, score] = [index, shared];
      });
      return best < 0 ? null : { number: best + 1, pos: blocks[best].from };
    }
  }, [runNumber, lookAgain, slug]);

  const redoRun = useCallback(async () => {
    const run = now.current.runId;
    if (!run || !undo) return;
    const taken = new Set(undo.taken);
    try {
      const again = changesOf(await listJournal(run)).filter((change) => !change.inEffect && taken.has(change.slug + "\u0000" + change.at));
      // Oldest first, so each finds the text it was made on.
      for (const change of again) await undoChange(change.head);
      await lookAgain();
      tellPresence({ t: "journal", run, from: "banner" });
      setUndo(null);
    } catch (error) {
      now.current.session.notify({ icon: "alert", tone: "var(--bad)", text: "Couldn't redo the run", detail: failureWords(error, "Try again in a moment.") });
    }
  }, [undo, lookAgain]);

  // ── the banner's state ──
  let phase: Phase | null = null;
  if (undo && undo.run === runId && !dismissed.has(undo.run)) phase = undo.phase;
  else if (view && isWatched) {
    const state = view.run?.state;
    // The run can be over before its last change has been shown.
    if (view.status === "streaming" || (view.status === "done" && (playing || batch > 0))) {
      const asked = view.pending.find((item) => item.kind === "browser")?.call;
      const current = asked ?? view.steps.findLast((step) => step.state === "running")?.call;
      const label = (current && doingWords(current)) ?? (asked ? stepLabel(asked) : nowDoing(view));
      const held = view.status === "streaming" ? (pausedBy ?? (view.held ? { by: "you" as const } : null)) : null;
      phase = held
        ? { kind: "paused", by: held.by, where: held.where, changes, queued: queue.current.waiting }
        : { kind: "working", changes, batch: batch || undefined, doing: asked ? label : (doing ?? label) };
    } else if (view.status === "paused") phase = { kind: "paused", by: "budget", changes, queued: 0 };
    else if (view.status === "stopped" && changes > 0) phase = { kind: "stopped", changes };
    else if (view.status === "failed" && state?.state === "failed") phase = { kind: "ruled", changes, why: state.kind === "stopped" ? stopWords(state.reason) : "the model call failed" };
    else if (view.status === "done" && changes > 0) phase = { kind: "done", changes, cost: cents(view.run?.usage.cost_micros ?? 0) };
  }

  // Said once on entering a state, never for each step label.
  const entered = phase ? `${runId} ${phase.kind}${phase.kind === "paused" ? ` ${phase.by}` : ""}${phase.kind === "working" && phase.batch ? " batch" : ""}` : "";
  const latestPhase = useRef(phase);
  useEffect(() => {
    latestPhase.current = phase;
  });
  const heard = useRef<{ run?: string; kind?: Phase["kind"] }>({});
  useEffect(() => {
    // A moment's grace: a state the queue corrects right away is never read out.
    const timer = window.setTimeout(() => {
      const next = latestPhase.current;
      if (!next) return;
      const last = heard.current;
      heard.current = { run: now.current.runId, kind: next.kind };
      // A run starts once: back from a pause it has resumed, and after a group of changes there is nothing to add.
      if (next.kind !== "working" || next.batch || last.run !== now.current.runId) return say(announcementOf(next));
      if (last.kind === "paused") say("Resumed.");
    }, 50);
    return () => window.clearTimeout(timer);
  }, [entered, say]);

  const dismiss = useCallback(() => {
    const run = now.current.runId;
    if (run) dismissed.add(run);
    setUndo(null);
    const open = now.current.session.editor;
    if (open) presence.clear(open);
    redraw((count) => count + 1);
  }, []);

  const review = useCallback(() => {
    const open = now.current.session.editor;
    const first = open ? presence.first(open.state) : null;
    if (open && first !== null) {
      const dom = open.view.nodeDOM(open.state.doc.resolve(Math.min(first, open.state.doc.content.size)).before(1) || 0);
      if (dom instanceof HTMLElement) lookAt(dom);
    }
    // The run card with what changed: the editor's AI tab, or the assistant's panel where there is no model tab.
    if (now.current.session.aiModel) runAction("editor.openPanel", { panel: "ai" });
    else openAssistant();
  }, []);

  const press = useCallback(
    (which: Press) => {
      switch (which) {
        case "pause":
          return pause("you");
        case "resume":
          return resume();
        case "stop": {
          queue.current!.clear();
          cursor.current?.hide();
          setPausedBy(null);
          finishAll();
          now.current.thread.stop();
          // What had landed before the stop is kept, so the editor should show it.
          void lookAgain();
          return;
        }
        case "undo":
          return void undoRun();
        case "redo":
          return void redoRun();
        case "review":
        case "why":
          return review();
        case "show": {
          const open = now.current.session.editor;
          const dom = open && undo?.blockPos !== undefined ? open.view.nodeDOM(undo.blockPos) : null;
          if (dom instanceof HTMLElement) {
            lookAt(dom);
            showFor(dom, "pr-named", OUTLINE_MS * 2);
          }
          return;
        }
        case "dismiss":
          return dismiss();
      }
    },
    [pause, resume, cursor, lookAgain, undoRun, redoRun, review, dismiss, undo, finishAll],
  );

  return { phase, said, press, runId };
}
