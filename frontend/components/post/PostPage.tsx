import Link from "next/link";
import { PersonalReadingTime } from "./PersonalReadingTime";
import { displayTitle } from "../../lib/displayTitle";
import type { Backlink, PostDetail, PostItem } from "../../lib/api";
import { postPath } from "../../lib/cmsPages";
import { postCtf, postTags } from "../../lib/metadata";
import { postReferences } from "../../lib/references";
import { SITE_URL } from "../../lib/site";
import { DEFAULT_BRAND } from "../../lib/pageTitle";
import { citationsOf } from "../../lib/citationDom";
import type { SeriesRecord } from "../../lib/series";
import { deriveTopic, topicColor } from "../../lib/topic";
import { CtfBanner } from "../CtfBanner";
import { PostTopicAccent } from "../PostTopicAccent";
import TopicPill from "../ui/TopicPill";
import { HeaderPlace } from "../header/HeaderPlace";
import { Comments, PostCommentsProvider } from "../PostComments";
import { ReadingTools } from "../ReadingTools";
import AskPostCard from "../companion/AskPostCard";
import { LikeCount, LikeProvider } from "./Like";
import { AmbientReading } from "./AmbientReading";
import { FindInPost } from "./FindInPost";
import { PostBody } from "./PostBody";
import { PostContents } from "./PostContents";
import { postLevel } from "../../lib/metadata";
import { postMaturity } from "../../lib/maturity";
import { ReadFirst } from "./ReadFirst";
import { FinishMoment } from "./FinishMoment";
import { PostEndbar } from "./PostEndbar";
import { PostReferences } from "./PostReferences";
import { PostSubscribe } from "./PostSubscribe";
import { PostFrame } from "./PostFrame";
import { NoteStack } from "./NoteStack";
import { PartStepper } from "../series/PartStepper";
import { ReadAhead } from "./ReadAhead";
import { HeadingScrubber } from "./HeadingScrubber";
import { TabRing } from "./TabRing";
import { SeriesPanel } from "./SeriesPanel";
import { changeDay } from "../../lib/changes";
import { GithubLinks } from "./GithubLinks";
import { ChangesList } from "./ChangeNotes";
import { UpdatedSinceRead } from "./WhatChanged";
import { formatDay } from "../../lib/dates";

const NATIVE_COMMENTS_ON = false;

function formatDate(iso: string | null): string | null {
  return iso ? formatDay(iso, { year: "always" }) : null;
}

const KIND_COLORS: Record<string, string> = { wiki: "var(--grn)", post: "var(--acc)" };

