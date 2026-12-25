"use client";

import { areaProps } from "@/lib/fieldKinds";
import { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { onOutsidePress } from "../../../lib/outsidePress";
import { adminGet, adminList } from "../../../lib/admin/client";
import {
  MODES,
  applyChoice,
  attachedChars,
  contextFor,
  filterCommands,
  filterPosts,
  mentionedSlugs,
  meterText,
  overBudget,
  postAttachment,
  triggerAt,
  triggerKey,
  type Command,
  type PostAttachment,
  type PostChoice,
  type Trigger,
} from "../../../lib/agent/composer";
import type { Background, OpenPage } from "../../../lib/agent/context";
import { downloadConversation } from "../../../lib/agent/exportChat";
import { ACCEPT, unreadWarning } from "../../../lib/agent/files";
import { NO_LISTENER, insertWords } from "../../../lib/agent/speech";
import { reportAsking } from "../../../lib/agent/typing";
import { useAiGate } from "../../../lib/ai/useAiGate";
import { warmRenderer } from "../../../lib/editor/renderWasm";
import { holdsImportedWords } from "../../../lib/imported";
import { failureWords } from "../../../lib/failureWords";
import { replyLine, type Reply } from "../../../lib/agent/reply";
import { KeyHint } from "../../KeyHint";
import type { Outgoing, Place } from "../../../lib/agent/waiting";
import { registerSurface } from "../../../lib/actions/surfaces";
import type { ChatSurface } from "../../../lib/actions/chat";
import { runAction } from "../../../lib/actions/registry";
import { useAssistantThread } from "./AssistantProvider";
import Closable from "./Closable";
import { FileCard, KeptFile } from "./FileCard";
import { Icon } from "./icons";
import { pinAnswer } from "../../../lib/agent/pinnedAnswers";
import { useAppCommands } from "./useAppCommands";
import { useAttachedFiles } from "./useAttachedFiles";
import { useConversationDeeds } from "./useConversationDeeds";
import { filesOfSame, replyOf } from "./useAssistant";
import { useDictation } from "./useDictation";
import { useStamped } from "./useStamped";
import VoiceBar from "./VoiceBar";
import CloseIcon from "../../ui/CloseIcon";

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
 * posts attached to a message, `@` for a post and `/` for a command, a message queued behind a run, and the meter of what is attached.
 */
const Composer = forwardRef<ComposerHandle, Props>(function Composer({ variant, placeholder = "Message the assistant", autoFocus = false, background, open, onSent, commands, globalKeys = true, disabled = false }, handle) {
  const { turns, busy, restoring, send, queued, queue, unqueue: takeQueued, stop, steer, mode, setMode, planFirst, togglePlanFirst, thread, newChat, togglePin, setHistoryOpen } = useAssistantThread();
  const deeds = useConversationDeeds();
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [attachedPosts, setAttachedPosts] = useState<PostAttachment[]>([]);
  const [aim, setAim] = useState<Aim | null>(null);
  const [reply, setReply] = useState<Reply | undefined>(undefined);
  const [caret, setCaret] = useState(0);
  const [choice, setChoice] = useState(0);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [posts, setPosts] = useState<PostChoice[] | null>(null);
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

  /** Your posts, read the first time `@` is typed or sent, and kept for the rest of the visit. */
  const listPosts = useCallback(async (): Promise<PostChoice[]> => {
    if (posts) return posts;
    const listed = (await adminList()).map(({ slug, title, status, kind }) => ({ slug, title, status, kind }));
    setPosts(listed);
    return listed;
  }, [posts]);
  useEffect(() => {
    if (trigger?.kind === "mention") listPosts().catch(() => setNotice("Your posts could not be listed. Try @ again in a moment."));
  }, [trigger?.kind, listPosts, setNotice]);

  const { chat, app } = useAppCommands(trigger?.kind === "command");
  const menu = useMemo<{ kind: "mention"; items: PostChoice[] } | { kind: "command"; items: Command[] } | null>(() => !trigger
    ? null
    : trigger.kind === "mention"
      ? { kind: "mention", items: filterPosts(posts ?? [], trigger.query) }
      : { kind: "command", items: filterCommands(trigger.query, commands?.(), chat, app) }, [trigger, posts, commands, chat, app]);
  const menuSize = menu?.items.length ?? 0;
  const around = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!trigger) return;
    return onOutsidePress((target) => Boolean(around.current?.contains(target)), () => setDismissed(triggerKey(trigger)));
  }, [trigger]);
  useEffect(() => setChoice(0), [trigger?.kind, trigger?.query]);
  // The arrow keys can walk past the menu's edge; the chosen one stays in view.
  const list = useRef<HTMLDivElement>(null);
  const listId = useId();
  useEffect(() => {
    list.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [choice, menu]);

  const chars = attachedChars(attachedPosts);
  const full = overBudget(chars);

  /** `current` with the post `slug` added, read as it is saved now. */
  const withPost = useCallback(async (current: PostAttachment[], slug: string): Promise<PostAttachment[]> => {
    if (current.some((item) => item.id === `post:${slug}`)) return current;
    const doc = await adminGet(slug);
    return [...current, postAttachment(slug, doc.title, doc.status, doc.body_markdown, holdsImportedWords(doc))];
  }, []);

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
      setAttachedPosts(messages.flatMap((message) => message.posts ?? []));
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
      setNotice(null);
      let carried = attachedPosts;
      try {
        for (const slug of await mentionedSlugs(text, listPosts)) carried = await withPost(carried, slug);
      } catch {
        setNotice("A post you mentioned could not be read. Send again, or remove the mention.");
        return;
      }
      const released = releaseFiles();
      // A reworded question had its files in the box, so having none there means they were taken out.
      const message: Outgoing = { text, context: contextFor(carried, background?.()), posts: carried, files: released.length > 0 || aim?.kind === "editing" ? released : undefined, place, reply: about ?? undefined, open: open?.() };
      // A question sent again from the conversation leaves what is being typed alone, and what that replies to.
      setDraft((kept) => (kept.trim() === typed.trim() ? "" : kept));
      setReply((kept) => (kept === about ? undefined : kept));
      setAim(null);
      setAttachedPosts([]);
      if (!busy && !restoring) {
        dispatch(message);
        return;
      }
      // Words go into the run that is going; files and what a message replies to cannot, so one that carries some waits for the run to end instead.
      if (!restoring && how === "steer" && carried.length === 0 && !message.files?.length && !message.reply && (await steer(message.text))) return;
      await queue(message).catch((error: unknown) => {
        setNotice(failureWords(error, "Your message could not be queued. Send it again."));
        putMessagesBack([message]);
      });
    },
    [aim, reply, attachedPosts, files.length, uploading, releaseFiles, withPost, background, open, busy, restoring, dispatch, listPosts, putMessagesBack, steer, queue, setNotice],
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

  const finishChoice = (replacement: string, nextTrigger: Trigger) => {
    const next = applyChoice(draft, nextTrigger, replacement);
    setDraft(next.text);
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(next.caret, next.caret);
      setCaret(next.caret);
    });
  };

  const choosePost = (post: PostChoice) => {
    if (!trigger) return;
    finishChoice(`@${post.slug} `, trigger);
  };

  const chooseCommand = (command: Command) => {
    if (!trigger) return;
    if (command.does === "insert") return finishChoice(command.text, trigger);
    finishChoice(command.does === "mode" ? (command.text ?? "") : "", trigger);
    if (command.does === "call") command.run();
    else setMode(command.mode);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (menu && menuSize > 0) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setChoice((index) => (index + (event.key === "ArrowDown" ? 1 : menuSize - 1)) % menuSize);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        if (menu.kind === "mention") choosePost(menu.items[choice]);
        else chooseCommand(menu.items[choice]);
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
      {menu && menuSize > 0 && (
        <div ref={list} id={listId} className="cz-menu" role="listbox" aria-label={menu.kind === "mention" ? "Posts" : "Commands"}>
          {menu.kind === "mention"
            ? menu.items.map((post, index) => (
                <button key={post.slug} id={`${listId}-${index}`} type="button" role="option" aria-selected={index === choice} className={index === choice ? "on" : ""} onMouseMove={() => setChoice(index)} onMouseDown={(event) => event.preventDefault()} onClick={() => choosePost(post)}>
                  <b>{post.title}</b>
                  <small>{post.status}</small>
                </button>
              ))
            : menu.items.map((command, index) => (
                <button key={command.name} id={`${listId}-${index}`} type="button" role="option" aria-selected={index === choice} className={index === choice ? "on" : ""} onMouseMove={() => setChoice(index)} onMouseDown={(event) => event.preventDefault()} onClick={() => chooseCommand(command)}>
                  <b>/{command.name}</b>
                  <small>{command.hint}</small>
                </button>
              ))}
        </div>
      )}
      {menu && menuSize === 0 && menu.kind === "mention" && posts && <div className="cz-menu none">No post matches “{trigger?.query}”.</div>}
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
      {(files.length > 0 || attachedPosts.length > 0) && (
        <div className="atch">
          {files.map((file) =>
            // Put back from a question or the queue: this page never opened it, so there is no preview of its own.
            file.kept && !file.picture ? (
              <KeptFile key={file.key} file={file.kept} onRemove={() => removeFile(file.key)} />
            ) : (
              <FileCard key={file.key} file={{ name: file.name, media_type: file.type, bytes: file.bytes }} picture={file.picture} sent={file.sent} onRemove={() => removeFile(file.key)} />
            ),
          )}
          {attachedPosts.map((post) => (
            <span className="chip post" key={post.id}>
              <span className="nm">@{post.slug}</span>
              <button type="button" aria-label={`Remove ${post.slug}`} onClick={() => setAttachedPosts((all) => all.filter((other) => other.id !== post.id))}>
                <CloseIcon size={14} />
              </button>
            </span>
          ))}
        </div>
      )}
      {unread && <p className="cz-say warn">{unread}</p>}
      <div className="wr">
        <textarea
          {...areaProps("chat")}
          ref={box}
          aria-label="Message"
          aria-autocomplete="list"
          aria-controls={menuSize > 0 ? listId : undefined}
          aria-activedescendant={menuSize > 0 ? `${listId}-${choice}` : undefined}
          autoFocus={autoFocus}
          disabled={disabled}
          placeholder={variant === "page" ? `${placeholder}. @ for a post, / for a command` : "Ask, or say what to change"}
          value={draft}
          onChange={(event) => {
            reportAsking();
            setDraft(event.target.value);
            setCaret(event.target.selectionStart);
          }}
          onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
          onKeyDown={onKeyDown}
          onPaste={(event) => {
            const pasted = [...event.clipboardData.files];
            if (pasted.length === 0) return;
            event.preventDefault();
            void addFiles(pasted);
          }}
        />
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
          <button type="button" className="k-btn xs ghost" aria-label="Mention a post" data-tip="Mention a post" onClick={() => {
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
            <span className={`meter${full ? " full" : ""}`} data-tip={full ? "More than the assistant keeps: the middle of what is attached is cut." : "What is attached, against what the assistant keeps of one message."}>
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
