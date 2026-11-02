"use client";

import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";
import type { WikiBook } from "../../lib/api";
import { useReadSlugs } from "../../lib/readHistory";
import { wikiSuggestions } from "../../lib/search/suggestSources";
import { Typeahead } from "../ui/Typeahead";
import { deriveTopic, topicColor } from "../../lib/topic";
import { filterShelf, readCount, wikiPagePath } from "../../lib/wiki";

/** The Wiki board's left rail: every book, the open one showing its pages in reading order. */
export default function WikiRail({
  books,
  currentBook,
  currentPage,
}: {
  books: WikiBook[];
  currentBook: string;
  currentPage: string;
}) {
  const read = useReadSlugs();
  const [query, setQuery] = useState("");
  const [openBook, setOpenBook] = useState(currentBook);
  const suggestions = useMemo(() => wikiSuggestions(books), [books]);
  const shown = filterShelf(books, query);
  // Numbered by place in the whole book, so a filtered list keeps each page's number.
  const pageNumber = new Map(books.flatMap((book) => book.pages.map((page, i) => [page.slug, i + 1] as const)));

  return (
    <aside className="ly-lp rail" aria-label="Books">
      <div className="rail-head">
        <div className="rail-h">Wiki</div>
        <Typeahead
          className="rail-in"
          value={query}
          onChange={setQuery}
          items={suggestions}
          recentScope="wiki"
          placeholder="Filter books and pages…"
          aria-label="Filter books and pages"
        />
      </div>
      <div className="rail-list">
        <div className="rail-g">
          <div className="rail-gh">
            <span>Books</span>
            <span>{shown.length}</span>
          </div>
          {shown.map((book) => {
            const total = book.pages.length;
            const done = readCount(book, read);
            const style = {
              "--c": topicColor(deriveTopic(book.metadata)),
              "--w": `${total ? Math.round((done / total) * 100) : 0}%`,
            } as CSSProperties;
            const topic = deriveTopic(book.metadata);
            const progress = done === 0 ? "book" : done === total ? "book · read" : `book · ${done} of ${total} read`;
            const head = (
              <span className="rail-top">
                <span className="rail-t">{book.title}</span>
                <span className="rail-m">
                  {total} {total === 1 ? "page" : "pages"}
                </span>
              </span>
            );
            const tags = (marginTop?: number) => (
              <span className="rail-tags" style={marginTop === undefined ? undefined : { marginTop }}>
                {topic && <span className="rail-tp">{topic}</span>}
                <span className="rail-k">{progress}</span>
              </span>
            );

            // A filter keeps whichever book is open expanded, so a match inside it is visible.
            if (book.slug === openBook || query.trim()) {
              return (
                <div key={book.slug} className={book.slug === openBook ? "rail-row on" : "rail-row"} style={style}>
                  {head}
                  <span className="rail-bar">
                    <u />
                  </span>
                  {tags(0)}
                  <ol className="rail-ch">
                    {book.pages.map((page) => {
                      const current = page.slug === currentPage;
                      return (
                        <li key={page.slug}>
                          <Link
                            href={wikiPagePath(book.slug, page.slug)}
                            className={current ? "on" : undefined}
                            aria-current={current ? "page" : undefined}
                          >
                            <span>{pageNumber.get(page.slug)}</span>
                            {page.title}
                            {read.has(page.slug) && !current && <em>✓</em>}
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              );
            }
            return (
              <button key={book.slug} type="button" className="rail-row" style={style} onClick={() => setOpenBook(book.slug)}>
                {head}
                <span className="rail-bar">
                  <u />
                </span>
                {book.summary && <span className="rail-why">{book.summary}</span>}
                {tags()}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
