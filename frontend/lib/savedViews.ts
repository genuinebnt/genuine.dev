import type { SortKey, StatusFilter } from "./library";

/** A named Library filter: what the search box, status chips and sort were set to. */
export type SavedView = { name: string; status: StatusFilter; query: string; sort: SortKey };

export const SAVED_VIEWS_KEY = "library-saved-views";
export const SAVED_VIEWS_LIMIT = 8;

const STATUSES: StatusFilter[] = ["all", "draft", "scheduled", "published"];
const SORTS: SortKey[] = ["updated", "published", "views", "title"];

/** Reads stored views, dropping anything malformed so one bad entry never hides the rest. */
export function parseSavedViews(raw: string | null): SavedView[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  return validSavedViews(data);
}

/** Keeps the well-formed entries of a list that came from storage or the server. */
export function validSavedViews(data: unknown): SavedView[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((entry): SavedView[] => {
    const { name, status, query, sort } = (entry ?? {}) as Partial<SavedView>;
    const valid =
      typeof name === "string" && name.trim() !== "" && typeof query === "string" &&
      STATUSES.includes(status as StatusFilter) && SORTS.includes(sort as SortKey);
    return valid ? [{ name: name.trim(), status: status as StatusFilter, query, sort: sort as SortKey }] : [];
  });
}

/** Adds a view, replacing one with the same name (case-insensitive) and keeping the newest few. */
export function withSavedView(views: SavedView[], view: SavedView): SavedView[] {
  const others = views.filter((v) => v.name.toLowerCase() !== view.name.toLowerCase());
  return [...others, view].slice(-SAVED_VIEWS_LIMIT);
}

/**
 * Moves views kept in this browser (before they lived on the server) to the server, oldest first so
 * their order survives. Resolves true once nothing is left to move, so the caller can clear the local copy.
 */
export async function importLocalSavedViews(raw: string | null, save: (view: SavedView) => Promise<unknown>): Promise<boolean> {
  try {
    for (const view of parseSavedViews(raw)) await save(view);
    return true;
  } catch {
    return false;
  }
}