function MetaRail({ doc, topic, topicClr, tags }: { doc: PostDetail; topic: string; topicClr: string; tags: string[] }) {
  const published = formatDate(doc.date);
  return (
    <>
      <PostContents headings={doc.headings} readingMin={doc.reading_min} />
      <div className="post-rule" />
      <div className="ly-kv" style={{ fontSize: "12.5px" }}>
        {published && (
          <div>
            <span>Published</span>
            <b>{published}</b>
          </div>
        )}
        {doc.changes.length > 0 && (
          <div>
            <span>Updated</span>
            <b>
              {changeDay(doc.changes[0].date)} · <a href="#changes">diff</a>
            </b>
          </div>
        )}
        <div>
          <span>Read</span>
          <b>
            {doc.reading_min} min · {doc.word_count.toLocaleString("en-US")} words
          </b>
        </div>
        {topic && (
          <div>
            <span>Topic</span>
            <b style={{ color: topicClr }}>{topic}</b>
          </div>
        )}
      </div>
      {tags.length > 0 && (
        <div className="k-chips" style={{ gap: "6px" }}>
          {tags.map((tag) => (
            <Link key={tag} className="k-chip sm" href={`/topics/${topic}?tag=${encodeURIComponent(tag)}`}>
              #{tag}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

function LinkedHere({ backlinks }: { backlinks: Backlink[] }) {
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Linked here · {backlinks.length}</span>
      </h5>
      <ul className="gr-nb">
        {backlinks.map((b) => (
          <li key={b.href}>
            <Link href={b.href}>
              <i style={{ background: KIND_COLORS[b.kind] ?? "var(--dim)" }} />
              <span>{displayTitle(b.title)}</span>
              <em>{b.kind}</em>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Related({ slug, related }: { slug: string; related: RelatedPost[] }) {
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Related</span>
        <Link href={`/discover?from=${slug}`}>More like this</Link>
      </h5>
      <div className="ly-cards">
        {related.map(({ post, reason }) => {
          const color = topicColor(deriveTopic(post.metadata));
          return (
            <Link key={post.slug} className="ly-it" href={postPath(post.slug)} style={{ "--c": color } as React.CSSProperties}>
              <div className="ly-itt">
                <h5>{displayTitle(post.title)}</h5>
                <span>{post.reading_min}m</span>
              </div>
              <div className="ly-itm">
                <span className="ly-reason">{reason}</span>
                {postTags(post.metadata).slice(0, 2).map((tag) => (
                  <span key={tag} className="ly-pat" style={{ "--c": color } as React.CSSProperties}>
                    #{tag}
                  </span>
                ))}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/** A related post's card details, with why it is suggested. */
export type RelatedPost = { post: PostItem; reason: string };

/** Where to go after the last line: the series overview and the next part, or the neighbouring posts. */
function NextUp({ doc, series }: { doc: PostDetail; series: SeriesRecord | null }) {
  if (series) {
    const position = series.parts.findIndex((p) => p.slug === doc.slug) + 1;
    const next = series.parts[position] ?? null;
    return (
      <nav id="up-next" className="k-pnav upn post-pnav" aria-label="Series">
        <Link href={`/series/${series.slug}`}>
          <small>↑ Series overview</small>
          <b>{series.name}</b>
        </Link>
        {next && (
          <Link href={postPath(next.slug)}>
            <small>
              Up next · Part {next.part} of {series.parts.length} · {next.reading_min} min →
            </small>
            <b>{displayTitle(next.title)}</b>
          </Link>
        )}
      </nav>
    );
  }
  if (!doc.prev && !doc.next) return null;
  return (
    <nav className="k-pnav post-pnav" aria-label="More posts">
      {doc.prev ? (
        <Link href={postPath(doc.prev.slug)}>
          <small>← Previous</small>
          <b data-vt-title>{displayTitle(doc.prev.title)}</b>
        </Link>
      ) : (
        <span />
      )}
      {doc.next && (
        <Link href={postPath(doc.next.slug)}>
          <small>Next →</small>
          <b data-vt-title>{displayTitle(doc.next.title)}</b>
        </Link>
      )}
    </nav>
  );
}

/** A post, as the Post board draws it: contents rail, the article, the series and related rail. */
export function PostPage({
  doc,
  posts,
  series,
  seriesList,
  commentsEnabled,
  brand = DEFAULT_BRAND,
  preview = false,
}: {
  doc: PostDetail;
  /** Every published post, for the related cards' details. */
  posts: PostItem[];
  /** The series this post is a part of, published parts only. */
  series: SeriesRecord | null;
  /** Every series, for what to read after finishing this one. */
  seriesList: SeriesRecord[];
  commentsEnabled: boolean;
  /** The site's name; the citations name it as the author. */
  brand?: string;
  /**
   * The editor's preview of a draft: nothing is on GitHub yet, and `GithubLinks` fetches on the
   * server, which a page rendered in the browser cannot do.
   */
  preview?: boolean;
}) {
  const topic = deriveTopic(doc.metadata);
  const topicClr = topicColor(topic);
  const tags = postTags(doc.metadata);
  const ctf = postCtf(doc.metadata);
  const references = postReferences(doc.metadata);
  const position = series ? series.parts.findIndex((p) => p.slug === doc.slug) + 1 : 0;
  const bySlug = new Map(posts.map((p) => [p.slug, p]));
  const related: RelatedPost[] = (doc.related ?? []).flatMap((r) => {
    const post = bySlug.get(r.slug);
    return post ? [{ post, reason: r.reason }] : [];
  });
  const backlinks = doc.backlinks ?? [];
  const published = formatDate(doc.date);

  const rightRail = (
    <>
      {series && <SeriesPanel series={series} currentSlug={doc.slug} />}
      {backlinks.length > 0 && <LinkedHere backlinks={backlinks} />}
      {related.length > 0 && <Related slug={doc.slug} related={related} />}
      {!preview && <GithubLinks slug={doc.slug} />}
    </>
  );

  return (
    <LikeProvider slug={doc.slug}>
      <HeaderPlace
        here={doc.title}
        minutes={doc.reading_min}
        headings={doc.headings}
        trail={[
          { label: topic, href: `/topics/${encodeURIComponent(topic)}` },
          ...(series ? [{ label: series.name, href: `/series/${series.slug}` }] : []),
        ]}
      />
      <PostTopicAccent topic={topic} />
      <AmbientReading />
      <NoteStack>
      <PostFrame left={<MetaRail doc={doc} topic={topic} topicClr={topicClr} tags={tags} />} right={rightRail}>
        <article id="reading-target" className="post-main">
          {series && (
            <div className="ly-crumb" style={{ "--c": "var(--vio)" } as React.CSSProperties}>
              <Link href={`/series/${series.slug}`}>{series.name}</Link>
              <i>/</i>
              <span>
                Part {position} of {series.parts.length}
              </span>
            </div>
          )}
          <FindInPost />
          <h1 className="h-hero vt-headline">{displayTitle(doc.title)}</h1>
          <div className="post-meta lt-meta">
            {topic && (
              <TopicPill label={topic} color={topicClr} />
            )}
            {published && <span>{published}</span>}
            <span>{doc.reading_min} min read</span>
            <PersonalReadingTime readingMin={doc.reading_min} />
            <LikeCount />
          </div>

          <ReadFirst readFirst={doc.read_first ?? []} level={postLevel(doc.metadata)} maturity={postMaturity(doc.metadata)} />

          {doc.cover_image && (
            <figure className="post-cover">
              {/* Uploads are arbitrary files with unknown dimensions, not build-time assets. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={doc.cover_image} alt={(doc.metadata?.coverAlt as string) || doc.title} />
            </figure>
          )}
          {ctf && <CtfBanner ctf={ctf} />}
          <UpdatedSinceRead slug={doc.slug} changes={doc.changes} />

          <div style={{ marginTop: "26px" }}>
            <PostBody
              lede={doc.summary}
              html={doc.body_html}
              citations={citationsOf(references)}
              page={{ slug: doc.slug, title: doc.title, href: `/writing/${doc.slug}` }}
              earlier={series ? series.parts.slice(0, Math.max(0, position - 1)).map((p) => ({ slug: p.slug, title: p.title, part: p.part })) : []}
            />
          </div>

          <PostReferences references={references} />
          {doc.changes.length > 0 && <ChangesList slug={doc.slug} changes={doc.changes} published={doc.date} />}
          <TabRing />
          <HeadingScrubber headings={doc.headings} />
          <ReadAhead
            hrefs={[doc.series_next ? postPath(doc.series_next.slug) : null, related[0] ? postPath(related[0].post.slug) : null].filter(
              (href): href is string => href !== null,
            )}
          />
          <div className="post-end">
            {!preview && <FinishMoment slug={doc.slug} title={doc.title} minutes={doc.reading_min} series={series} seriesList={seriesList} />}
            <PostEndbar title={doc.title} slug={doc.slug} citation={{ title: doc.title, url: `${SITE_URL}${postPath(doc.slug)}`, published: doc.date, site: brand }} related={related} />
            <AskPostCard slug={doc.slug} headings={doc.headings} />
            <PostSubscribe slug={doc.slug} nextPart={doc.series_next} />
            <NextUp doc={doc} series={series} />
          </div>
          {/* Native comments are off until GitHub Discussions replace them (owner, 2026-11-02): drop NATIVE_COMMENTS_ON to bring them back. */}
          {NATIVE_COMMENTS_ON && commentsEnabled && (
            <PostCommentsProvider slug={doc.slug}>
              <Comments />
            </PostCommentsProvider>
          )}
        </article>
        {series && <PartStepper previous={series.parts[position - 2] ?? null} next={series.parts[position] ?? null} position={position} total={series.parts.length} />}
        <ReadingTools slug={doc.slug} headings={doc.headings} title={doc.title} readingMin={doc.reading_min} seriesNext={doc.series_next} series={series ? { name: series.name, href: `/series/${series.slug}`, position, total: series.parts.length } : null} />
      </PostFrame>
      </NoteStack>
    </LikeProvider>
  );
}
