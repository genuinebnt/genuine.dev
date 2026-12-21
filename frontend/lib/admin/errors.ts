import type { ErrorGroup } from "./client";
import { formatDay } from "../dates";

const SOURCE_LABEL: Record<ErrorGroup["source"], string> = { server: "Server", panic: "Panic", browser: "Browser" };

export const sourceLabel = (source: ErrorGroup["source"]) => SOURCE_LABEL[source] ?? source;

/** The grey line under a group: where it happened, how, and since when. */
export function groupDetail(group: ErrorGroup, now: Date): string {
  const parts = [group.place];
  if (group.source === "browser" && group.sample.kind) parts.push(group.sample.kind);
  parts.push(`first seen ${firstSeen(group.first_seen, now)}`);
  return parts.join(" · ");
}

function firstSeen(iso: string, now: Date): string {
  const first = new Date(iso);
  if (first.toDateString() === now.toDateString()) return "today";
  return formatDay(first, { local: true });
}
