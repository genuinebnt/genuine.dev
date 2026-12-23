"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { useLoadError } from "@/hooks/useLoadError";
import { useSiteChanges } from "@/hooks/useSiteChanges";
import { revokeReviewLink } from "@/lib/admin/authorTools";
import { failureReason } from "@/lib/admin/client";
import { adminExtendReviewLink, adminReopenReviewLink, adminReviewRequests, answerHref, closes, nextStep, requestsInWords, saidBy, standing, type ReviewRequest } from "@/lib/admin/reviewRequests";
import { showToast, showUndoToast } from "@/lib/toast";
import AskAssistant from "../assistant/AskAssistant";
import LoadError from "../LoadError";

const COLUMNS = { "--cols": "minmax(0, 1.2fr) minmax(0, 1fr) 110px 252px" } as CSSProperties;

/**
 * Author tools → Review requests (docs/redesign `AdminTools`, section 4): every open review link on any draft, those with a
 * comment to answer first. Not shown while no link is open. `version` changes when a link or comment did elsewhere on the
 * page, and `onChanged` says so for a change made here.
 */
export default function ReviewRequestsPanel({ version, onChanged }: { version: number; onChanged: () => void }) {
  const [requests, setRequests] = useState<ReviewRequest[] | null>(null);
  const [busy, setBusy] = useState(false);
  const { reason: loadError, failed, loaded } = useLoadError();

  const load = useCallback(
    () =>
      adminReviewRequests().then((open) => {
        loaded();
        setRequests(open);
      }, failed),
    [failed, loaded],
  );
  useEffect(() => {
    void load();
  }, [load, version]);
  useSiteChanges(["reviews", "documents"], load);

  const change = async (act: () => Promise<unknown>, failure: string, done: () => void) => {
    setBusy(true);
    try {
      await act();
      done();
      onChanged();
    } catch (error) {
      showToast({ tone: "error", text: failure, detail: failureReason(error, "Try again.") });
    } finally {
      setBusy(false);
    }
  };
  const revoke = ({ token, title }: ReviewRequest) =>
    change(
      () => revokeReviewLink(token),
      "The link wasn't revoked",
      () =>
        showUndoToast(`The review link to “${title}” is closed`, async () => {
          await adminReopenReviewLink(token);
          onChanged();
        }),
    );
  const extend = ({ token, title }: ReviewRequest) =>
    change(() => adminExtendReviewLink(token), "The link keeps its closing day", () => showToast({ text: `“${title}” can be reviewed for 7 more days` }));

  if (requests === null && loadError) return <LoadError title="The review requests could not be loaded" reason={loadError} onRetry={() => void load()} />;
  if (!requests?.length) return null;
  const now = new Date();
  return (
    <section id="review-requests" className="ly-pn at-reqs">
      <h5 className="ly-pnh">
        <span>Review requests</span>
        <span className="ax-leg">{requestsInWords(requests)}</span>
      </h5>
      <div className="ad-list">
        <div className="ad-row wide h" style={COLUMNS}>
          <span>Draft</span>
          <span>Newest comment</span>
          <span>Link</span>
          <span />
        </div>
        {requests.map((request) => {
          const step = nextStep(request, now);
          return (
            <div key={request.token} className="ad-row wide" style={COLUMNS}>
              <span>
                <b>{request.title || request.slug}</b>
                <small>{standing(request)}</small>
              </span>
              {request.comment ? (
                <p className="ad-q">
                  <span className="ad-clamp">“{request.comment.body}”</span>
                  <small>{saidBy(request.comment, now)}</small>
                </p>
              ) : (
                <span className="ad-none">No comments</span>
              )}
              <span className="n">{closes(request, now)}</span>
              <span className="r">
                {step === "extend" ? (
                  <button type="button" className="k-btn xs" disabled={busy} onClick={() => void extend(request)} aria-label={`Keep the link to “${request.title}” open 7 more days`}>
                    Add 7 days
                  </button>
                ) : (
                  <Link className={`k-btn xs${step === "answer" ? " go" : ""}`} href={step === "answer" ? answerHref(request) : `/admin/edit/${request.slug}`} aria-label={step === "answer" ? `Answer ${request.comment?.author} on “${request.title}”` : `Open “${request.title}”`}>
                    {step === "answer" ? "Answer" : "Open"}
                  </Link>
                )}
                {step === "answer" && (
                  <AskAssistant
                    label="Draft a reply"
                    // The reviewer's words are left out: the assistant reads them with its own tool, which treats them as someone else's.
                    thing={{ id: `review:${request.token}`, label: `Review · ${request.title || request.slug}`, text: `The owner asks about the newest review comment on the draft “${request.title}” (slug: ${request.slug}). Read the draft's review comments first.`, outside: false }}
                    draft={`Draft a reply to the newest review comment on “${request.title || request.slug}”.`}
                  />
                )}
                <button type="button" className="k-btn xs" disabled={busy} onClick={() => void revoke(request)} aria-label={`Revoke the review link to “${request.title}”`}>
                  Revoke
                </button>
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
