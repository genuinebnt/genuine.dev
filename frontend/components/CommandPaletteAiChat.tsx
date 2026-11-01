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
} from "../lib/admin/client";
import { adminSave } from "../lib/auth";
import { aiErrorMessage } from "../lib/editor/aiErrorMessage";
import { postPath } from "../lib/cmsPages";

type View = "list" | "chat";

/**
 * A fresh `{ __html }` object literal every render makes React re-diff (and
 * reapply) `dangerouslySetInnerHTML` by object reference, not string content —
 * the same bug class that wiped out the editor's mermaid preview. Isolating
 * it in its own component keeps the memoized object stable across unrelated
 * re-renders of the message list (new messages arriving, `sending` toggling).
 */
function RenderedMessage({ html }: { html: string }) {
  const prop = useMemo(() => ({ __html: html }), [html]);
  return <div className="cmdk-ai-msg-content cmdk-ai-msg-rendered prose" dangerouslySetInnerHTML={prop} />;
}

/**
 * Cmd+K's open-ended AI chat — multi-turn, persisted server-side
 * (`ai_conversations`/`ai_messages`), swapped into the palette body in place
 * of the search list. `initialPrompt` (from a predefined "AI: Suggest
 * article ideas" command) skips straight to starting a new conversation with
 * that message; otherwise it opens on the resumable conversation list.
 */
export function CommandPaletteAiChat({
  initialPrompt,
  onClose,
}: {
  initialPrompt?: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [view, setView] = useState<View>(initialPrompt ? "chat" : "list");
  const [conversations, setConversations] = useState<AiConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [input, setInput] = useState("");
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
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const startedInitialRef = useRef(false);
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

  useEffect(() => {
    if (initialPrompt && !startedInitialRef.current) {
      startedInitialRef.current = true;
      void send(initialPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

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
    setInput("");
    setError(null);
    setView("chat");
  }

  function openConversation(id: string) {
    setError(null);
    adminGetAiConversation(id)
      .then((detail) => {
        sessionRef.current += 1;
        setActiveId(detail.id);
        setMessages(detail.messages.filter((m) => m.role !== "system"));
        setHtml({});
        setView("chat");
      })
      .catch(() => setError("Could not load that conversation."));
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
    setInput("");
    if (inputRef.current) inputRef.current.style.height = "auto";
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
      body: content,
      cover_image: null,
      metadata: {},
    })
      .then(({ slug }) => {
        onClose();
        router.push(`/admin/edit/${slug}`);
      })
      .catch(() => setError("Could not create a draft from that message."));
  }

  function growInput() {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }

  if (view === "list") {
    return (
      <div className="cmdk-ai-chat">
        <div className="cmdk-ai-list-head">
          <button type="button" className="cmdk-ai-new" onClick={startNewChat}>
            + New chat
          </button>
        </div>
        <div className="cmdk-ai-conv-list">
          {conversations.length === 0 && <div className="cmdk-empty">No conversations yet.</div>}
          {conversations.map((c) => (
            <div
              key={c.id}
              className="cmdk-ai-conv-row"
              role="button"
              tabIndex={0}
              onClick={() => openConversation(c.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  openConversation(c.id);
                }
              }}
            >
              <span className="cmdk-ai-conv-title">{c.title}</span>
              <button
                type="button"
                className="cmdk-ai-conv-del"
                title="Delete conversation"
                aria-label={`Delete conversation: ${c.title}`}
                onClick={(e) => deleteConversation(c.id, e)}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="cmdk-ai-chat">
      <div className="cmdk-ai-chat-head">
        <button type="button" className="cmdk-ai-back" onClick={() => setView("list")}>
          ← history
        </button>
      </div>
      <div className="cmdk-ai-messages" ref={scrollRef}>
        {messages.map((m, i) => {
          const isLastAssistant = m.role === "assistant" && i === messages.length - 1;
          return (
            <div key={i} className={`cmdk-ai-msg cmdk-ai-msg-${m.role}`}>
              {m.role === "assistant" && html[i] !== undefined ? (
                <RenderedMessage html={html[i]} />
              ) : (
                <div className="cmdk-ai-msg-content">{m.content}</div>
              )}
              {m.role === "assistant" && m.sources && m.sources.length > 0 && (
                <div className="cmdk-ai-msg-sources">
                  Sourced from:{" "}
                  {m.sources.map((s, si) => (
                    <a key={s.slug} href={postPath(s.slug)} target="_blank" rel="noreferrer">
                      {s.title}
                      {si < (m.sources?.length ?? 0) - 1 ? ", " : ""}
                    </a>
                  ))}
                </div>
              )}
              {m.role === "assistant" && (
                <div className="cmdk-ai-msg-actions">
                  <button type="button" onClick={() => void navigator.clipboard.writeText(m.content)}>
                    Copy
                  </button>
                  <button type="button" onClick={() => insertAsDraft(m.content)}>
                    Insert as new draft
                  </button>
                  {isLastAssistant && (
                    <button type="button" onClick={() => void regenerate()} disabled={sending}>
                      ↻ Regenerate
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {sending && <div className="cmdk-ai-msg cmdk-ai-msg-assistant cmdk-ai-thinking">Thinking…</div>}
      </div>
      {error && <div className="cmdk-ai-error">{error}</div>}
      <div className="cmdk-ai-input-row">
        <textarea
          ref={inputRef}
          className="cmdk-ai-input cmdk-ai-input-multiline"
          placeholder="Ask anything about your site, or for writing help… (Enter to send, Shift+Enter for a new line)"
          value={input}
          rows={2}
          onChange={(e) => {
            setInput(e.target.value);
            growInput();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
          autoFocus
        />
        <button type="button" className="cmdk-ai-send" onClick={() => void send(input)} disabled={sending || !input.trim()}>
          Send
        </button>
      </div>
    </div>
  );
}
