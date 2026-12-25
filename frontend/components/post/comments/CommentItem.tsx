"use client";

import { useState, type CSSProperties } from "react";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { avatarColor, initials } from "@/lib/avatar";
import { commentTime, deleteComment, editComment, type ThreadComment } from "@/lib/discussions";
import { CommentForm } from "./CommentForm";
import { useDiscussion } from "./context";
import { Reactions } from "./Reactions";
import ErrorNote from "../../ui/ErrorNote";

export function Avatar({ login, own }: { login: string; own?: boolean }) {
  return (
    <span className={`avi${own ? " own" : ""}`} style={{ "--c": avatarColor(login) } as CSSProperties} aria-hidden>
      {initials(login)}
    </span>
  );
}

/** One comment or reply, with what this reader may do to it. */
export function CommentItem({ comment, onReply }: { comment: ThreadComment; onReply: () => void }) {
  const { viewer, locked, act } = useDiscussion();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  // GitHub's own name for an account that no longer exists.
  const login = comment.author?.login ?? "ghost";

  if (comment.removed) {
    return (
      <div className="cm">
        <span className="avi" aria-hidden />
        <p className="cm-b dim">This comment was removed.</p>
      </div>
    );
  }

  async function remove() {
    if (!(await confirm({ title: "Delete this comment?", body: "It is deleted on GitHub too. This cannot be undone.", confirmLabel: "Delete", danger: true }))) return;
    setError(await act(() => deleteComment(comment.id)));
  }

  return (
    <div className="cm" id={`comment-${comment.id}`}>
      <Avatar login={login} own={comment.is_owner} />
      <div>
        <div className="cm-h">
          <b>
            {comment.author ? (
              <a href={comment.author.url} target="_blank" rel="noopener nofollow">
                {login}
              </a>
            ) : (
              login
            )}
          </b>
          {comment.is_owner && <span className="cm-own">author</span>}
          <time dateTime={comment.created_at}>{commentTime(comment.created_at, now)}</time>
        </div>
        {editing ? (
          <CommentForm
            label="Edit comment"
            placeholder="Markdown and ```code``` work."
            submitLabel="Save"
            initial={comment.markdown}
            autoFocus
            submit={(body) => act(() => editComment(comment.id, body))}
            onDone={() => setEditing(false)}
            onCancel={() => setEditing(false)}
          />
        ) : (
          /* The server renders the HTML: raw HTML in a comment is escaped, images become links, code is highlighted. */
          <div className="cm-b" dangerouslySetInnerHTML={{ __html: comment.html }} />
        )}
        <div className="cm-bar">
          <Reactions comment={comment} onError={setError} />
          {comment.upvotes > 0 && (
            <span className="cm-up" data-tip="Upvotes are given on GitHub">
              ▲ {comment.upvotes}
            </span>
          )}
          <div className="cm-ac">
            {viewer && !locked && (
              <button type="button" className="on" onClick={onReply}>
                Reply
              </button>
            )}
            {comment.can_edit && !editing && (
              <button type="button" onClick={() => setEditing(true)}>
                Edit
              </button>
            )}
            {comment.can_delete && (
              <button type="button" onClick={remove}>
                Delete
              </button>
            )}
            <a href={comment.url} target="_blank" rel="noopener">
              On GitHub ↗
            </a>
          </div>
        </div>
        {error && (
          <ErrorNote className="cm-err">
            {error}
          </ErrorNote>
        )}
      </div>
    </div>
  );
}
