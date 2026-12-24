import { authed } from "../admin/client";

/** What changing a wording in another part did. `journal` is what Undo is sent for. */
export type Reworded = { places: number; pending: boolean; journal: string | null };

/** Says `replacement` wherever the post at `slug` says `find`; a live post gets it in its pending changes. */
export const rewordInPart = async (slug: string, find: string, replacement: string): Promise<Reworded> =>
  (await authed("/api/admin/agent/wording", { method: "POST", body: JSON.stringify({ slug, find, replacement }) })).json();
