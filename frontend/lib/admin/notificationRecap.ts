import type { AdminNotification } from "./types";

/** With fewer than this the rows below already say it at a glance. */
const WORTH_A_RECAP = 3;
const PHRASES_SHOWN = 3;

/** One and many of a kind, as the recap says it. A kind that is not here is counted with the others. */
const PHRASES: Record<string, [one: string, many: string]> = {
  comment: ["one comment", "comments"],
  guestbook_note: ["one guestbook note", "guestbook notes"],
  review_comment: ["one review comment", "review comments"],
  new_subscriber: ["one new subscriber", "new subscribers"],
  agent_waiting: ["one change waiting for your yes", "changes waiting for your yes"],
  agent_run_failed: ["one assistant run that stopped", "assistant runs that stopped"],
  agent_readers_failed: ["readers' questions that keep failing", "times readers' questions kept failing"],
  ai_budget_near: ["a nearly spent AI budget", "warnings about the AI budget"],
  ai_budget_reached: ["AI paused by its budget", "times AI was paused by its budget"],
  workflow_notice: ["one report from the assistant", "reports from the assistant"],
  error_new: ["one new error", "new errors"],
  deploy_failed: ["one failed deploy", "failed deploys"],
  backup_failed: ["one failed backup", "failed backups"],
  site_down: ["one outage", "outages"],
  scheduled_published: ["one post published", "posts published"],
  topic_suggestion: ["one topic request", "topic requests"],
};

export interface Recap {
  since: "Today" | "Since yesterday";
  text: string;
}

/** One sentence for everything that came in since yesterday, what still waits on the owner first; null when there is little to say. */
export function recapOf(items: AdminNotification[], needsOwner: (kind: string) => boolean, now: Date): Recap | null {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  // What fixed itself is not news.
  const recent = items.filter((item) => !item.resolved_at && new Date(item.created_at) >= yesterday);
  if (recent.length < WORTH_A_RECAP) return null;

  const counts = new Map<string, number>();
  for (const { kind } of recent) if (kind in PHRASES) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  const kinds = [...counts].sort(([a], [b]) => Number(needsOwner(b)) - Number(needsOwner(a))).slice(0, PHRASES_SHOWN);
  const phrases = kinds.map(([kind, count]) => (count === 1 ? PHRASES[kind][0] : `${count} ${PHRASES[kind][1]}`));
  const others = recent.length - kinds.reduce((sum, [, count]) => sum + count, 0);
  if (phrases.length === 0) return null;
  if (others > 0) phrases.push(others === 1 ? "one other update" : `${others} other updates`);

  const last = phrases.pop();
  const text = phrases.length > 0 ? `${phrases.join(", ")} and ${last}` : `${last}`;
  return { since: recent.every((item) => new Date(item.created_at) >= today) ? "Today" : "Since yesterday", text: `${text}.` };
}

/** Nine tomorrow morning, where the owner is. */
export function tomorrowMorning(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9);
}
