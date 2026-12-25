"use client";

import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";
import type { Heading, WikiBook } from "../../lib/api";
import { plural } from "../../lib/plural";
import type { PipState } from "../../lib/readPips";
import { useReadSlugs } from "../../lib/readHistory";
import { wikiSuggestions } from "../../lib/search/suggestSources";
import { PostContents } from "../post/PostContents";
import { WhereRead } from "../reader/WhereRead";
import ReadPips from "../ui/ReadPips";
import { Typeahead } from "../ui/Typeahead";
import { deriveTopic, topicColor } from "../../lib/topic";
import { filterShelf, wikiPagePath } from "../../lib/wiki";
import { FestivalLayer } from "../FestivalLayer";
import LineIcon from "../ui/LineIcon";

/** The Wiki board's left rail: every book, the open one showing its pages in reading order. */
export default function WikiRail({
  books,
  currentBook,
  currentPage,
  reading,
}: {
  books: WikiBook[];
  currentBook: string;
  currentPage: string;
  /** The page being read, whose contents stand above the books on a phone. */
  reading: { headings: Heading[]; minutes: number };
}) {
  const read = useReadSlugs();
  const [query, setQuery] = useState("");
  const [openBook, setOpenBook] = useState(currentBook);
  const suggestions = useMemo(() => wikiSuggestions(books), [books]);
  const shown = filterShelf(books, query);
  // Numbered by place in the whole book, so a filtered list keeps each page's number.
  const pageNumber = new Map(books.flatMap((book) => book.pages.map((page, i) => [page.slug, i + 1] as const)));

  return (
    <aside className="ly-lp rail" data-panel="left" aria-label="Books">
      <WhereRead on="phone">
        <PostContents headings={reading.headings} readingMin={reading.minutes} />
      </WhereRead>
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
            const style = { "--c": topicColor(deriveTopic(book.metadata)) } as CSSProperties;
            const states = book.pages.map((page): PipState => (read.has(page.slug) ? "read" : "new"));
            const head = (
              <span className="rail-top">
                <span className="rail-t">{book.title}</span>
                <span className="rail-m">
                  {plural(total, "page")}
                </span>
              </span>
            );

            // A filter keeps whichever book is open expanded, so a match inside it is visible.
            if (book.slug === openBook || query.trim()) {
              return (
                <div key={book.slug} className={book.slug === openBook ? "rail-row on" : "rail-row"} style={style}>
                  {head}
                  <ReadPips states={states} />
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
                            {read.has(page.slug) && !current && <em><LineIcon name="check" size={12} /></em>}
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
                {book.summary && <span className="rail-why">{book.summary}</span>}
                <ReadPips states={states} />
              </button>
            );
          })}
        </div>
        <FestivalLayer />
      </div>
    </aside>
  );
}
