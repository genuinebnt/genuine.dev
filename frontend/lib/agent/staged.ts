import { authed } from "../admin/client";

/** An edit the assistant staged for a live post: it waits for the editor to show it as a card (docs/AGENT-PLAN.md §21, board "Inbox"). */
export type StagedEdit = { id: string; quote: string; replacement: string; staged_at: string };

export async function listStaged(slug: string): Promise<StagedEdit[]> {
  const res = await authed(`/api/admin/docs/${encodeURIComponent(slug)}/staged`);
  return (await res.json()) as StagedEdit[];
}

/** Stages an edit again: the owner undid the rejection that dropped it. */
export async function stageEdit(slug: string, quote: string, replacement: string): Promise<StagedEdit> {
  const res = await authed(`/api/admin/docs/${encodeURIComponent(slug)}/staged`, { method: "POST", body: JSON.stringify({ quote, replacement }) });
  return (await res.json()) as StagedEdit;
}

/** Drops a staged edit once its card was applied or dismissed. A edit already gone is not an error. */
export async function dropStaged(slug: string, id: string): Promise<void> {
  await authed(`/api/admin/docs/${encodeURIComponent(slug)}/staged/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => undefined);
}
