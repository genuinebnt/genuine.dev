"use client";

import { useCopied } from "../../ui/useCopied";
import { fieldProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import {
  REVIEW_EXPIRIES,
  createReviewLink,
  linksToShow,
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
import { adminAiCompose, adminGet, failureReason } from "../../../lib/admin/client";
import { parseThemes, themeChip, themeRequest, type Theme } from "../../../lib/admin/reviewThemes";
import { useAiGate } from "../../../lib/ai/useAiGate";
import { groupComments, triageSummary, type TriageView } from "../../../lib/admin/reviewTriage";
import { timeAgo } from "../../../lib/admin/notifications";
import { avatarColor, initials } from "../../../lib/avatar";
import { formatDateTime, formatDay } from "../../../lib/dates";
import { useSiteChanges } from "../../../hooks/useSiteChanges";
import { usePageContext } from "../../../hooks/usePageContext";
import { reviewContext } from "../../../lib/agent/pageWords";
import ScrollStrip from "../../ui/ScrollStrip";
import ReplyForm from "./ReplyForm";
import ErrorNote from "../../ui/ErrorNote";

const EXPIRY_LABEL: Record<ReviewExpiry, string> = { "1d": "1 d", "7d": "7 d", "30d": "30 d" };

/**
 * Draft review links: private links to a draft, each for a fixed time, that reviewers
 * read (and, if allowed, comment on) without an account. Making another link leaves the
 * earlier ones open, so every open one is listed with its own Copy and Revoke. The owner
 * answers and resolves the comments here. `onChanged` hears of every link and comment changed here.
 */
export default function ReviewLinksCard({ slug, onChanged }: { slug: string | null; onChanged: () => void }) {
  const [links, setLinks] = useState<ReviewLink[] | null>(null);
  const [comments, setComments] = useState<Record<string, ReviewComment[]>>({});
  const [expires, setExpires] = useState<ReviewExpiry>("7d");
  const [access, setAccess] = useState<ReviewAccess>("comment");
  const { copy, said } = useCopied();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [markdown, setMarkdown] = useState("");
  const [title, setTitle] = useState("");

  const shown = links ? linksToShow(links) : [];
  const open = shown.filter((link) => link.state === "open");
  const commented = shown.filter((link) => (comments[link.token] ?? []).length > 0);

  usePageContext(slug ? reviewContext(slug, title, shown.flatMap((link) => comments[link.token] ?? [])) : null);

  const load = useCallback(async (docSlug: string) => {
    setError(null);
    try {
      const loaded = await listReviewLinks(docSlug);
      const read = await Promise.all(linksToShow(loaded).map(async (link) => [link.token, await reviewLinkComments(link.token)] as const));
      setLinks(loaded);
      setComments(Object.fromEntries(read));
    } catch (err) {
      setError(failureReason(err, "Couldn't load the review links. Try again."));
    }
  }, []);

  useEffect(() => {
    setLinks(null);
    setComments({});
    setMarkdown("");
    setTitle("");
    if (slug) {
      void load(slug);
      // Comments are matched to a section by the words they quote, so the draft's text is read once.
      adminGet(slug).then((doc) => { setMarkdown(doc.body_markdown); setTitle(doc.title); }, () => {});
    }
  }, [slug, load]);
  useSiteChanges(["reviews"], () => slug && load(slug));

  const create = async () => {
    if (!slug) return;
    setBusy(true);
    setError(null);
    try {
      await createReviewLink(slug, expires, access);
      onChanged();
      await load(slug);
    } catch (err) {
      setError(failureReason(err, "Couldn't make the link. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (token: string) => {
    if (!slug) return;
    setBusy(true);
    try {
      await revokeReviewLink(token);
      onChanged();
      await load(slug);
    } catch (err) {
      setError(failureReason(err, "Couldn't revoke the link. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <div className="k-eyebrow" style={{ "--c": "var(--vio)" } as CSSProperties}>
        <span className="dot" />
        Draft review links
      </div>
      <h3>Send a draft, collect comments, no accounts.</h3>

      <div className="ly-pn">
        {open.length === 0 && (
          <div className="k-fld">
            <span className="k-fld-l">Link</span>
            <div className="k-inpw" style={{ "--pr": "96px" } as CSSProperties}>
              <input {...fieldProps("url")} className="k-inp mono" readOnly aria-label="Review link" value="" placeholder="No open link yet" />
              <span className="suf">
                <button className="k-btn xs" type="button" disabled={busy || !slug} onClick={() => void create()}>
                  Make link
                </button>
              </span>
            </div>
          </div>
        )}
        {open.map((link, index) => {
          const name = open.length === 1 ? "Link" : linkName(link);
          return (
            <div key={link.token} className="k-fld">
              <span className="k-fld-l">{name}</span>
              <div className="k-inpw" style={{ "--pr": "148px" } as CSSProperties}>
                <input {...fieldProps("url")}
                  className="k-inp mono"
                  readOnly
                  aria-label={open.length === 1 ? "Review link" : `Review ${name.toLowerCase()}`}
                  value={reviewUrl(window.location.origin, link.token).replace(/^https?:\/\//, "")}
                />
                <span className="suf">
                  <button className="k-btn xs" type="button" onClick={() => void copy(reviewUrl(window.location.origin, link.token), link.token)}>
                    {said("Copy", { which: link.token })}
                  </button>
                  <button className="k-btn xs" type="button" disabled={busy} onClick={() => void revoke(link.token)}>
                    Revoke
                  </button>
                </span>
              </div>
              <span className="k-help">
                {link.access === "comment" ? "Readers can comment" : "Read only"} · closes{" "}
                {formatDay(link.expires_at, { local: true })}
                {" · "}
                {link.views === 1 ? "opened once" : `opened ${link.views} times`}
                {index === 0 && (
                  <>
                    {" · "}
                    {/* The choices below make the next link; one already sent keeps its own. */}
                    <button className="at-inline" type="button" disabled={busy} onClick={() => void create()}>
                      new link with the settings below
                    </button>
                  </>
                )}
              </span>
            </div>
          );
        })}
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

      {error && <ErrorNote>{error}</ErrorNote>}
      {open.length > 0 && commented.length === 0 && <p className="k-cap">No comments yet.</p>}
      {slug &&
        commented.map((link) => (
          <div key={link.token}>
            {(shown.length > 1 || link.state !== "open") && (
              <p className="k-cap">
                {linkName(link)}
                {link.state !== "open" && ` · ${link.state}`}
              </p>
            )}
            <CommentThread
              token={link.token}
              comments={comments[link.token]}
              markdown={markdown}
              title={title}
              onChange={() => {
                onChanged();
                void load(slug);
              }}
              onError={setError}
            />
          </div>
        ))}
      {links && links.length > 0 && open.length === 0 && (
        <p className="k-cap">
          {links.length} closed link{links.length === 1 ? "" : "s"} on this draft. Make a new one to send it again.
        </p>
      )}
    </section>
  );
}

/** Tells one link from another when a draft has several: the day and time it was made. */
const linkName = (link: ReviewLink) => `Link from ${formatDateTime(link.created_at, { local: true })}`;

/** A link's comments, each reviewer comment with the owner's replies under it. */
function CommentThread({
  token,
  comments,
  markdown,
  title,
  onChange,
  onError,
}: {
  token: string;
  comments: ReviewComment[];
  markdown: string;
  title: string;
  onChange: () => void;
  onError: (message: string) => void;
}) {
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [view, setView] = useState<TriageView | "theme">("newest");
  const [themes, setThemes] = useState<Theme[] | "asking" | "unreadable" | null>(null);
  const compose = useAiGate("rewrite");
  const now = new Date();
  const reviewer = comments.filter((c) => !c.from_owner);


  const sortByTheme = async () => {
    setView("theme");
    if (Array.isArray(themes)) return;
    setThemes("asking");
    try {
      const answer = await adminAiCompose(themeRequest(comments, markdown, title));
      setThemes(parseThemes(answer.markdown, comments) ?? "unreadable");
    } catch (err) {
      setThemes(null);
      setView("newest");
      onError(failureReason(err, "The assistant could not sort the comments."));
    }
  };

  const toggle = async (comment: ReviewComment) => {
    try {
      await setReviewCommentResolved(comment.id, !comment.resolved);
      onChange();
    } catch (err) {
      onError(failureReason(err, "Couldn't update the comment. Try again."));
    }
  };

  // Replies quote the passage they answer, so they group under the comment on it.
  const repliesTo = (comment: ReviewComment) =>
    comments.filter((c) => c.from_owner && c.anchor === comment.anchor && c.created_at > comment.created_at);

  const row = (comment: ReviewComment) => (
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
            <ReplyForm
              token={token}
              comment={comment}
              title={title}
              onSent={() => {
                setReplyingTo(null);
                onChange();
              }}
              onError={onError}
            />
          )}
        </div>
  );

  return (
    <div className="at-thread" data-tile="review-triage">
      <div className="ab-row at-sort">
        <span className="ab-m">{triageSummary(comments)}</span>
        <ScrollStrip className="r" selected={view}>
          <div className="k-seg" role="radiogroup" aria-label="Group the comments">
            {([["theme", "By theme"], ["passage", "By passage"], ["reviewer", "By reviewer"], ["newest", "Newest"]] as const).map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={view === id} className={view === id ? "on" : ""} disabled={id === "theme" && !compose.ready && !Array.isArray(themes)} data-tip={id === "theme" && !compose.ready ? (compose.reason ?? "Checking") : undefined} onClick={() => (id === "theme" ? void sortByTheme() : setView(id))}>
                {label}
              </button>
            ))}
          </div>
        </ScrollStrip>
      </div>
      {view === "theme" && themes === "asking" && <p className="k-cap" role="status">Sorting the comments…</p>}
      {view === "theme" && themes === "unreadable" && <ErrorNote>The assistant&rsquo;s answer was not a grouping, so nothing was changed. Try again.</ErrorNote>}
      {view === "theme" && Array.isArray(themes) && (
        <>
          {themes.map((theme) => (
            <div key={theme.title} className={`ab-card${theme.conflict ? " w" : ""}`}>
              <div className="ab-row">
                <b>{theme.conflict ? "Two reviewers disagree" : theme.title}</b>
                <span className={`ab-chip r${theme.conflict ? " w" : " a"}`}>{theme.conflict ? "conflict" : themeChip(theme, comments)}</span>
              </div>
              {theme.conflict && <span className="ab-m">{theme.title}. Both quoted, no side taken.</span>}
              {theme.fix && (
                <div className="ab-row">
                  <span className="ab-chip v">proposed fix</span>
                  <span style={{ fontSize: 13 }}>{theme.fix}</span>
                </div>
              )}
              {comments.filter((comment) => theme.ids.includes(comment.id)).map(row)}
            </div>
          ))}
          <span className="ab-m">Grouped by the assistant and checked here: every comment appears once, nothing is invented.</span>
        </>
      )}
      {view === "newest" && reviewer.map(row)}
      {view !== "newest" && view !== "theme" &&
        groupComments(view, comments, markdown).map((group) => (
            <div key={group.key} className="ab-card">
              <b>{group.title}</b>
              <span className="ab-m">{group.subtitle}</span>
              {group.comments.map(row)}
            </div>
          ))}
    </div>
  );
}
