"use client";

import { useLeaveRef } from "@/lib/leaveMotion";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  adminGetAiFeatures,
  adminGetAiUsage,
  adminListNotifications,
  adminMarkAllNotificationsRead,
  adminMarkNotificationsRead,
  adminReembedDocument,
} from "../../lib/admin/client";
import { notificationLook, shortDate, splitNotifications, timeAgo, type NotificationGroup } from "../../lib/admin/notifications";
import { connectNotificationWs } from "../../lib/admin/notificationsWs";
import type { AdminNotificationList } from "../../lib/admin/types";
import { BellIcon } from "../navbar/icons";
import IconButton from "../ui/IconButton";
import { formatDay } from "../../lib/dates";

/** The socket pushes changes; this only covers the time it is down. */
const FALLBACK_POLL_MS = 120_000;
/** How long a dismissed row takes to slide out before it moves to Earlier. */
const DISMISS_MS = 240;
const EARLIER_SHOWN = 4;

const CloseGlyph = () => (
  <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
    <path d="M3 3l6 6M9 3l-6 6" />
  </svg>
);

/** The owner's bell and the Notifications board's panel under it. */
/** Share of the monthly AI cap spent, or null when AI has no cap to measure against. */
async function loadBudgetUsed(): Promise<number | null> {
  try {
    const [features, usage] = await Promise.all([adminGetAiFeatures(), adminGetAiUsage()]);
    const capUsd = features.monthly_cap_cents / 100;
    return capUsd > 0 ? Math.min(100, Math.round((usage.month_spend_usd / capUsd) * 100)) : null;
  } catch {
    return null;
  }
}

