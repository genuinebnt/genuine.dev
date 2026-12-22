"use client";

import { areaProps } from "@/lib/fieldKinds";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { adminGet, adminList, uploadImage } from "../../../lib/admin/client";
import {
  MODES,
  applyChoice,
  attachedChars,
  contextFor,
  fileAttachment,
  filterCommands,
  filterPosts,
  imageAttachment,
  isImageFile,
  mentionedSlugs,
  meterText,
  overBudget,
  postAttachment,
  refuseFile,
  triggerAt,
  type Attachment,
  type Command,
  type PostChoice,
  type Trigger,
} from "../../../lib/agent/composer";
import { downloadConversation } from "../../../lib/agent/exportChat";
import { warmRenderer } from "../../../lib/editor/renderWasm";
import { KeyHint } from "../../KeyHint";
import { Icon } from "./icons";
import { useAssistantThread } from "./AssistantProvider";

const DRAFT_KEY = "genuine:assistant.draft";
const MAX_HEIGHT = 200;

/** What the screen around the composer can ask of it: send something as if typed, fill the box, put the caret in it. */
export type ComposerHandle = {
  submit: (text: string) => void;
  setDraft: (text: string) => void;
  focus: () => void;
};

type Waiting = { text: string; context?: string; attached: string[] };

