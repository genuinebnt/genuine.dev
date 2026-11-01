import Link from "next/link";
import type { PostItem } from "../lib/api";
import { postPath } from "../lib/cmsPages";

export default function PostRows({ posts }: { posts: PostItem[] }) {
  if (posts.length === 0) return <p style={{ color: "var(--mut)" }}>No posts found.</p>;
  return (
    <div className="card-grid">
      {posts.map((p) => (
        <Link key={p.slug} className="pcard" href={postPath(p.slug)}>
          <span className="ptag">{p.metadata?.series ? 'series' : 'post'}</span>
          <h3>{p.title}</h3>
          <p>{p.summary}</p>
          <div className="pmeta">
            <span>{p.date}</span>
            <span>{p.reading_min} min</span>
          </div>
        </Link>
      ))}
    </div>
  );
}
