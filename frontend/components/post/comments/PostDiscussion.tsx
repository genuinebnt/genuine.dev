"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import EmptyState from "@/components/ui/EmptyState";
import { Bar } from "@/components/ui/Skeleton";
import { countLabel, postComment, readDiscussion, SignedOut, signInHref, signOut, type Discussion, type ThreadComment } from "@/lib/discussions";
import { CommentForm } from "./CommentForm";
import { Avatar, CommentItem } from "./CommentItem";
import { DiscussionContext, useDiscussion, type DiscussionContextValue } from "./context";
import { failureWords } from "../../../lib/failureWords";

function GithubMark() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 1.5a6.5 6.5 0 0 0-2 12.7c.3 0 .4-.2.4-.4v-1.3c-1.8.4-2.2-.8-2.2-.8-.3-.8-.7-1-.7-1-.6-.4 0-.4 0-.4.7 0 1 .7 1 .7.6 1 1.6.7 2 .5 0-.4.2-.7.4-.8-1.4-.2-3-.7-3-3.2 0-.7.3-1.3.7-1.7-.1-.2-.3-.9 0-1.8 0 0 .6-.2 1.8.7a6 6 0 0 1 3.2 0c1.2-.9 1.8-.7 1.8-.7.3.9.1 1.6 0 1.8.4.4.7 1 .7 1.7 0 2.5-1.5 3-3 3.2.2.2.4.6.4 1.2v1.8c0 .2.1.4.4.4A6.5 6.5 0 0 0 8 1.5z" />
    </svg>
  );
}

/** A top-level comment, its replies and, once asked for, the reply form. */
function CommentThread({ comment, slug }: { comment: ThreadComment; slug: string }) {
  const { locked, act } = useDiscussion();
  const [replying, setReplying] = useState(false);
  const reply = () => setReplying(true);

  return (
    <div className="cm-thread">
      <CommentItem comment={comment} onReply={reply} />
      {(comment.replies.length > 0 || replying) && (
        <div className="cm-replies">
          {comment.replies.map((answer) => (
            <CommentItem key={answer.id} comment={answer} onReply={reply} />
          ))}
          {replying && !locked && (
            <CommentForm
              label="Reply"
              placeholder="Write a reply… Markdown works."
              submitLabel="Post reply"
              autoFocus
              submit={(body) => act(() => postComment(slug, body, comment.id))}
              onDone={() => setReplying(false)}
              onCancel={() => setReplying(false)}
            />
          )}
        </div>
      )}
    </div>
  );
}

/** The comments under a post: its GitHub Discussion, read by anyone and written to after signing in with GitHub. */
export function PostDiscussion({ slug }: { slug: string }) {
  const pathname = usePathname();
  const [discussion, setDiscussion] = useState<Discussion | null>(null);
  const [failed, setFailed] = useState(false);
  const composer = useRef<HTMLDivElement>(null);

  const load = useCallback(
    () =>
      readDiscussion(slug).then(
        (read) => {
          setDiscussion(read);
          setFailed(false);
        },
        () => setFailed(true),
      ),
    [slug],
  );
  useEffect(() => {
    load();
  }, [load]);

  const act = useCallback<DiscussionContextValue["act"]>(
    async (write) => {
      try {
        await write();
      } catch (problem) {
        // A sign-in GitHub no longer accepts is dropped, so the page offers to sign in again.
        if (problem instanceof SignedOut) await signOut().then(load, load);
        return failureWords(problem, "That did not work. Try again in a moment.");
      }
      await load();
      return null;
    },
    [load],
  );

  if (discussion && !discussion.enabled) return null;

  const thread = discussion?.thread ?? null;
  const viewer = discussion?.viewer ?? null;
  const locked = thread?.locked ?? false;
  const signIn = signInHref(pathname);

  return (
    <section className="post-comments" aria-label="Comments" id="comments">
      <div className="k-sech">
        <span className="t">{countLabel(thread?.total ?? 0)}</span>
        <span className="rule" />
        <span className="c">from GitHub Discussions</span>
      </div>
      {discussion === null ? (
        <div className="cm-list">
          {failed ? (
            <EmptyState
              title="Comments could not load"
              text="GitHub may be slow to answer."
              action={
                <button type="button" className="k-btn" onClick={load}>
                  Try again
                </button>
              }
            />
          ) : (
            <div className="cm-wait" aria-busy="true" aria-label="Loading comments">
              <Bar width="60%" height={14} radius={10} />
              <Bar height={14} radius={10} delay={80} />
              <Bar width="80%" height={14} radius={10} delay={160} />
            </div>
          )}
        </div>
      ) : (
        <DiscussionContext.Provider value={{ viewer, locked, signIn, act }}>
          {viewer ? (
            <div className="cm-me">
              <Avatar login={viewer.login} />
              <span>
                Signed in as <b>{viewer.login}</b>
              </span>
              <button type="button" onClick={() => signOut().then(load, load)}>
                Sign out
              </button>
            </div>
          ) : (
            <div className="cm-in">
              <a className="k-btn fg" href={signIn}>
                <GithubMark />
                Sign in with GitHub
              </a>
              <span className="cm-note">to comment, reply and react, without leaving this page</span>
            </div>
          )}
          {locked ? (
            <p className="cm-note">This thread is locked, so no one can add to it.</p>
          ) : (
            viewer && (
              <div ref={composer}>
                <CommentForm
                  label="Comment"
                  placeholder="Add to the discussion… Markdown and ```code``` work."
                  submitLabel="Post comment"
                  submit={(body) => act(() => postComment(slug, body))}
                  note="GitHub emails you when someone replies."
                />
              </div>
            )
          )}
          <div className="cm-list">
            {!thread || thread.comments.length === 0 ? (
              <EmptyState
                title="No comments yet"
                query="comments"
                text="Be the first to write one."
                action={
                  viewer && !locked ? (
                    <button type="button" className="k-btn" onClick={() => composer.current?.querySelector("textarea")?.focus()}>
                      Write a comment
                    </button>
                  ) : undefined
                }
              />
            ) : (
              thread.comments.map((comment) => <CommentThread key={comment.id} comment={comment} slug={slug} />)
            )}
          </div>
          {thread && (
            <a className="k-btn ghost cm-foot" href={thread.url} target="_blank" rel="noopener">
              <GithubMark />
              {thread.more ? "Read the rest on GitHub" : "Open the thread on GitHub"}
            </a>
          )}
        </DiscussionContext.Provider>
      )}
    </section>
  );
}
