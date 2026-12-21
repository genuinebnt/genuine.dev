import { forbidden } from "next/navigation";

import { API } from "./apiBase";
import type { ChangeEntry } from "./changes";

export { API };

/** A post's place in a series; `part` is 1-based and gapless within the series. */
/** `label` names the part within its series ("reclaim"); absent, the part is shown by number. */
export type SeriesPlacement = { slug: string; name: string; part: number; label: string | null };

export type PostItem = {
  slug: string;
  title: string;
  summary: string | null;
  reading_min: number;
  date: string | null;
  /** Posts only; other kinds never belong to a series. */
  series?: SeriesPlacement | null;
  /** The day it was last saved (`YYYY-MM-DD`). */
  updated: string;
  /** When its newest "what changed" note was written (RFC 3339); null when it has none. */
  changed?: string | null;
  metadata?: Record<string, unknown>;
};

export type PostNavItem = { slug: string; title: string };

/** A suggested post with the one-line reason it is suggested ("shares 3 links"). */
export type RelatedItem = PostNavItem & { reason: string };

export type Backlink = PostNavItem & { href: string; kind: string };

/** One `h2`/`h3` of a rendered page, with the anchor id comrak gave it. */
export type Heading = { level: 2 | 3; id: string; text: string };

export type PostDetail = PostItem & {
  body_html: string;
  /** Words of prose, code left out. */
  word_count: number;
  headings: Heading[];
  kind: string;
  cover_image: string | null;
  prev: PostNavItem | null;
  next: PostNavItem | null;
  related?: RelatedItem[];
  /** Documents whose body links here with `[[this-slug]]`. Carries its own
   *  `href` because a backlink can come from any kind, not just a post. */
  backlinks?: Backlink[];
  /** What the author says to read before this one (`metadata.readFirst`), published documents only. */
  read_first?: Backlink[];
  series_prev?: PostNavItem | null;
  series_next?: PostNavItem | null;
  /** "What changed" notes, newest first. */
  changes: ChangeEntry[];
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
/** Like `getPosts`, but a failed fetch throws. For a page that derives its own existence from the
 *  list (a topic is "found" only if posts carry it), where an empty fallback would read as "not found". */
export const getPostsOrThrow = () => get<PostItem[]>("/api/posts");
/** A wiki book: its root page's title, summary and metadata, and every page in reading order. */
export type WikiBook = {
  slug: string;
  title: string;
  summary: string | null;
  metadata: Record<string, unknown>;
  /** The day any of its pages last changed. */
  updated: string | null;
  pages: PostItem[];
};

export const getWikiBooks = () => listOrEmpty<WikiBook>("/api/wiki");

/** One published version of a wiki page, labelled by what it changed. */
export type WikiHistoryEntry = { date: string } & (
  | { change: "created" }
  | { change: "retitled" }
  | { change: "resized"; words: number }
  | { change: "edited" }
);

/** A page's public edit history, newest first; empty when it can't be fetched. */
export const getWikiHistory = (slug: string) => listOrEmpty<WikiHistoryEntry>(`/api/wiki/${slug}/history`);
/**
 * A full-text hit. A superset of `PostItem`, so anything that lists posts can
 * take these unchanged; the extra fields are what a *result* needs and an
 * index doesn't: why it matched, and where it lives.
 */
export type SearchItem = PostItem & {
  kind: string;
  href: string;
  /** The title matched, not only the summary or body. */
  title_match: boolean;
  /** Matched passage; matches delimited per `lib/searchSnippet.ts`. */
  snippet: string | null;
  location: string;
};

/** A line of published code containing the query. */
export type CodeHit = {
  slug: string;
  title: string;
  href: string;
  language: string;
  filename: string | null;
  line: number;
  text: string;
};

/** A document close in meaning to the query, with its closest passage. */
export type MeaningHit = { slug: string; passage: string };

/** The server's three ranked tiers. `meaning` is null when meaning search isn't available. */
export type SearchResponse = {
  text: SearchItem[];
  code: CodeHit[];
  meaning: MeaningHit[] | null;
  /** `text` holds close spellings: nothing matched what was typed exactly. */
  close_matches?: boolean;
};

export async function searchSite(q: string, signal?: AbortSignal): Promise<SearchResponse> {
  const res = await fetch(`${API}/api/search?q=${encodeURIComponent(q)}`, { cache: "no-store", signal });
  if (!res.ok) throw new Error(`GET /api/search → ${res.status}`);
  return res.json() as Promise<SearchResponse>;
}

/** Tells the owner a search found nothing; true when it was taken. */
export async function suggestTopic(query: string): Promise<boolean> {
  try {
    const res = await fetch(`${API}/api/search/suggestions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** One published document as the ⌘K type-ahead knows it. */
export type IndexDocument = {
  slug: string;
  kind: string;
  href: string;
  title: string;
  summary: string | null;
  reading_min: number;
  date: string | null;
  topic: string | null;
  tags: string[];
  /** Name of the series it belongs to, if any. */
  series?: string | null;
  /** Its h2/h3 heading texts, so a section can be found by name. */
  headings?: string[];
};

export type SearchIndex = { documents: IndexDocument[]; code_blocks: number };

/** Revalidated rather than refetched: the server answers 304 until something is published. */
export async function getSearchIndex(): Promise<SearchIndex> {
  const res = await fetch(`${API}/api/search/index`, { cache: "no-cache" });
  if (!res.ok) throw new Error(`GET /api/search/index → ${res.status}`);
  return res.json() as Promise<SearchIndex>;
}

export async function getDoc(
  kind: "posts" | "pages" | "wiki" | "til",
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
  if (res.status === 403) forbidden();
  if (!res.ok) throw new Error(`GET /api/${kind}/${slug} → ${res.status}`);
  return res.json() as Promise<PostDetail>;
}

export type CommentOut = {
  id: string;
  name: string;
  body: string;
  /** The body as safe HTML, written by the server (Markdown, highlighted code). */
  html: string;
  date: string;
  /** The top-level comment this answers; `null` for a top-level comment. */
  parent_id: string | null;
  /** Written by the site's owner. */
  by_owner: boolean;
  /** Saved but waiting for the owner's approval; readers do not see it yet. */
  held: boolean;
};

export const getComments = (slug: string) =>
  get<CommentOut[]>(`/api/posts/${slug}/comments`);

export interface ReactionSummary {
  counts: Record<string, number>;
  mine: string[];
}

/** A single like reaction — kept as a named kind so the backend stays generic. */
export const LIKE_KIND = "like";

/** The reactions a reader picks one of, under the like (Community board). Kinds match the API's allow-list. */
export const PICK_KINDS = [
  { kind: "useful", label: "Useful" },
  { kind: "clear", label: "Clear" },
  { kind: "thought", label: "Made me think" },
] as const;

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

export type NewComment = {
  name: string;
  body: string;
  website?: string;
  /** The comment this answers. */
  parentId?: string | null;
  /** Asks for an email when someone replies; the address is asked to confirm first. */
  notifyEmail?: string;
};

export async function submitComment(slug: string, comment: NewComment): Promise<CommentOut> {
  const res = await fetch(`${API}/api/posts/${slug}/comments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: comment.name,
      body: comment.body,
      website: comment.website ?? "",
      parent_id: comment.parentId ?? null,
      notify_email: comment.notifyEmail || null,
    }),
  });
  if (!res.ok) throw new Error(`POST /api/posts/${slug}/comments → ${res.status}`);
  return res.json();
}

