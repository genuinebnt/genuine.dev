"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { failureWords } from "../../../lib/failureWords";
import { showToast } from "../../../lib/toast";
import { rateAnswer, type Rating } from "../../../lib/agent/ratings";
import { AgentRefused, cancelRun, followRun, forkRun, sayToRun, sendToolResult, startRun, turnBack, wasAnswered, type GoOnFrom } from "../../../lib/agent/client";
import type { Reply } from "../../../lib/agent/reply";
import { MODE_KEY, parseMode, type ChatMode } from "../../../lib/agent/composer";
import { registerSurface } from "../../../lib/actions/surfaces";
import { hasSession } from "../../../lib/auth/session";
import { rememberedThread, rememberThread } from "../../../lib/agent/currentThread";
import { onNewTurn, tellOtherTabs } from "../../../lib/agent/newTurns";
import { threadFromSearch } from "../../../lib/agent/handoff";
import { answerCall } from "../../../lib/agent/clientActions";
import { readPageContent } from "../../../lib/agent/pageContent";
import type { SentFile } from "../../../lib/agent/files";
import { loadEstimate } from "../../../lib/agent/estimate";
import { emptyView, isGoing, reduce, type Action, type RunView } from "../../../lib/agent/reducer";
import { refusalProblem, type Problem } from "../../../lib/agent/messages";
import type { Frame } from "../../../lib/agent/wire";
import type { Given } from "../../../lib/agent/given";
import { answeredHere, answerWaiting, onAnswered } from "../../../lib/agent/jobsStore";
import { neverAcceptable } from "../../../lib/agent/browserChecks";
import { leaveWaiting, outgoingOf, takeBack, untilStarted, type Outgoing, type Place } from "../../../lib/agent/waiting";
import { getThread, patchThread, viewFromStored, type StoredTurn, type ThreadDetail } from "../../../lib/agent/threads";
import { parseRunCommand, runFromChat } from "../../../lib/admin/workflowRun";

/** `at` is when the turn was asked (ms since the epoch); the day separators and the export read it. */
export type Turn = { id: number; role: "me"; text: string; at: number; files?: SentFile[]; reply?: Reply } | { id: number; role: "bot"; prompt: string; /** What that message replied to. */ reply?: Reply; view: RunView; at: number; /** This message asked for a plan before anything runs. */ planned?: boolean; /** The runs asked at this same point, oldest first; more than one when the conversation went another way too. */ versions?: string[]; /** What the model was given with it. */ given?: Given[] };

export type OpenThread = { id: string; title: string; pinned: boolean; /** What the owner took out of what the model is given here. */ leftOut: string[]; contextLimit: number };

/** A message the server starts later; `saved` is the run it starts, or null when the server did not take it. */
type Queued = { key: number; message: Outgoing; planned?: boolean; saved: Promise<string | null> };

/** The turn being answered: its run, or the run its message starts when its turn comes. `stopping` once the owner pressed Stop. */
type Active = { turn: number; run?: string; waiting?: string; stopping?: boolean; /** Another window asked, and does what the run asks of a browser. */ watching?: boolean };

/** Where the answer of `run` stands; its question is right before it. */
const answerAt = (turns: Turn[], run: string) => turns.findIndex((turn) => turn.role === "bot" && turn.view.runId === run);

/** The turns without a message that was taken out of the line: it never reached the conversation, and the next one takes its place. */
const sent = (turns: Turn[]) => turns.filter((turn, at) => !isUnsent(turn) && !(turn.role === "me" && isUnsent(turns[at + 1])));

const isUnsent = (turn: Turn | undefined) => turn?.role === "bot" && turn.view.status === "unsent";

/** The turns that stay on screen when a message goes to `place`: the others belong to the way it leaves. */
function upTo(all: Turn[], place: Place | undefined): Turn[] {
  const turns = sent(all);
  if (!place) return turns;
  const at = answerAt(turns, "after" in place ? place.after : place.insteadOf);
  if (at < 0) return turns;
  return turns.slice(0, "after" in place ? at + 1 : at - 1);
}

