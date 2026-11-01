"use client";

import { useState, type ReactNode } from "react";
import { CommentsProvider, useComments } from "../hooks/useComments";

export function PostCommentsProvider({
  slug,
  enabled = true,
  children,
}: {
  slug: string;
  enabled?: boolean;
  children: ReactNode;
}) {
  return (
    <CommentsProvider slug={slug} enabled={enabled}>
      {children}
    </CommentsProvider>
  );
}

export function CommentMeta() {
  const { count, loading } = useComments();
  if (loading || count === 0) return null;
  return (
    <span>
      {count} comment{count !== 1 ? "s" : ""}
    </span>
  );
}

/** Avatar colours, picked by name so one commenter keeps one colour. */
const AVATAR_COLORS = ["var(--fnc)", "var(--vio)", "var(--acc)", "var(--grn)", "var(--warn)"];

function avatarColor(name: string): string {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

const commentDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

/** The comments under a post (the Post board's comment list), with the form to add one. */
export function Comments() {
  const { comments, loading, error, submit, submitting } = useComments();
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [website, setWebsite] = useState(""); // honeypot: hidden, bots fill it

  const heading = loading ? "Comments" : `${comments.length} comment${comments.length !== 1 ? "s" : ""}`;

  return (
    <section className="post-comments" aria-label="Comments">
      <div className="k-sech">
        <span className="t">{heading}</span>
        <span className="rule" />
      </div>
      <div className="cm-list">
        {loading ? (
          <p className="cm-empty">Loading comments…</p>
        ) : comments.length === 0 ? (
          <p className="cm-empty">No comments yet.</p>
        ) : (
          comments.map((c) => (
            <div key={c.id} className="cm">
              <span className="avi" style={{ "--c": avatarColor(c.name) } as React.CSSProperties} aria-hidden>
                {initials(c.name)}
              </span>
              <div>
                <div className="cm-h">
                  <b>{c.name}</b>
                  <time dateTime={c.date}>{commentDate.format(new Date(c.date))}</time>
                </div>
                <p className="cm-b">{c.body}</p>
              </div>
            </div>
          ))
        )}
      </div>

      <form
        className="cm-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim() || !body.trim()) return;
          try {
            await submit(name, body, website);
            setName("");
            setBody("");
          } catch {
            // useComments reports the failure in `error`.
          }
        }}
      >
        <input
          className="hp-field"
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
        <input type="text" placeholder="Name" aria-label="Name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
        <textarea placeholder="Leave a comment…" aria-label="Comment" value={body} onChange={(e) => setBody(e.target.value)} required maxLength={4000} />
        {error && <p className="cm-err">{error}</p>}
        <button className="k-btn fg" type="submit" disabled={submitting}>
          {submitting ? "Posting…" : "Post comment"}
        </button>
      </form>
    </section>
  );
}
