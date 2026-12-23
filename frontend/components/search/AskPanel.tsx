"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { sourcesOf, type Source } from "../../lib/agent/sources";
import { listThreads, patchThread, type ThreadSummary } from "../../lib/agent/threads";
import { adminSave } from "../../lib/auth";
import type { AskConversation } from "../../lib/search/useAskConversation";
import RichAnswer from "../ai/RichAnswer";

function Spark({ className = "" }: { className?: string }) {
  return (
    <svg className={`k-spark ${className}`} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
    </svg>
  );
}

/** The site's pages an answer used, as chips that open them. */
function Sources({ of, pages, onOpen }: { of: string; pages: Source[]; onOpen: (href: string) => void }) {
  const sources = sourcesOf(of, pages);
  if (sources.length === 0) return null;
  return (
    <div className="sp-src">
      {sources.map((source) => (
        <button key={source.href} type="button" className="k-chip sm" onClick={() => onOpen(source.href)}>
          {source.title}
        </button>
      ))}
    </div>
  );
}

/**
 * The assistant inside ⌘K (docs/redesign Search board): the palette's box is the question, and the answer, which can search
 * the site, stands where the results were. Owner-only. Until something is asked it shows what can be asked for (`children`)
 * and the earlier conversations.
 */
export function AskPanel({
  talk,
  pages,
  children,
  onClose,
  onOpenPage,
  onOpenPanel,
}: {
  talk: AskConversation;
  /** The site's pages, which an answer's sources are recognised among. */
  pages: Source[];
  children?: ReactNode;
  onClose: () => void;
  onOpenPage: (href: string) => void;
  /** Carries the conversation to the assistant's panel; null where there is no panel or nothing to carry. */
  onOpenPanel: (() => void) | null;
}) {
  const router = useRouter();
  const { messages, sending, error } = talk;
  const [conversations, setConversations] = useState<ThreadSummary[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const refreshList = () => {
    listThreads("", "chats")
      .then(setConversations)
      .catch(() => {});
  };

  // Every answer can add a conversation to the list or rename one in it.
  useEffect(refreshList, [talk.thread]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, sending]);

  function archiveConversation(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    patchThread(id, { archived: true })
      .then(refreshList)
      .catch(() => {});
  }

  /** Asks the last question again as a new turn of the same conversation. */
  function askAgain() {
    const last = messages.findLast((m) => m.role === "user");
    if (last) void talk.send(last.content);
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
      .catch(() => talk.fail("Couldn't create a draft from that message. Try again."));
  }

  if (!talk.active) {
    return (
      <div className="sp-ans">
        <p className="sp-ans-hint">
          Ask about anything on the site. The assistant searches your posts to answer.
        </p>
        {error && <p className="sp-ans-err" role="alert">{error}</p>}
        {children}
        {conversations.length > 0 && (
          <>
            <span className="sp-grp">Earlier</span>
            <ul className="sp-convs">
              {conversations.map((c) => (
                <li key={c.id}>
                  <button type="button" className="sp-conv" onClick={() => talk.open(c.id)}>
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
            <Sources of={m.content} pages={pages} onOpen={onOpenPage} />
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
              {i === messages.length - 1 && onOpenPanel && (
                <button type="button" className="go" onClick={onOpenPanel}>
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
      {error && (
        <div className="k-ai-card" role="alert">
          <p className="sp-ans-err">{error}</p>
          <div className="k-ai-acts">
            <button type="button" onClick={askAgain} disabled={sending}>
              ↻ Try again
            </button>
          </div>
        </div>
      )}
      <button type="button" className="sp-ans-new" onClick={talk.reset}>
        + New conversation
      </button>
    </div>
  );
}
