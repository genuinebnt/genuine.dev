"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import {
  REVIEW_EXPIRIES,
  createReviewLink,
  currentLink,
  replyOnReviewLink,
  reviewLinkComments,
  reviewUrl,
  revokeReviewLink,
  setReviewCommentResolved,
  listReviewLinks,
  type ReviewAccess,
  type ReviewComment,
  type ReviewExpiry,
  type ReviewLink,
} from "../../../lib/admin/authorTools";
import { failureReason } from "../../../lib/admin/client";
import type { AdminItem } from "../../../lib/admin/types";
import { timeAgo } from "../../../lib/admin/notifications";
import { avatarColor, initials } from "../../../lib/avatar";

const EXPIRY_LABEL: Record<ReviewExpiry, string> = { "1d": "1 d", "7d": "7 d", "30d": "30 d" };

/**
 * Draft review links: one private link per draft, for a fixed time, that reviewers
 * read (and, if allowed, comment on) without an account. The owner answers and
 * resolves their comments here.
 */
export default function ReviewLinksCard({
  docs,
  slug,
  onPick,
}: {
  docs: AdminItem[] | null;
  slug: string | null;
  onPick: (slug: string) => void;
}) {
  const [links, setLinks] = useState<ReviewLink[] | null>(null);
  const [comments, setComments] = useState<ReviewComment[]>([]);
  const [expires, setExpires] = useState<ReviewExpiry>("7d");
  const [access, setAccess] = useState<ReviewAccess>("comment");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const link = links ? currentLink(links) : null;

  const load = useCallback(async (docSlug: string) => {
    setError(null);
    try {
      const loaded = await listReviewLinks(docSlug);
      setLinks(loaded);
      const open = currentLink(loaded);
      setComments(open ? await reviewLinkComments(open.token) : []);
    } catch (err) {
      setError(failureReason(err, "Could not load the review links."));
    }
  }, []);

  useEffect(() => {
    setLinks(null);
    setComments([]);
    if (slug) void load(slug);
  }, [slug, load]);

  const create = async () => {
    if (!slug) return;
    setBusy(true);
    setError(null);
    try {
      await createReviewLink(slug, expires, access);
      await load(slug);
    } catch (err) {
      setError(failureReason(err, "Could not make the link."));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    if (!slug || !link) return;
    setBusy(true);
    try {
      await revokeReviewLink(link.token);
      await load(slug);
    } catch (err) {
      setError(failureReason(err, "Could not revoke the link."));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(reviewUrl(window.location.origin, link.token));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <section>
      <div className="k-eyebrow" style={{ "--c": "var(--vio)" } as CSSProperties}>
        <span className="dot" />
        Draft review links
      </div>
      <h3>Send a draft, collect comments, no accounts.</h3>

      <div className="k-pn">
        <div className="k-fld">
          <label htmlFor="at-doc">Draft</label>
          <select
            id="at-doc"
            className="k-select"
            value={slug ?? ""}
            disabled={!docs || docs.length === 0}
            onChange={(e) => onPick(e.target.value)}
          >
            {(docs ?? []).map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.title || d.slug}
                {d.status === "published" ? " · published" : ` · ${d.status}`}
              </option>
            ))}
          </select>
        </div>
        <div className="k-fld">
          <span className="k-fld-l">Link</span>
          <div className="k-inpw" style={{ "--pr": link ? "148px" : "96px" } as CSSProperties}>
            <input
              className="k-inp mono"
              readOnly
              aria-label="Review link"
              value={link ? reviewUrl(window.location.origin, link.token).replace(/^https?:\/\//, "") : ""}
              placeholder="No open link yet"
            />
            <span className="suf">
              {link ? (
                <>
                  <button className="k-btn xs" type="button" onClick={() => void copy()}>
                    {copied ? "Copied" : "Copy"}
                  </button>
                  <button className="k-btn xs" type="button" disabled={busy} onClick={() => void revoke()}>
                    Revoke
                  </button>
                </>
              ) : (
                <button className="k-btn xs" type="button" disabled={busy || !slug} onClick={() => void create()}>
                  Make link
                </button>
              )}
            </span>
          </div>
          {link && (
            <span className="k-help">
              {link.access === "comment" ? "Readers can comment" : "Read only"} · closes{" "}
              {new Date(link.expires_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
              {" · "}
              {/* The choices below make the next link; one already sent keeps its own. */}
              <button className="at-inline" type="button" disabled={busy} onClick={() => void create()}>
                new link with the settings below
              </button>
            </span>
          )}
        </div>
        <div className="at-g2">
          <div className="k-fld">
            <span className="k-fld-l">Expires</span>
            <div className="k-seg wide mono">
              {REVIEW_EXPIRIES.map((value) => (
                <button key={value} type="button" className={expires === value ? "on" : ""} onClick={() => setExpires(value)}>
                  {EXPIRY_LABEL[value]}
                </button>
              ))}
            </div>
          </div>
          <div className="k-fld">
            <span className="k-fld-l">Readers can</span>
            <div className="k-seg wide">
              {(["read", "comment"] as const).map((value) => (
                <button key={value} type="button" className={access === value ? "on" : ""} onClick={() => setAccess(value)}>
                  {value === "read" ? "Read" : "Comment"}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {error && <p className="k-help err">{error}</p>}
      {link && slug && (
        <CommentThread
          token={link.token}
          comments={comments}
          onChange={() => void load(slug)}
          onError={setError}
        />
      )}
      {links && links.length > 0 && !link && (
        <p className="k-cap">
          {links.length} closed link{links.length === 1 ? "" : "s"} on this draft. Make a new one to send it again.
        </p>
      )}
    </section>
  );
}

/** A link's comments, each reviewer comment with the owner's replies under it. */
function CommentThread({
  token,
  comments,
  onChange,
  onError,
}: {
  token: string;
  comments: ReviewComment[];
  onChange: () => void;
  onError: (message: string) => void;
}) {
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const now = new Date();
  const reviewer = comments.filter((c) => !c.from_owner);

  if (reviewer.length === 0) return <p className="k-cap">No comments yet.</p>;

  const send = async (anchor: string) => {
    try {
      await replyOnReviewLink(token, anchor, draft);
      setDraft("");
      setReplyingTo(null);
      onChange();
    } catch (err) {
      onError(failureReason(err, "The reply did not go through."));
    }
  };

  const toggle = async (comment: ReviewComment) => {
    try {
      await setReviewCommentResolved(comment.id, !comment.resolved);
      onChange();
    } catch (err) {
      onError(failureReason(err, "Could not update the comment."));
    }
  };

  // Replies quote the passage they answer, so they group under the comment on it.
  const repliesTo = (comment: ReviewComment) =>
    comments.filter((c) => c.from_owner && c.anchor === comment.anchor && c.created_at > comment.created_at);

  return (
    <div className="at-thread">
      {reviewer.map((comment) => (
        <div key={comment.id} className={`at-rv${comment.resolved ? " done" : ""}`}>
          <div className="at-rv-c" style={{ "--c": avatarColor(comment.author) } as CSSProperties}>
            <span className="avi">{initials(comment.author)}</span>
            <span>
              <b>{comment.author}</b>
              {comment.anchor ? ` · on "${comment.anchor}"` : " · on the whole draft"}
              <br />
              {comment.body}
              <small>
                {timeAgo(comment.created_at, now)} ·{" "}
                <button type="button" onClick={() => setReplyingTo(replyingTo === comment.id ? null : comment.id)}>
                  reply
                </button>{" "}
                ·{" "}
                <button type="button" onClick={() => void toggle(comment)}>
                  {comment.resolved ? "reopen" : "resolve"}
                </button>
              </small>
            </span>
          </div>
          {repliesTo(comment).map((reply) => (
            <p key={reply.id} className="at-reply">
              <b>{reply.author}</b> {reply.body}
              <small>{timeAgo(reply.created_at, now)}</small>
            </p>
          ))}
          {replyingTo === comment.id && (
            <form
              className="at-reply-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (draft.trim()) void send(comment.anchor);
              }}
            >
              <input
                className="k-inp"
                autoFocus
                value={draft}
                maxLength={2000}
                aria-label={`Reply to ${comment.author}`}
                placeholder={`Reply to ${comment.author}`}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button className="k-btn xs" type="submit" disabled={!draft.trim()}>
                Send
              </button>
            </form>
          )}
        </div>
      ))}
    </div>
  );
}
