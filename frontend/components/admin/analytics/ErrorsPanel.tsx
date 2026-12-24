"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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
      <section id="errors" className="ly-pn ax-all">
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
    <section id="errors" className="ly-pn ax-all">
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
              <ErrorRow key={group.fingerprint} group={group} now={now} />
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

/** One group. A message of more than three lines is cut there, with a button for the rest, so one long message does not push the others away. */
function ErrorRow({ group, now }: { group: ErrorGroup; now: Date }) {
  const message = useRef<HTMLElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isCut, setIsCut] = useState(false);
  useLayoutEffect(() => {
    const text = message.current;
    if (!text || isOpen) return;
    const watch = new ResizeObserver(() => setIsCut(text.scrollHeight > text.clientHeight + 1));
    watch.observe(text);
    return () => watch.disconnect();
  }, [isOpen]);

  return (
    <div className="ox-row said">
      <span>
        <em className="ax-st exited">{sourceLabel(group.source)}</em>
      </span>
      <span>
        <b ref={message} className={isOpen ? undefined : "ox-cut"}>
          {group.message}
        </b>
        {(isCut || isOpen) && (
          <button type="button" className="k-btn xs" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
            {isOpen ? "Show less" : "Show all"}
          </button>
        )}
        <small>{groupDetail(group, now)}</small>
      </span>
      <span className="ox-n">×{group.count}</span>
      <span className="ox-ago">{timeAgo(group.last_seen, now)}</span>
    </div>
  );
}