/** Asking the same thing again (Regenerate, Retry) sends the files that went with it, and so does another version of a question. */
export function filesOfSame(turns: Turn[], text: string, place?: Place): SentFile[] | undefined {
  const same = place && "insteadOf" in place ? turns[answerAt(turns, place.insteadOf) - 1] : turns.findLast((turn) => turn.role === "me" && turn.text === text);
  return same?.role === "me" ? same.files : undefined;
}

/** What the message answered in `run` replied to: asked again or worded anew, it is still about that. */
export function replyOf(turns: Turn[], run: string): Reply | undefined {
  const answer = turns[answerAt(turns, run)];
  return answer?.role === "bot" ? answer.reply : undefined;
}

/** The answer the chat is to go to. `from` is the quoted line that was pressed for it, in the chat that is meant; without it the chat that shows the conversation. */
type Target = { run: string; from?: HTMLElement };
/** The three places that show the conversation. */
export type ChatRoom = "page" | "panel" | "editor";
/** The way back to the message the owner jumped from, in the chat they did it in. */
type WayBack = { room: ChatRoom; go: () => void };

/** The chat's state: the turns so far, and the one run that may be going. */
export function useAssistant() {
  const router = useRouter();
  // What the page-level actions (look at the page, open another) act on.
  useEffect(
    () =>
      registerSurface("page", () => ({
        navigate: (path) => router.push(path),
        read: () => ({ pathname: window.location.pathname, title: document.title, selection: window.getSelection()?.toString() ?? "", ...readPageContent() }),
      })),
    [router],
  );
  const [turns, setTurns] = useState<Turn[]>([]);
  const turnsNow = useRef(turns);
  useEffect(() => {
    turnsNow.current = turns;
  }, [turns]);
  const [thread, setThread] = useState<OpenThread | null>(null);
  /** The messages that go when the run that is going ends, in that order. The server keeps them and starts them. */
  const [queued, setQueued] = useState<Queued[]>([]);
  const queuedNow = useRef(queued);
  useEffect(() => {
    queuedNow.current = queued;
  }, [queued]);
  /** Messages the server could not start and still keeps, by run. */
  const failed = useRef<string[]>([]);
  /** The id of the conversation the first message opens, once the server has said it; null when it was refused. */
  const naming = useRef<Promise<string | null>>(Promise.resolve(null));
  /** Counts up whenever the list of conversations changed, so an open list knows to load again. */
  const [listVersion, setListVersion] = useState(0);
  /** The open conversation got a question elsewhere (⌘K, another tab) that is not on screen yet. */
  const [outdated, setOutdated] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  /** The chat takes it back once it is there. */
  const [target, setTarget] = useState<Target | null>(null);
  /** The turn whose thumb was just pressed, which asks why. */
  const [whyRated, setWhyRated] = useState<number | null>(null);
  const reached = useCallback(() => setTarget(null), []);
  const goToAnswer = useCallback((run: string, from: HTMLElement) => setTarget({ run, from }), []);
  const [wayBack, setWayBack] = useState<WayBack | null>(null);
  /** The conversation left open before a reload is still being loaded; a message typed meanwhile waits for it. */
  const [restoring, setRestoringState] = useState(false);
  const restoringNow = useRef(false);
  const setRestoring = useCallback((now: boolean) => {
    restoringNow.current = now;
    setRestoringState(now);
  }, []);
  const [mode, setModeState] = useState<ChatMode>("edit");
  const modeNow = useRef<ChatMode>("edit");
  /** The next message asks for a plan first; it is for one message, so it clears when that is sent. */
  const [planFirst, setPlanFirst] = useState(false);
  const planNow = useRef(false);
  const smallNext = useRef(false);
  const threadId = useRef<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const nextId = useRef(1);
  const active = useRef<Active | null>(null);
  /** Counts what the owner asked to see, so a conversation that loads after they moved on is not shown. */
  const asked = useRef(0);

  // The owner's last choice is kept in this browser; a value it does not know reads as Edit.
  useEffect(() => {
    const stored = parseMode(window.localStorage.getItem(MODE_KEY));
    modeNow.current = stored;
    setModeState(stored);
  }, []);

  const setMode = useCallback((next: ChatMode) => {
    modeNow.current = next;
    setModeState(next);
    window.localStorage.setItem(MODE_KEY, next);
  }, []);

  const togglePlanFirst = useCallback(() => {
    planNow.current = !planNow.current;
    setPlanFirst(planNow.current);
  }, []);

  const apply = useCallback((turn: number, action: Action) => {
    setTurns((all) => all.map((item) => (item.id === turn && item.role === "bot" ? { ...item, view: reduce(item.view, action) } : item)));
  }, []);

  const setView = useCallback((turn: number, view: RunView) => {
    setTurns((all) => all.map((item) => (item.id === turn && item.role === "bot" ? { ...item, view } : item)));
  }, []);

  /** Shows the frames `listen` brings on `turn` until the run ends or this browser stops listening. One run at a time. */
  const follow = useCallback(
    async (turn: number, listen: (onFrame: (frame: Frame, past?: boolean) => void, signal: AbortSignal, onQuiet: () => void) => Promise<unknown>, watching = false) => {
      const mine: Active = { turn, watching };
      active.current = mine;
      const controller = new AbortController();
      abort.current = controller;
      // Freed with the run's last frame rather than with the stream, so a message queued behind the run is taken at once.
      const release = () => {
        if (active.current === mine) active.current = null;
        if (abort.current === controller) abort.current = null;
      };
      const onFrame = (frame: Frame, past = false) => {
        if (frame.t === "started") {
          mine.run = frame.run;
          if (mine.stopping) void cancelRun(frame.run).catch(() => undefined);
        }
        if (frame.t === "finished" || frame.t === "failed") release();
        apply(turn, frame);
        if (frame.t === "effect" && frame.effect.effect === "request_owner" && mine.run) {
          const run = mine.run;
          const call = frame.effect.call;
          // A run followed again repeats its frames, the questions already answered here among them.
          if (answeredHere(run, call.id)) apply(turn, { t: "answered", call: call.id });
          // Only a browser can read a Mermaid diagram or try a toy. A change that fails here goes back to the assistant with the
          // reason, instead of leaving the owner a card they cannot accept.
          else
            void neverAcceptable(call).then(async (finding) => {
              if (!finding) return;
              apply(turn, { t: "answered", call: call.id });
              await turnBack(run, call.id, [finding]).catch((error: unknown) => {
                if (!wasAnswered(error)) apply(turn, { t: "unanswered", item: { kind: "owner", call } });
              });
            });
        }
        // A tool this browser runs: answer from the registry, so the run never waits on a tool that cannot be done here.
        if (frame.t === "effect" && frame.effect.effect === "run_tool" && frame.effect.site === "client" && mine.run && !mine.watching) {
          const run = mine.run;
          const call = frame.effect.call;
          // Asked before this page was listening: most likely done then, and doing it now could move the owner to another page.
          const done = past ? Promise.resolve({ ok: false as const, message: "The page was reloaded before this was done." }) : answerCall(call);
          void done
            .then((result) => sendToolResult(run, call.id, result))
            .catch(() => undefined)
            .finally(() => apply(turn, { t: "answered", call: call.id }));
        }
      };
      try {
        await listen(onFrame, controller.signal, () => apply(turn, { t: "alive" }));
        apply(turn, { t: "connection_lost" });
      } catch (error) {
        if (controller.signal.aborted) {
          apply(turn, { t: "connection_lost" });
        } else {
          const problem: Problem = error instanceof AgentRefused ? refusalProblem(error.status, error.message) : { id: navigator.onLine ? "site_unreachable" : "offline" };
          apply(turn, { t: "refused", problem });
        }
      } finally {
        release();
        setListVersion((n) => n + 1);
      }
    },
    [apply],
  );

  /** Shows `run` on `turn` from its first frame and follows it to its end; one the server no longer holds is shown as it was kept (`stored` until then). */
  const join = useCallback(
    (turn: number, run: string, stored?: StoredTurn, watching = false) => {
      return follow(turn, async (onFrame, signal, onQuiet) => {
        if (await followRun(run, onFrame, signal, onQuiet)) return;
        const thread = threadId.current;
        const kept = (thread ? (await getThread(thread)).turns_list.find((one) => one.run_id === run) : undefined) ?? stored;
        if (kept) setView(turn, viewFromStored(kept));
      }, watching);
    },
    [follow, setView],
  );

  /** Lets the page know what the server keeps with each turn: the other ways taken at it, and what the model was given. */
  const learn = useCallback(async (id: string) => {
    const detail: ThreadDetail | null = await getThread(id).catch(() => null);
    if (!detail || threadId.current !== id) return;
    const kept = new Map(detail.turns_list.map((turn) => [turn.run_id, turn]));
    setTurns((all) =>
      all.map((turn) => {
        const stored = turn.role === "bot" ? kept.get(turn.view.runId ?? "") : undefined;
        return stored ? { ...turn, versions: stored.versions, given: stored.given } : turn;
      }),
    );
    setThread((current) => (current?.id === id ? { ...current, leftOut: detail.left_out ?? [], contextLimit: detail.context_limit_chars ?? 0 } : current));
  }, []);

  /** The conversation now has an id: the first message was taken. */
  const named = useCallback((id: string, text: string) => {
    threadId.current = id;
    rememberThread(id);
    setThread((current) => current ?? { id, title: text.split("\n")[0].slice(0, 80), pinned: false, leftOut: [], contextLimit: 0 });
    setListVersion((n) => n + 1);
  }, []);

  /** The message with how it is to be answered. What was chosen for one message is spent with it. */
  const requestOf = useCallback((message: Outgoing) => {
    const request = {
      prompt: message.text,
      context: message.context,
      open: message.open,
      mode: modeNow.current,
      planFirst: planNow.current,
      smallModel: smallNext.current || undefined,
      files: message.files?.map((file) => file.id),
      place: message.place,
      reply: message.reply,
    };
    smallNext.current = false;
    planNow.current = false;
    setPlanFirst(false);
    return request;
  }, []);

  /** Puts the message and the answer to come on screen, and returns the answer's turn. */
  const show = useCallback(
    ({ text, files, place, reply }: Outgoing, view: RunView, { shown, planned }: { shown?: string; planned?: boolean } = {}): number => {
      const me = nextId.current++;
      const bot = nextId.current++;
      void loadEstimate()
        .then((estimate) => apply(bot, { t: "estimated", estimate }))
        .catch(() => undefined);
      setTurns((all) => [
        ...upTo(all, place),
        { id: me, role: "me", text: shown?.trim() || text, at: Date.now(), files: files?.length ? files : undefined, reply },
        { id: bot, role: "bot", prompt: text, reply, view, at: Date.now(), planned: planned || undefined },
      ]);
      return bot;
    },
    [apply],
  );

  /** Waits on `turn` until the server has started the message it keeps as `run`, then follows the answer. */
  const waitAndFollow = useCallback(
    async (turn: number, run: string, onFrame: (frame: Frame) => void, signal: AbortSignal, onQuiet: () => void) => {
      if (active.current?.turn === turn) active.current.waiting = run;
      try {
        await untilStarted(run, (standing) => apply(turn, { t: "in_line", standing }), signal);
      } catch (error) {
        // Its words are on screen with Retry; the server's copy goes when the next message is sent.
        if (error instanceof AgentRefused && error.status === 400) failed.current.push(run);
        throw error;
      }
      if (active.current?.turn === turn) active.current.waiting = undefined;
      const id = threadId.current;
      if (await followRun(run, onFrame, signal, onQuiet)) return;
      const kept = id ? (await getThread(id)).turns_list.find((one) => one.run_id === run) : undefined;
      if (kept) setView(turn, viewFromStored(kept));
    },
    [apply, setView],
  );

  /** Drops the server's copies of messages it could not start, once the owner has gone on. */
  const dropFailed = useCallback(() => {
    for (const run of failed.current.splice(0)) void takeBack(run).catch(() => undefined);
  }, []);

  const send = useCallback(
    async (prompt: string, { shown, files: chosen, ...rest }: Omit<Outgoing, "text"> & { /** What the owner reads as their message, when it is not the prompt. */ shown?: string } = {}) => {
      const text = prompt.trim();
      if (!text || active.current) return;
      // "/run <name>" is the owner's command, not a question: it never reaches the model.
      const routine = parseRunCommand(text);
      if (routine !== null) {
        void runFromChat(routine);
        return;
      }
      dropFailed();
      setWhyRated(null);
      const message: Outgoing = { ...rest, text, files: chosen ?? filesOfSame(turnsNow.current, text, rest.place) };
      const request = requestOf(message);
      const bot = show(message, { ...emptyView, status: "streaming" }, { shown, planned: request.planFirst });
      let took: (id: string | null) => void = () => undefined;
      naming.current = new Promise((resolve) => (took = resolve));
      const onThread = (id: string) => {
        named(id, text);
        took(id);
      };
      await follow(bot, async (onFrame, signal, onQuiet) => {
        const mine = active.current;
        const heard = (frame: Frame) => {
          onFrame(frame);
          if (frame.t !== "started" || !threadId.current) return;
          tellOtherTabs({ thread: threadId.current, run: frame.run });
          void learn(threadId.current);
        };
        try {
          return await startRun({ ...request, thread: threadId.current, onThread }, heard, signal, onQuiet);
        } catch (error) {
          if (!(error instanceof AgentRefused) || refusalProblem(error.status, error.message).id !== "server_busy") throw error;
        }
        // Every place is taken: the server keeps the message and starts it when its turn comes, also when this page is gone.
        const left = await leaveWaiting({ ...request, thread: threadId.current });
        onThread(left.thread);
        if (mine?.stopping) await takeBack(left.run);
        signal.throwIfAborted();
        await waitAndFollow(bot, left.run, heard, signal, onQuiet);
      });
      took(threadId.current);
    },
    [dropFailed, follow, learn, named, requestOf, show, waitAndFollow],
  );

  /**
   * Leaves `message` with the server, to start when the run that is going has ended. Rejects, with the message taken out of the
   * queue, when the server did not take it.
   */
  const queue = useCallback(
    async (message: Outgoing) => {
      const key = nextId.current++;
      const request = requestOf(message);
      const saved = (async () => {
        // The first message of a conversation may still be on its way: this one belongs to the conversation it opens.
        const id = threadId.current ?? (restoringNow.current ? rememberedThread() : await naming.current);
        dropFailed();
        const left = await leaveWaiting({ ...request, thread: id });
        if (!threadId.current && !restoringNow.current) named(left.thread, message.text);
        return left.run;
      })();
      setQueued((all) => [...all, { key, message, planned: request.planFirst, saved: saved.catch(() => null) }]);
      try {
        await saved;
      } catch (error) {
        setQueued((all) => all.filter((one) => one.key !== key));
        throw error;
      }
    },
    [dropFailed, named, requestOf],
  );

  /** Takes back what is still queued and returns it, in order; one that has just started stays where it is. */
  const unqueue = useCallback(async (): Promise<Outgoing[]> => {
    const held = queuedNow.current;
    const back = await Promise.all(
      held.map(async (one) => {
        const run = await one.saved;
        return run !== null && (await takeBack(run)) ? one : null;
      }),
    );
    const taken = back.filter((one) => one !== null);
    setQueued((all) => all.filter((one) => !taken.includes(one)));
    return taken.map((one) => one.message);
  }, []);

  const stop = useCallback(() => {
    const mine = active.current;
    const leave = () => abort.current?.abort();
    // The run lives on the server, so Stop is a request; the stream then brings the run's end. Before the run has an id,
    // or if the server can't be told, stop listening at least.
    if (mine?.run) return void cancelRun(mine.run).catch(leave);
    if (mine) mine.stopping = true;
    if (!mine?.waiting) return leave();
    // One that has started in this moment is stopped by its first frame.
    void takeBack(mine.waiting).then((back) => back && leave(), leave);
  }, []);

  /** Adds the owner's words to the run that is going, taken at its next step. False when it cannot be added now (no run id yet, or the run just ended). */
  const steer = useCallback(
    async (text: string): Promise<boolean> => {
      const current = active.current;
      if (!current?.run) return false;
      try {
        await sayToRun(current.run, text);
      } catch {
        return false;
      }
      apply(current.turn, { t: "steered", text });
      return true;
    },
    [apply],
  );

  /** The owner chose to wait: the run's silence is counted again from now. */
  const keepWaiting = useCallback(() => {
    if (active.current) apply(active.current.turn, { t: "keep_waiting" });
  }, [apply]);

  /** Sends the owner's answer to a waiting change. True when it reached the run; when it did not, the turn says why. */
  const decide = useCallback(
    async (turn: number, call: string, approve: boolean, words?: string): Promise<boolean> => {
      const asked = turns.find((item) => item.id === turn);
      const view = asked?.role === "bot" ? asked.view : undefined;
      const item = view?.pending.find((waiting) => waiting.call.id === call);
      if (!view?.runId || item?.kind !== "owner") return false;
      const run = view.runId;
      apply(turn, { t: "answered", call });
      let over = false;
      try {
        await answerWaiting({ run, call }, approve, words);
      } catch (error) {
        if (!wasAnswered(error)) {
          apply(turn, { t: "unanswered", item: { ...item, unsent: approve ? "accept" : "reject" } });
          return false;
        }
        over = error instanceof AgentRefused && error.status === 404;
      }
      // The connection had dropped: the run goes on with this answer, so it is followed again.
      if (!active.current) {
        const following = join(turn, run);
        if (over) await following;
      }
      if (over) apply(turn, { t: "answered_late" });
      return !over;
    },
    [apply, join, turns],
  );

  // A change of this conversation can be answered elsewhere on the page (the inbox, the post read finished): its card goes, and
  // a run whose connection had dropped is followed again.
  useEffect(
    () =>
      onAnswered(({ run, call }) => {
        const turn = turnsNow.current.find((item) => item.role === "bot" && item.view.runId === run && item.view.pending.some((waiting) => waiting.call.id === call));
        if (!turn) return;
        apply(turn.id, { t: "answered", call });
        if (!active.current) void join(turn.id, run);
      }),
    [apply, join],
  );

  // Leaving the admin closes the stream. The run finishes on the server and its answer is kept in the conversation.
  useEffect(() => () => abort.current?.abort(), []);

  /** Starts a new conversation. Not while a run is going: that run belongs to this one. Whether the history stays open is the caller's: beside the chat it does, over it it closes. */
  const newChat = useCallback(() => {
    if (active.current) return;
    asked.current += 1;
    threadId.current = null;
    rememberThread(null);
    setThread(null);
    setTurns([]);
    // The conversation left open may still be loading: it is no longer wanted, and nothing has to wait for it.
    setRestoring(false);
    setQueued([]);
    setOutdated(false);
  }, [setRestoring]);

  /** `goingOn` right after one of its answers was taken up from a step. */
  const load = useCallback(async (id: string, watching: boolean, goingOn = false) => {
    // Showing another conversation over one that is still answering would cut the answer off the screen.
    if (active.current) throw new Error("The assistant is still answering here. Open that conversation when it finishes.");
    const mine = (asked.current += 1);
    const detail = await getThread(id);
    if (mine !== asked.current) return;
    if (active.current) throw new Error("The assistant is still answering here. Open that conversation when it finishes.");
    threadId.current = detail.id;
    rememberThread(detail.id);
    setOutdated(false);
    setThread({ id: detail.id, title: detail.title, pinned: detail.pinned, leftOut: detail.left_out ?? [], contextLimit: detail.context_limit_chars ?? 0 });
    const loaded: Turn[] = detail.turns_list.flatMap((stored): Turn[] => {
      const me = nextId.current++;
      const bot = nextId.current++;
      return [
        { id: me, role: "me", text: stored.prompt, at: Date.parse(stored.created_at), files: stored.files?.length ? stored.files : undefined, reply: stored.reply_to ?? undefined },
        { id: bot, role: "bot", prompt: stored.prompt, reply: stored.reply_to ?? undefined, view: viewFromStored(stored), at: Date.parse(stored.created_at), versions: stored.versions, given: stored.given },
      ];
    });
    setTurns(loaded);
    // One queued while this was loading is in the list already, or about to be: the page's own copy knows more of it.
    const typedMeanwhile = await Promise.all(queuedNow.current.map((one) => one.saved));
    if (mine !== asked.current) return;
    const waiting = (detail.waiting_list ?? []).filter((one) => !typedMeanwhile.includes(one.run));
    setQueued((all) => [...waiting.map((one) => ({ key: nextId.current++, message: outgoingOf(one), saved: Promise.resolve(one.run) })), ...all]);

    // Its last question may still be being answered, or its card be waiting: the run lives on the server, so join it.
    const [stored, shown] = [detail.turns_list.at(-1), loaded.at(-1)];
    if (stored?.status !== "running" || shown?.role !== "bot") return;
    // One that goes on from a step of another began with steps that were never on screen.
    setView(shown.id, { ...emptyView, status: "streaming", runId: stored.run_id, stepsUnread: goingOn });
    void join(shown.id, stored.run_id, stored, watching);
  }, [join, setView]);

  /** Shows a stored conversation, at the answer of run `at` when it is given; the next message continues it. Rejects, with words for the owner, when it cannot be shown. */
  const openThread = useCallback(
    async (id: string, at?: string) => {
      // The one on screen, handed over by the window that asked: its answer goes on here, and what it asks of a browser is done here.
      if (active.current && threadId.current === id) active.current.watching = false;
      else await load(id, false);
      if (at) setTarget({ run: at });
    },
    [load],
  );

  // A reload comes back to the conversation that was open, and joins its answer if it is still being written.
  useEffect(() => {
    const id = rememberedThread();
    // A hand-off link names its own conversation.
    if (!hasSession() || threadFromSearch(window.location.search)) return;
    if (!id) return;
    setRestoring(true);
    void openThread(id)
      .catch((error: unknown) => {
        if (error instanceof AgentRefused && error.status === 404) rememberThread(null);
      })
      .finally(() => setRestoring(false));
  }, [openThread, setRestoring]);

  const busy = turns.some((turn) => turn.role === "bot" && isGoing(turn.view));
  // The server starts what was queued once the run before it has ended; it then takes its place in the conversation here.
  useEffect(() => {
    if (busy || restoring || queued.length === 0) return;
    const [{ key, message, planned, saved }] = queued;
    const place = () => setQueued((all) => all.filter((one) => one.key !== key));
    void saved.then((run) => {
      if (run === null || active.current || !queuedNow.current.some((one) => one.key === key)) return;
      place();
      // A conversation opened in the moment it started shows it already.
      if (answerAt(turnsNow.current, run) >= 0) return;
      const turn = show(message, { ...emptyView, status: "line", line: { is: "behind" } }, { planned });
      void follow(turn, async (onFrame, signal, onQuiet) => {
        await waitAndFollow(turn, run, onFrame, signal, onQuiet);
        if (threadId.current) void learn(threadId.current);
      });
    });
  }, [busy, restoring, queued, follow, learn, show, waitAndFollow]);

  useEffect(
    () =>
      onNewTurn(({ thread, run }) => {
        setListVersion((n) => n + 1);
        if (thread === threadId.current && answerAt(turnsNow.current, run) < 0) setOutdated(true);
      }),
    [],
  );
  // Not over an answer that is being written here: it is taken up when that one has ended.
  useEffect(() => {
    if (!outdated || busy || restoring || !threadId.current) return;
    void load(threadId.current, true).catch(() => undefined);
  }, [outdated, busy, restoring, load]);

  /** Lets the conversation the owner paused go on. */
  const resume = useCallback(() => {
    if (threadId.current) void patchThread(threadId.current, { paused: false }).then(() => setListVersion((n) => n + 1), () => undefined);
  }, []);

  /** Shows the other way the conversation went at a turn, by the run it was answered in. */
  const showVersion = useCallback(
    async (run: string) => {
      const id = threadId.current;
      if (!id || active.current) return;
      await patchThread(id, { show: run });
      await openThread(id);
    },
    [openThread],
  );

  /** Goes on from a step of an earlier answer, as another version of it, and follows the new one. */
  const goOnFrom = useCallback(
    async (run: string, from: GoOnFrom) => {
      const id = threadId.current;
      if (!id || active.current) return;
      await forkRun(id, run, from);
      await load(id, false, true);
    },
    [load],
  );

  /** Takes `kinds` out of what the model is given in this conversation, from the next message on. Shown at once, put back if refused. */
  const leaveOut = useCallback(
    (kinds: string[]) => {
      const id = threadId.current;
      if (!id) return;
      const before = thread?.leftOut ?? [];
      const set = (leftOut: string[]) => setThread((current) => (current?.id === id ? { ...current, leftOut } : current));
      set(kinds);
      void patchThread(id, { left_out: kinds }).catch(() => set(before));
    },
    [thread?.leftOut],
  );

  /** The open conversation was renamed, archived or removed elsewhere (the list). */
  const changed = useCallback((id: string, title?: string, gone?: boolean) => {
    if (threadId.current === id) {
      if (gone) {
        // Its run finishes on the server; this chat is free for the next message, which would be dropped while it listens.
        abort.current?.abort();
        active.current = null;
        threadId.current = null;
        rememberThread(null);
        setThread(null);
        setTurns([]);
        setQueued([]);
      } else if (title) setThread((current) => current && { ...current, title });
    }
    setListVersion((n) => n + 1);
  }, []);

  /** Renames the open conversation; false when there is none yet or the server refuses. */
  const rename = useCallback(
    async (title: string): Promise<boolean> => {
      const id = threadId.current;
      if (!id) return false;
      try {
        await patchThread(id, { title });
      } catch {
        return false;
      }
      changed(id, title);
      return true;
    },
    [changed],
  );

  /** Keeps what the owner thought of an answer, or takes it back with null: shown at once, put back if the server refuses. */
  const rate = useCallback(
    async (turn: number, rating: Rating | null) => {
      const answer = turnsNow.current.find((item) => item.id === turn);
      if (answer?.role !== "bot" || !answer.view.runId) return null;
      const before = answer.view.rating ?? null;
      apply(turn, { t: "rated", rating });
      try {
        return await rateAnswer(answer.view.runId, rating);
      } catch (error) {
        apply(turn, { t: "rated", rating: before });
        throw error;
      }
    },
    [apply],
  );

  /** One press on a thumb: it marks the answer and asks why, or takes the mark back when that thumb was pressed already. */
  const thumb = useCallback(
    (run: string, good: boolean) => {
      const answer = turnsNow.current.find((item) => item.role === "bot" && item.view.runId === run);
      if (answer?.role !== "bot") return;
      const pressed = answer.view.rating?.good === good;
      setWhyRated(pressed ? null : answer.id);
      void rate(answer.id, pressed ? null : { good, reason: null, note: "" }).catch((error: unknown) => {
        setWhyRated(null);
        showToast({ tone: "error", text: failureWords(error, "That could not be kept. Try again.") });
      });
    },
    [rate],
  );

  /** Pins or unpins the open conversation, so it comes first in History and under Recent. */
  const togglePin = useCallback(() => {
    const id = threadId.current;
    if (!id) return;
    setThread((current) => (current ? { ...current, pinned: !current.pinned } : current));
    void patchThread(id, { pinned: !thread?.pinned })
      .then(() => setListVersion((n) => n + 1))
      .catch(() => setThread((current) => (current ? { ...current, pinned: Boolean(thread?.pinned) } : current)));
  }, [thread?.pinned]);

  /** The next message goes to the small model, offered when the main one could not be reached. */
  const armSmallModel = useCallback(() => {
    smallNext.current = true;
  }, []);

  return { turns, busy, restoring, target, reached, goToAnswer, wayBack, setWayBack, send, queued: queued.map((one) => ({ key: one.key, text: one.message.text })), queue, unqueue, resume, showVersion, goOnFrom, leaveOut, armSmallModel, stop, steer, keepWaiting, decide, thread, newChat, openThread, changed, listVersion, historyOpen, setHistoryOpen, mode, setMode, planFirst, togglePlanFirst, rate, thumb, whyRated, setWhyRated, togglePin, rename };
}
