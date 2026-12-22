"use client";

import { useCallback, useEffect, useState } from "react";
import { useLoadError } from "../../../hooks/useLoadError";
import { adminFailedEmails, adminRetryFailedEmails, failureReason, type FailedEmail } from "../../../lib/admin/client";
import { failedEmailDetail, failedEmailTitle } from "../../../lib/admin/failedEmails";
import { timeAgo } from "../../../lib/admin/notifications";
import { showToast } from "../../../lib/toast";
import LoadError from "../LoadError";
import { SettingsRow } from "./SettingsList";

/** Settings → Newsletter → Emails that did not go out: what was given up on after the last try, why, and Retry. Absent while there is nothing in it. */
export default function FailedEmailsPanel() {
  const [emails, setEmails] = useState<FailedEmail[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { reason: loadError, failed, loaded } = useLoadError();

  const load = useCallback(
    () =>
      adminFailedEmails().then((found) => {
        loaded();
        setEmails(found);
      }, failed),
    [failed, loaded],
  );
  useEffect(() => void load(), [load]);

  const retry = async (ids: string[]) => {
    setBusy(true);
    setError(null);
    try {
      const { queued } = await adminRetryFailedEmails(ids);
      showToast({ text: queued === 1 ? "Trying that email again" : `Trying ${queued} emails again`, detail: "It comes back here if it fails again" });
      await load();
    } catch (failure) {
      setError(failureReason(failure, "Nothing was queued. Try again."));
    } finally {
      setBusy(false);
    }
  };

  if (!loadError && !emails?.length) return null;
  return (
    <section className="ly-pn set-pn set-lead" id="failed-emails" aria-label="Emails that did not go out">
      <h5 className="ly-pnh">
        <span>Emails that did not go out</span>
        {emails && emails.length > 1 && (
          <button type="button" className="k-btn xs" disabled={busy} onClick={() => void retry(emails.map((email) => email.id))}>
            Retry all {emails.length}
          </button>
        )}
      </h5>
      {!emails && loadError ? (
        <LoadError title="The list could not be loaded" reason={loadError} onRetry={() => void load()} />
      ) : (
        <div className="set-list">
          {(emails ?? []).map((email) => (
            <SettingsRow
              key={email.id}
              meta={
                <>
                  <time dateTime={email.queued_at}>{timeAgo(email.queued_at, new Date())}</time>
                  <button type="button" className="k-btn xs" disabled={busy} aria-label={`Retry ${failedEmailTitle(email)}`} onClick={() => void retry([email.id])}>
                    Retry
                  </button>
                </>
              }
            >
              <span>
                <b>{failedEmailTitle(email)}</b>
                <small>{failedEmailDetail(email)}</small>
              </span>
            </SettingsRow>
          ))}
        </div>
      )}
      {error && (
        <small className="set-err" role="alert">
          {error}
        </small>
      )}
    </section>
  );
}
