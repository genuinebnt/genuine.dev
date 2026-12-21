import type { AdminNotification } from "./types";
import { formatDay } from "../dates";

/** How a notification reads at a glance: its glyph and its colour on the board. */
export interface NotificationLook {
  icon: string;
  /** `due` (violet), `warn` (amber) or `""` (accent) for an item that needs the owner. */
  tone: "" | "due" | "warn";
  /** For the Earlier timeline: `ok` (done), `er` (went wrong) or `""`. */
  outcome: "" | "ok" | "er";
}

/** Kinds that report something finished well. */
const SUCCEEDED = new Set(["scheduled_published", "reindex_complete", "newsletter_sent", "published"]);

export function notificationLook(kind: string): NotificationLook {
  if (kind.endsWith("_failed") || kind === "budget") return { icon: "⟳", tone: "warn", outcome: "er" };
  if (kind === "error_new" || kind === "link_broken") return { icon: "⟳", tone: "warn", outcome: "er" };
  if (kind === "comment" || kind === "guestbook_note") return { icon: "“", tone: "due", outcome: "" };
  if (kind === "new_subscriber") return { icon: "+", tone: "", outcome: "" };
  if (kind === "workflow_disabled") return { icon: "⟳", tone: "warn", outcome: "er" };
  if (kind === "workflow_notice") return { icon: "✦", tone: "", outcome: "" };
  if (kind === "insights_new") return { icon: "✦", tone: "due", outcome: "" };
  if (kind === "agent_waiting") return { icon: "✦", tone: "due", outcome: "" };
  if (kind === "review_comment") return { icon: "✦", tone: "", outcome: "" };
  if (kind === "scheduled") return { icon: "◷", tone: "", outcome: "" };
  if (SUCCEEDED.has(kind)) return { icon: "✓", tone: "", outcome: "ok" };
  return { icon: "•", tone: "", outcome: "" };
}

/**
 * Notifications of the same kind about the same page, collapsed into one row: a draft
 * that fails to re-embed on every autosave is one problem, not twenty.
 */
export interface NotificationGroup {
  key: string;
  latest: AdminNotification;
  ids: string[];
}

export function groupNotifications(items: AdminNotification[]): NotificationGroup[] {
  const groups = new Map<string, NotificationGroup>();
  // `items` arrive newest first, so a key's first item is its latest.
  for (const item of items) {
    const key = `${item.kind}::${item.document_slug ?? item.id}`;
    const group = groups.get(key);
    if (group) group.ids.push(item.id);
    else groups.set(key, { key, latest: item, ids: [item.id] });
  }
  return [...groups.values()];
}

/** Unread items need the owner; read ones are the Earlier timeline. */
export function splitNotifications(items: AdminNotification[]) {
  return {
    needsYou: groupNotifications(items.filter((item) => !item.read_at)),
    earlier: groupNotifications(items.filter((item) => item.read_at)),
  };
}

/** "just now", "12 min ago", "2 h ago", "3 d ago". */
export function timeAgo(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}

/** "29 Oct": the Earlier timeline's date column. */
export function shortDate(iso: string): string {
  return formatDay(iso, { local: true });
}
