"use client";

import { Select } from "@/components/ui/Select";
import type { CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { docWiki } from "../../../lib/metadata";
import type { SeriesRecord } from "../../../lib/series";
import type { Shelves } from "../../../hooks/useShelves";
import { formatBytes, totalBytes, type MediaAsset } from "../../../lib/admin/media";
import { trashInWords } from "../../../lib/admin/trash";
import { COLLECTIONS, COLLECTION_ORDER, IMAGES_HREF, inCollection, TRASH_HREF, type Collection, type LibraryRow } from "../../../lib/library";
import { plural } from "../../../lib/plural";
import { FestivalLayer } from "../../FestivalLayer";

function kindSummary(rows: LibraryRow[]): string {
  const count = (kind: string) => rows.filter((r) => r.kind === kind).length;
  const parts = [
    [count("post"), "post"],
    [count("wiki"), "wiki page"],
    [count("page"), "page"],
  ] as const;
  const words = parts.filter(([n]) => n > 0).map(([n, word]) => plural(n, word));
  return words.length ? `${words.join(", ")}.` : "Nothing yet.";
}

/** The rail card's one-line reason, from the collection's rows. */
function describe(collection: Collection, rows: LibraryRow[]): string {
  switch (collection) {
    case "everything":
      return kindSummary(rows);
    case "wiki": {
      const books = new Set(rows.map((r) => docWiki(r.metadata)?.book).filter(Boolean)).size;
      return `${plural(books, "book")}. ${COLLECTIONS.wiki.why}`;
    }
    case "pages":
      return rows.map((r) => r.slug).join(" · ") || "No pages yet.";
    case "posts":
    case "series":
    case "til":
      return COLLECTIONS[collection].why;
  }
}

/** "2.1 GB. 4 are not used anywhere." */
function imagesInWords(images: MediaAsset[]): string {
  if (images.length === 0) return "Pictures you upload show up here.";
  const unused = images.filter((image) => image.unused).length;
  const size = `${formatBytes(totalBytes(images))}.`;
  return unused === 0 ? size : `${size} ${plural(unused, "is", "are")} not used anywhere.`;
}

type Count = { count: number; word: string; color: string };

/** What the card's bar stood for (board 42, M446): how many documents are live, in draft and scheduled. A zero is not printed. */
function statusCounts(collection: Collection, rows: LibraryRow[], series: SeriesRecord[]): Count[] {
  if (collection === "series") {
    const open = series.filter((s) => s.status === "in_progress").length;
    return [
      { count: series.length - open, word: "complete", color: "var(--grn)" },
      { count: open, word: "in progress", color: "var(--vio)" },
    ];
  }
  const count = (status: LibraryRow["status"]) => rows.filter((r) => r.status === status).length;
  return [
    { count: count("published"), word: "live", color: "var(--grn)" },
    { count: count("draft"), word: "draft", color: "var(--warn)" },
    { count: count("scheduled"), word: "scheduled", color: "var(--vio)" },
  ];
}

/** The Collections rail: one card per collection, with its count and what needs doing, then Images and the Trash. */
export default function LibraryRail({
  rows,
  series,
  shelves,
  collection,
}: {
  /** `null` until they have been read: the rail then says where each row leads, and no count. */
  rows: LibraryRow[] | null;
  series: SeriesRecord[] | null;
  shelves: Shelves;
  collection: Collection | "trash";
}) {
  const router = useRouter();
  return (
    <aside className="ly-lp rail" data-panel="left" aria-label="Collections">
      <div className="rail-head">
        <div className="rail-h">Collections</div>
        <Select
          className="rail-in"
          searchable
          ariaLabel="Find a document"
          placeholder="Find a document…"
          value=""
          onChange={(slug) => router.push(`/admin/edit/${slug}`)}
          options={(rows ?? []).map((r) => ({ value: r.slug, label: r.title || r.slug, detail: r.kind }))}
        />
      </div>
      <div className="rail-list">
        <div className="rail-g">
        <div className="rail-gh">
          <span>Content</span>
          <span>{COLLECTION_ORDER.length}</span>
        </div>
        {COLLECTION_ORDER.map((id, i) => {
          const def = COLLECTIONS[id];
          const own = rows && inCollection(rows, id);
          const counts = own && series ? statusCounts(id, own, series).filter((c) => c.count > 0) : [];
          // Series counts series, not the posts in them.
          const count = id === "series" ? series?.length : own?.length;
          return (
            <Link
              key={id}
              href={def.href}
              className={`rail-row${id === collection ? " on" : ""}`}
              aria-current={id === collection ? "page" : undefined}
              style={{ "--c": def.color, "--i": i } as CSSProperties}
            >
              <span className="rail-top">
                <span className="rail-t">{def.label}</span>
                <span className="rail-m">{count ?? "–"}</span>
              </span>
              <span className="rail-why">{own ? describe(id, own) : def.why || "\u00a0"}</span>
              {counts.length > 0 && (
                <span className="rail-split">
                  {counts.map(({ count, word, color }) => (
                    <span key={word}>
                      <b style={{ "--c": color } as CSSProperties}>{count}</b> {word}
                    </span>
                  ))}
                </span>
              )}
            </Link>
          );
        })}
        {[
          { label: "Images", href: IMAGES_HREF, color: "var(--fnc)", count: shelves.images?.length, why: imagesInWords(shelves.images ?? []) },
          { label: "Trash", href: TRASH_HREF, color: "var(--bad)", count: shelves.trash?.length, why: trashInWords(shelves.trash ?? []) },
        ].map(({ label, href, color, count, why }, i) => {
          const on = collection === "trash" && href === TRASH_HREF;
          return (
            <Link key={href} href={href} className={`rail-row${on ? " on" : ""}`} aria-current={on ? "page" : undefined} style={{ "--c": color, "--i": COLLECTION_ORDER.length + i } as CSSProperties}>
              <span className="rail-top">
                <span className="rail-t">{label}</span>
                <span className="rail-m">{count ?? "–"}</span>
              </span>
              <span className="rail-why">{why}</span>
            </Link>
          );
        })}
        </div>
        <FestivalLayer />
      </div>
    </aside>
  );
}
