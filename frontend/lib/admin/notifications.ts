import type { MenuIconName } from "../../components/ui/menuIcons";
import type { AdminNotification } from "./types";
import { previewParts } from "../ai/answerPreview";
import { formatDay } from "../dates";

/** How a notification reads at a glance: its glyph and its colour on the board. */
export interface NotificationLook {
  icon: MenuIconName;
  /** `due` (violet), `warn` (amber) or `""` (accent) for an item that needs the owner. */
  tone: "" | "due" | "warn";
  /** On a timeline: `ok` (done), `er` (went wrong) or `""`. */
  outcome: "" | "ok" | "er";
}

/** Kinds that report something finished well. */
const SUCCEEDED = new Set(["scheduled_published", "reindex_complete", "newsletter_sent", "published"]);

/** Kinds that wait for the owner or report a failure. Every other kind is an update. */
const NEEDS_OWNER = new Set([
  "comment",
  "guestbook_note",
  "review_comment",
  "review_link_expiring",
  "agent_waiting",
  "agent_run_failed",
  "agent_readers_failed",
  "ai_budget_near",
  "ai_budget_reached",
  "workflow_prepared",
  "workflow_disabled",
  "deploy_failed",
  "site_down",
  "error_new",
  "reembed_failed",
  "reindex_failed",
  "backup",
  "backup_failed",
  "backup_restore_failed",
  "restore_drill_failed",
  "email_failed",
]);

export const needsOwner = (kind: string) => NEEDS_OWNER.has(kind);

/** Kinds where each one is its own thing to read or answer, so repeats never fold into one row. */
const NEVER_FOLDED = new Set(["comment", "guestbook_note", "topic_suggestion", "workflow_notice", "workflow_disabled", "workflow_prepared"]);

const FOLDED_TITLES: Record<string, string> = {
  new_subscriber: "New subscribers",
  error_new: "New errors on the site",
  deploy_failed: "Deploys failed",
  backup_failed: "Backups failed",
};

export function notificationLook(item: AdminNotification): NotificationLook {
  const { kind } = item;
  const look = lookOf(kind);
  return item.resolved_at ? { ...look, outcome: "ok" } : look;
}

function lookOf(kind: string): NotificationLook {
  if (kind.endsWith("_failed") || ["ai_budget_near", "ai_budget_reached", "error_new", "link_broken", "site_down", "workflow_disabled"].includes(kind))
    return { icon: "retry", tone: "warn", outcome: "er" };
  if (kind === "comment" || kind === "guestbook_note") return { icon: "chat", tone: "due", outcome: "" };
  if (kind === "new_subscriber") return { icon: "plus", tone: "", outcome: "" };
  if (kind === "insights_new" || kind === "agent_waiting") return { icon: "star", tone: "due", outcome: "" };
  if (kind === "workflow_notice" || kind === "workflow_prepared" || kind === "review_comment") return { icon: "star", tone: "", outcome: "" };
  if (kind === "scheduled") return { icon: "clock", tone: "", outcome: "" };
  if (SUCCEEDED.has(kind)) return { icon: "check", tone: "", outcome: "ok" };
  return { icon: "dot", tone: "", outcome: "" };
}

/**
 * Notifications of the same kind about the same page, collapsed into one row: a draft
 * that keeps failing to be indexed is one problem, not twenty.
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
    const key = NEVER_FOLDED.has(item.kind) ? item.id : `${item.kind}::${item.document_slug ?? ""}`;
    const group = groups.get(key);
    if (group) group.ids.push(item.id);
    else groups.set(key, { key, latest: item, ids: [item.id] });
  }
  return [...groups.values()];
}

/** A folded row's heading; a single item keeps its own. */
export function groupTitle(group: NotificationGroup): string {
  return (group.ids.length > 1 && FOLDED_TITLES[group.latest.kind]) || group.latest.title;
}

/** Unread items that wait on the owner, other unread ones, and the read ones for the Earlier timeline. */
export function splitNotifications(items: AdminNotification[]) {
  const unread = items.filter((item) => !item.read_at);
  return {
    needsYou: groupNotifications(unread.filter((item) => NEEDS_OWNER.has(item.kind))),
    updates: groupNotifications(unread.filter((item) => !NEEDS_OWNER.has(item.kind))),
    earlier: groupNotifications(items.filter((item) => item.read_at)),
  };
}

/** Longer than this, a body no longer fits a row's two lines. */
const FITS_A_ROW = 110;

/** Whether a row can only hint at the body, so the panel offers to show it whole. */
export function needsReading(body: string): boolean {
  const text = body.trim();
  return text.length > FITS_A_ROW || text.includes("\n");
}

/** A routine's notify step may hand over a whole assistant answer, written in Markdown. Every other body is plain words. */
export function isMarkdownBody(item: AdminNotification): boolean {
  return item.kind === "workflow_notice";
}

/** What a row says about the body: the words without their Markdown, code and tables left for the whole view. */
export function rowSummary(item: AdminNotification): string {
  if (!isMarkdownBody(item)) return item.body;
  return previewParts(item.body)
    .flatMap((part) => ("text" in part ? [part.text] : []))
    .join(" ");
}

/** A button on a Needs you row: something done in place, or the page where it is done. */
export type RowAction =
  | { do: "approve" | "retry"; label: string }
  | { do: "open"; label: string; href: string };

/** Short enough for a row that also has an action before it and "Remind me tomorrow" after it. */
const OPEN_LABELS: Record<string, string> = {
  comment: "Open comments",
  guestbook_note: "Open",
  review_comment: "Open review",
  review_link_expiring: "Open links",
  agent_waiting: "See the change",
  agent_run_failed: "Open assistant",
  agent_readers_failed: "Open the log",
  ai_budget_near: "AI settings",
  ai_budget_reached: "AI settings",
  workflow_prepared: "Open dialog",
  workflow_disabled: "Open workflows",
  deploy_failed: "Open deploy",
  site_down: "Open status",
  error_new: "Open error log",
  email_failed: "Newsletter settings",
  reembed_failed: "Open post",
  reindex_failed: "AI settings",
  backup: "Settings",
  backup_failed: "See the backups",
  backup_restore_failed: "See the backups",
  restore_drill_failed: "Settings",
};

function retryLabel(item: AdminNotification): string | null {
  if (item.kind === "reindex_failed") return "Retry";
  if (item.kind === "reembed_failed" && item.document_slug) return "Retry";
  if (item.kind === "backup" && item.title === "Content backup failed") return "Back up now";
  if (item.kind === "restore_drill_failed") return "Run again";
  return null;
}

/** The conversation a routine's notice came from, for the owner to go on with. */
export function noticeThread(item: AdminNotification): string | null {
  return item.kind === "workflow_notice" ? item.subject_id : null;
}

export function rowActions(item: AdminNotification): RowAction[] {
  const actions: RowAction[] = [];
  if (item.kind === "guestbook_note" && item.subject_id) actions.push({ do: "approve", label: "Approve" });
  const retry = retryLabel(item);
  if (retry) actions.push({ do: "retry", label: retry });
  // "Discuss with the assistant" opens the very conversation; its front page beside it would only confuse.
  const leadsToChat = item.href === "/admin/assistant" && noticeThread(item) !== null;
  if (item.href && !leadsToChat) actions.push({ do: "open", label: OPEN_LABELS[item.kind] ?? "Open", href: item.href });
  return actions;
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

/** "now", "8m", "2h", "3d": the panel's time column. */
export function shortAge(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

/** "29 Oct": a timeline's date column. */
export function shortDate(iso: string): string {
  return formatDay(iso, { local: true });
}
