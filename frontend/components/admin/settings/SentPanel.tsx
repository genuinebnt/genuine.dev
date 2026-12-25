"use client";

import { useCallback, useEffect, useState } from "react";
import { useLoadError } from "../../../hooks/useLoadError";
import { adminSentNewsletters, type SentNewsletter } from "../../../lib/admin/client";
import { sentDetail, sentTitle } from "../../../lib/admin/sentNewsletters";
import EmptyState from "../../ui/EmptyState";
import LoadError from "../LoadError";
import { useSiteChanges } from "../../../hooks/useSiteChanges";
import { RowsWaiting } from "@/components/ui/Skeleton";

/** Settings → Newsletter → Sent: the newest newsletters, how many got each, and how many did not. */
export default function SentPanel() {
  const [sent, setSent] = useState<SentNewsletter[] | null>(null);
  const { reason: loadError, failed, loaded } = useLoadError();

  const load = useCallback(() => {
    adminSentNewsletters().then((found) => {
      loaded();
      setSent(found);
    }, failed);
  }, [failed, loaded]);
  useEffect(load, [load]);
  useSiteChanges(["newsletter"], load);

  return (
    <section className="ly-pn set-pn" aria-label="Sent">
      <h5 className="ly-pnh">
        <span>Sent</span>
      </h5>
      {!sent ? (
        loadError ? <LoadError title="The sent emails could not be loaded" reason={loadError} onRetry={load} /> : <RowsWaiting of="the sent emails" height={44} />
      ) : sent.length === 0 ? (
        <EmptyState title="Nothing sent yet" query="emails" text="Each post or digest that goes out is listed here with how many readers got it." />
      ) : (
        <div className="ad-list">
          {sent.map((entry) => (
            <div key={`${entry.queued_at}${entry.title}`} className="ad-row" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
              <span>
                <b>{sentTitle(entry)}</b>
                <small>{sentDetail(entry)}</small>
              </span>
              {entry.failed > 0 && (
                <span className="r">
                  <a className="k-pill c k-st-draft" href="#failed-emails">
                    {entry.failed} failed
                  </a>
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
