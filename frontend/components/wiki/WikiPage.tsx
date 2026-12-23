import Link from "next/link";
import type { CSSProperties } from "react";
import { FestivalLayer } from "../FestivalLayer";
import type { PostDetail, WikiBook, WikiHistoryEntry } from "../../lib/api";
import type { LinkedPage } from "../../lib/linkPreview";
import { plural } from "../../lib/plural";
import { WhereRead } from "../reader/WhereRead";
import { READING_TARGET_ID } from "../../lib/scrollProgress";
import { deriveTopic, topicColor } from "../../lib/topic";
import { shortDay, wikiPagePath } from "../../lib/wiki";
import { NoteStack } from "../post/NoteStack";
import { PostBody } from "../post/PostBody";
import { PostContents } from "../post/PostContents";
import { PhoneAsides } from "../reader/PhoneAsides";
import { ReadNext } from "../reader/ReadNext";
import { ReadingTools } from "../ReadingTools";
import { HeaderPlace } from "../header/HeaderPlace";
import WikiHistory from "./WikiHistory";
import WikiRail from "./WikiRail";
import TopicPill from "../ui/TopicPill";

type Step = { href: string; label: string; title: string };

/**
 * Where prev/next lead from page `index` of `book`: the neighbouring page, or past
 * either end of the book into the neighbouring book, so reading never dead-ends.
 */
function steps(books: WikiBook[], book: WikiBook, index: number): { prev: Step | null; next: Step | null } {
  const at = books.indexOf(book);
  const page = (i: number): Step => ({
    href: wikiPagePath(book.slug, book.pages[i].slug),
    label: i === 0 ? "Overview" : `Page ${i + 1}`,
    title: book.pages[i].title,
  });
  const otherBook = (other: WikiBook | undefined, label: string): Step | null =>
    other ? { href: wikiPagePath(other.slug, other.slug), label, title: other.title } : null;
  return {
    prev: index > 0 ? page(index - 1) : otherBook(books[at - 1], "Previous book"),
    next: index < book.pages.length - 1 ? page(index + 1) : otherBook(books[at + 1], "Next book"),
  };
}

/** A wiki page (board `Wiki`): the book rail, the page centred, and its contents, backlinks and history. */
export default function WikiPage({
  doc,
  books,
  book,
  index,
  history,
  linked,
}: {
  doc: PostDetail;
  books: WikiBook[];
  book: WikiBook;
  /** The page's place in the book's reading order. */
  index: number;
  history: WikiHistoryEntry[];
  /** The drawings of the posts it links to, by path. */
  linked: LinkedPage[];
}) {
  const topic = deriveTopic(doc.metadata);
  const { prev, next } = steps(books, book, index);
  // Seeded and imported pages have no saved versions; their history starts at publication.
  const shownHistory: WikiHistoryEntry[] = history.length > 0 ? history : [{ date: doc.date ?? doc.updated, change: "created" }];

  return (
    <div className="ly-page wiki-page" style={{ "--c": "var(--grn)" } as CSSProperties}>
      <HeaderPlace here={doc.title} trail={[{ label: book.title, href: wikiPagePath(book.slug, book.slug) }]} />
      <NoteStack>
      <div className="ly-lay rails-drawer">
        <WikiRail books={books} currentBook={book.slug} currentPage={doc.slug} reading={{ headings: doc.headings, minutes: doc.reading_min }} />

        <article id={READING_TARGET_ID} className="ly-cp wiki-article" data-panel-main>
          <div className="ly-crumb">
            <Link href={wikiPagePath(book.slug, book.slug)}>{book.title}</Link>
            <i>/</i>
            <span>
              Page {index + 1} of {book.pages.length}
            </span>
          </div>
          <h1 className="h-hero vt-headline">{doc.title}</h1>
          <div className="wiki-meta">
            {topic && (
              <TopicPill label={topic} color={topicColor(topic)} />
            )}
            <span>{doc.reading_min} min</span>
            <span>
              updated {shortDay(doc.updated)}
              {history.length > 0 && ` · ${plural(history.length, "edit")}`}
            </span>
          </div>
          <PostBody
            lede={doc.summary}
            html={doc.body_html}
            linked={linked}
            page={{ slug: doc.slug, title: doc.title, href: wikiPagePath(book.slug, doc.slug) }}
          />
          {(prev || next) && (
            <nav className="k-pnav" aria-label="Pages">
              {prev ? (
                <Link href={prev.href}>
                  <small>← {prev.label}</small>
                  <b>{prev.title}</b>
                </Link>
              ) : (
                <span />
              )}
              {next && (
                <Link href={next.href}>
                  <small>{next.label} →</small>
                  <b>{next.title}</b>
                </Link>
              )}
            </nav>
          )}
          {next && <ReadNext next={{ href: next.href, title: next.title, kicker: next.label === "Next book" ? next.label : "Next page", detail: book.title, color: "var(--grn)" }} />}
          <FestivalLayer />
        </article>

        <aside className="ly-rp" data-panel="right">
          {doc.headings.length > 0 && (
            <WhereRead on="larger">
              <section className="ly-pn">
                <h5 className="ly-pnh">
                  <span>On this page</span>
                </h5>
                <PostContents headings={doc.headings} readingMin={doc.reading_min} progress={false} />
              </section>
            </WhereRead>
          )}
          {doc.backlinks && doc.backlinks.length > 0 && (
            <section className="ly-pn">
              <h5 className="ly-pnh">
                <span>Linked from · {doc.backlinks.length}</span>
              </h5>
              <ul className="gr-nb">
                {doc.backlinks.map((link) => (
                  <li key={link.slug}>
                    <Link href={link.href}>
                      <i style={{ background: link.kind === "wiki" ? "var(--grn)" : "var(--acc)" }} />
                      <span>{link.title}</span>
                      <em>{link.kind}</em>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <WikiHistory entries={shownHistory} />
          <PhoneAsides slug={doc.slug} />
          <FestivalLayer />
        </aside>
        <ReadingTools slug={doc.slug} headings={doc.headings} title={doc.title} readingMin={doc.reading_min} />
      </div>
      </NoteStack>
    </div>
  );
}
