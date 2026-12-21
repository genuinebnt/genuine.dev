"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CommentsProvider, useComments } from "../hooks/useComments";
import { avatarColor, initials } from "../lib/avatar";
import { Checkbox } from "./ui/Checkbox";
import EmptyState from "./ui/EmptyState";
import { Bar } from "./ui/Skeleton";
import { formatDay } from "../lib/dates";
import { previewComment, type CommentOut } from "../lib/api";
import { commentCount, groupThreads } from "../lib/comments";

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

/** The words under the form once a comment is saved but held: said in place, so it never just disappears (M248). */
function WaitingNote() {
  return (
    <div className="cm-waitnote" role="status">
      <b>Thanks. It shows once I&apos;ve read it.</b>
      <span>Your comment is saved. You&apos;ll see it here after approval.</span>
    </div>
  );
}

/** One comment. `held` ones are the reader's own, shown dimmed with "waiting". */
function CommentItem({ comment, onReply, reply }: { comment: CommentOut; onReply?: () => void; reply?: boolean }) {
  return (
    <div className={`cm${reply ? " re" : ""}${comment.held ? " held" : ""}`} id={`comment-${comment.id}`}>
      <span className={`avi${comment.by_owner ? " own" : ""}`} style={{ "--c": avatarColor(comment.name) } as React.CSSProperties} aria-hidden>
        {initials(comment.name)}
      </span>
      <div>
        <div className="cm-h">
          <b>{comment.name}</b>
          {comment.by_owner && <span className="cm-own">author</span>}
          <time dateTime={comment.date}>{comment.held ? "just now · waiting" : formatDay(comment.date)}</time>
        </div>
        {/* The server renders the HTML: raw HTML in a comment is escaped, images become links, code is highlighted. */}
        <div className="cm-b" dangerouslySetInnerHTML={{ __html: comment.html }} />
        {onReply && !comment.held && (
          <div className="cm-ac">
            <button type="button" className="on" onClick={onReply}>
              Reply
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Write and Preview, then the optional reply alert (M247, M250). `parentId` makes it a reply. */
function CommentForm({ parentId, onDone, onCancel }: { parentId?: string; onDone?: () => void; onCancel?: () => void }) {
  const { submit, submitting, error } = useComments();
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [website, setWebsite] = useState(""); // honeypot: hidden, bots fill it
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [preview, setPreview] = useState<{ html: string; failed: boolean } | null>(null);
  const [alertMe, setAlertMe] = useState(false);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<{ held: boolean; alert: boolean } | null>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (tab !== "preview") return;
    setPreview(null);
    if (!body.trim()) return;
    let current = true;
    previewComment(body)
      .then((html) => current && setPreview({ html, failed: false }))
      .catch(() => current && setPreview({ html: "", failed: true }));
    return () => {
      current = false;
    };
  }, [tab, body]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || !body.trim()) return;
    try {
      const saved = await submit({ name, body, website, parentId, notifyEmail: alertMe ? email : undefined });
      setBody("");
      setTab("write");
      setSent({ held: saved.held, alert: alertMe && Boolean(email.trim()) });
      onDone?.();
    } catch {
      // useComments reports the failure in `error`.
    }
  }

  return (
    <form className={`cm-form${parentId ? " re" : ""}`} onSubmit={send}>
      <input {...fieldProps("honeypot")} className="hp-field" type="text" name="website" tabIndex={-1} aria-hidden value={website} onChange={(e) => setWebsite(e.target.value)} />
      <input {...fieldProps("name")} type="text" placeholder="Name" aria-label="Name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
      <div className="k-seg cm-tabs" role="tablist" aria-label="Write or preview">
        <button type="button" role="tab" aria-selected={tab === "write"} className={tab === "write" ? "on" : ""} onClick={() => setTab("write")}>
          Write
        </button>
        <button type="button" role="tab" aria-selected={tab === "preview"} className={tab === "preview" ? "on" : ""} onClick={() => setTab("preview")}>
          Preview
        </button>
      </div>
      {tab === "write" ? (
        <textarea
          {...areaProps("text")}
          ref={areaRef}
          placeholder={parentId ? "Write a reply… Markdown and ```code``` work." : "Leave a comment… Markdown and ```code``` work."}
          aria-label={parentId ? "Reply" : "Comment"}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          required
          maxLength={4000}
        />
      ) : (
        <div className="cm-pv" aria-live="polite">
          <div className="h">PREVIEW</div>
          {!body.trim() ? (
            <p className="cm-b dim">Nothing to preview yet.</p>
          ) : preview === null ? (
            <Bar height={14} radius={10} />
          ) : preview.failed ? (
            <p className="cm-b dim">The preview could not load. Your text is kept; try again in a moment.</p>
          ) : (
            <div className="cm-b" dangerouslySetInnerHTML={{ __html: preview.html }} />
          )}
        </div>
      )}
      <Checkbox checked={alertMe} onChange={setAlertMe}>
        Email me when someone replies
      </Checkbox>
      {alertMe && (
        <>
          <input {...fieldProps("email")} type="email" placeholder="you@example.com" aria-label="Email for reply alerts" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={200} />
          <span className="cm-note">One confirmation mail first, like the newsletter. Unsubscribe in every mail.</span>
        </>
      )}
      {error && <p className="cm-err">{error}</p>}
      <div className="cm-send">
        <button className="k-btn fg" type="submit" disabled={submitting}>
          {submitting ? "Posting…" : parentId ? "Post reply" : "Post comment"}
        </button>
        {onCancel && (
          <button type="button" className="k-btn ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      {sent?.held && <WaitingNote />}
      {sent && !sent.held && <p className="cm-note">Posted.</p>}
      {sent?.alert && <p className="cm-note">Check your inbox to confirm the reply alert.</p>}
    </form>
  );
}

/** The comments under a post (the Post board's comment list, Refresh board 31): threads one level deep, then the form. */
export function Comments() {
  const { comments, waiting, loading } = useComments();
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const threads = groupThreads(comments);
  const mine = (parent: string | null) => waiting.filter((w) => w.parent_id === parent);

  const heading = loading ? "Comments" : commentCount(comments);

  return (
    <section className="post-comments" aria-label="Comments" id="comments">
      <div className="k-sech">
        <span className="t">{heading}</span>
        <span className="rule" />
      </div>
      <div className="cm-list">
        {loading ? (
          <div className="cm-wait" aria-busy="true" aria-label="Loading comments">
            <Bar width="60%" height={14} radius={10} />
            <Bar height={14} radius={10} delay={80} />
            <Bar width="80%" height={14} radius={10} delay={160} />
          </div>
        ) : threads.length === 0 && mine(null).length === 0 ? (
          <EmptyState
            title="No comments yet"
            text="Start the conversation."
            action={
              <button type="button" className="k-btn fg" onClick={() => formRef.current?.querySelector("textarea")?.focus()}>
                Write a comment
              </button>
            }
          />
        ) : (
          <>
            {threads.map(({ comment, replies }) => (
              <div key={comment.id} className="cm-thread">
                <CommentItem comment={comment} onReply={() => setReplyTo(comment.id)} />
                {(replies.length > 0 || mine(comment.id).length > 0 || replyTo === comment.id) && (
                  <div className="cm-replies">
                    {replies.map((reply) => (
                      <CommentItem key={reply.id} comment={reply} reply onReply={() => setReplyTo(comment.id)} />
                    ))}
                    {mine(comment.id).map((held) => (
                      <CommentItem key={held.id} comment={held} reply />
                    ))}
                    {replyTo === comment.id && <CommentForm parentId={comment.id} onDone={() => setReplyTo(null)} onCancel={() => setReplyTo(null)} />}
                  </div>
                )}
              </div>
            ))}
            {mine(null).map((held) => (
              <CommentItem key={held.id} comment={held} />
            ))}
          </>
        )}
      </div>

      <div ref={formRef}>
        <CommentForm />
      </div>
    </section>
  );
}
