"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, type CSSProperties } from "react";
import type { WikiBook } from "../../lib/api";
import { PUBLIC_AREAS } from "../../lib/navigation";
import { useReadSlugs } from "../../lib/readHistory";
import { wikiSuggestions } from "../../lib/search/suggestSources";
import { deriveTopic, topicColor, type Topic } from "../../lib/topic";
import { bestMatch, filterShelf, pagesByDay, pagesByLetter, parseShelfView, readCount, shelfViewHref, shortDay, wikiPagePath, type ShelfView, type ShelvedPage } from "../../lib/wiki";
import { FindField } from "../phone/FindField";
import { PageHead } from "../phone/PageHead";
import { PhonePages } from "../phone/PhonePages";
import EmptyState from "../ui/EmptyState";
import { twoDigits } from "../../lib/dates";
import FillBar from "../ui/FillBar";

const VIEWS: ShelfView[] = ["books", "recent", "a-z"];
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The wiki on a phone (Refresh board 55): the books, every page by the day it changed, and every page by its first letter. */
export function ShelfPages({ books, topics }: { books: WikiBook[]; topics: Topic[] }) {
  const view = parseShelfView(useSearchParams().get("view"));
  return (
    <PhonePages color={PUBLIC_AREAS.wiki.color}
      at={VIEWS.indexOf(view)}
      pages={[
        { label: "Books", title: "Wiki", href: shelfViewHref("books"), count: books.length, body: <Books books={books} topics={topics} /> },
        { label: "Recently changed", href: shelfViewHref("recent"), body: <RecentlyChanged books={books} /> },
        { label: "Index A–Z", href: shelfViewHref("a-z"), body: <Index books={books} /> },
      ]}
    />
  );
}

function Books({ books, topics }: { books: WikiBook[]; topics: Topic[] }) {
  const router = useRouter();
  const read = useReadSlugs();
  const [query, setQuery] = useState("");
  const suggestions = useMemo(() => wikiSuggestions(books), [books]);
  const shown = filterShelf(books, query);
  const pages = books.reduce((sum, book) => sum + book.pages.length, 0);
  const done = books.reduce((sum, book) => sum + readCount(book, read), 0);
  const open = (text: string) => {
    const match = bestMatch(books, text);
    if (match) router.push(wikiPagePath(match.book.slug, match.page.slug));
  };
  return (
    <>
      <PageHead
        note={
          <p className="pa-mono">
            {count(books.length, "book")}, {count(pages, "page")}, {done} read
          </p>
        }
      >
        The <em className="rgb">shelf.</em>
      </PageHead>
      {books.length === 0 && <EmptyState title="No books on the shelf yet" text="Reference notes show up here once the first book is out." />}
      {books.length > 0 && <FindField value={query} onChange={setQuery} onSubmit={open} items={suggestions} recentScope="wiki" listsMatches placeholder="Find a page in any book" aria-label="Find a page in any book" />}
      {books.length > 0 && shown.length === 0 && <EmptyState title="No page with that name" text="Try another word." />}
      {shown.map((book) => (
        <Book key={book.slug} book={book} whole={books.find(({ slug }) => slug === book.slug) ?? book} place={books.findIndex(({ slug }) => slug === book.slug) + 1} topics={topics} read={read} />
      ))}
    </>
  );
}

/** A book with the pages that match; its number, its count and each page's number are those of the whole book. */
function Book({ book, whole, place, topics, read }: { book: WikiBook; whole: WikiBook; place: number; topics: Topic[]; read: Set<string> }) {
  const topic = deriveTopic(book.metadata);
  const done = readCount(whole, read);
  return (
    <section className="wk-book" style={{ "--c": topicColor(topic) } as CSSProperties}>
      <span className="wk-place" aria-hidden="true">
        {twoDigits(place)}
      </span>
      {topic && <span className="pa-kind">{topics.find(({ key }) => key === topic)?.label ?? topic}</span>}
      <h2>{book.title}</h2>
      <ol>
        {book.pages.map((page) => (
          <li key={page.slug}>
            <Link className="wk-page" href={wikiPagePath(book.slug, page.slug)} data-read={read.has(page.slug) || undefined}>
              <span>{whole.pages.findIndex(({ slug }) => slug === page.slug) + 1}</span>
              <b data-vt-title>{page.slug === book.slug ? "Overview" : page.title}</b>
              {read.has(page.slug) && (
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Read">
                  <path d="m3.5 8.500 3 3 6-7" />
                </svg>
              )}
            </Link>
          </li>
        ))}
      </ol>
      <p>
        <span>
          {done} of {whole.pages.length} read
        </span>
        {book.updated && <span>updated {shortDay(book.updated)}</span>}
      </p>
      <FillBar fraction={done / Math.max(1, whole.pages.length)} />
    </section>
  );
}

function RecentlyChanged({ books }: { books: WikiBook[] }) {
  return (
    <>
      <PageHead>
        Recently <em className="rgb">changed.</em>
      </PageHead>
      {pagesByDay(books).map(({ day, pages }) => (
        <section key={day}>
          <div className="pa-month">
            <h2>{shortDay(day)}</h2>
            <span>{count(pages.length, "page")}</span>
          </div>
          {pages.map((entry) => (
            <PageLine key={entry.page.slug} {...entry} note={`${entry.page.reading_min} min`} />
          ))}
        </section>
      ))}
    </>
  );
}

function Index({ books }: { books: WikiBook[] }) {
  return (
    <>
      <PageHead>
        Index <em className="rgb">A to Z.</em>
      </PageHead>
      {pagesByLetter(books).map(({ letter, pages }) => (
        <section key={letter}>
          <h2 className="wk-letter">{letter}</h2>
          {pages.map((entry) => (
            <PageLine key={entry.page.slug} {...entry} note={entry.page.slug === entry.book.slug ? "Book" : `${entry.page.reading_min} min`} />
          ))}
        </section>
      ))}
    </>
  );
}

/** One page away from its book: its name, the book it is in, and a word more. */
function PageLine({ page, book, note }: ShelvedPage & { note: string }) {
  const read = useReadSlugs().has(page.slug);
  return (
    <Link className="wk-line" href={wikiPagePath(book.slug, page.slug)} data-read={read || undefined} style={{ "--c": topicColor(deriveTopic(book.metadata)) } as CSSProperties}>
      <span>
        <b data-vt-title>{page.title}</b>
        {page.slug !== book.slug && <small>{book.title}</small>}
      </span>
      <small>{read ? "Read" : note}</small>
    </Link>
  );
}