export default function Notifications() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const popLeave = useLeaveRef(popRef);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<AdminNotificationList | null>(null);
  const [socketUp, setSocketUp] = useState(false);
  const [leaving, setLeaving] = useState<Set<string>>(new Set());
  const [retrying, setRetrying] = useState<string | null>(null);
  const [budgetUsed, setBudgetUsed] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    try {
      setList(await adminListNotifications());
    } catch {
      // Signed out or the API is down: keep what is shown.
    }
  }, []);

  useEffect(() => {
    void refresh();
    return connectNotificationWs(() => void refresh(), setSocketUp);
  }, [refresh]);

  useEffect(() => {
    if (socketUp) return;
    const timer = window.setInterval(() => void refresh(), FALLBACK_POLL_MS);
    return () => window.clearInterval(timer);
  }, [socketUp, refresh]);

  useEffect(() => {
    if (!open) return;
    void refresh();
    void loadBudgetUsed().then(setBudgetUsed);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!wrapRef.current?.contains(target) && !popRef.current?.contains(target)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onClick);
    };
  }, [open, refresh]);

  /** Dismissing marks read: the row leaves Needs you and joins Earlier. */
  function dismiss(group: NotificationGroup) {
    setLeaving((prev) => new Set(prev).add(group.key));
    window.setTimeout(() => {
      void adminMarkNotificationsRead(group.ids)
        .then(refresh)
        .finally(() =>
          setLeaving((prev) => {
            const next = new Set(prev);
            next.delete(group.key);
            return next;
          }),
        );
    }, DISMISS_MS);
  }

  async function clearAll() {
    await adminMarkAllNotificationsRead();
    await refresh();
  }

  async function retry(group: NotificationGroup) {
    const slug = group.latest.document_slug;
    if (!slug || retrying) return;
    setRetrying(group.key);
    try {
      await adminReembedDocument(slug);
      await adminMarkNotificationsRead(group.ids);
      await refresh();
    } catch {
      // Still failing: the row stays, so the owner can see the retry didn't clear it.
    } finally {
      setRetrying(null);
    }
  }

  const unread = list?.unread ?? 0;
  const { needsYou, earlier } = splitNotifications(list?.items ?? []);
  const now = new Date();
  const listed = needsYou.length + earlier.length;

  return (
    <div className="nt" ref={wrapRef}>
      <IconButton label={unread > 0 ? `${unread} unread notifications` : "Notifications"} className="hd-bell" open={open} onClick={() => setOpen((v) => !v)}>
        <BellIcon />
        {unread > 0 && (
          <span className="hd-n-badge" aria-hidden>
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </IconButton>
      {open &&
        // Portalled out of the header: its own backdrop-filter would otherwise limit the
        // panel's blur to the header strip instead of the page behind it.
        createPortal(
          <div className="nt-pop" role="dialog" aria-label="Notifications" ref={popLeave}>
            <div className="nt-head">
              <b>Notifications</b>
              <time>{formatDay(now, { weekday: "long", month: "long", local: true })}</time>
              <button type="button" className="nt-close" aria-label="Close" onClick={() => setOpen(false)}>
                <CloseGlyph />
              </button>
            </div>
            <div className="nt-sum">
              <div style={{ "--i": 0 } as CSSProperties}>
                <b>{unread}</b>
                <span>new</span>
                <span className="nt-bar" style={{ "--p": `${listed ? (needsYou.length / listed) * 100 : 0}%` } as CSSProperties}>
                  <u />
                </span>
              </div>
              <div style={{ "--i": 1 } as CSSProperties}>
                <b>{list?.scheduled ?? 0}</b>
                <span>scheduled</span>
              </div>
              <div style={{ "--i": 2 } as CSSProperties}>
                <b>{list?.comments_this_week ?? 0}</b>
                <span>comments</span>
              </div>
              {(list?.comments_waiting ?? 0) > 0 && (
                <div style={{ "--i": 3 } as CSSProperties}>
                  <Link href="/admin/comments" onClick={() => setOpen(false)}>
                    <b>{list?.comments_waiting}</b>
                    <span>waiting</span>
                  </Link>
                </div>
              )}
              {budgetUsed !== null && (
                <div style={{ "--i": 4 } as CSSProperties}>
                  <b>{budgetUsed}%</b>
                  <span>AI budget</span>
                </div>
              )}
            </div>
            <div className="nt-lab">
              <span>Needs you</span>
              <button className="nt-clear" type="button" onClick={() => void clearAll()} disabled={needsYou.length === 0}>
                Clear all
              </button>
            </div>
            {needsYou.length === 0 && (
              <p className="nt-empty">
                <svg className="nt-ok" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <circle cx="14" cy="14" r="10" />
                  <path d="m9.5 14.5 3 3 6-6.5" />
                </svg>
                <span>
                  <b>All caught up</b>
                  <small>New comments and failed jobs show up here.</small>
                </span>
              </p>
            )}
            {needsYou.map((group, i) => (
              <NeedsYouItem
                key={group.key}
                group={group}
                index={i}
                now={now}
                leaving={leaving.has(group.key)}
                retrying={retrying === group.key}
                onDismiss={() => dismiss(group)}
                onRetry={() => void retry(group)}
                onFollow={() => {
                  void adminMarkNotificationsRead(group.ids).then(refresh);
                  setOpen(false);
                }}
              />
            ))}
            {earlier.length > 0 && (
              <>
                <div className="nt-lab">
                  <span>Earlier</span>
                </div>
                <ul className="nt-line">
                  {earlier.slice(0, EARLIER_SHOWN).map((group) => {
                    const look = notificationLook(group.latest.kind);
                    return (
                      <li key={group.key} className={`nt-note${look.outcome ? ` ${look.outcome}` : ""}`}>
                        <i className="nt-ico">{look.outcome === "er" ? "!" : look.outcome === "ok" ? "✓" : look.icon}</i>
                        <span className="nt-tx">
                          {group.latest.title}
                          {group.latest.body && <small>{group.latest.body}</small>}
                        </span>
                        <time>{shortDate(group.latest.created_at)}</time>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            <div className="nt-links">
              <Link href="/admin/calendar" onClick={() => setOpen(false)}>
                Calendar
              </Link>
              <Link href="/admin/analytics" onClick={() => setOpen(false)}>
                Analytics
              </Link>
              <Link href="/admin/settings" onClick={() => setOpen(false)}>
                Settings
              </Link>
            </div>
          </div>,
        document.body,
      )}
    </div>
  );
}

function NeedsYouItem({
  group,
  index,
  now,
  leaving,
  retrying,
  onDismiss,
  onRetry,
  onFollow,
}: {
  group: NotificationGroup;
  index: number;
  now: Date;
  leaving: boolean;
  retrying: boolean;
  onDismiss: () => void;
  onRetry: () => void;
  onFollow: () => void;
}) {
  const item = group.latest;
  const look = notificationLook(item.kind);
  const repeats = group.ids.length > 1 ? ` · ×${group.ids.length}` : "";
  const canRetry = item.kind === "reembed_failed" && !!item.document_slug;
  const sub = canRetry
    ? retrying
      ? "Retrying…"
      : `${item.body ? `${item.body} · ` : ""}click to retry`
    : `${item.body ? `${item.body} · ` : ""}${timeAgo(item.created_at, now)}${repeats}`;
  const content = (
    <>
      <span className="nt-ico2">{look.icon}</span>
      <span className="nt-tx">
        {item.title}
        <small>{sub}</small>
      </span>
      <svg className="nt-go" viewBox="0 0 7 11" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
        <path d="m1.5 1.5 4 4-4 4" />
      </svg>
    </>
  );
  return (
    <div
      className={`nt-item${look.tone ? ` ${look.tone}` : ""}${leaving ? " out" : ""}`}
      style={{ "--i": index } as CSSProperties}
    >
      <div className="nt-in">
        {canRetry ? (
          <button type="button" className="nt-act" onClick={onRetry} disabled={retrying}>
            {content}
          </button>
        ) : item.href ? (
          <Link href={item.href} onClick={onFollow}>
            {content}
          </Link>
        ) : (
          <div className="nt-act">{content}</div>
        )}
        <button className="nt-x" type="button" onClick={onDismiss} aria-label="Dismiss">
          <CloseGlyph />
        </button>
      </div>
    </div>
  );
}
