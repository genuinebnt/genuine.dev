import { API } from "../api";
import { getToken } from "../auth/session";
import { AgentRefused } from "./client";
import type { JournalEntry } from "./journal";
import { ago } from "./time";

/** An item the assistant changed lately, with the changes that still stand (newest first, the first few). */
export type Edited = {
  target_kind: string;
  target_id: string;
  changes: number;
  last_at: string;
  entries: JournalEntry[];
};

export async function getEdited(signal?: AbortSignal): Promise<Edited[]> {
  const res = await fetch(`${API}/api/admin/agent/edited`, { headers: { authorization: `Bearer ${getToken() ?? ""}` }, cache: "no-store", signal });
  if (!res.ok) throw new AgentRefused(res.status, "What the assistant changed couldn't be loaded.");
  return (await res.json()) as Edited[];
}

/** "edited 2 h ago · 3 changes", the badge on an item's card (board 28, M281). */
export function editedLine(edited: Edited, now: number = Date.now()): string {
  return `edited ${ago(edited.last_at, now)} · ${edited.changes} ${edited.changes === 1 ? "change" : "changes"}`;
}

/** The map key of an item. */
export const itemKey = (kind: string, id: string) => `${kind}:${id}`;
