"use client";

import { useEffect, useRef, useState } from "react";
import { setReviewCommentResolved } from "../../lib/admin/authorTools";
import { failureReason } from "../../lib/admin/client";
import { adminReviewRequests, saidBy, type ReviewRequest } from "../../lib/admin/reviewRequests";
import { runAction } from "../../lib/actions/registry";
import { placeOf } from "../../lib/editor/showPlace";
import ReplyForm from "../admin/tools/ReplyForm";
import type { EditorSession } from "./useEditorSession";

/** The review link on this draft whose newest comment waits for an answer. */
const waitingOn = async (slug: string) => (await adminReviewRequests()).find((request) => request.slug === slug && request.waiting > 0) ?? null;

/**
 * A reviewer's comment over the page, with the box for the answer ready (docs/redesign `AdminTools`, section 4). Answer in
 * Author tools → Review requests opens it (`answerHref`), at the words the comment is about; answering one brings the next.
 */
export function AnswerCard({ session }: { session: EditorSession }) {
  const { editor, initial, notify, fields } = session;
  const [request, setRequest] = useState<ReviewRequest | null>(null);
  const asked = useRef(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (asked.current || !url.searchParams.has("answer")) return;
    asked.current = true;
    url.searchParams.delete("answer");
    window.history.replaceState(window.history.state, "", url);
    waitingOn(initial.slug).then(setRequest, (error) => notify({ icon: "alert", tone: "var(--bad)", text: "Couldn't load the comment", detail: failureReason(error, "Try again") }));
  }, [initial.slug, notify]);

  const comment = request?.comment;
  if (!request || !comment) return null;
  const failed = (message: string) => notify({ icon: "alert", tone: "var(--bad)", text: message });
  const next = async () => {
    try {
      const following = await waitingOn(initial.slug);
      setRequest(following);
      const place = editor && following?.comment ? placeOf(editor.state.doc, following.comment.anchor) : null;
      if (place) runAction("editor.goTo", { ...place, keepFocus: true });
      if (!following) notify({ icon: "check", tone: "var(--grn)", text: "Every comment is answered" });
    } catch {
      setRequest(null);
    }
  };
  const resolve = async () => {
    try {
      await setReviewCommentResolved(comment.id, true);
      await next();
    } catch (error) {
      failed(failureReason(error, "Couldn't resolve the comment. Try again."));
    }
  };

  return (
    <div className="ed-banner ed-answer" role="group" aria-label={`Answer ${comment.author}`} data-tile="review-answer">
      <div className="ed-strip">
        <span>
          “{comment.body}” <small>{saidBy(comment, new Date())}{request.waiting > 1 && `, ${request.waiting - 1} more after this`}</small>
        </span>
        <button type="button" className="ed-strip-link" onClick={() => void resolve()}>
          Resolve
        </button>
        <button type="button" className="ed-strip-link" onClick={() => setRequest(null)}>
          Close
        </button>
      </div>
      <ReplyForm key={comment.id} token={request.token} comment={comment} title={fields.title} onSent={() => void next()} onError={failed} />
    </div>
  );
}
