"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  adminAddAiMessage,
  adminCreateAiConversation,
  adminDeleteAiConversation,
  adminGetAiConversation,
  adminListAiConversations,
  adminPreview,
  adminRegenerateLastAiMessage,
  type AiChatMessage,
  type AiConversationSummary,
} from "../../lib/admin/client";
import { adminSave } from "../../lib/auth";
import { aiErrorMessage } from "../../lib/editor/aiErrorMessage";

/**
 * A fresh `{ __html }` object literal every render makes React re-diff (and
 * reapply) `dangerouslySetInnerHTML` by object reference, not string content.
 * Isolating it keeps the memoized object stable across unrelated re-renders.
 */
function RenderedAnswer({ html }: { html: string }) {
  const prop = useMemo(() => ({ __html: html }), [html]);
  return <div className="k-ai-body prose" dangerouslySetInnerHTML={prop} />;
}

function Spark({ className = "" }: { className?: string }) {
  return (
    <svg className={`k-spark ${className}`} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
    </svg>
  );
}

/** A question asked from the palette; `id` changes on every ↵. */
export type AskQuestion = { id: number; text: string };

/**
 * ⌘K's ✦ Ask scope (docs/redesign Search board): the palette's input is the
 * question, and answers come with the pages they drew on. Owner-only, and
 * multi-turn, persisted server-side (`ai_conversations`/`ai_messages`).
 */
export function AskPanel({
  question,
  hrefOf,
  onClose,
}: {
  question: AskQuestion | null;
  /** A source page's URL, from the palette's index. */
  hrefOf: (slug: string) => string | undefined;
  onClose: () => void;
}) {
  const router = useRouter();
  const [conversations, setConversations] = useState<AiConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Assistant replies are markdown (the system prompt teaches the site's own
  // directive syntax) — rendered through the same `/admin/preview` pipeline
  // publish/the editor already use, rather than a new client markdown lib.
  // Keyed by message index; cleared whenever `messages` is reset wholesale
  // (new chat / switch conversation / regenerate) so stale indices can't
  // leak content from a previous message into a new one.
  const [html, setHtml] = useState<Record<number, string>>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  // Bumped on every wholesale conversation switch (new chat / open a different
  // one). A preview fetch in flight when the switch happens is keyed by a
  // message *index*, and that index can easily exist in the new conversation
  // too — without this guard, a late-resolving fetch for the old conversation
  // would land its HTML on the new one's message at the same index.
  const sessionRef = useRef(0);

  const refreshList = () => {
    adminListAiConversations()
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

  useEffect(() => {
    const session = sessionRef.current;
    messages.forEach((m, i) => {
      if (m.role !== "assistant" || html[i] !== undefined) return;
      adminPreview(m.content)
        .then(({ html: rendered }) => {
          if (sessionRef.current !== session) return;
          setHtml((prev) => ({ ...prev, [i]: rendered }));
        })
        .catch(() => {
          // Rendering is a nicety, not the message itself — on failure just
          // leave that index unset, and the plain-text fallback below shows.
        });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);

  function startNewChat() {
    sessionRef.current += 1;
    setActiveId(null);
    setMessages([]);
    setHtml({});
    setError(null);
  }

  function openConversation(id: string) {
    setError(null);
    adminGetAiConversation(id)
      .then((detail) => {
        sessionRef.current += 1;
        setActiveId(detail.id);
        setMessages(detail.messages.filter((m) => m.role !== "system"));
        setHtml({});
      })
      .catch(() => setError("Couldn't load that conversation. Try again."));
  }

  function deleteConversation(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    adminDeleteAiConversation(id)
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
      const docContext = window.__getEditorDoc?.();
      const detail = activeId
        ? await adminAddAiMessage(activeId, trimmed, docContext)
        : await adminCreateAiConversation(trimmed, docContext);
      setActiveId(detail.id);
      setMessages(detail.messages.filter((m) => m.role !== "system"));
      refreshList();
    } catch (err) {
      setError(aiErrorMessage(err));
      // Roll back the optimistically-added user message — it never actually sent.
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setSending(false);
    }
  }

  async function regenerate() {
    if (!activeId || sending) return;
    setError(null);
    setSending(true);
    try {
      const detail = await adminRegenerateLastAiMessage(activeId);
      setMessages(detail.messages.filter((m) => m.role !== "system"));
      // The regenerated reply lands at the same last index, but its content
      // (and thus rendered HTML) changed — drop the stale cache entry only,
      // not the whole map, so earlier messages don't re-fetch needlessly.
      setHtml((prev) => {
        const next = { ...prev };
        delete next[detail.messages.length - 1];
        return next;
      });
      refreshList();
    } catch (err) {
      setError(aiErrorMessage(err));
    } finally {
      setSending(false);
    }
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
          Ask about anything on the site. <kbd>↵</kbd> asks; answers name the pages they drew on.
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
                    aria-label={`Delete conversation: ${c.title}`}
                    onClick={(e) => deleteConversation(c.id, e)}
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
            {html[i] !== undefined ? <RenderedAnswer html={html[i]} /> : <p>{m.content}</p>}
            {m.sources && m.sources.length > 0 && (
              <div className="k-src">
                {m.sources.map((s) => {
                  const href = hrefOf(s.slug);
                  return href ? (
                    <a key={s.slug} href={href} onClick={onClose}>
                      {s.title}
                    </a>
                  ) : (
                    <span key={s.slug}>{s.title}</span>
                  );
                })}
              </div>
            )}
            <div className="k-ai-acts">
              <button type="button" onClick={() => void navigator.clipboard.writeText(m.content)}>
                Copy
              </button>
              <button type="button" onClick={() => insertAsDraft(m.content)}>
                New draft from this
              </button>
              {i === messages.length - 1 && (
                <button type="button" onClick={() => void regenerate()} disabled={sending}>
                  ↻ Again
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
