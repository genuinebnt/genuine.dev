"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  adminListNotifications,
  adminMarkAllNotificationsRead,
  adminMarkNotificationsRead,
  adminReembedDocument,
  type AdminNotification,
} from "../../lib/admin/client";
import { connectNotificationWs } from "../../lib/admin/notificationsWs";
import { getToken } from "../../lib/auth/session";
import { formatRelativeTime } from "../../hooks/useComments";

const FALLBACK_POLL_MS = 120_000;

function kindLabel(kind: string): string {
  if (kind === "scheduled_published") return "scheduled";
  return kind.replace(/_/g, " ");
}

/** Rough severity per notification kind, purely for panel styling — a failure
 *  the owner needs to notice shouldn't look the same as a routine confirmation. */
type Severity = "error" | "success" | "neutral";

function kindSeverity(kind: string): Severity {
  if (kind.endsWith("_failed")) return "error";
  if (kind === "reindex_complete" || kind === "scheduled_published") return "success";
  return "neutral";
}

/** One or more raw notifications collapsed into a single panel row — same
 *  `kind` + `document_slug` (e.g. repeated `reembed_failed` entries from
 *  autosaving the same draft) render once, with a count, instead of flooding
 *  the list with near-identical rows. */
type NotificationGroup = {
  key: string;
  latest: AdminNotification;
  ids: string[];
  count: number;
  unread: boolean;
};

function groupNotifications(items: AdminNotification[]): NotificationGroup[] {
  const groups = new Map<string, NotificationGroup>();
  const order: string[] = [];
  for (const item of items) {
    const key = `${item.kind}::${item.document_slug ?? item.id}`;
    const existing = groups.get(key);
    if (existing) {
      existing.ids.push(item.id);
      existing.count += 1;
      existing.unread = existing.unread || !item.read_at;
      // `items` is newest-first, so the first occurrence of a key is already
      // the latest — nothing to update on `latest` for later matches.
    } else {
      groups.set(key, {
        key,
        latest: item,
        ids: [item.id],
        count: 1,
        unread: !item.read_at,
      });
      order.push(key);
    }
  }
  return order.map((key) => groups.get(key)!);
}

type PanelTab = "unread" | "all";

