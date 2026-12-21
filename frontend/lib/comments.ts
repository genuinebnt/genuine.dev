import type { CommentOut } from "./api";

/** A top-level comment with the replies under it, oldest first (board 31, M246). */
export type Thread = { comment: CommentOut; replies: CommentOut[] };

/**
 * Threads are one level deep: every reply names a top-level comment. A reply whose parent is not in the list
 * (deleted, or still held) is shown as a comment of its own, so no words disappear from the page.
 */
export function groupThreads(comments: CommentOut[]): Thread[] {
  const topLevel = new Set(comments.filter((c) => c.parent_id === null).map((c) => c.id));
  const threads = new Map<string, Thread>();
  const order: Thread[] = [];
  for (const comment of comments) {
    if (comment.parent_id === null || !topLevel.has(comment.parent_id)) {
      const thread = { comment, replies: [] };
      threads.set(comment.id, thread);
      order.push(thread);
    }
  }
  for (const comment of comments) {
    if (comment.parent_id !== null && topLevel.has(comment.parent_id)) threads.get(comment.parent_id)?.replies.push(comment);
  }
  return order;
}

/** "1 comment", "3 comments, 2 replies": how many words the heading says. */
export function commentCount(comments: CommentOut[]): string {
  const replies = comments.filter((c) => c.parent_id !== null).length;
  const top = comments.length - replies;
  const noun = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  return replies > 0 ? `${noun(top, "comment")}, ${noun(replies, "reply").replace("replys", "replies")}` : noun(top, "comment");
}
