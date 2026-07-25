"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { WikiBook, WikiNode } from "../../lib/wiki";

function TreeItem({ node, book, activeSlug }: { node: WikiNode; book: string; activeSlug: string }) {
  const isActive = node.slug === activeSlug;
  const containsActive = isActive || nodeContains(node, activeSlug);
  const [open, setOpen] = useState(containsActive);
  const hasChildren = node.children.length > 0;

  // `open`'s initial value only reflects the *first* render — client-side
  // navigation to a chapter in a different branch reuses this same component
  // instance (no remount), so without this the previously-active branch
  // would stay expanded and the newly-active one would never open to reveal
  // it. One-directional on purpose: only ever force *open* when the active
  // chapter moves into this subtree, never force-closed, so a branch the
  // reader opened by hand stays open after they navigate away from it.
  useEffect(() => {
    if (containsActive) setOpen(true);
  }, [containsActive]);

  return (
    <div className="wiki-tree-node">
      <div className="wiki-tree-row">
        {hasChildren ? (
          <button
            type="button"
            className={`wiki-tree-toggle${open ? " open" : ""}`}
            aria-expanded={open}
            aria-label={open ? "Collapse" : "Expand"}
            onClick={() => setOpen((v) => !v)}
          >
            ▸
          </button>
        ) : (
          <span className="wiki-tree-toggle wiki-tree-toggle-spacer" aria-hidden="true" />
        )}
        <Link href={`/wiki/${book}/${node.slug}`} className={`wiki-tree-link${isActive ? " cur" : ""}`}>
          {node.title}
        </Link>
      </div>
      {hasChildren && (
        <div className={`wiki-tree-children-wrap${open ? " open" : ""}`}>
          <div className="wiki-tree-children">
            {node.children.map((child) => (
              <TreeItem key={child.slug} node={child} book={book} activeSlug={activeSlug} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function nodeContains(node: WikiNode, slug: string): boolean {
  return node.children.some((c) => c.slug === slug || nodeContains(c, slug));
}

/** Persistent tree sidebar for a wiki book — replaces the per-doc h2/h3 TOC
 *  when browsing a book, since chapters navigate to other documents rather
 *  than scrolling within one.
 *
 *  Wrapped in a native `<details>` so mobile — where `.toc-col` can't stay a
 *  persistent sticky sidebar and was previously just `display: none`, with no
 *  way to reach another chapter except the bottom prev/next links — gets a
 *  tap-to-expand chapter list for free, no extra JS state. Desktop hides the
 *  `<summary>` toggle via CSS and keeps `open` always true, so it renders
 *  exactly as before there.
 *
 *  The book title is a real link to the book's landing page (`/wiki/[book]`)
 *  — it used to be plain text, so there was no way back to the book index
 *  short of the browser's own back button. Kept outside `<summary>` (which is
 *  itself a click target that toggles the disclosure) rather than nested
 *  inside it — nesting an `<a>` in a `<summary>` is invalid HTML and makes the
 *  two click targets fight over the same click. */
export function WikiSidebar({ book, activeSlug }: { book: WikiBook; activeSlug: string }) {
  return (
    <details className="wiki-tree" open>
      <summary className="wiki-tree-toggle-summary">
        <span className="wiki-tree-toggle-hint">Chapters ▾</span>
      </summary>
      <Link href={`/wiki/${book.book}`} className="toc-head wiki-tree-book-link">
        {book.title}
      </Link>
      <nav className="wiki-tree-nav">
        {book.tree.map((node) => (
          <TreeItem key={node.slug} node={node} book={book.book} activeSlug={activeSlug} />
        ))}
      </nav>
    </details>
  );
}
