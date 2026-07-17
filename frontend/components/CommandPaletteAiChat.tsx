"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  adminAddAiMessage,
  adminCreateAiConversation,
  adminDeleteAiConversation,
  adminGetAiConversation,
  adminListAiConversations,
  type AiChatMessage,
  type AiConversationSummary,
} from "../lib/admin/client";
import { adminSave } from "../lib/auth";
import { aiErrorMessage } from "../lib/editor/aiErrorMessage";

type View = "list" | "chat";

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
  const scrollRef = useRef<HTMLDivElement>(null);
  const startedInitialRef = useRef(false);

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

  function startNewChat() {
    setActiveId(null);
    setMessages([]);
    setInput("");
    setError(null);
    setView("chat");
  }

  function openConversation(id: string) {
    setError(null);
    adminGetAiConversation(id)
      .then((detail) => {
        setActiveId(detail.id);
        setMessages(detail.messages.filter((m) => m.role !== "system"));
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
            <div key={c.id} className="cmdk-ai-conv-row" onClick={() => openConversation(c.id)}>
              <span className="cmdk-ai-conv-title">{c.title}</span>
              <button
                type="button"
                className="cmdk-ai-conv-del"
                title="Delete conversation"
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
        {messages.map((m, i) => (
          <div key={i} className={`cmdk-ai-msg cmdk-ai-msg-${m.role}`}>
            <div className="cmdk-ai-msg-content">{m.content}</div>
            {m.role === "assistant" && (
              <div className="cmdk-ai-msg-actions">
                <button type="button" onClick={() => void navigator.clipboard.writeText(m.content)}>
                  Copy
                </button>
                <button type="button" onClick={() => insertAsDraft(m.content)}>
                  Insert as new draft
                </button>
              </div>
            )}
          </div>
        ))}
        {sending && <div className="cmdk-ai-msg cmdk-ai-msg-assistant cmdk-ai-thinking">Thinking…</div>}
      </div>
      {error && <div className="cmdk-ai-error">{error}</div>}
      <div className="cmdk-ai-input-row">
        <input
          className="cmdk-ai-input"
          placeholder="Ask anything about your site, or for writing help…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void send(input);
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
