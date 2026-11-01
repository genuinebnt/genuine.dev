"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { ReviewComment } from "../../lib/admin/authorTools";
import { timeAgo } from "../../lib/admin/notifications";
import { avatarColor, initials } from "../../lib/avatar";
import { fetchReview, leaveReviewComment, selectedPassage, type ReviewPage } from "../../lib/review";
import { topicColor } from "../../lib/topic";
import { PostBody } from "../post/PostBody";
import { StatusCentre, StatusIcon } from "../status/StatusCentre";

const NAME_KEY = "folio_reviewer_name";

/**
 * The page a review link opens: the draft as readers will see it and, on a link that
 * takes comments, a column to comment in. Selecting a passage quotes it in the comment.
 */
export function ReviewDraft({ token }: { token: string }) {
  const [page, setPage] = useState<ReviewPage | null | "loading" | "failed">("loading");

  useEffect(() => {
    let cancelled = false;
    fetchReview(token).then(
      (next) => !cancelled && setPage(next),
      () => !cancelled && setPage("failed"),
    );
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (page === "loading") {
    return (
      <StatusCentre tone="var(--vio)" title="One moment…">
        <p role="status">Opening the draft.</p>
      </StatusCentre>
    );
  }
  if (page === "failed") {
    return (
      <StatusCentre tone="var(--warn)" icon={<StatusIcon glyph="clock" />} title="The draft didn't load.">
        <p>Try again in a moment.</p>
      </StatusCentre>
    );
  }
  if (page === null) {
    return (
      <StatusCentre tone="var(--warn)" icon={<StatusIcon glyph="clock" />} title="That link doesn't work.">
        <p>It may have been copied with a character missing. Ask the author for the link again.</p>
      </StatusCentre>
    );
  }
  if (page.state !== "open") {
    return (
      <StatusCentre tone="var(--warn)" icon={<StatusIcon glyph="clock" />} title="This review link has closed.">
        <p>
          {page.state === "expired" ? "It was open for a set time, which has passed." : "The author closed it."} Ask
          them for a new one if you still want to read the draft.
        </p>
      </StatusCentre>
    );
  }
  return <OpenDraft token={token} page={page} />;
}

function OpenDraft({ token, page }: { token: string; page: Extract<ReviewPage, { state: "open" }> }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const [comments, setComments] = useState<ReviewComment[]>(page.comments);
  const [anchor, setAnchor] = useState("");
  const canComment = page.access === "comment";

  useEffect(() => {
    if (!canComment) return;
    const onSelect = () => {
      const root = bodyRef.current;
      const passage = root ? selectedPassage(root, document.getSelection()) : "";
      if (passage) setAnchor(passage);
    };
    document.addEventListener("selectionchange", onSelect);
    return () => document.removeEventListener("selectionchange", onSelect);
  }, [canComment]);

  const closes = new Date(page.expires_at).toLocaleDateString("en-GB", { day: "numeric", month: "long" });

  return (
    <div className={`rv-page${canComment ? "" : " solo"}`}>
      <article className="rv-main">
        <div className="k-pill c rv-badge" style={{ "--c": "var(--vio)" } as CSSProperties}>
          Draft for review · open until {closes}
        </div>
        <h1 className="h-hero">{page.title}</h1>
        <div className="post-meta">
          {page.topic && (
            <span className="k-tp" style={{ "--c": topicColor(page.topic) } as CSSProperties}>
              {page.topic}
            </span>
          )}
          <span>{page.reading_min} min read</span>
        </div>
        <div ref={bodyRef} style={{ marginTop: "26px" }}>
          <PostBody lede={page.summary} html={page.body_html} />
        </div>
      </article>
      {canComment && anchor && (
        // On a narrow screen the form sits below the whole draft; this takes the reader to it.
        <a className="k-btn go rv-jump" href="#rv-form">
          Comment on the selection ↓
        </a>
      )}
      {canComment && (
        <aside className="rv-side">
          <CommentForm
            token={token}
            anchor={anchor}
            onClearAnchor={() => setAnchor("")}
            onSent={(comment) => {
              setComments((current) => [...current, comment]);
              setAnchor("");
            }}
          />
          <CommentList comments={comments} />
        </aside>
      )}
    </div>
  );
}

function CommentForm({
  token,
  anchor,
  onClearAnchor,
  onSent,
}: {
  token: string;
  anchor: string;
  onClearAnchor: () => void;
  onSent: (comment: ReviewComment) => void;
}) {
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem(NAME_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [body, setBody] = useState("");
  const [website, setWebsite] = useState(""); // honeypot: hidden, bots fill it
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setSending(true);
    setError(null);
    try {
      const comment = await leaveReviewComment(token, { name, anchor, body, website });
      try {
        localStorage.setItem(NAME_KEY, name.trim());
      } catch {
        // A blocked store only means the name is asked for again next time.
      }
      setBody("");
      onSent(comment);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The comment did not go through.");
    } finally {
      setSending(false);
    }
  };

  return (
    <form
      id="rv-form"
      className="k-pn rv-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <p className="k-pnh">Leave a comment</p>
      {anchor ? (
        <blockquote className="rv-quote">
          {anchor}
          <button type="button" aria-label="Comment on the whole draft instead" onClick={onClearAnchor}>
            ×
          </button>
        </blockquote>
      ) : (
        <p>Select a passage to comment on it, or write about the whole draft.</p>
      )}
      <div className="k-fld">
        <label htmlFor="rv-name">Your name</label>
        <input id="rv-name" className="k-inp" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="k-fld">
        <label htmlFor="rv-body">Comment</label>
        <textarea
          id="rv-body"
          className="k-inp rv-text"
          required
          maxLength={2000}
          rows={4}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </div>
      <input
        className="rv-hp"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        name="website"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
      />
      {error && <p className="k-help err">{error}</p>}
      <button className="k-btn go" type="submit" disabled={sending || !name.trim() || !body.trim()}>
        {sending ? "Sending…" : "Send comment"}
      </button>
    </form>
  );
}

function CommentList({ comments }: { comments: ReviewComment[] }) {
  if (comments.length === 0) return null;
  const now = new Date();
  return (
    <div className="at-thread">
      {comments.map((comment) => (
        <div
          key={comment.id}
          className={`at-rv-c${comment.from_owner ? " owner" : ""}`}
          style={{ "--c": comment.from_owner ? "var(--acc)" : avatarColor(comment.author) } as CSSProperties}
        >
          <span className="avi">{initials(comment.author)}</span>
          <span>
            <b>{comment.author}</b>
            {comment.anchor && ` · on "${comment.anchor}"`}
            <br />
            {comment.body}
            <small>
              {timeAgo(comment.created_at, now)}
              {comment.resolved && " · resolved"}
            </small>
          </span>
        </div>
      ))}
    </div>
  );
}
