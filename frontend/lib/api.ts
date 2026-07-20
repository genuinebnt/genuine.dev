// Server-side (SSR) reaches the backend directly (in prod: http://backend:3001);
// client-side uses the public URL (in prod: "" → same-origin via Caddy).
export const API =
  typeof window === "undefined"
    ? (process.env.API_INTERNAL_URL ?? "http://127.0.0.1:3001")
    : (process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001");

export type PostItem = {
  slug: string;
  title: string;
  summary: string | null;
  reading_min: number;
  date: string | null;
  metadata?: Record<string, unknown>;
};

export type PostNavItem = { slug: string; title: string };

export type PostDetail = PostItem & {
  body_html: string;
  kind: string;
  cover_image: string | null;
  prev: PostNavItem | null;
  next: PostNavItem | null;
  related?: PostNavItem[];
  series_prev?: PostNavItem | null;
  series_next?: PostNavItem | null;
  wiki_prev?: PostNavItem | null;
  wiki_next?: PostNavItem | null;
};

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`GET ${path} → ${res.status}`);
  return res.json() as Promise<T>;
}

/** A network-level failure (backend unreachable/restarting) thrown from a
 *  blocking top-level `await` in a `force-dynamic` page render happens too
 *  early for Next's `error.tsx` boundary to catch — no shell has streamed
 *  yet for it to swap into, so the visitor gets Next's raw unstyled crash
 *  page instead of the site's own error UI. A listing page rendering empty
 *  (rather than crashing) is the same "degrade, don't crash" call already
 *  made for theme/font/profile settings in `siteTheme.ts`/`siteProfile.ts`. */
async function listOrEmpty<T>(path: string): Promise<T[]> {
  try {
    return await get<T[]>(path);
  } catch {
    return [];
  }
}

export const getPosts = () => listOrEmpty<PostItem>("/api/posts");
export const getProjects = () => listOrEmpty<PostItem>("/api/projects");
export const getWiki = () => listOrEmpty<PostItem>("/api/wiki");
export const searchPosts = (q: string) =>
  listOrEmpty<PostItem>(`/api/search?q=${encodeURIComponent(q)}`);

export async function getDoc(
  kind: "posts" | "projects" | "pages" | "wiki",
  slug: string,
): Promise<PostDetail | null> {
  let res: Response;
  try {
    res = await fetch(`${API}/api/${kind}/${slug}`, { cache: "no-store" });
  } catch {
    // Same reasoning as `listOrEmpty`: a single doc rendering the (already
    // well-styled) not-found page beats a raw crash — indistinguishable to
    // the visitor from "temporarily can't reach the site," which is true.
    return null;
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GET /api/${kind}/${slug} → ${res.status}`);
  return res.json() as Promise<PostDetail>;
}

export type CommentOut = {
  id: string;
  name: string;
  body: string;
  date: string;
};

export const getComments = (slug: string) =>
  get<CommentOut[]>(`/api/posts/${slug}/comments`);

export interface ReactionSummary {
  counts: Record<string, number>;
  mine: string[];
}

/** A single like reaction — kept as a named kind so the backend stays generic. */
export const LIKE_KIND = "like";

export const getReactions = (slug: string, reactor: string) =>
  get<ReactionSummary>(`/api/posts/${slug}/reactions?reactor=${encodeURIComponent(reactor)}`);

export async function toggleReaction(
  slug: string,
  kind: string,
  reactor: string,
): Promise<ReactionSummary> {
  const res = await fetch(`${API}/api/posts/${slug}/reactions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, reactor }),
  });
  if (!res.ok) throw new Error(`POST /api/posts/${slug}/reactions → ${res.status}`);
  return res.json();
}

export async function submitComment(
  slug: string,
  name: string,
  body: string,
  website = "",
): Promise<CommentOut> {
  const res = await fetch(`${API}/api/posts/${slug}/comments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, body, website })
  });
  if (!res.ok) throw new Error(`POST /api/posts/${slug}/comments → ${res.status}`);
  return res.json();
}
