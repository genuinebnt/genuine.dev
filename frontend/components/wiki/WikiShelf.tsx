"use client";

import { SmoothFill } from "../SmoothFill";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, type CSSProperties } from "react";
import type { WikiBook } from "../../lib/api";
import { useReadSlugs } from "../../lib/readHistory";
import { wikiSuggestions } from "../../lib/search/suggestSources";
import { Typeahead } from "../ui/Typeahead";
import { HeaderPlace } from "../header/HeaderPlace";
import { deriveTopic, topicColor, type Topic } from "../../lib/topic";
import {
  bestMatch,
  filterShelf,
  pagesByRecentChange,
  pagesByTitle,
  parseShelfView,
  readCount,
  shortDay,
  wikiPagePath,
  type ShelfView,
  type ShelvedPage,
} from "../../lib/wiki";
import { KeyHint } from "../KeyHint";
import SeenGlyph from "../ui/SeenGlyph";
import SearchPanel from "../ui/SearchPanel";
import { ShelfPages } from "./ShelfPages";
import { twoDigits } from "../../lib/dates";

/** The header tab each view is under; the tabs are how a reader changes view. */
const TABS: Record<ShelfView, string> = { books: "Books", "a-z": "Index A–Z", recent: "Recently changed" };

/** The wiki index (board `WikiIndex`): every book on the shelf, or every page by title or recency. */
export default function WikiShelf({ books, topics }: { books: WikiBook[]; topics: Topic[] }) {
  const read = useReadSlugs();
  const router = useRouter();
  const view = parseShelfView(useSearchParams().get("view"));
  const [query, setQuery] = useState("");

  const suggestions = useMemo(() => wikiSuggestions(books), [books]);
  const shown = filterShelf(books, query);
  const pageCount = books.reduce((sum, book) => sum + book.pages.length, 0);
  const readTotal = books.reduce((sum, book) => sum + readCount(book, read), 0);
  const colorOf = (book: WikiBook) => topicColor(deriveTopic(book.metadata));

  return (
    <>
      <ShelfPages books={books} topics={topics} />
      <div className="ly-page">
        <HeaderPlace tab={TABS[view]} />
        <div className="ly-head">
          <div className="ly-ttl">
            <div className="ly-crumb" style={{ "--c": "var(--grn)" } as CSSProperties}>
              <span>Wiki</span>
            </div>
            <h1 className="ly-h1">
              The <em className="rgb">shelf.</em>
            </h1>
          </div>
          <div className="ly-tiles">
            <div className="ly-tl">
              <em>Books</em>
              <strong>{books.length}</strong>
            </div>
            <div className="ly-tl">
              <em>Pages</em>
              <strong>{pageCount}</strong>
            </div>
            <div className="ly-tl">
              <em>You&apos;ve read</em>
              <strong>{readTotal}</strong>
            </div>
          </div>
        </div>

        <SearchPanel
          accent="var(--grn)"
          className="wiki-find"
          onSubmit={(event) => {
            event.preventDefault();
            const match = bestMatch(books, query);
            if (match) router.push(wikiPagePath(match.book.slug, match.page.slug));
          }}
        >
          <Typeahead
            value={query}
            onChange={setQuery}
            items={suggestions}
            recentScope="wiki"
            placeholder="Find a page in any book…"
            aria-label="Find a page in any book"
            data-page-filter
          />
          <KeyHint>/</KeyHint>
        </SearchPanel>

        {shown.length === 0 ? (
          <div className="wiki-none">
            <p>{books.length === 0 ? "No books on the shelf yet." : `Nothing matches “${query.trim()}”.`}</p>
            {books.length > 0 && (
              <button type="button" className="k-btn xs" onClick={() => setQuery("")}>
                Clear search
              </button>
            )}
          </div>
        ) : view === "books" ? (
          <div className="k-g3 k-stag">
            {shown.map((book, i) => (
              <BookCard key={book.slug} book={book} index={books.indexOf(book)} position={i} color={colorOf(book)} read={read} />
            ))}
          </div>
        ) : (
          <PageTable
            pages={view === "a-z" ? pagesByTitle(shown) : pagesByRecentChange(shown)}
            colorOf={colorOf}
            read={read}
          />
        )}
      </div>
    </>
  );
}

function BookCard({
  book,
  index,
  position,
  color,
  read,
}: {
  book: WikiBook;
  /** Its place on the whole shelf, so a filtered card keeps its number. */
  index: number;
  position: number;
  color: string;
  read: Set<string>;
}) {
  const total = book.pages.length;
  const done = readCount(book, read);
  const topic = deriveTopic(book.metadata);
  return (
    <div className="wiki-book k-lift" style={{ "--c": color, "--i": position } as CSSProperties}>
      <span className="ix" data-ix={twoDigits(index + 1)} aria-hidden="true" />
      <div>
        {topic && <div className="k-tp">{topic}</div>}
        <h3>
          <Link href={wikiPagePath(book.slug, book.slug)}>{book.title}</Link>
        </h3>
      </div>
      <ol>
        {book.pages.map((page) => (
          <li key={page.slug}>
            <Link className={read.has(page.slug) ? "read" : undefined} href={wikiPagePath(book.slug, page.slug)}>
              {page.slug === book.slug ? "Overview" : page.title}
            </Link>
          </li>
        ))}
      </ol>
      <div className="rdbar">
        <div className="t">
          <span>
            {done} of {total} read
          </span>
          <b>{done === total ? "complete" : book.updated ? `updated ${shortDay(book.updated)}` : ""}</b>
        </div>
        <i>
          <SmoothFill percent={total ? Math.round((done / total) * 100) : 0} />
        </i>
      </div>
    </div>
  );
}

/** The A–Z and recently-changed views: one row per page, laid out like the Writing board's table. */
function PageTable({
  pages,
  colorOf,
  read,
}: {
  pages: ShelvedPage[];
  colorOf: (book: WikiBook) => string;
  read: Set<string>;
}) {
  return (
    <div className="k-tbl k-stag wiki-table">
      <div className="k-tr th">
        <span />
        <span>Page</span>
        <span className="book">Book</span>
        <span style={{ textAlign: "right" }}>Updated</span>
      </div>
      {pages.map(({ page, book }, i) => (
        <Link
          key={page.slug}
          className="k-tr"
          href={wikiPagePath(book.slug, page.slug)}
          style={{ "--i": Math.min(i, 12) } as CSSProperties}
        >
          <SeenGlyph state={read.has(page.slug) ? "read" : "none"} />
          <span className="k-pt">
            {page.title}
            {page.summary && <small>{page.summary}</small>}
          </span>
          <span className="k-tp book" style={{ "--c": colorOf(book) } as CSSProperties}>
            {book.title}
          </span>
          <span className="k-best">{shortDay(page.updated)}</span>
        </Link>
      ))}
    </div>
  );
}
