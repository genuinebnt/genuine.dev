"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { docWiki } from "../../../lib/metadata";
import type { SeriesRecord } from "../../../lib/series";
import {
  COLLECTIONS,
  COLLECTION_ORDER,
  inCollection,
  isStaleDraft,
  type Collection,
  type LibraryRow,
} from "../../../lib/library";

type Tag = { label: string; color: string } | null;

function kindSummary(rows: LibraryRow[]): string {
  const count = (kind: string) => rows.filter((r) => r.kind === kind).length;
  const parts = [
    [count("post"), "post"],
    [count("wiki"), "wiki page"],
    [count("page"), "page"],
  ] as const;
  const words = parts.filter(([n]) => n > 0).map(([n, word]) => `${n} ${word}${n === 1 ? "" : "s"}`);
  return words.length ? `${words.join(", ")}.` : "Nothing yet.";
}

/** The rail card's one-line reason and its coloured tag, from the collection's rows. */
function describe(
  collection: Collection,
  rows: LibraryRow[],
  series: SeriesRecord[],
  now: Date,
): { why: string; tag: Tag; kind: string } {
  const stale = rows.filter((r) => isStaleDraft(r, now)).length;
  const scheduled = rows.filter((r) => r.status === "scheduled").length;
  const drafts = rows.filter((r) => r.status === "draft").length;
  switch (collection) {
    case "everything":
      return {
        why: kindSummary(rows),
        tag: stale ? { label: `${stale} stale draft${stale === 1 ? "" : "s"}`, color: "var(--warn)" } : null,
        kind: "all kinds",
      };
    case "posts":
      return {
        why: COLLECTIONS.posts.why,
        tag: scheduled ? { label: `${scheduled} scheduled`, color: "var(--vio)" } : null,
        kind: "post",
      };
    case "series": {
      const open = series.filter((s) => s.status === "in_progress").length;
      return {
        why: COLLECTIONS.series.why,
        tag: open ? { label: `${open} in progress`, color: "var(--vio)" } : null,
        kind: "series",
      };
    }
    case "wiki": {
      const books = new Set(rows.map((r) => docWiki(r.metadata)?.book).filter(Boolean)).size;
      return {
        why: `${books} book${books === 1 ? "" : "s"}. ${COLLECTIONS.wiki.why}`,
        tag: drafts ? { label: `${drafts} draft${drafts === 1 ? "" : "s"}`, color: "var(--grn)" } : null,
        kind: "wiki",
      };
    }
    case "pages":
      return { why: rows.map((r) => r.slug).join(" · ") || "No pages yet.", tag: null, kind: "page" };
  }
}

/** The Collections rail: one card per collection, with its count and what needs doing. */
export default function LibraryRail({
  rows,
  series,
  collection,
  now,
}: {
  rows: LibraryRow[];
  series: SeriesRecord[];
  collection: Collection;
  now: Date;
}) {
  const router = useRouter();
  const total = Math.max(1, rows.length);
  // Jumps straight to a document's editor: the datalist offers titles, Enter opens the match.
  const openMatch = (query: string) => {
    const wanted = query.trim().toLowerCase();
    if (!wanted) return;
    const match =
      rows.find((r) => r.title.toLowerCase() === wanted || r.slug === wanted) ??
      rows.find((r) => r.title.toLowerCase().includes(wanted) || r.slug.includes(wanted));
    if (match) router.push(`/admin/edit/${match.slug}`);
  };
  return (
    <aside className="k-ly-lp k-rail" aria-label="Collections">
      <div className="k-rail-head">
        <div className="k-rail-h">Collections</div>
        <input
          className="k-rail-in"
          type="search"
          placeholder="Find a document…"
          aria-label="Find a document"
          list="lb-find"
          onKeyDown={(e) => {
            if (e.key === "Enter") openMatch(e.currentTarget.value);
          }}
        />
        <datalist id="lb-find">
          {rows.map((r) => (
            <option key={r.slug} value={r.title} />
          ))}
        </datalist>
      </div>
      <div className="k-rail-list">
        <div className="k-rail-gh">
          <span>Content</span>
          <span>{COLLECTION_ORDER.length}</span>
        </div>
        {COLLECTION_ORDER.map((id, i) => {
          const def = COLLECTIONS[id];
          const own = inCollection(rows, id);
          const { why, tag, kind } = describe(id, own, series, now);
          const live = own.filter((r) => r.status === "published").length;
          // Series counts series, not the posts in them; its bar is still the posts' share.
          const count = id === "series" ? series.length : own.length;
          return (
            <Link
              key={id}
              href={def.href}
              className={`k-rail-row${id === collection ? " on" : ""}`}
              aria-current={id === collection ? "page" : undefined}
              style={{ "--c": def.color, "--w": `${Math.round(((id === "everything" ? live : own.length) / total) * 100)}%`, "--i": i } as CSSProperties}
            >
              <span className="k-rail-top">
                <span className="k-rail-t">{def.label}</span>
                <span className="k-rail-m">{count}</span>
              </span>
              <span className="k-rail-bar">
                <u />
              </span>
              <span className="k-rail-why">{why}</span>
              <span className="k-rail-tags">
                {tag && (
                  <span className="k-rail-tp" style={{ "--c": tag.color } as CSSProperties}>
                    {tag.label}
                  </span>
                )}
                <span className="k-rail-k">{kind}</span>
              </span>
            </Link>
          );
        })}
      </div>
    </aside>
  );
}
