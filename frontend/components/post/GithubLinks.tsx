import { API } from "../../lib/api";

type PostGithubLinks = { article_url: string | null; code_url: string | null; discussion_url: string | null };

async function fetchLinks(slug: string): Promise<PostGithubLinks | null> {
  try {
    const res = await fetch(`${API}/api/posts/${encodeURIComponent(slug)}/github`, { next: { revalidate: 60 } });
    return res.ok ? ((await res.json()) as PostGithubLinks | null) : null;
  } catch {
    return null;
  }
}

/** Where this post lives in the public GitHub mirror (docs/redesign `Publish`); nothing when the mirror is off. */
export async function GithubLinks({ slug }: { slug: string }) {
  const links = await fetchLinks(slug);
  if (!links) return null;
  const items = [
    { label: "Discuss on GitHub", href: links.discussion_url },
    { label: "View source", href: links.code_url },
    { label: "Open on GitHub", href: links.article_url },
  ].filter((item): item is { label: string; href: string } => item.href !== null);
  if (items.length === 0) return null;
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>On GitHub</span>
      </h5>
      <div className="k-chips" style={{ gap: "6px" }}>
        {items.map((item) => (
          <a key={item.label} className="k-chip sm" href={item.href} target="_blank" rel="noopener noreferrer">
            {item.label} ↗
          </a>
        ))}
      </div>
    </section>
  );
}
