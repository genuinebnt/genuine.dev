"use client";

import { useLeaveRef } from "@/lib/leaveMotion";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import {
  adminApproveComment,
  adminApproveGuestbookNote,
  adminDeleteComment,
  adminGetAiFeatures,
  adminGetAiUsage,
  adminListNotifications,
  adminMarkNotificationsRead,
  adminMarkNotificationsUnread,
  adminNotificationHistory,
  adminReembedDocument,
  adminReindex,
  adminReplyToComment,
  failureReason,
} from "../../lib/admin/client";
import { runBackupNow } from "../../lib/admin/contentSafety";
import { groupNotifications, groupTitle, shortDate, shortAge, splitNotifications, type NotificationGroup } from "../../lib/admin/notifications";
import { connectNotificationWs } from "../../lib/admin/notificationsWs";
import { startRestoreDrill } from "../../lib/admin/restoreDrills";
import type { AdminNotification, AdminNotificationList } from "../../lib/admin/types";
import { formatDay, formatTime, formatWeekday } from "../../lib/dates";
import { closeTopLayer } from "../../lib/layerHistory";
import { usePhone } from "../../lib/phone";
import { showToast, showUndoToast } from "../../lib/toast";
import { BellIcon } from "../navbar/icons";
import { useConfirm } from "../ui/ConfirmDialog";
import IconButton from "../ui/IconButton";
import Sheet from "../ui/Sheet";
import CloseGlyph from "./notifications/CloseGlyph";
import NeedsYouItem from "./notifications/NeedsYouItem";
import TimelineRow from "./notifications/TimelineRow";

/** The socket pushes changes; this only covers the time it is down. */
const FALLBACK_POLL_MS = 120_000;
/** How long a dismissed row takes to slide out before it moves to Earlier. */
const DISMISS_MS = 240;
const EARLIER_SHOWN = 4;
/** The AI budget is only worth the owner's attention from here. */
const BUDGET_WARN_PERCENT = 80;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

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

/** "Thu 10:00" this week, "4 Jan 10:00" further out. */
function publishTime(iso: string, now: Date): string {
  const at = new Date(iso);
  const day = at.getTime() - now.getTime() < WEEK_MS ? formatWeekday(at, { local: true, style: "short" }) : formatDay(at, { local: true });
  return `${day} ${formatTime(at, { local: true })}`;
}

