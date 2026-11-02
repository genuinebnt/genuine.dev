"use client";

import { useEffect, useState } from "react";
import { adminErrors, type ErrorGroup } from "../../../lib/admin/client";
import { groupDetail, sourceLabel } from "../../../lib/admin/errors";
import { timeAgo } from "../../../lib/admin/notifications";

/** Settings → Site → Errors (docs/redesign `OpsExtras`): what the site itself hit, grouped with a count. */
export default function ErrorsPanel() {
  const [groups, setGroups] = useState<ErrorGroup[] | null>(null);

  useEffect(() => {
    void adminErrors()
      .then(setGroups)
      .catch(() => setGroups([]));
  }, []);

  if (!groups) return null;
  const now = new Date();
  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Errors</span>
        {groups.length > 0 && <span className="ax-leg">most recent first</span>}
      </h5>
      {groups.length === 0 ? (
        <div className="empty ox-none">
          <h4>No errors recorded</h4>
          <p>Server errors, crashes and errors the browser reports show up here, once each, with a count.</p>
        </div>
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
