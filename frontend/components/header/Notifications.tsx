"use client";

import { useLeaveRef } from "@/lib/leaveMotion";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { useLayer } from "../../hooks/useLayer";
import {
  adminApproveGuestbookNote,
  adminGetAiFeatures,
  adminGetAiUsage,
  adminListNotifications,
  adminMarkNotificationsRead,
  adminMarkNotificationsUnread,
  adminNotificationHistory,
  adminReembedDocument,
  adminReindex,
  adminSnoozeNotifications,
  failureReason,
} from "../../lib/admin/client";
import { runBackupNow } from "../../lib/admin/contentSafety";
import { recapOf, tomorrowMorning } from "../../lib/admin/notificationRecap";
import { groupNotifications, groupTitle, needsOwner, shortDate, shortAge, splitNotifications, type NotificationGroup } from "../../lib/admin/notifications";
import { connectAdminEvents } from "../../lib/admin/adminSocket";
import { startRestoreDrill } from "../../lib/admin/restoreDrills";
import { OPEN_NOTIFICATIONS_EVENT } from "../../lib/navigation";
import type { AdminNotification, AdminNotificationList } from "../../lib/admin/types";
import { handToAssistant, type DockRequest } from "../../lib/agent/dock";
import { formatDay, formatTime, formatWeekday } from "../../lib/dates";
import { closeAllLayers } from "../../lib/layerHistory";
import { usePhone } from "../../lib/phone";
import { showToast, showUndoToast } from "../../lib/toast";
import { BellIcon } from "../navbar/icons";
import IconButton from "../ui/IconButton";
import Sheet from "../ui/Sheet";
import CloseGlyph from "./notifications/CloseGlyph";
import NeedsYouItem from "./notifications/NeedsYouItem";
import Reading from "./notifications/Reading";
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
  /** The notification shown whole, in place of the list. */
  const [reading, setReading] = useState<NotificationGroup | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const listScroll = useRef(0);

  const { needsYou, updates, earlier } = splitNotifications(list?.items ?? []);
  // Read by the close handlers, which are bound once per opening and must see the newest list.
  const updateIds = useRef<string[]>([]);
  const isReading = useRef(false);
  useEffect(() => {
    updateIds.current = updates.flatMap((group) => group.ids);
    isReading.current = reading !== null;
  });

  const refresh = useCallback(async () => {
    try {
      setList(await adminListNotifications());
    } catch {
      // Signed out or the API is down: keep what is shown.
    }
  }, []);

  useEffect(
    () => connectAdminEvents({ onEvent: (event) => event.type !== "changed" && void refresh(), onConnectionChange: setSocketUp }),
    [refresh],
  );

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
    setReading(null);
    listScroll.current = 0;
    const seen = updateIds.current;
    if (seen.length > 0) void adminMarkNotificationsRead(seen).then(refresh);
  }, [refresh]);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_NOTIFICATIONS_EVENT, show);
    return () => window.removeEventListener(OPEN_NOTIFICATIONS_EVENT, show);
  }, []);

  useEffect(() => {
    if (!open) return;
    void refresh();
    void loadBudgetUsed().then(setBudgetUsed);
    // The sheet brings its own focus, Escape, scrim and Back.
    if (phone) return;
    popRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (isReading.current) return setReading(null);
      close();
      wrapRef.current?.querySelector("button")?.focus();
    };
    // Pointer down, not click: a button that swaps itself out on click is no longer inside the panel afterwards.
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Element;
      if (wrapRef.current?.contains(target) || popRef.current?.contains(target)) return;
      // Undo in a toast, and a drawing opened from a body, belong to the panel.
      if (target.closest(".k-toasts, .lbx")) return;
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

  /** Slides a row out while `work` takes it off the list; it slides back in when that fails. */
  function sendAway(group: NotificationGroup, work: () => Promise<void>, failed: string) {
    setLeaving((prev) => new Set(prev).add(group.key));
    window.setTimeout(() => {
      void work()
        .catch(() => showToast({ tone: "error", text: failed }))
        .finally(() =>
          setLeaving((prev) => {
            const next = new Set(prev);
            next.delete(group.key);
            return next;
          }),
        );
    }, DISMISS_MS);
  }

  /** Dismissing marks read: the row leaves its section and joins Earlier. */
  function dismiss(group: NotificationGroup) {
    const work = async () => {
      await adminMarkNotificationsRead(group.ids);
      await refresh();
      undoable(`Dismissed: ${groupTitle(group)}`, group.ids);
    };
    sendAway(group, work, "Couldn't dismiss that");
  }

  function remindTomorrow(group: NotificationGroup) {
    const at = tomorrowMorning(new Date());
    const work = async () => {
      await adminSnoozeNotifications(group.ids, at);
      await refresh();
      showUndoToast(
        `Back tomorrow at ${formatTime(at, { local: true })}`,
        async () => {
          await adminSnoozeNotifications(group.ids);
          await refresh();
        },
        groupTitle(group),
      );
    };
    sendAway(group, work, "Couldn't set the reminder");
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

  async function act(group: NotificationGroup, verb: "approve" | "retry") {
    if (verb === "retry") return retry(group);
    const subject = group.latest.subject_id;
    if (!subject) return;
    if (await run(group, "Couldn't approve that", () => adminApproveGuestbookNote(subject))) showToast({ text: "Note approved" });
  }

  const scroller = () => bodyRef.current?.closest<HTMLElement>(".nt-pop, .k-sheet-b");

  function read(group: NotificationGroup) {
    listScroll.current = scroller()?.scrollTop ?? 0;
    setReading(group);
  }

  // The whole view starts at its top, and going back returns to the row it was opened from.
  useLayoutEffect(() => {
    const element = scroller();
    if (!element) return;
    element.scrollTop = reading ? 0 : listScroll.current;
    // The control that was pressed is gone; the sheet looks after its own focus.
    if (element === popRef.current && !element.contains(document.activeElement)) element.focus({ preventScroll: true });
  }, [reading]);

  // On a phone, Back leaves the whole view before it closes the sheet.
  useLayer(phone && open && reading !== null, () => setReading(null));

  /** The assistant opens where the panel was; on a phone its sheet waits for this one to be gone. */
  function ask(request: DockRequest) {
    close();
    const hand = () => handToAssistant(request, pathname, (href) => router.push(href));
    if (phone) void closeAllLayers().then(hand);
    else hand();
  }

  function goTo(href: string) {
    close();
    router.push(href);
  }

  function follow(group: NotificationGroup) {
    void adminMarkNotificationsRead(group.ids).then(refresh);
    close();
  }

  /** A link in the sheet waits for the sheet's history entries to be popped, or a pop would undo the navigation. */
  function followFromSheet(event: MouseEvent) {
    const href = (event.target as Element).closest("a")?.getAttribute("href");
    if (!href?.startsWith("/")) return;
    event.preventDefault();
    void closeAllLayers().then(() => router.push(href));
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
  const recap = recapOf(list?.items ?? [], needsOwner, now);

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
  const listView = (
    <>
      {recap && (
        <p className="nt-recap">
          <b>{recap.since}:</b> {recap.text}
        </p>
      )}
      {next && (
        <Link className="nt-next" href="/admin/calendar" onClick={close}>
          <i aria-hidden="true">◷</i>
          <span>Next out</span>
          <b>{next.title}</b>
          <time>{publishTime(next.scheduled_at, now)}</time>
        </Link>
      )}
      {budgetUsed !== null && budgetUsed >= BUDGET_WARN_PERCENT && (
        <Link className="nt-next warn" href="/admin/settings/ai#set-ai-cap" onClick={close}>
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
          onFollow={() => follow(group)}
          onRead={() => read(group)}
          onLater={() => remindTomorrow(group)}
        />
      ))}
      {updates.length > 0 && (
        <>
          <div className="nt-lab">
            <span>Updates</span>
          </div>
          <ul className="nt-line">
            {updates.map((group) => (
              <TimelineRow key={group.key} group={group} when={shortAge(group.latest.created_at, now)} onFollow={() => follow(group)} onRead={() => read(group)} />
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
              <TimelineRow key={group.latest.id} group={group} when={shortDate(group.latest.created_at)} onFollow={close} onRead={() => read(group)} />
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
    </>
  );
  const body = (
    <div className="nt-body" ref={bodyRef}>
      {reading ? (
        <Reading
          item={reading.latest}
          busy={busy === reading.key}
          onAction={(verb) => {
            setReading(null);
            void act(reading, verb);
          }}
          onFollow={() => follow(reading)}
          onLink={goTo}
          onAsk={ask}
        />
      ) : (
        listView
      )}
    </div>
  );
  const backGlyph = (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 3.5 5.5 8l4.5 4.5" />
    </svg>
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
          view={reading?.latest.id ?? ""}
          onBack={reading ? () => setReading(null) : undefined}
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
          <div className={`nt-pop${reading ? " reading" : ""}`} role="dialog" aria-label="Notifications" tabIndex={-1} ref={popLeave}>
            <div className="nt-head">
              {reading && (
                <button type="button" className="nt-back" aria-label="All notifications" data-tip="All notifications" onClick={() => setReading(null)}>
                  {backGlyph}
                </button>
              )}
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