/** The owner's bell and the Notifications board's panel: under it on a wide screen, in the bottom sheet on a phone. */
export default function Notifications() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const popLeave = useLeaveRef(popRef);
  const confirm = useConfirm();
  const pathname = usePathname();
  const router = useRouter();
  const phone = usePhone();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<AdminNotificationList | null>(null);
  const [socketUp, setSocketUp] = useState(false);
  const [leaving, setLeaving] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [budgetUsed, setBudgetUsed] = useState<number | null>(null);
  const [history, setHistory] = useState<{ items: AdminNotification[]; more: boolean } | null>(null);

  const { needsYou, updates, earlier } = splitNotifications(list?.items ?? []);
  // Read by the close handlers, which are bound once per opening and must see the newest list.
  const updateIds = useRef<string[]>([]);
  useEffect(() => {
    updateIds.current = updates.flatMap((group) => group.ids);
  });

  const refresh = useCallback(async () => {
    try {
      setList(await adminListNotifications());
    } catch {
      // Signed out or the API is down: keep what is shown.
    }
  }, []);

  useEffect(() => connectNotificationWs(() => void refresh(), setSocketUp), [refresh]);

  // Moving between pages is when something may have been dealt with elsewhere, which the server notices on read.
  useEffect(() => {
    void refresh();
  }, [pathname, refresh]);

  useEffect(() => {
    if (socketUp) return;
    const timer = window.setInterval(() => void refresh(), FALLBACK_POLL_MS);
    return () => window.clearInterval(timer);
  }, [socketUp, refresh]);

  /** Updates only inform, so closing the panel counts as having seen them: they move to Earlier. */
  const close = useCallback(() => {
    setOpen(false);
    setHistory(null);
    const seen = updateIds.current;
    if (seen.length > 0) void adminMarkNotificationsRead(seen).then(refresh);
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    void refresh();
    void loadBudgetUsed().then(setBudgetUsed);
    // The sheet brings its own focus, Escape, scrim and Back.
    if (phone) return;
    popRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      // A confirm dialog over the panel takes its own Escape.
      if (e.key !== "Escape" || document.querySelector('[role="alertdialog"]')) return;
      close();
      wrapRef.current?.querySelector("button")?.focus();
    };
    // Pointer down, not click: a button that swaps itself out on click is no longer inside the panel afterwards.
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Element;
      if (wrapRef.current?.contains(target) || popRef.current?.contains(target)) return;
      // Undo in a toast and the answer to a confirm dialog belong to the panel.
      if (target.closest(".k-toasts, .ed-scrim")) return;
      close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open, phone, refresh, close]);

  function undoable(text: string, ids: string[]) {
    showUndoToast(text, async () => {
      await adminMarkNotificationsUnread(ids);
      await refresh();
    });
  }

  /** Dismissing marks read: the row leaves its section and joins Earlier. */
  function dismiss(group: NotificationGroup) {
    setLeaving((prev) => new Set(prev).add(group.key));
    window.setTimeout(() => {
      void adminMarkNotificationsRead(group.ids)
        .then(refresh)
        .then(() => undoable(`Dismissed: ${groupTitle(group)}`, group.ids))
        .catch(() => showToast({ tone: "error", text: "Couldn't dismiss that" }))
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
    const ids = [...needsYou, ...updates].flatMap((group) => group.ids);
    try {
      await adminMarkNotificationsRead(ids);
      await refresh();
      undoable("Cleared all notifications", ids);
    } catch {
      showToast({ tone: "error", text: "Couldn't clear the notifications" });
    }
  }

  /** Runs one row's action, one at a time, and says why when it fails; the row then stays as it was. */
  async function run(group: NotificationGroup, failed: string, work: () => Promise<unknown>): Promise<boolean> {
    if (busy) return false;
    setBusy(group.key);
    try {
      await work();
      await refresh();
      return true;
    } catch (error) {
      showToast({ tone: "error", text: failed, detail: failureReason(error, "Try again in a moment.") });
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function retry(group: NotificationGroup) {
    const { kind, document_slug: slug } = group.latest;
    await run(group, "Couldn't retry that", async () => {
      if (kind === "reembed_failed" && slug) await adminReembedDocument(slug);
      else if (kind === "reindex_failed") {
        await adminReindex(true);
        showToast({ text: "Reindex started" });
      } else if (kind === "restore_drill_failed") {
        await startRestoreDrill();
        showToast({ text: "Restore drill started" });
      } else {
        const backup = await runBackupNow();
        if (!backup.ok) throw new Error("backup failed");
        showToast({ text: "Content backed up" });
      }
      await adminMarkNotificationsRead(group.ids);
    });
  }

  async function act(group: NotificationGroup, verb: "approve" | "delete" | "retry") {
    const { kind, subject_id: subject } = group.latest;
    if (verb === "retry") return retry(group);
    if (!subject) return;
    if (verb === "approve") {
      const approve = kind === "guestbook_note" ? adminApproveGuestbookNote : adminApproveComment;
      if (await run(group, "Couldn't approve that", () => approve(subject))) showToast({ text: kind === "guestbook_note" ? "Note approved" : "Comment approved" });
      return;
    }
    if (!(await confirm({ title: "Delete this comment?", body: "Any replies go with it. This cannot be undone.", confirmLabel: "Delete", danger: true }))) return;
    await run(group, "Couldn't delete that", () => adminDeleteComment(subject));
  }

  async function reply(group: NotificationGroup, text: string): Promise<boolean> {
    const subject = group.latest.subject_id;
    if (!subject) return false;
    const sent = await run(group, "Couldn't send the reply", async () => {
      await adminReplyToComment(subject, text);
      await adminApproveComment(subject);
    });
    if (sent) showToast({ text: "Approved and replied" });
    return sent;
  }

  function follow(group: NotificationGroup) {
    void adminMarkNotificationsRead(group.ids).then(refresh);
    close();
  }

  /** A link in the sheet waits for the sheet's history entry to be popped, or the pop would undo the navigation. */
  function followFromSheet(event: MouseEvent) {
    const href = (event.target as Element).closest("a")?.getAttribute("href");
    if (!href) return;
    event.preventDefault();
    void closeTopLayer().then(() => router.push(href));
  }

  async function loadHistory() {
    try {
      const page = await adminNotificationHistory(history?.items.at(-1)?.id);
      setHistory({ items: [...(history?.items ?? []), ...page.items], more: page.more });
    } catch {
      showToast({ tone: "error", text: "Couldn't load older notifications" });
    }
  }

  const waiting = needsYou.length;
  const now = new Date();
  // History is every single notification; the short list folds repeats like the sections above it.
  const past = history ? history.items.map((item) => groupNotifications([item])[0]) : earlier.slice(0, EARLIER_SHOWN);
  const next = list?.next_scheduled;

  const today = <time className="cap">{formatDay(now, { weekday: "short", local: true })}</time>;
  const gear = (
    <Link className="nt-gear" href="/admin/settings/notifications" aria-label="Notification settings" data-tip="Notification settings" onClick={close}>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
        <path d="M2 4.5h7M12 4.5h2M2 11.5h2M7 11.5h7" />
        <circle cx="10.5" cy="4.5" r="1.6" />
        <circle cx="5.5" cy="11.5" r="1.6" />
      </svg>
    </Link>
  );
  const body = (
    <div className="nt-body">
      {next && (
        <Link className="nt-next" href="/admin/calendar" onClick={close}>
          <i aria-hidden="true">◷</i>
          <span>Next out</span>
          <b>{next.title}</b>
          <time>{publishTime(next.scheduled_at, now)}</time>
        </Link>
      )}
      {budgetUsed !== null && budgetUsed >= BUDGET_WARN_PERCENT && (
        <Link className="nt-next warn" href="/admin/settings/ai" onClick={close}>
          <i aria-hidden="true">!</i>
          <b>AI budget</b>
          <time>{budgetUsed}% used</time>
        </Link>
      )}
      <div className="nt-lab">
        <span>Needs you{waiting > 0 && ` · ${waiting}`}</span>
        <button className="nt-clear" type="button" onClick={() => void clearAll()} disabled={waiting + updates.length === 0}>
          Clear all
        </button>
      </div>
      {list && waiting === 0 && (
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
          busy={busy === group.key}
          onDismiss={() => dismiss(group)}
          onAction={(verb) => void act(group, verb)}
          onReply={(text) => reply(group, text)}
          onFollow={() => follow(group)}
        />
      ))}
      {updates.length > 0 && (
        <>
          <div className="nt-lab">
            <span>Updates</span>
          </div>
          <ul className="nt-line">
            {updates.map((group) => (
              <TimelineRow key={group.key} group={group} when={shortAge(group.latest.created_at, now)} onFollow={() => follow(group)} />
            ))}
          </ul>
        </>
      )}
      {past.length > 0 && (
        <>
          <div className="nt-lab">
            <span>Earlier</span>
          </div>
          <ul className="nt-line">
            {past.map((group) => (
              <TimelineRow key={group.latest.id} group={group} when={shortDate(group.latest.created_at)} onFollow={close} />
            ))}
          </ul>
        </>
      )}
      <div className="nt-links" style={{ "--i": 1 } as CSSProperties}>
        {(!history || history.more) && (
          <button type="button" onClick={() => void loadHistory()}>
            {history ? "Show older" : "All history"}
          </button>
        )}
        <Link href="/admin/calendar" onClick={close}>
          Calendar
        </Link>
        <Link href="/admin/analytics" onClick={close}>
          Analytics
        </Link>
      </div>
    </div>
  );

  return (
    <div className="nt" ref={wrapRef}>
      <IconButton
        label={waiting > 0 ? `${waiting} waiting ${waiting === 1 ? "notification" : "notifications"}` : "Notifications"}
        className="hd-bell"
        open={open}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <BellIcon />
        {waiting > 0 && (
          <span className="hd-n-badge" aria-hidden>
            {waiting > 9 ? "9+" : waiting}
          </span>
        )}
      </IconButton>
      {phone ? (
        <Sheet
          open={open}
          onClose={close}
          title="Notifications"
          className="nt-sheet"
          aside={
            <span className="nt-aside" onClickCapture={followFromSheet}>
              {today}
              {gear}
            </span>
          }
        >
          <div onClickCapture={followFromSheet}>{body}</div>
        </Sheet>
      ) : (
        open &&
        // Portalled out of the header: its own backdrop-filter would otherwise limit the
        // panel's blur to the header strip instead of the page behind it.
        createPortal(
          <div className="nt-pop" role="dialog" aria-label="Notifications" tabIndex={-1} ref={popLeave}>
            <div className="nt-head">
              <b>Notifications</b>
              {today}
              {gear}
              <button
                type="button"
                className="nt-close"
                aria-label="Close"
                onClick={() => {
                  close();
                  wrapRef.current?.querySelector("button")?.focus();
                }}
              >
                <CloseGlyph />
              </button>
            </div>
            {body}
          </div>,
          document.body,
        )
      )}
    </div>
  );
}
