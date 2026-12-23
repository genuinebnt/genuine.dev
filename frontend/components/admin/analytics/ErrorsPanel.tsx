"use client";

import { useCallback, useEffect, useState } from "react";
import { useLoadError } from "../../../hooks/useLoadError";
import { useScrollToHash } from "../../../hooks/useScrollToHash";
import EmptyState from "../../ui/EmptyState";
import LoadError from "../LoadError";
import { adminErrors, type ErrorGroup } from "../../../lib/admin/client";
import { groupDetail, sourceLabel } from "../../../lib/admin/errors";
import { timeAgo } from "../../../lib/admin/notifications";

/** Analytics → Server → Errors (docs/redesign `AdminTools`, section 8): what the site itself hit, grouped with a count. */
export default function ErrorsPanel() {
  const [groups, setGroups] = useState<ErrorGroup[] | null>(null);

  const { reason: loadError, failed, loaded } = useLoadError();

  const load = useCallback(() => {
    adminErrors().then(
      (found) => {
        loaded();
        setGroups(found);
      },
      failed,
    );
  }, [failed, loaded]);
  useEffect(load, [load]);
  useScrollToHash("errors", groups !== null);

  if (!groups && loadError) {
    return (
      <section id="errors" className="ly-pn">
        <h5 className="ly-pnh">
          <span>Errors</span>
        </h5>
        <LoadError title="The error log could not be loaded" reason={loadError} onRetry={load} />
      </section>
    );
  }
  if (!groups) return null;
  const now = new Date();
  return (
    <section id="errors" className="ly-pn">
      <h5 className="ly-pnh">
        <span>Errors</span>
        {groups.length > 0 && <span className="ax-leg">most recent first</span>}
      </h5>
      {groups.length === 0 ? (
        <EmptyState title="No errors recorded" text="Server errors, crashes and errors the browser reports show up here, once each, with a count." />
      ) : (
        <>
          <div className="ox-list">
            {groups.map((group) => (
              <div key={group.fingerprint} className="ox-row">
                <span>
                  <em className="ax-st exited">{sourceLabel(group.source)}</em>
                </span>
                <span>
                  <b>{group.message}</b>
                  <small>{groupDetail(group, now)}</small>
                </span>
                <span className="ox-n">×{group.count}</span>
                <span className="ox-ago">{timeAgo(group.last_seen, now)}</span>
              </div>
            ))}
          </div>
          <p className="ox-cap">
            Grouped by where and what. No address, cookie, browser or query string is stored, and an email address in a
            message is removed. A new group sends one notification.
          </p>
        </>
      )}
    </section>
  );
}
