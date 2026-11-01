import type { Heading, PostDetail } from "../lib/api";
import { DocInteractive } from "./DocInteractive";
import { Comments, CommentMeta, PostCommentsProvider } from "./PostComments";
import { SeriesBanner } from "./SeriesBanner";
import { ReadingTools } from "./ReadingTools";
import { PostTopicAccent } from "./PostTopicAccent";
import Link from "next/link";
import { deriveTopic, topicColor } from "../lib/topic";
import { postCtf, postSeries, postTags } from "../lib/metadata";
import { CtfBanner } from "./CtfBanner";
import { postPath } from "../lib/cmsPages";

type TocLeaf = { id: string; text: string };
type TocNode = TocLeaf & { children: TocLeaf[] };

/** Nest h3s under their preceding h2 so the rail reads as a hierarchy, not a flat list. */
function nestTOC(flat: Heading[]): TocNode[] {
  const groups: TocNode[] = [];
  for (const item of flat) {
    if (item.level === 2 || groups.length === 0) {
      groups.push({ id: item.id, text: item.text, children: [] });
    } else {
      groups[groups.length - 1].children.push({ id: item.id, text: item.text });
    }
  }
  return groups;
}

export default function DocArticle({
  doc,
  meta = true,
  topicColors,
  commentsEnabled = true,
}: {
  doc: PostDetail;
  meta?: boolean;
  /** Owner topic-color overrides. Pass explicitly from a server component (no `window`
   *  during SSR); omit from a client component and this reads `window.__topicColors`. */
  topicColors?: Record<string, string>;
  /** Site settings → comments toggle. Pass explicitly from a server component. */
  commentsEnabled?: boolean;
}) {
  const toc = doc.headings;
  const hasToc = meta && toc.length > 0;

  const topic = deriveTopic(doc.metadata);
  const topicClr = topicColor(topic, topicColors);
  const tags = postTags(doc.metadata);
  const series = postSeries(doc.metadata);
  const ctf = postCtf(doc.metadata);
  const eyebrow = [topic, ...tags.filter((t) => t !== topic)].filter(Boolean).join(" · ");

  // Prev/next and the "back" link route within the doc's own section.
  const isProject = doc.kind === "project";
  const listBase = isProject ? "/projects" : "/writing";
  const pnIndexLabel = isProject ? "Back to projects" : "Back to articles";
  const pnPrev = doc.prev;
  const pnNext = doc.next;
  const pnHref = (slug: string) => `${listBase}/${slug}`;
  const pnIndexHref = listBase;

  if (!meta) {
    // A `:::hero` block carries its own title and wants the wide portfolio shell, so a
    // converted case study renders exactly like the hand-built page it replaced.
    const isPortfolio = doc.body_html.includes('class="portfolio-hero"');
    return (
      <>
        <div className={isPortfolio ? "portfolio-page" : "article-solo"}>
          <article id="reading-target" className="article">
          {series && (
            <SeriesBanner series={series} prev={doc.series_prev} next={doc.series_next} />
          )}
          {!isPortfolio && (
            <h1 className="art-h1" style={{ fontSize: "32px", lineHeight: 1.15, marginBottom: "16px" }}>
              {doc.title}
            </h1>
          )}
          {ctf && <CtfBanner ctf={ctf} />}
          <div className="prose" dangerouslySetInnerHTML={{ __html: doc.body_html }} />
        </article>
        <DocInteractive />
        </div>
        <ReadingTools headings={doc.headings} />
      </>
    );
  }

  return (
    <>
      <PostTopicAccent topic={topic} />
      <div className="post-shell">
      {/* Left: TOC + meta kv. Shown with or without headings, so paging between docs never flips the layout. */}
      <div className="toc-col">
        {hasToc && (
          <>
            <div className="toc-head">On this page</div>
            <nav className="toc-nav">
              {nestTOC(toc).map((node) => (
                <div className="toc-group" key={node.id}>
                  <a href={`#${node.id}`} className="toc-link">
                    {node.text}
                  </a>
                  {node.children.length > 0 && (
                    <div className="toc-children">
                      {node.children.map((child) => (
                        <a key={child.id} href={`#${child.id}`} className="toc-link toc-sub">
                          {child.text}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </nav>

            <hr className="toc-divider" />
          </>
        )}

        {doc.date && (
          <div className="toc-kv">
            <div className="toc-kv-label">Date</div>
            <div className="toc-kv-val">{doc.date}</div>
          </div>
        )}
        <div className="toc-kv">
          <div className="toc-kv-label">Read</div>
          <div className="toc-kv-val">{doc.reading_min} min</div>
        </div>
        {topic && (
          <div className="toc-kv">
            <div className="toc-kv-label">Topic</div>
            <div className="toc-kv-val" style={{ color: topicClr }}>{topic}</div>
          </div>
        )}
        {tags.length > 0 && (
          <div className="toc-kv">
            <div className="toc-kv-label">Tags</div>
            <div className="toc-tags">
              {tags.map((tag) => (
                <Link key={tag} href={`/tags/${encodeURIComponent(tag)}`} className="toc-tag">
                  {tag}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right: article body */}
      <div id="reading-target" className="article-col" data-scroll-root>
        {series && (
          <SeriesBanner series={series} prev={doc.series_prev} next={doc.series_next} />
        )}

        {eyebrow && <div className="art-eyebrow">{eyebrow}</div>}

        <h1 className="art-h1">{doc.title}</h1>

        {ctf && <CtfBanner ctf={ctf} />}

        <PostCommentsProvider slug={doc.slug} enabled={commentsEnabled}>
          <div className="art-meta">
            {doc.date && <span>{doc.date}</span>}
            <span>{doc.reading_min} min read</span>
            {commentsEnabled && <CommentMeta />}
            {topic && (
              <span
                className="art-topic-pill"
                style={{
                  background: `color-mix(in srgb, ${topicClr} 10%, transparent)`,
                  border: `1px solid color-mix(in srgb, ${topicClr} 30%, transparent)`,
                  color: topicClr,
                }}
              >
                {topic}
              </span>
            )}
          </div>

          {doc.cover_image && (
            <div
              className="read-measure"
              style={{ marginBottom: "24px", borderRadius: "var(--radius)", overflow: "hidden" }}
            >
              {/* Uploads are arbitrary user files with unknown dimensions, not build-time assets. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={doc.cover_image}
                alt={(doc.metadata?.coverAlt as string) || doc.title}
                style={{ width: "100%", height: "auto", display: "block" }}
              />
            </div>
          )}

          <div className="prose" dangerouslySetInnerHTML={{ __html: doc.body_html }} />

          {doc.related && doc.related.length > 0 && (
            <section className="related-posts" aria-label="Related posts">
              <div className="related-posts-h">Related</div>
              <div className="related-posts-list">
                {doc.related.map((r) => (
                  <Link key={r.slug} href={postPath(r.slug)} className="related-post-card">
                    <span className="related-post-title">{r.title}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <div className="doc-discover-cta">
            <Link href={`/discover?from=${doc.slug}`} className="doc-discover-link">
              Discover pages like this →
            </Link>
          </div>

          {doc.backlinks && doc.backlinks.length > 0 && (
            <section className="backlinks" aria-label="Pages that link here">
              <div className="backlinks-h">
                Linked from
                <span className="backlinks-count">{doc.backlinks.length}</span>
              </div>
              <ul className="backlinks-list">
                {doc.backlinks.map((b) => (
                  <li key={b.slug}>
                    <Link href={b.href} className="backlink">
                      {b.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <nav className="art-prevnext" aria-label="More posts">
            {pnPrev ? (
              <Link href={pnHref(pnPrev.slug)} className="art-pn">
                <span className="art-pn-arrow" aria-hidden="true">←</span>
                <span className="art-pn-body">
                  <span className="art-pn-dir">Previous</span>
                  <span className="art-pn-title">{pnPrev.title}</span>
                </span>
              </Link>
            ) : (
              <Link href={pnIndexHref} className="art-pn">
                <span className="art-pn-arrow" aria-hidden="true">←</span>
                <span className="art-pn-body">
                  <span className="art-pn-dir">Index</span>
                  <span className="art-pn-title">{pnIndexLabel}</span>
                </span>
              </Link>
            )}
            {pnNext ? (
              <Link href={pnHref(pnNext.slug)} className="art-pn art-pn-right">
                <span className="art-pn-body">
                  <span className="art-pn-dir">Next</span>
                  <span className="art-pn-title">{pnNext.title}</span>
                </span>
                <span className="art-pn-arrow" aria-hidden="true">→</span>
              </Link>
            ) : null}
          </nav>

          {commentsEnabled && <Comments />}
        </PostCommentsProvider>
      </div>
      </div>

      <DocInteractive />
      <ReadingTools headings={doc.headings} />
    </>
  );
}