/** The comment as the page will show it, for the form's Preview tab. */
export async function previewComment(body: string): Promise<string> {
  const res = await fetch(`${API}/api/comments/preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ body }),
  });
  if (!res.ok) throw new Error(`POST /api/comments/preview → ${res.status}`);
  return ((await res.json()) as { html: string }).html;
}

/** The link in a reply-alert mail: `confirm` turns the alert on, `stop` turns it off. `false` for a link that is no longer known. */
export async function answerCommentAlert(token: string, action: "confirm" | "stop"): Promise<boolean> {
  const res = await fetch(`${API}/api/comments/alerts/${encodeURIComponent(token)}/${action}`, { method: "POST" });
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`POST /api/comments/alerts/${action} → ${res.status}`);
  return true;
}

// ── Graph + Discover (ADR-032 / ADR-033) ──────────────────────────────────────

export type GraphEdgeKind = "link" | "wiki" | "series" | "tag";

export type GraphNode = {
  slug: string;
  title: string;
  summary: string | null;
  kind: string;
  href: string;
  topic: string;
  tags: string[];
  date: string | null;
  reading_min: number;
  /** Incident edges — reported so a reader can check it against the lines. */
  degree: number;
  /** Weighted PageRank across the corpus, summing to 1. Drives node radius. */
  rank: number;
};

export type GraphEdge = { from: string; to: string; kind: GraphEdgeKind };

/** Shape of the corpus, as two numbers the node and edge counts can't give:
 *  β₀ (separate bodies of writing) and β₁ (independent loops). */
export type GraphStats = { components: number; loops: number };

/** A slug published pages link to that has no published page. */
export type MissingTarget = { target: string; linked_from: string[] };

export type CorpusGraph = { nodes: GraphNode[]; edges: GraphEdge[]; stats: GraphStats; missing?: MissingTarget[] };

/** Null when the request fails. A graph with no nodes is a real answer ("nothing
 *  published yet"); callers must not confuse the two. */
export async function getGraph(): Promise<CorpusGraph | null> {
  try {
    return await get<CorpusGraph>("/api/graph");
  } catch {
    return null;
  }
}

/** One hop of a traced route: how you reach `to`, and by what kind of link. */
export type ConnectHop = {
  from: string;
  to: string;
  to_title: string;
  to_href: string;
  to_topic: string;
  hop: "authored" | "tag" | "semantic";
};

export type ConnectRoute = {
  from: string;
  from_title: string;
  to: string;
  to_title: string;
  hops: ConnectHop[];
  /** False when nothing is embedded — the search used authored links only. */
  semantic: boolean;
};

/** The shortest route between two pages. Null when the request fails; an empty
 *  `hops` array means they are genuinely unconnected. */
export async function getConnection(from: string, to: string): Promise<ConnectRoute | null> {
  try {
    return await get<ConnectRoute>(
      `/api/connect?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    );
  } catch {
    return null;
  }
}

