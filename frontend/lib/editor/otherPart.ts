import { authed } from "../admin/client";

/** What changing a wording in another part did. `journal` is what Undo is sent for. */
export type Reworded = { places: number; pending: boolean; journal: string | null };

/** A wording to change in another part of the series: which part, what it says and what it says instead. */
export type PartWording = { slug: string; part: number; find: string; with: string };

/** Says `replacement` wherever the post at `slug` says `find`; a live post gets it in its pending changes. */
export const rewordInPart = async (slug: string, find: string, replacement: string): Promise<Reworded> =>
  (await authed("/api/admin/agent/wording", { method: "POST", body: JSON.stringify({ slug, find, replacement }) })).json();