function NotificationPanel({
  items,
  unread,
  loading,
  onMarkAll,
  onActivate,
  onRetry,
  onDismiss,
  retryingKey,
  dismissingKeys,
  newestId,
}: {
  items: AdminNotification[];
  unread: number;
  loading: boolean;
  onMarkAll: () => void;
  onActivate: (item: AdminNotification) => void;
  onRetry: (group: NotificationGroup) => void;
  onDismiss: (group: NotificationGroup) => void;
  retryingKey: string | null;
  dismissingKeys: Set<string>;
  newestId: string | null;
}) {
  // Starts on whichever tab has something to show — a fully-caught-up owner
  // opening the bell lands on "All" instead of a dead "You're all caught up"
  // Unread tab, but this is only decided once on open, not reactively (so
  // marking the last unread item read while the panel's open doesn't yank
  // the owner to a different tab mid-click).
  const [tab, setTab] = useState<PanelTab>(() => (unread > 0 ? "unread" : "all"));
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());

  function toggleExpanded(key: string) {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const visible = tab === "unread" ? items.filter((i) => !i.read_at) : items;
  const groups = groupNotifications(visible);

  return (
    <div
      className="nav-notif-panel"
      role="dialog"
      aria-label="Notifications"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="nav-notif-head">
        <span className="nav-notif-title">Notifications</span>
        {unread > 0 && (
          <button type="button" className="nav-notif-mark-all" onClick={onMarkAll}>
            Mark all read
          </button>
        )}
      </div>
      <div className="nav-notif-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "unread"}
          className={`nav-notif-tab${tab === "unread" ? " active" : ""}`}
          onClick={() => setTab("unread")}
        >
          Unread{unread > 0 ? ` (${unread})` : ""}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "all"}
          className={`nav-notif-tab${tab === "all" ? " active" : ""}`}
          onClick={() => setTab("all")}
        >
          All
        </button>
      </div>
      <div className="nav-notif-list">
        {loading && items.length === 0 && (
          <div className="nav-notif-empty">Loading…</div>
        )}
        {!loading && groups.length === 0 && (
          <div className="nav-notif-empty">
            {tab === "unread" ? "You're all caught up." : "No notifications yet."}
          </div>
        )}
        {groups.map((group) => {
          const item = group.latest;
          const severity = kindSeverity(item.kind);
          const canRetry = item.kind === "reembed_failed" && !!item.document_slug;
          const isNew = group.ids.includes(newestId ?? "");
          const dismissing = dismissingKeys.has(group.key);
          const expanded = expandedKeys.has(group.key);
          // Heuristic, not a measured overflow check: long enough that the
          // 2-line clamp below very likely cut it off, so the toggle is worth
          // showing. Harmless when wrong — a no-op toggle on short text.
          const maybeTruncated = item.body.length > 90;
          return (
            <div
              key={group.key}
              className={`nav-notif-item nav-notif-item--${severity}${group.unread ? " is-unread" : ""}${isNew ? " is-new" : ""}${dismissing ? " is-dismissing" : ""}`}
            >
              <button
                type="button"
                className="nav-notif-item-main"
                onClick={() => onActivate(item)}
              >
                <div className="nav-notif-row-top">
                  <span className={`nav-notif-kind${group.unread ? " is-unread" : ""}`}>
                    {kindLabel(item.kind)}
                  </span>
                  <span className="nav-notif-time">{formatRelativeTime(item.created_at)}</span>
                </div>
                <div className="nav-notif-item-title">
                  <span className="nav-notif-item-title-text">{item.title}</span>
                  {group.count > 1 && <span className="nav-notif-count">×{group.count}</span>}
                </div>
                <div className={`nav-notif-item-body${expanded ? " is-expanded" : ""}`}>
                  {item.body}
                </div>
                {maybeTruncated && (
                  <span
                    className="nav-notif-expand"
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      toggleExpanded(group.key);
                    }}
                  >
                    {expanded ? "Show less" : "Show more"}
                  </span>
                )}
              </button>
              <button
                type="button"
                className="nav-notif-dismiss"
                aria-label="Dismiss"
                title="Dismiss"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismiss(group);
                }}
              >
                ✕
              </button>
              {canRetry && (
                <button
                  type="button"
                  className="nav-notif-retry"
                  disabled={retryingKey === group.key}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRetry(group);
                  }}
                >
                  {retryingKey === group.key ? "Retrying…" : "Retry"}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function dispatchUpdated() {
  window.dispatchEvent(new Event("notifications-updated"));
}

/** Admin notification bell — compact rail control with dropdown panel. */
export default function NavbarNotifications() {
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [authed, setAuthed] = useState(false);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AdminNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [retrying, setRetrying] = useState<string | null>(null);
  const [dismissingKeys, setDismissingKeys] = useState<Set<string>>(new Set());
  const [newestId, setNewestId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!getToken()) return;
    setLoading(true);
    try {
      const data = await adminListNotifications();
      setItems(data.items);
      setUnread(data.unread);
      dispatchUpdated();
    } catch {
      /* logged-out or backend down — keep last state */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const syncAuth = () => setAuthed(!!getToken());
    syncAuth();
    window.addEventListener("auth-change", syncAuth);
    window.addEventListener("storage", syncAuth);
    return () => {
      window.removeEventListener("auth-change", syncAuth);
      window.removeEventListener("storage", syncAuth);
    };
  }, []);

  useEffect(() => {
    if (!authed) return;
    void refresh();
  }, [authed, refresh]);

  useEffect(() => {
    if (!authed) return;

    const disconnect = connectNotificationWs(
      (event) => {
        if (event.type === "new") {
          setItems((prev) => {
            if (prev.some((item) => item.id === event.item.id)) return prev;
            return [event.item, ...prev];
          });
          setUnread(event.unread);
          setNewestId(event.item.id);
          window.setTimeout(() => setNewestId((id) => (id === event.item.id ? null : id)), 1400);
        } else {
          setUnread(event.unread);
          if (event.unread === 0) {
            setItems((prev) =>
              prev.map((item) =>
                item.read_at ? item : { ...item, read_at: new Date().toISOString() },
              ),
            );
          }
        }
        dispatchUpdated();
      },
      setWsConnected,
    );

    return disconnect;
  }, [authed]);

  useEffect(() => {
    if (!authed || wsConnected) return;
    const id = window.setInterval(() => void refresh(), FALLBACK_POLL_MS);
    return () => window.clearInterval(id);
  }, [authed, wsConnected, refresh]);

  useEffect(() => {
    if (!open) return;
    void refresh();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onOutsideClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onOutsideClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onOutsideClick);
    };
  }, [open, refresh]);

  async function markOne(id: string) {
    await adminMarkNotificationsRead([id]);
    await refresh();
  }

  async function markAll() {
    await adminMarkAllNotificationsRead();
    await refresh();
  }

  function activateItem(item: AdminNotification) {
    if (!item.read_at) void markOne(item.id);
    setOpen(false);
    if (item.href) router.push(item.href);
  }

  async function retryGroup(group: NotificationGroup) {
    const slug = group.latest.document_slug;
    if (!slug || retrying) return;
    setRetrying(group.key);
    try {
      await adminReembedDocument(slug);
      // Succeeded — the failures this group represents no longer apply.
      await adminMarkNotificationsRead(group.ids);
      await refresh();
    } catch {
      /* Still failing (rate limit, bad key, etc.) — leave the group as-is;
         the button resets so the owner can see the retry didn't clear it. */
    } finally {
      setRetrying(null);
    }
  }

  const DISMISS_ANIM_MS = 200;

  /** "Dismiss" is a mark-read, not a delete — there's no delete on the backend,
   *  and a dismissed item still belongs in the "All" tab's history. The fade
   *  animation runs first so the row doesn't just vanish instantly. */
  function dismissGroup(group: NotificationGroup) {
    setDismissingKeys((prev) => new Set(prev).add(group.key));
    window.setTimeout(() => {
      void adminMarkNotificationsRead(group.ids).then(refresh);
      setDismissingKeys((prev) => {
        const next = new Set(prev);
        next.delete(group.key);
        return next;
      });
    }, DISMISS_ANIM_MS);
  }

  if (!authed) return null;

  return (
    <div className="nav-tray-rail-cell nav-tray-notif-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`nav-tray-notif-btn${open ? " is-open" : ""}`}
        aria-expanded={open}
        aria-label={unread > 0 ? `${unread} unread notifications` : "Notifications"}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="nav-tray-notif-ic" aria-hidden>
          ◔
        </span>
        {unread > 0 && (
          <span className="nav-tray-notif-badge" aria-hidden>
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <NotificationPanel
          items={items}
          unread={unread}
          loading={loading}
          onMarkAll={() => void markAll()}
          onActivate={activateItem}
          onRetry={(group) => void retryGroup(group)}
          onDismiss={dismissGroup}
          retryingKey={retrying}
          dismissingKeys={dismissingKeys}
          newestId={newestId}
        />
      )}
    </div>
  );
}