/** One page in a reading path. `ordered_by` says whether the author's own
 *  ordering put it there, or a PageRank tie-break did. */
export type ReadingStep = {
  slug: string;
  title: string;
  href: string;
  topic: string;
  reading_min: number;
  ordered_by: "dependency" | "rank";
};

export type ReadingPath = {
  steps: ReadingStep[];
  /** What follows the destination — the same sequence read forwards. */
  next: ReadingStep[];
  covered: number;
  neighbourhood: number;
  total_min: number;
};

/** What to read before `slug`, in order. Null when the corpus can't answer —
 *  the page falls back to showing neighbours rather than an error. */
export async function getReadingPath(slug: string, steps = 6): Promise<ReadingPath | null> {
  try {
    return await get<ReadingPath>(`/api/paths/${encodeURIComponent(slug)}?steps=${steps}`);
  } catch {
    return null;
  }
}

/** The chunk of a result nearest the search: why it's a result. */
export type DiscoverPassage = {
  /** 1-based passage number within its page; null for a full-text snippet. */
  index: number | null;
  /** May carry `MATCH_START`/`MATCH_END` around a question's words (`lib/searchSnippet`). */
  text: string;
};

export type DiscoverResult = {
  slug: string;
  title: string;
  href: string;
  kind: string;
  summary: string | null;
  topic: string;
  tags: string[];
  score: number;
  /** Cosine distance; null when a fallback (tags, full text) produced this result. */
  distance: number | null;
  shared_tags: string[];
  passage: DiscoverPassage | null;
  /** An authored link joins it to the source page. */
  linked: boolean;
};