type Props = {
  /** `page` sends on ⌘↵, `dock` and `phone` on Enter; the phone drops what a thumb does not need. */
  variant: "page" | "dock" | "phone";
  /** The Assistant page's words for its empty box; the pane and the phone have their own short line. */
  placeholder?: string;
  autoFocus?: boolean;
  /** What the page around the chat adds to every message (what the owner is looking at); read when the message is sent. */
  background?: () => string | undefined;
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
const Composer = forwardRef<ComposerHandle, Props>(function Composer({ variant, placeholder = "Message the assistant", autoFocus = false, background, onSent, commands, globalKeys = true, disabled = false }, handle) {
  const { turns, busy, restoring, send, stop, steer, mode, setMode, planFirst, togglePlanFirst, thread, newChat, togglePin } = useAssistantThread();
  const box = useRef<HTMLTextAreaElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const [caret, setCaret] = useState(0);
  const [choice, setChoice] = useState(0);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [posts, setPosts] = useState<PostChoice[] | null>(null);
  const [working, setWorking] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const lastAsked = turns.findLast((turn) => turn.role === "me");

  // A chat on screen will have replies to draw, so the renderer is fetched before the first one arrives.
  useEffect(() => warmRenderer(), []);

  // The unsent message survives a reload or leaving the page.
  useEffect(() => setDraft(window.sessionStorage.getItem(DRAFT_KEY) ?? ""), []);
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
    return found && `${found.kind}:${found.start}` !== dismissed ? found : null;
  }, [draft, caret, dismissed]);

  // The list of posts is read the first time `@` is typed, and kept for the rest of the visit.
  useEffect(() => {
    if (trigger?.kind !== "mention" || posts) return;
    void adminList()
      .then((items) => setPosts(items.map((item) => ({ slug: item.slug, title: item.title, status: item.status, kind: item.kind }))))
      .catch(() => setNotice("Your posts could not be listed. Try @ again in a moment."));
  }, [trigger?.kind, posts]);

  const menu = useMemo<{ kind: "mention"; items: PostChoice[] } | { kind: "command"; items: Command[] } | null>(() => !trigger
    ? null
    : trigger.kind === "mention"
      ? { kind: "mention", items: filterPosts(posts ?? [], trigger.query) }
      : { kind: "command", items: filterCommands(trigger.query, commands?.()) }, [trigger, posts, commands]);
  const menuSize = menu?.items.length ?? 0;
  useEffect(() => setChoice(0), [trigger?.kind, trigger?.query]);

  const chars = attachedChars(attachments);
  const full = overBudget(chars);

  const addFiles = useCallback(
    async (list: File[]) => {
      setNotice(null);
      let count = attachments.length;
      for (const file of list) {
        const refused = refuseFile(file, count);
        if (refused) {
          setNotice(refused);
          continue;
        }
        count += 1;
        const id = `${file.name}:${file.size}:${file.lastModified}`;
        setWorking((n) => n + 1);
        try {
          const item = isImageFile(file) ? imageAttachment(id, file.name, await uploadImage(file)) : fileAttachment(id, file.name, await file.text());
          setAttachments((all) => (all.some((other) => other.id === id) ? all : [...all, item]));
        } catch {
          setNotice(`${file.name} could not be attached. Try again.`);
        } finally {
          setWorking((n) => n - 1);
        }
      }
    },
    [attachments.length],
  );

  /** `current` with the post `slug` added, read as it is saved now. */
  const withPost = useCallback(async (current: Attachment[], slug: string): Promise<Attachment[]> => {
    if (current.some((item) => item.id === `post:${slug}`)) return current;
    const doc = await adminGet(slug);
    return [...current, postAttachment(slug, doc.title, doc.status, doc.body_markdown)];
  }, []);

  const dispatch = useCallback(
    (message: Waiting) => {
      void send(message.text, message.context, undefined, message.attached);
      onSent?.();
    },
    [onSent, send],
  );

  const submit = useCallback(
    async (typed: string, how: "steer" | "queue" = "steer") => {
      const text = typed.trim();
      if (!text) return;
      setNotice(null);
      let carried = attachments;
      try {
        for (const slug of mentionedSlugs(text, (posts ?? []).map((post) => post.slug))) carried = await withPost(carried, slug);
      } catch {
        setNotice("A post you mentioned could not be read. Send again, or remove the mention.");
        return;
      }
      const message: Waiting = { text, context: contextFor(carried, background?.()), attached: carried.map((item) => item.name) };
      setDraft("");
      setAttachments([]);
      if (!busy && !restoring) {
        dispatch(message);
        return;
      }
      // Words go into the run that is going; files cannot, so a message that carries some waits for the run to end instead.
      if (!restoring && how === "steer" && carried.length === 0 && (await steer(message.text))) return;
      setWaiting(message);
    },
    [attachments, withPost, background, busy, restoring, dispatch, posts, steer],
  );

  // What was queued goes once the run before it ends.
  useEffect(() => {
    if (busy || restoring || !waiting) return;
    const next = waiting;
    setWaiting(null);
    dispatch(next);
  }, [busy, restoring, waiting, dispatch]);

  useImperativeHandle(handle, () => ({
    submit: (text) => void submit(text, "queue"),
    setDraft: (text) => {
      setDraft(text);
      box.current?.focus();
    },
    focus: () => box.current?.focus(),
  }));

  // Stopping is a decision about the run, not about the message waiting behind it: that comes back to the box.
  const halt = useCallback(() => {
    if (waiting) {
      setDraft(waiting.text);
      setWaiting(null);
    }
    stop();
  }, [stop, waiting]);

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
    else if (command.does === "mode") setMode(command.mode);
    else if (command.action === "attach") files.current?.click();
    else if (command.action === "pin") togglePin();
    else if (command.action === "new") newChat();
    else downloadConversation(thread?.title ?? "New chat", turns);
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
      if (trigger) setDismissed(`${trigger.kind}:${trigger.start}`);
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

  return (
    <div
      className={`cz ${variant}${over ? " over" : ""}`}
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
        <div className="cz-menu" role="listbox" aria-label={menu.kind === "mention" ? "Posts" : "Commands"}>
          {menu.kind === "mention"
            ? menu.items.map((post, index) => (
                <button key={post.slug} type="button" role="option" aria-selected={index === choice} className={index === choice ? "on" : ""} onMouseEnter={() => setChoice(index)} onMouseDown={(event) => event.preventDefault()} onClick={() => choosePost(post)}>
                  <b>{post.title}</b>
                  <small>
                    {post.status} · {post.slug}
                  </small>
                </button>
              ))
            : menu.items.map((command, index) => (
                <button key={command.name} type="button" role="option" aria-selected={index === choice} className={index === choice ? "on" : ""} onMouseEnter={() => setChoice(index)} onMouseDown={(event) => event.preventDefault()} onClick={() => chooseCommand(command)}>
                  <b>/{command.name}</b>
                  <small>{command.hint}</small>
                </button>
              ))}
        </div>
      )}
      {menu && menuSize === 0 && menu.kind === "mention" && posts && <div className="cz-menu none">No post matches “{trigger?.query}”.</div>}
      {waiting && (
        <div className="att" role="status">
          <span className="tp" style={{ ["--c" as string]: "var(--warn)" }}>queued</span>
          <span className="q">“{waiting.text}”</span>
          <button
            className="k-btn xs ghost"
            type="button"
            onClick={() => {
              setDraft(waiting.text);
              setWaiting(null);
            }}
          >
            Cancel
          </button>
        </div>
      )}
      {(attachments.length > 0 || working > 0) && (
        <div className="atch">
          {attachments.map((item) => (
            <span className={`chip ${item.kind}`} key={item.id} data-tip={item.note}>
              <span className="nm">{item.kind === "post" ? `@${item.name}` : item.name}</span>
              <button type="button" aria-label={`Remove ${item.name}`} onClick={() => setAttachments((all) => all.filter((other) => other.id !== item.id))}>
                ×
              </button>
            </span>
          ))}
          {working > 0 && <span className="chip working">Reading…</span>}
        </div>
      )}
      <textarea
        {...areaProps("chat")}
        ref={box}
        aria-label="Message"
        autoFocus={autoFocus}
        disabled={disabled}
        placeholder={variant === "page" ? `${placeholder}. @ for a post, / for a command` : "Ask, or say what to change"}
        value={draft}
        onChange={(event) => {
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
      {notice && (
        <p className="cz-note" role="alert">
          {notice}
        </p>
      )}
      <div className="tb">
        <button type="button" className="k-btn xs ghost" aria-label="Attach a file or an image" data-tip="Attach an image or a text file" onClick={() => files.current?.click()}>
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
            <button key={item.id} type="button" role="radio" aria-checked={mode === item.id} className={mode === item.id ? "on" : ""} onClick={() => setMode(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <button type="button" className={`k-btn xs ghost${planFirst ? " on" : ""}`} aria-pressed={planFirst} data-tip="For the next message: it shows its plan and a time and cost range first, and does nothing until you say go on" onClick={togglePlanFirst}>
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
        {busy ? (
          <button className="send stop" type="button" aria-label="Stop" onClick={halt}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
              <rect x="1.5" y="1.5" width="9" height="9" rx="2" />
            </svg>
          </button>
        ) : (
          <button className="send" type="button" aria-label="Send" disabled={disabled || !draft.trim()} onClick={() => void submit(draft)}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />
            </svg>
          </button>
        )}
      </div>
      <input
        ref={files}
        type="file"
        hidden
        multiple
        accept="image/*,text/*,.md,.csv,.tsv,.json,.yml,.yaml,.toml,.log,.rs,.ts,.tsx,.js,.jsx,.py,.go,.sql,.sh"
        onChange={(event) => {
          void addFiles([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
    </div>
  );
});

export default Composer;
