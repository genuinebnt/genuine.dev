import Link from "next/link";
import type { CSSProperties } from "react";
import type { PostDetail, PostItem } from "../lib/api";
import { projectIsFeatured } from "../lib/metadata";
import { deriveTopic, topicColor } from "../lib/topic";
import { parseHomeSegments } from "../lib/homePage";
import { EditButton } from "./EditButton";

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "";
  try {
    return new Date(dateStr).toLocaleDateString("en-US", { month: "short", year: "numeric" });
  } catch {
    return dateStr;
  }
}

function FeaturedArticles({ posts }: { posts: PostItem[] }) {
  return (
    <div className="feat-grid">
      {posts.map((post) => {
        const topic = deriveTopic(post.metadata as Record<string, unknown> | undefined);
        const color = topicColor(topic);
        const tags = (post.metadata?.tags as string[] | undefined) ?? [];
        return (
          <Link
            key={post.slug}
            href={`/blog/${post.slug}`}
            className="feat-card"
            style={{ "--item-acc": color } as CSSProperties}
          >
            <div className="fc-body">
              <div className="fc-toprow">
                <span className="fc-dot" style={{ background: color }} aria-hidden />
                <span className="fc-tag" style={{ color }}>
                  {topic || tags[0] || "post"}
                </span>
              </div>
              <div className="fc-title">{post.title}</div>
              <div className="fc-summary">{post.summary}</div>
              <div className="fc-meta">
                <span>{formatDate(post.date)}</span>
                <span>{post.reading_min} min</span>
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}


/** Landing page — CMS hero + live featured posts/projects from the API. */
export default function HomePage({
  doc,
  posts,
}: {
  doc: PostDetail;
  posts: PostItem[];
}) {
  const segments = parseHomeSegments(doc.body_html);
  const featuredPosts = posts.filter((p) => projectIsFeatured(p.metadata)).slice(0, 4);

  return (
    <>
      {segments.map((segment, index) => {
        if (segment.kind === "html") {
          return (
            <div
              key={`html-${index}`}
              className={index === 0 ? "hero hero-prose" : "hero-prose"}
              dangerouslySetInnerHTML={{ __html: segment.html }}
            />
          );
        }

        if (segment.kind === "articles") {
          if (featuredPosts.length === 0) return null;
          return (
            <div key="featured-articles">
              <div className="section-label">{segment.label}</div>
              <FeaturedArticles posts={featuredPosts} />
            </div>
          );
        }

        // Projects moved to the static site at genuinebasil.dev/projects, so
        // the CMS's featured-projects slot renders nothing here.
        return null;
      })}
      <EditButton slug={doc.slug} />
    </>
  );
}
