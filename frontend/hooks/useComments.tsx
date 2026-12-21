"use client";

/** One GET /comments per post — shared by CommentMeta (count) and Comments (list). */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getComments, submitComment, type CommentOut, type NewComment } from "../lib/api";

type CommentsContextValue = {
  comments: CommentOut[];
  /** What this reader wrote in this visit that waits for the owner: shown to them, to nobody else. */
  waiting: CommentOut[];
  count: number;
  loading: boolean;
  error: string;
  /** Resolves with the saved comment; `held` says it waits for approval. */
  submit: (comment: NewComment) => Promise<CommentOut>;
  submitting: boolean;
};

const CommentsContext = createContext<CommentsContextValue | null>(null);

export function useComments(): CommentsContextValue {
  const ctx = useContext(CommentsContext);
  if (!ctx) throw new Error("useComments must be used within CommentsProvider");
  return ctx;
}

export function CommentsProvider({
  slug,
  enabled = true,
  children,
}: {
  slug: string;
  /** Site settings → comments toggle. `false` skips the fetch entirely
   *  rather than fetching and then hiding the result. */
  enabled?: boolean;
  children: ReactNode;
}) {
  const [comments, setComments] = useState<CommentOut[]>([]);
  const [waiting, setWaiting] = useState<CommentOut[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    setLoading(true);
    setError("");
    getComments(slug)
      .then((data) => {
        setComments(data);
        setLoading(false);
      })
      .catch(() => {
        setError("Failed to load comments.");
        setLoading(false);
      });
  }, [slug, enabled]);

  async function submit(comment: NewComment): Promise<CommentOut> {
    setSubmitting(true);
    setError("");
    try {
      const saved = await submitComment(slug, comment);
      if (saved.held) setWaiting((prev) => [...prev, saved]);
      else setComments((prev) => [...prev, saved]);
      return saved;
    } catch {
      setError("Failed to submit comment.");
      throw new Error("submit failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <CommentsContext.Provider
      value={{
        comments,
        waiting,
        count: comments.length,
        loading,
        error,
        submit,
        submitting,
      }}
    >
      {children}
    </CommentsContext.Provider>
  );
}

export function formatRelativeTime(dateStr: string): string {
  try {
    const then = new Date(dateStr).getTime();
    const diff = Date.now() - then;
    const days = Math.floor(diff / (24 * 60 * 60 * 1000));
    if (days >= 1) return `${days} day${days === 1 ? "" : "s"} ago`;
    const hours = Math.floor(diff / (60 * 60 * 1000));
    if (hours >= 1) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
    return "just now";
  } catch {
    return dateStr;
  }
}
