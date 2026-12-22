"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { askAssistant } from "../../lib/agent/ask";
import { dockAvailable, openAssistant } from "../../lib/agent/dock";
import { getThread, listThreads, patchThread, type ThreadSummary } from "../../lib/agent/threads";
import { adminSave } from "../../lib/auth";
import { aiErrorMessage } from "../../lib/editor/aiErrorMessage";
import RichAnswer from "../ai/RichAnswer";
import { KeyHint } from "../KeyHint";

function Spark({ className = "" }: { className?: string }) {
  return (
    <svg className={`k-spark ${className}`} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
    </svg>
  );
}

type Message = { role: "user" | "assistant"; content: string };

/** A question asked from the palette; `id` changes on every ↵. */
export type AskQuestion = { id: number; text: string };

/**
 * ⌘K's ✦ Ask scope (docs/redesign Search board): the palette's input is the
 * question, answered by the assistant (it can search the site). Owner-only, and
 * multi-turn: each conversation is an assistant thread, the same list the Assistant page shows.
 */
export function AskPanel({ question, onClose }: { question: AskQuestion | null; onClose: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const [conversations, setConversations] = useState<ThreadSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const refreshList = () => {
    listThreads("", "chats")
      .then(setConversations)
      .catch(() => {});
  };

  useEffect(() => {
    refreshList();
  }, []);

  // Each ↵ in the palette asks once, even when the same words are asked again.
  useEffect(() => {
    if (question) void send(question.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, sending]);

  function startNewChat() {
    setActiveId(null);
    setMessages([]);
    setError(null);
  }

  function openConversation(id: string) {
    setError(null);
    getThread(id)
      .then((detail) => {
        setActiveId(detail.id);
        setMessages(
          detail.turns_list.flatMap((turn): Message[] => [
            { role: "user", content: turn.prompt },
            ...(turn.answer ? [{ role: "assistant" as const, content: turn.answer }] : []),
          ]),
        );
      })
      .catch(() => setError("Couldn't load that conversation. Try again."));
  }

  function archiveConversation(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    patchThread(id, { archived: true })
      .then(() => {
        refreshList();
        if (activeId === id) startNewChat();
      })
      .catch(() => {});
  }

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setError(null);
    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setSending(true);
    try {
      // Read live at send-time, not once at panel-open — the owner may keep
      // editing the doc while chatting, and the reply should reflect its
      // current state. `undefined` outside an editor page (getter unset).
      const open = window.__getEditorDoc?.();
      const answer = await askAssistant(trimmed, {
        thread: activeId,
        context: open ? { text: `Title: ${open.title}\n\n${open.body}`, outside: open.outside } : undefined,
      });
      setActiveId(answer.thread);
      setMessages((prev) => [...prev, { role: "assistant", content: answer.text }]);
      refreshList();
    } catch (err) {
      setError(aiErrorMessage(err));
      // Roll back the optimistically-added user message — it never actually sent.
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setSending(false);
    }
  }

  /** Asks the last question again as a new turn of the same conversation. */
  function askAgain() {
    const last = [...messages].reverse().find((m) => m.role === "user");
    if (last && !sending) void send(last.content);
  }

  function insertAsDraft(content: string) {
    const firstLine = content.trim().split("\n")[0]?.replace(/^#+\s*/, "") ?? "Untitled";
    const title = firstLine.length > 80 ? `${firstLine.slice(0, 80)}…` : firstLine;
    adminSave({
      slug: "",
      kind: "post",
      title,
      summary: "",
      status: "draft",
      scheduled_at: null,
      body: content,
      cover_image: null,
      series: null,
      metadata: {},
    })
      .then(({ slug }) => {
        onClose();
        router.push(`/admin/edit/${slug}`);
      })
      .catch(() => setError("Couldn't create a draft from that message. Try again."));
  }

  if (messages.length === 0 && !sending) {
    return (
      <div className="sp-ans">
        <p className="sp-ans-hint">
          Ask about anything on the site. <KeyHint>↵</KeyHint> asks; the assistant searches your posts to answer.
        </p>
        {error && <p className="sp-ans-err">{error}</p>}
        {conversations.length > 0 && (
          <>
            <span className="sp-grp">Earlier</span>
            <ul className="sp-convs">
              {conversations.map((c) => (
                <li key={c.id}>
                  <button type="button" className="sp-conv" onClick={() => openConversation(c.id)}>
                    {c.title}
                  </button>
                  <button
                    type="button"
                    className="sp-conv-del"
                    aria-label={`Archive conversation: ${c.title}`}
                    onClick={(e) => archiveConversation(c.id, e)}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="sp-ans" ref={scrollRef}>
      {messages.map((m, i) =>
        m.role === "user" ? (
          <div key={i} className="k-msg me">
            {m.content}
          </div>
        ) : (
          <div key={i} className="k-ai-card">
            <div className="h">
              <Spark />
              Answer
            </div>
            <RichAnswer text={m.content} streaming={false} />
            <div className="k-ai-acts">
              <button type="button" onClick={() => void navigator.clipboard.writeText(m.content)}>
                Copy
              </button>
              <button type="button" onClick={() => insertAsDraft(m.content)}>
                New draft from this
              </button>
              {i === messages.length - 1 && (
                <button type="button" onClick={askAgain} disabled={sending}>
                  ↻ Again
                </button>
              )}
              {i === messages.length - 1 && activeId && dockAvailable(pathname) && (
                <button
                  type="button"
                  className="go"
                  onClick={() => {
                    onClose();
                    openAssistant({ thread: activeId });
                  }}
                >
                  Open in panel →
                </button>
              )}
            </div>
          </div>
        ),
      )}
      {sending && (
        <div className="k-ai-card" aria-live="polite">
          <div className="h">
            <Spark className="k-shim" />
            Answering
          </div>
          <span className="k-typing" aria-label="Answering">
            <i />
            <i />
            <i />
          </span>
        </div>
      )}
      {error && <p className="sp-ans-err">{error}</p>}
      <button type="button" className="sp-ans-new" onClick={startNewChat}>
        + New conversation
      </button>
    </div>
  );
}
