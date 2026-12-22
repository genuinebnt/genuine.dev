import { showUndoToast } from "../toast";
import { authed } from "./client";
import { formatBytes } from "./media";

/** What the owner deleted and can still put back (Library → Trash). */
export type TrashedItem = {
  id: string;
  /** `post`, `wiki`, `page`, `til`, `comment` or `image`. */
  what: string;
  title: string;
  /** Where it was: a page's address, whose comment on which post, an image's address. */
  place: string;
  /** An image's size. */
  bytes: number | null;
  /** "14 versions, 3 comments"; empty when nothing comes back with it. */
  comes_back_with: string;
  deleted_at: string;
  days_left: number;
};

export type Trash = { items: TrashedItem[]; keep_days: number };

/** Where a restored document is now, and what could not be exactly as before. */
type Restored = { slug: string | null; note: string | null };

export const adminTrash = async (): Promise<Trash> => (await authed("/api/admin/trash")).json();

/** Puts a thing back. From the Trash a document comes back as a draft; an Undo puts it back exactly as it was. */
export const adminRestoreTrashed = async (id: string, asItWas = false): Promise<Restored> =>
  (
    await authed(`/api/admin/trash/${id}/restore`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ as_it_was: asItWas }),
    })
  ).json();

export const adminEraseTrashed = (id: string) => authed(`/api/admin/trash/${id}`, { method: "DELETE" });

export const adminEmptyTrash = () => authed("/api/admin/trash", { method: "DELETE" });

/** Says what moved to the Trash, with an Undo that puts it back exactly as it was. */
export function showTrashedToast(what: string, entries: (string | null)[], after: () => void) {
  showUndoToast(`Moved ${what} to the Trash`, async () => {
    for (const entry of entries) if (entry) await adminRestoreTrashed(entry, true);
    after();
  });
}

export type TrashFilter = "all" | "documents" | "comments" | "images";

export function filterOf(item: Pick<TrashedItem, "what">): Exclude<TrashFilter, "all"> {
  if (item.what === "comment") return "comments";
  return item.what === "image" ? "images" : "documents";
}

export function trashCounts(items: TrashedItem[]): Record<TrashFilter, number> {
  const counts = { all: items.length, documents: 0, comments: 0, images: 0 };
  for (const item of items) counts[filterOf(item)] += 1;
  return counts;
}

/** "2 documents, 1 comment, 2 images." for the rail card. */
export function trashInWords(items: TrashedItem[]): string {
  const { documents, comments, images } = trashCounts(items);
  const parts = ([[documents, "document"], [comments, "comment"], [images, "image"]] as const)
    .filter(([count]) => count > 0)
    .map(([count, one]) => `${count} ${one}${count === 1 ? "" : "s"}`);
  return parts.length ? `${parts.join(", ")}.` : "What you delete waits here for 30 days.";
}

/** The title as a reader would know it: a comment is quoted. */
export const trashTitle = (item: TrashedItem) => (item.what === "comment" ? `“${item.title}”` : item.title);

/** The line under the title: an image shows its size, everything else where it was. */
export const trashPlace = (item: TrashedItem) => (item.bytes === null ? item.place : formatBytes(item.bytes));

export function comesBackWith(item: TrashedItem): string {
  if (item.what === "image") return "Its smaller copies";
  return item.comes_back_with || "Nothing else";
}

/** Under a week left is worth a second look. */
export const isAlmostGone = (item: Pick<TrashedItem, "days_left">) => item.days_left < 7;

export const daysLeft = (days: number) => (days === 0 ? "erased today" : `${days} day${days === 1 ? "" : "s"} left`);