export type ExactNeighbour = { slug: string; title: string; distance: number };

/** Discriminated on `signal` — the paths report genuinely different numbers. */
export type DiscoverInternals =
  | {
      signal: "embeddings";
      model: string;
      documents_indexed: number;
      chunks_indexed: number;
      ef_search: number;
      chunk_candidates: number;
      approximate_micros: number;
      exact_micros: number;
      k: number;
      recall_at_k: number;
      missed: ExactNeighbour[];
      distribution: ExactNeighbour[];
    }
  | { signal: "tags" | "words"; reason: string; documents_scanned: number; scores: number[] };

export type DiscoverSource = {
  slug: string;
  title: string;
  href: string;
  summary: string | null;
};

export type Discovery = {
  /** The page searched from (the backend picks one when none was given); null for a question. */
  source: DiscoverSource | null;
  question: string | null;
  results: DiscoverResult[];
  internals: DiscoverInternals;
  /** Questions readers asked near this search, most asked first; only ones asked more than once. */
  others_asked: AskedQuestion[];
};

export type AskedQuestion = {
  question: string;
  /** Distinct visitor-days that asked it. */
  askers: number;
  /** Asked in the last week. */
  recent: boolean;
};

export type DiscoverQuery = {
  from?: string;
  question?: string;
  k: number;
};

export async function getDiscovery({ from, question, k }: DiscoverQuery): Promise<Discovery | null> {
  const origin = question
    ? `q=${encodeURIComponent(question)}&`
    : from
      ? `from=${encodeURIComponent(from)}&`
      : "";
  try {
    return await get<Discovery>(`/api/discover?${origin}k=${k}`);
  } catch {
    return null;
  }
}

export type MapPoint = {
  slug: string;
  title: string;
  href: string;
  kind: string;
  topic: string;
  /** 0–1 across the map. */
  x: number;
  y: number;
};

export type DiscoverMap = { model: string; points: MapPoint[] };

/** Null when nothing is embedded: there's no meaning to place pages by. */
export async function getDiscoverMap(): Promise<DiscoverMap | null> {
  try {
    return await get<DiscoverMap>("/api/discover/map");
  } catch {
    return null;
  }
}

export type BridgeStep = { slug: string; title: string; hop: "authored" | "tag" | "semantic" };

export type Surprise = {
  source: DiscoverSource;
  far: { result: DiscoverResult; bridge: BridgeStep[] } | null;
  same_idea: {
    result: DiscoverResult;
    source_passage: DiscoverPassage;
    passage: DiscoverPassage;
  } | null;
};

/** Null when the page isn't embedded. `turn` cycles the far-but-related pick. */
export async function getSurprise(from: string, turn: number): Promise<Surprise | null> {
  try {
    return await get<Surprise>(`/api/discover/surprise?from=${encodeURIComponent(from)}&turn=${turn}`);
  } catch {
    return null;
  }
}

/** Published slugs per header area, for the reader-progress rings. */
export const getNavSummary = () => get<import("./navigation").NavSummary>("/api/nav");

/** The header areas and widgets the owner configured (raw; parse with `parseNavigation`). */
export const getNavigation = () => get<unknown>("/api/navigation");

/** Public, non-sensitive figures for the sign-in page (`/api/status`). */
export type SiteStatus = {
  db_ms: number;
  readers_today: number;
  readers_week_ago: number;
  subscribers: number;
  subscribers_this_week: number;
  build: string | null;
};

export const getSiteStatus = () => get<SiteStatus>("/api/status");


/**
 * Counts a question toward Discover's "Others asked". Sent from the browser so
 * the server can tell readers apart, and best-effort: a failure never reaches
 * the reader.
 */
export function recordAskedQuestion(question: string, nearest: string) {
  fetch(`${API}/api/discover/questions`, {
    method: "POST",
    body: JSON.stringify({ question, nearest }),
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
  }).catch(() => {});
}
