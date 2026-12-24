"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLoadError } from "../../../hooks/useLoadError";
import { useScrollToHash } from "../../../hooks/useScrollToHash";
import EmptyState from "../../ui/EmptyState";
import Pager from "../../ui/Pager";
import LoadError from "../LoadError";
import { adminErrors, type ErrorGroup, type ErrorPage } from "../../../lib/admin/client";
import { groupDetail, sourceLabel } from "../../../lib/admin/errors";
import { timeAgo } from "../../../lib/admin/notifications";
import { motionIsReduced } from "../../../lib/motion";

/** Analytics → Server → Errors (docs/redesign `AdminTools`, section 8): what the site itself hit, grouped with a count, a page at a time. */
export default function ErrorsPanel() {
  const [offset, setOffset] = useState(0);
  const [shown, setShown] = useState<(ErrorPage & { offset: number }) | null>(null);
  const panel = useRef<HTMLElement>(null);
  // Only the page asked for last is shown, however the answers arrive.
  const asked = useRef(0);

  const { reason: loadError, failed, loaded } = useLoadError();

  const load = useCallback(() => {
    const question = ++asked.current;
    adminErrors(offset).then(
      (found) => {
        if (question !== asked.current) return;
        loaded();
        setShown({ ...found, offset });
      },
      (failure) => question === asked.current && failed(failure),
    );
  }, [failed, loaded, offset]);
  useEffect(load, [load]);
  useScrollToHash("errors", shown !== null);

  // The pages are turned under the list, so the next one is read from its top.
  const shownOffset = shown?.offset;
  const lastOffset = useRef(shownOffset);
  useEffect(() => {
    const turned = lastOffset.current !== undefined && lastOffset.current !== shownOffset;
    lastOffset.current = shownOffset;
    if (turned && panel.current && panel.current.getBoundingClientRect().top < 0) {
      panel.current.scrollIntoView({ block: "start", behavior: motionIsReduced() ? "auto" : "smooth" });
    }
  }, [shownOffset]);

  if (loadError) {
    return (
      <section id="errors" className="ly-pn ax-all ox-log">
        <h5 className="ly-pnh">
          <span>Errors</span>
        </h5>
        <LoadError title="The error log could not be loaded" reason={loadError} onRetry={load} />
      </section>
    );
  }
  if (!shown) return null;
  const { groups, total, page_size: pageSize } = shown;
  const now = new Date();
  return (
    <section id="errors" className="ly-pn ax-all ox-log" ref={panel}>
      <h5 className="ly-pnh">
        <span>Errors</span>
        {total > 0 && <span className="ax-leg">most recent first</span>}
      </h5>
      {total === 0 ? (
        <EmptyState title="No errors recorded" query="errors" text="Server errors, crashes and errors the browser reports show up here, once each, with a count." />
      ) : (
        <>
          <div className="ox-list">
            {groups.map((group) => (
              <ErrorRow key={group.fingerprint} group={group} now={now} />
            ))}
          </div>
          {total > pageSize && (
            <Pager page={shown.offset / pageSize + 1} pageSize={pageSize} total={total} onPage={(page) => setOffset((page - 1) * pageSize)} />
          )}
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
