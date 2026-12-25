"use client";

import { areaProps } from "@/lib/fieldKinds";
import { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { onOutsidePress } from "../../../lib/outsidePress";
import {
  MODES,
  applyChoice,
  filterCommands,
  meterText,
  overBudget,
  triggerAt,
  triggerKey,
  type Command,
  type Trigger,
} from "../../../lib/agent/composer";
import type { Background, OpenPage } from "../../../lib/agent/context";
import { partKind } from "../../../lib/agent/askedBlocks";
import { choicesOf, matching, withPointed, withoutPointer, type Pointed } from "../../../lib/agent/pointAt";
import { downloadConversation } from "../../../lib/agent/exportChat";
import { ACCEPT, unreadWarning } from "../../../lib/agent/files";
import { NO_LISTENER, insertWords } from "../../../lib/agent/speech";
import { reportAsking } from "../../../lib/agent/typing";
import { useAiGate } from "../../../lib/ai/useAiGate";
import { warmRenderer } from "../../../lib/editor/renderWasm";
import { failureWords } from "../../../lib/failureWords";
import { replyLine, type Reply } from "../../../lib/agent/reply";
import { KeyHint } from "../../KeyHint";
import type { Outgoing, Place } from "../../../lib/agent/waiting";
import { registerSurface } from "../../../lib/actions/surfaces";
import type { ChatSurface } from "../../../lib/actions/chat";
import { runAction } from "../../../lib/actions/registry";
import { useAssistantThread } from "./AssistantProvider";
import Closable from "./Closable";
import ComposerMenu, { type BoxMenu, type MenuRow } from "./ComposerMenu";
import { FileCard, KeptFile } from "./FileCard";
import { Icon } from "./icons";
import { pinAnswer } from "../../../lib/agent/pinnedAnswers";
import { Marked, PointCard } from "./PointedAt";
import { PartGone, usePoints } from "./usePoints";
import { useAppCommands } from "./useAppCommands";
import { useAttachedFiles } from "./useAttachedFiles";
import { useConversationDeeds } from "./useConversationDeeds";
import { filesOfSame, replyOf } from "./useAssistant";
import { useDictation } from "./useDictation";
import { useStamped } from "./useStamped";
import VoiceBar from "./VoiceBar";

const DRAFT_KEY = "genuine:assistant.draft";
const MAX_HEIGHT = 200;

/** What the screen around the composer can ask of it: send something as if typed, fill the box, put the caret in it. */
export type ComposerHandle = {
  /** `place` sends it to an earlier point of the conversation instead of its end; `reply` is what a message sent again was about, null for nothing; left out, what the box is about goes along. */
  submit: (text: string, place?: Place, reply?: Reply | null) => void;
  setDraft: (text: string) => void;
  /** The next message goes to `at.place`; `at.said` is what the row above the box calls it. */
  goOnFrom: (at: Aim, text?: string) => void;
  /** The next message is about an earlier answer, or these words of it. It goes to the end like any other. */
  replyTo: (reply: Reply) => void;
  focus: () => void;
};

/** What is asked when files are sent with no words. */
const WORDLESS = "Take a look at this.";

/** An earlier point of the conversation the next message goes to, as the owner reads it. */
export type Aim = { place: Place; kind: "editing" | "branch"; said: string };

type Props = {
  /** `page` sends on ⌘↵, `dock` and `phone` on Enter; the phone drops what a thumb does not need. */
  variant: "page" | "dock" | "phone";
  /** The Assistant page's words for its empty box; the pane and the phone have their own short line. */
  placeholder?: string;
  autoFocus?: boolean;
  /** What the page around the chat adds to every message (what the owner is looking at); read when the message is sent. */
  background?: () => Background | undefined;
  /** The post or series that is open there, read at the same moment. */
  open?: () => OpenPage | undefined;
  /** Called after a message is sent, so the screen can scroll to it. */
  onSent?: () => void;
  /** The page's own `/` commands, read when the menu opens so they suit where the owner is at that moment. */
  commands?: () => readonly Command[];
  /** False where Escape and `/` belong to the page around the chat: they then work only from inside the box. */
  globalKeys?: boolean;
  /** Set when no model answers; the box cannot be typed in. */
  disabled?: boolean;
};

/**
 * The one composer of the assistant, in the Assistant page and in the floating pane: the box, the Ask / Edit / Auto switch (and Interview while it is on), files and
 * what a message points at with `@`, `/` for a command, a message queued behind a run, and the meter of what goes along.
 */
const Composer = forwardRef<ComposerHandle, Props>(function Composer({ variant, placeholder = "Message the assistant", autoFocus = false, background, open, onSent, commands, globalKeys = true, disabled = false }, handle) {
  const { turns, busy, restoring, send, queued, queue, unqueue: takeQueued, stop, steer, mode, setMode, planFirst, togglePlanFirst, thread, newChat, togglePin, thumb, setHistoryOpen } = useAssistantThread();
  const deeds = useConversationDeeds();
  const box = useRef<HTMLTextAreaElement>(null);
  /** The same words behind the box, which marks what they point at. */
  const mirror = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [aim, setAim] = useState<Aim | null>(null);
  const [reply, setReply] = useState<Reply | undefined>(undefined);
  const [caret, setCaret] = useState(0);
  const [choice, setChoice] = useState(0);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [notice, setNotice] = useStamped<string>();
  const [over, setOver] = useState(false);
  const { files, uploading, add: addFiles, remove: removeFile, release: releaseFiles, putBack } = useAttachedFiles(setNotice);
  const gate = useAiGate("agent");
  const unread = unreadWarning(files, gate.reads);
  const lastAsked = turns.findLast((turn) => turn.role === "me");

  // Another conversation has other turns to go back to.
  const conversation = thread?.id;
  useEffect(() => {
    setAim(null);
    setReply(undefined);
  }, [conversation]);

  // Fetched before the first reply arrives, but not as the panel opens: it is large, and would hold up what an empty chat shows.
  const talking = draft !== "" || turns.length > 0;
  useEffect(() => {
    if (talking) warmRenderer();
  }, [talking]);

  // The unsent message survives a reload or leaving the page.
  useEffect(() => {
    const kept = window.sessionStorage.getItem(DRAFT_KEY);
    // Only what was kept: a question handed over as the panel opened is already in the box.
    if (kept) setDraft(kept);
  }, []);
  useEffect(() => {
    if (draft) window.sessionStorage.setItem(DRAFT_KEY, draft);
    else window.sessionStorage.removeItem(DRAFT_KEY);
  }, [draft]);

  useLayoutEffect(() => {
    const field = box.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${Math.min(Math.max(field.scrollHeight, 44), MAX_HEIGHT)}px`;
  }, [draft]);

  const trigger: Trigger | null = useMemo(() => {
    const found = triggerAt(draft, caret);
    return found && triggerKey(found) !== dismissed ? found : null;
  }, [draft, caret, dismissed]);

  const mentioning = trigger?.kind === "mention" ? trigger : null;
  const hash = mentioning?.query.indexOf("#") ?? -1;
  const inside = mentioning && hash >= 0 ? mentioning.query.slice(0, hash) : null;
  const partQuery = mentioning && hash >= 0 ? mentioning.query.slice(hash + 1) : "";
  const noPosts = useCallback(() => setNotice("Your posts could not be listed. Try @ again in a moment."), [setNotice]);
  const points = usePoints(draft, { listing: mentioning !== null, inside, onError: noPosts });

  const finishChoice = useCallback((replacement: string, at: Trigger) => {
    const next = applyChoice(draft, at, replacement);
    setDraft(next.text);
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(next.caret, next.caret);
      setCaret(next.caret);
    });
  }, [draft]);

  const { chat, app } = useAppCommands(trigger?.kind === "command");
  const openSlug = open?.()?.document;
  const menu = useMemo((): BoxMenu | null => {
    if (!trigger) return null;
    const put = (words: string) => () => finishChoice(words, trigger);
    if (trigger.kind === "command") {
      const choose = (command: Command) => () => {
        finishChoice(command.does === "call" ? "" : (command.text ?? ""), trigger);
        if (command.does === "call") command.run();
        else if (command.does === "mode") setMode(command.mode);
      };
      const rows = filterCommands(trigger.query, commands?.(), chat, app).map((command): MenuRow => ({ key: command.name, title: `/${command.name}`, about: command.hint, typed: true, choose: choose(command) }));
      return rows.length > 0 ? { title: "Commands", rows } : null;
    }
    const { lists, posts } = points;
    if (!lists) return { title: "Posts and series", rows: [], none: "Reading your posts…" };
    if (inside === null) {
      const rows = matching(choicesOf(lists.posts, lists.series, openSlug), trigger.query, ({ ref }) => ref).map((one): MenuRow => ({
        key: one.ref,
        title: one.title,
        about: one.about,
        inside: one.series ? undefined : { said: "its parts", open: put(`@${one.ref}#`) },
        choose: put(`@${one.ref} `),
      }));
      return { title: "Posts and series", rows, none: `No post or series matches “${trigger.query}”.` };
    }
    const post = posts[inside];
    const listed = lists.posts.find(({ slug }) => slug === inside);
    if (!listed) return { title: "Posts and series", rows: [], none: `No post matches “${inside}”.` };
    const title = `Inside “${listed.title}”`;
    if (!post) return { title, rows: [], none: "Reading its parts…" };
    const parts = matching(post.parts, partQuery, ({ id }) => id, Infinity).map((part): MenuRow => ({ key: part.id, title: part.title || partKind(part.kind), about: partKind(part.kind), picture: part.kind, choose: put(`@${inside}#${part.id} `) }));
    const whole: MenuRow = { key: "", title: "All of it", about: post.title, choose: put(`@${inside} `) };
    return { title, rows: partQuery ? parts : [whole, ...parts], none: `Nothing in it matches “${partQuery}”.` };
  }, [trigger, points, inside, partQuery, openSlug, commands, chat, app, finishChoice, setMode]);
  const menuSize = menu?.rows.length ?? 0;
  const around = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!trigger) return;
    return onOutsidePress((target) => Boolean(around.current?.contains(target)), () => setDismissed(triggerKey(trigger)));
  }, [trigger]);
  useEffect(() => setChoice(0), [trigger?.kind, trigger?.query]);
  const listId = useId();

  const chars = points.shown.reduce((sum, one) => sum + one.chars, 0);
  const full = overBudget(chars);

  /** What the message points at is being read: a second press of Enter sends nothing. */
  const reading = useRef(false);
  const dispatch = useCallback(
    (message: Outgoing) => {
      void send(message.text, message);
      onSent?.();
    },
    [onSent, send],
  );

  /** Brings messages that did not go back to the box, with what goes with them, before what was typed since. */
  const putMessagesBack = useCallback(
    (messages: Outgoing[]) => {
      if (messages.length === 0) return;
      setDraft((typed) => [...messages.map((message) => message.text), typed].filter((text) => text.trim()).join("\n\n"));
      putBack(messages.flatMap((message) => message.files ?? []));
      setReply(messages.find((message) => message.reply)?.reply);
    },
    [putBack],
  );

  const submit = useCallback(
    async (typed: string, how: "steer" | "queue" = "steer", place = aim?.place, about: Reply | null | undefined = reply) => {
      const text = typed.trim() || (files.length > 0 ? WORDLESS : "");
      if (!text) return;
      if (uploading) return setNotice("A file is still on its way up. Send when it is in.");
      if (reading.current) return;
      setNotice(null);
      let pointed: Pointed[];
      reading.current = true;
      try {
        pointed = await points.read(text);
      } catch (error) {
        if (!(error instanceof PartGone)) return setNotice("What you point at could not be read. Send again, or take the @ out.");
        const { pointer, post } = error;
        setNotice(`“${pointer.part}” is not in “${post.title}” any more. Pick another part of it, or take the # off for all of it.`);
        // The menu opens on what is there now, in place of what is gone.
        if (box.current?.value.trim() !== text) return;
        const at = box.current.value.indexOf(`@${pointer.ref}`) + pointer.ref.indexOf("#") + 2;
        box.current.focus();
        box.current.setSelectionRange(at, at);
        setDismissed(null);
        setCaret(at);
        return;
      } finally {
        reading.current = false;
      }
      const released = releaseFiles();
      // A reworded question had its files in the box, so having none there means they were taken out.
      const message: Outgoing = { text, context: withPointed(pointed, background?.()), files: released.length > 0 || aim?.kind === "editing" ? released : undefined, place, reply: about ?? undefined, open: open?.() };
      // A question sent again from the conversation leaves what is being typed alone, and what that replies to.
      setDraft((kept) => (kept.trim() === typed.trim() ? "" : kept));
      setReply((kept) => (kept === about ? undefined : kept));
      setAim(null);
      if (!busy && !restoring) {
        dispatch(message);
        return;
      }
      // Words go into the run that is going; files, what is pointed at and what a message replies to cannot, so a message with some waits for the run to end instead.
      if (!restoring && how === "steer" && pointed.length === 0 && !message.files?.length && !message.reply && (await steer(message.text))) return;
      await queue(message).catch((error: unknown) => {
        setNotice(failureWords(error, "Your message could not be queued. Send it again."));
        putMessagesBack([message]);
      });
    },
    [aim, reply, files.length, uploading, releaseFiles, points, background, open, busy, restoring, dispatch, putMessagesBack, steer, queue, setNotice],
  );

  useImperativeHandle(handle, () => ({
    // Another way at the same point of the conversation is about what the first was about.
    submit: (text, place, about) => void submit(text, "queue", place, place && "insteadOf" in place ? (replyOf(turns, place.insteadOf) ?? null) : about),
    goOnFrom: (at, text) => {
      setAim(at);
      if (at.kind === "editing") putBack(filesOfSame(turns, "", at.place) ?? []);
      setReply("insteadOf" in at.place ? replyOf(turns, at.place.insteadOf) : undefined);
      if (text !== undefined) setDraft(text);
      box.current?.focus();
    },
    setDraft: (text) => {
      setDraft(text);
      box.current?.focus();
    },
    replyTo: ({ run, quote }) => {
      claim();
      runAction("chat.reply", { run, quote: quote ?? undefined });
    },
    focus: () => box.current?.focus(),
  }));

  /** Brings the messages waiting behind a run back to the box. */
  const unqueue = useCallback(
    () => takeQueued().then(putMessagesBack, (error: unknown) => setNotice(failureWords(error, "The queued message could not be taken back. Try again."))),
    [putMessagesBack, setNotice, takeQueued],
  );

  // Stopping is a decision about the run, not about the message waiting behind it: that comes back to the box.
  const halt = useCallback(() => {
    void unqueue();
    stop();
  }, [stop, unqueue]);

  // What was said goes in where the caret is, for the owner to read before it is sent.
  const takeWords = useCallback(
    (words: string) => {
      const next = insertWords(draft, box.current?.selectionStart ?? draft.length, words);
      setDraft(next.text);
      requestAnimationFrame(() => {
        box.current?.focus();
        box.current?.setSelectionRange(next.caret, next.caret);
        setCaret(next.caret);
      });
    },
    [draft],
  );
  const { state: voice, start: listen, finish, cancel: cancelVoice, retry: writeAgain, refuse } = useDictation(takeWords);
  const speaking = voice.phase === "opening" || voice.phase === "listening" || voice.phase === "writing";
  const speak = () => {
    setNotice(null);
    if (gate.listener === null) refuse(NO_LISTENER);
    else void listen();
  };

  /** The next message goes to the end again. The question that was being edited stays as it was sent. */
  const giveUpAim = () => {
    if (aim?.kind === "editing") {
      setDraft("");
      releaseFiles();
    }
    setAim(null);
  };

  // What the chat's actions act on (`lib/actions/chat.ts`): its buttons, ⌘K and the `/` menu all go through these.
  const last = turns.at(-1);
  const answer = last?.role === "bot" ? last.view : null;
  const pinnable = !busy && answer?.status === "done" ? answer.runId : undefined;
  const answered = turns.findLast((turn) => turn.role === "bot" && turn.view.status === "done" && turn.view.text);
  const lastRun = answered?.role === "bot" ? answered.view.runId : undefined;
  const surface: ChatSurface = {
    conversation: thread && { pinned: thread.pinned, paused: answer?.held === true || answer?.line?.is === "paused", going: busy || queued.length > 0 },
    busy,
    mode,
    setMode,
    togglePlanFirst,
    stop: halt,
    newChat,
    togglePin,
    thumb: lastRun ? ({ run = lastRun, good }) => thumb(run, good) : null,
    pinAnswer: pinnable ? () => void pinAnswer(pinnable) : null,
    reply: lastRun ? ({ run = lastRun, quote = null }) => {
      giveUpAim();
      setReply({ run, quote });
      box.current?.focus();
    } : null,
    setPaused: (paused) => thread && void deeds.setPaused(thread.id, paused),
    copy: () => thread && void deeds.copy(thread.id),
    archive: () => thread && void deeds.putAway(thread.id, "archived"),
    remove: () => thread && void deeds.putAway(thread.id, "deleted"),
    download: () => downloadConversation(thread?.title ?? "New chat", turns),
    showHistory: () => setHistoryOpen(true),
    attach: () => picker.current?.click(),
    speak,
  };
  const surfaceNow = useRef(surface);
  useLayoutEffect(() => {
    surfaceNow.current = surface;
  });
  // The editor's AI tab and the pane can both be open: the box that was pressed or typed in last is the one that is meant.
  const release = useRef<(() => void) | null>(null);
  const claim = useCallback(() => {
    release.current?.();
    release.current = registerSurface("chat", () => surfaceNow.current);
  }, []);
  useEffect(() => {
    claim();
    return () => release.current?.();
  }, [claim]);

  // Escape gives up the recording before it means anything else (closing the pane, stopping a run).
  useEffect(() => {
    if (!speaking) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      cancelVoice();
      box.current?.focus();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [speaking, cancelVoice]);

  useEffect(() => {
    if (!globalKeys) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      // This Escape is spent on the run: the sheet around the composer stays open for the next one.
      if (event.key === "Escape" && busy && !menu) {
        event.preventDefault();
        halt();
      }
      const typing = event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName));
      if (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        box.current?.focus();
      }
    };
    // In the capture phase, so the run is stopped before the sheet decides whether the key closes it.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [busy, halt, menu, globalKeys]);

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (menu && menuSize > 0) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setChoice((index) => (index + (event.key === "ArrowDown" ? 1 : menuSize - 1)) % menuSize);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        menu.rows[choice]?.choose();
        return;
      }
      const into = menu.rows[choice]?.inside;
      if (event.key === "ArrowRight" && into) {
        event.preventDefault();
        into.open();
        return;
      }
    }
    if (menu && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (trigger) setDismissed(triggerKey(trigger));
      return;
    }
    // The pane's own Escape (minimise) must not also fire while this one stops a run.
    if (event.key === "Escape" && busy) {
      if (!event.defaultPrevented) halt();
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const sends = variant === "page" ? event.key === "Enter" && (event.metaKey || event.ctrlKey) : event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing;
    if (sends || (event.key === "Enter" && (event.metaKey || event.ctrlKey || (busy && event.altKey)))) {
      event.preventDefault();
      // While a run goes, Enter adds to it and Alt+Enter waits for it to end.
      void submit(draft, event.altKey ? "queue" : "steer");
      return;
    }
    // Up in an empty box brings back the last question, as a terminal does.
    if (event.key === "ArrowUp" && !draft && lastAsked?.role === "me") {
      event.preventDefault();
      setDraft(lastAsked.text);
    }
  };

  const onDrop = (event: DragEvent) => {
    setOver(false);
    if (event.dataTransfer.files.length === 0) return;
    event.preventDefault();
    void addFiles([...event.dataTransfer.files]);
  };

  const sendKey = variant === "page" ? "⌘↵" : "↵";
  const hint = busy ? (draft.trim() ? `${sendKey} steers · ⌥↵ queues · esc stops` : "esc stops") : `${sendKey} send`;
  const modeNote = MODES.find((item) => item.id === mode)?.hint;

  /** The microphone and Send: at the end of the controls, and on a phone beside the words, in reach of a thumb. */
  const speakOrSend = (
    <div className="go">
      <button type="button" className="cz-round" aria-label="Speak your message" data-tip="Speak: you check the words before they are sent" disabled={disabled} onClick={() => runAction("chat.speak")}>
        <Icon name="mic" size={16} />
      </button>
      {busy ? (
        <button className="send stop" type="button" aria-label="Stop" onClick={() => runAction("chat.stop")}>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
            <rect x="1.5" y="1.5" width="9" height="9" rx="2" />
          </svg>
        </button>
      ) : (
        <button className="send" type="button" aria-label="Send" disabled={disabled || uploading || (!draft.trim() && files.length === 0)} onClick={() => void submit(draft)}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />
          </svg>
        </button>
      )}
    </div>
  );

  return (
    <div
      ref={around}
      className={`cz ${variant}${over ? " over" : ""}`}
      onPointerDownCapture={claim}
      onFocusCapture={claim}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) {
          event.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      {menu && <ComposerMenu id={listId} menu={menu} choice={choice} onChoice={setChoice} />}
      {queued.map((message, at) => (
        <div className="att" role="status" key={message.key}>
          <span className="tp" style={{ ["--c" as string]: "var(--warn)" }}>queued</span>
          <span className="q">“{message.text}”</span>
          {at === queued.length - 1 && (
            <button className="k-btn xs ghost" type="button" onClick={() => void unqueue()}>
              Cancel{queued.length > 1 && " all"}
            </button>
          )}
        </div>
      ))}
      {aim && (
        <div className="att" role="status">
          <span className="tp" style={{ ["--c" as string]: "var(--vio)" }}>{aim.kind}</span>
          <span className="q">{aim.said}</span>
          <button
            className="k-btn xs ghost"
            type="button"
            onClick={() => {
              giveUpAim();
              setReply(undefined);
            }}
          >
            Cancel
          </button>
        </div>
      )}
      {reply && (
        <div className="att re" role="status">
          <span className="tp">Replying to</span>
          <span className="q">{replyLine(reply, turns)}</span>
          <button type="button" aria-label="Drop the reply" onClick={() => setReply(undefined)}>
            <Icon name="close" size={14} />
          </button>
        </div>
      )}
      {(files.length > 0 || points.shown.length > 0) && (
        <div className="atch">
          {files.map((file) =>
            // Put back from a question or the queue: this page never opened it, so there is no preview of its own.
            file.kept && !file.picture ? (
              <KeptFile key={file.key} file={file.kept} onRemove={() => removeFile(file.key)} />
            ) : (
              <FileCard key={file.key} file={{ name: file.name, media_type: file.type, bytes: file.bytes }} picture={file.picture} sent={file.sent} onRemove={() => removeFile(file.key)} />
            ),
          )}
          {points.shown.map((shown) => (
            <PointCard key={shown.pointer.ref} shown={shown} onRemove={() => setDraft(withoutPointer(draft, shown.pointer))} />
          ))}
        </div>
      )}
      {unread && <p className="cz-say warn">{unread}</p>}
      <div className="wr">
        <div className="cz-box">
          <div ref={mirror} className="mir" aria-hidden="true">
            <Marked text={draft} pointers={points.known} />{"\u200b"}
          </div>
          <textarea
            {...areaProps("chat")}
            ref={box}
            aria-label="Message"
            aria-autocomplete="list"
            aria-controls={menuSize > 0 ? listId : undefined}
            aria-activedescendant={menuSize > 0 ? `${listId}-${choice}` : undefined}
            autoFocus={autoFocus}
            disabled={disabled}
            placeholder={variant === "page" ? `${placeholder}. @ to point at something, / for a command` : "Ask, or say what to change"}
            value={draft}
            onChange={(event) => {
              reportAsking();
              setDraft(event.target.value);
              setCaret(event.target.selectionStart);
            }}
            onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
            onKeyDown={onKeyDown}
            onScroll={(event) => mirror.current?.scrollTo({ top: event.currentTarget.scrollTop })}
            onPaste={(event) => {
              const pasted = [...event.clipboardData.files];
              if (pasted.length === 0) return;
              event.preventDefault();
              void addFiles(pasted);
            }}
          />
        </div>
        {variant === "phone" && !speaking && speakOrSend}
      </div>
      {notice && (
        <Closable name={`said ${notice.at}`}>
          <p className="cz-note" role="alert">
            {notice.what}
          </p>
        </Closable>
      )}
      {voice.phase === "failed" && (
        <Closable name={`voice ${voice.at}`} folded={voice.again ? "Your recording is not written down yet" : undefined}>
          <p className="cz-say warn" role="alert">
            {voice.reason}{" "}
            {voice.again && (
              <button type="button" className="k-btn xs" onClick={() => void writeAgain()}>
                Try again
              </button>
            )}
          </p>
        </Closable>
      )}
      {speaking ? (
        <VoiceBar state={voice} listener={gate.listener ?? "your model"} onDone={finish} onCancel={cancelVoice} />
      ) : (
        <div className="tb">
          <button type="button" className="k-btn xs ghost" aria-label="Attach a file" data-tip="Attach a picture, a PDF or a text file" onClick={() => runAction("chat.attach")}>
            {variant === "page" ? (
              <>
                ＋<span className="lb"> Attach</span>
              </>
            ) : (
              <Icon name="clip" />
            )}
          </button>
          <button type="button" className="k-btn xs ghost" aria-label="Point at something" data-tip="Point at a post, a series, a section or a drawing" onClick={() => {
            setDraft((text) => `${text}${text && !/\s$/.test(text) ? " " : ""}@`);
            box.current?.focus();
            requestAnimationFrame(() => setCaret(box.current?.value.length ?? 0));
          }}>
            @
          </button>
          <button type="button" className="k-btn xs ghost" aria-label="Commands" data-tip="Commands" onClick={() => {
            setDraft((text) => (text === "" || text.endsWith("\n") ? `${text}/` : `${text}\n/`));
            box.current?.focus();
            requestAnimationFrame(() => setCaret(box.current?.value.length ?? 0));
          }}>
            /
          </button>
          <div className="seg" role="radiogroup" aria-label="What it may do" data-tip={modeNote}>
            {MODES.filter((item) => !item.byCommand || item.id === mode).map((item) => (
              <button key={item.id} type="button" role="radio" aria-checked={mode === item.id} className={mode === item.id ? "on" : ""} onClick={() => runAction("chat.setMode", { mode: item.id })}>
                {item.label}
              </button>
            ))}
          </div>
          <button type="button" className={`k-btn xs ghost${planFirst ? " on" : ""}`} aria-pressed={planFirst} data-tip="For the next message: it shows its plan and a time and cost range first, and does nothing until you say go on" onClick={() => runAction("chat.planFirst")}>
            Plan first
          </button>
          {chars > 0 && (
            <span className={`meter${full ? " full" : ""}`} data-tip={full ? "More than the assistant keeps: the middle of what goes along is cut." : "What you point at, against what the assistant keeps of one message."}>
              {meterText(chars)}
            </span>
          )}
          <span className="sp" />
          {(variant === "page" || (variant === "dock" && busy)) && <KeyHint as="span">{hint}</KeyHint>}
          {busy && draft.trim() && (
            <>
              <button className="k-btn xs" type="button" data-tip="Adds your message to the run at its next step" onClick={() => void submit(draft, "steer")}>
                Steer
              </button>
              <button className="k-btn xs ghost" type="button" data-tip="Sends your message when the run ends" onClick={() => void submit(draft, "queue")}>
                Queue
              </button>
            </>
          )}
          {variant !== "phone" && speakOrSend}
        </div>
      )}
      <input
        ref={picker}
        type="file"
        hidden
        multiple
        accept={ACCEPT}
        onChange={(event) => {
          void addFiles([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
    </div>
  );
});

export default Composer;
