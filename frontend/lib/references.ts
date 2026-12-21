/**
 * A post's external references (`metadata.references`): papers, blogs, articles and videos it
 * draws on, listed after the body. The backend validates and canonicalises on save
 * (`domain/references.rs`); this reads what it stored and drafts what the editor sends.
 */
import { QUOTE_LIMITS, type TextQuote } from "./textQuote";

export const REFERENCE_KINDS = ["paper", "blog", "article", "video"] as const;
export type ReferenceKind = (typeof REFERENCE_KINDS)[number];

export interface Reference {
  kind: ReferenceKind;
  title: string;
  url: string;
  author?: string;
  note?: string;
  /** The sentence it supports, when the author tied it to one; the reader marks that sentence with the reference's number. */
  cite?: TextQuote;
}

/** A reference being edited: every field is the text as typed, and `key` keeps a row's identity through reorders. */
export interface ReferenceDraft {
  key: string;
  kind: ReferenceKind;
  title: string;
  url: string;
  author: string;
  note: string;
  /** The passage it is tied to, kept through edits of the other fields. */
  cite: TextQuote | null;
}

export const KIND_LABEL: Record<ReferenceKind, string> = { paper: "Paper", blog: "Blog", article: "Article", video: "Video" };

/** A kind's accent, drawn from the site's own hues so it follows the theme. */
export const KIND_COLOR: Record<ReferenceKind, string> = { paper: "var(--vio)", blog: "var(--acc)", article: "var(--fn)", video: "var(--grn)" };

export const REFERENCE_LIMITS = { title: 200, author: 120, note: 400, url: 2000, count: 50 } as const;

/** A stored anchor, or `undefined` when it has no words. */
function textQuote(value: unknown): TextQuote | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const quote = text(raw.quote);
  if (!quote) return undefined;
  const prefix = text(raw.prefix);
  const suffix = text(raw.suffix);
  return { quote: quote.slice(0, QUOTE_LIMITS.quote), ...(prefix ? { prefix } : {}), ...(suffix ? { suffix } : {}) };
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

/** The references a document carries; a row that is not shaped right is left out so the page still renders. */
export function postReferences(metadata?: Record<string, unknown>): Reference[] {
  const rows = metadata?.references;
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row): Reference[] => {
    if (!row || typeof row !== "object") return [];
    const raw = row as Record<string, unknown>;
    const kind = REFERENCE_KINDS.find((candidate) => candidate === raw.kind);
    const title = text(raw.title);
    const url = text(raw.url);
    if (!kind || !title || !url || !isWebAddress(url)) return [];
    return [{ kind, title, url, author: text(raw.author), note: text(raw.note), cite: textQuote(raw.cite) }];
  });
}

export function isWebAddress(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "www.youtube-nocookie.com"]);
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** The video a YouTube link points at, in any of its forms; `null` for other sites and for channel or playlist links. */
export function youtubeVideoId(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  const segments = url.pathname.split("/").filter(Boolean);
  let candidate: string | null | undefined;
  if (url.hostname === "youtu.be") candidate = segments[0];
  else if (YOUTUBE_HOSTS.has(url.hostname)) {
    if (segments[0] === "watch") candidate = url.searchParams.get("v");
    else if (["shorts", "embed", "live", "v"].includes(segments[0] ?? "")) candidate = segments[1];
  }
  return candidate && VIDEO_ID.test(candidate) ? candidate : null;
}

/** What a pasted address says about the kind: a YouTube video is a video, anything else keeps what the author chose. */
export function kindForUrl(value: string, chosen: ReferenceKind): ReferenceKind {
  return youtubeVideoId(value) ? "video" : chosen;
}

/** The site a reference is on, as shown beside its title: `example.com`, never `www.`. */
export function referenceHost(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

let nextKey = 0;
export function blankReference(): ReferenceDraft {
  return { key: `ref-${nextKey++}`, kind: "article", title: "", url: "", author: "", note: "", cite: null };
}

export function draftsFromMetadata(metadata?: Record<string, unknown>): ReferenceDraft[] {
  return postReferences(metadata).map((reference) => ({
    ...blankReference(),
    kind: reference.kind,
    title: reference.title,
    url: reference.url,
    author: reference.author ?? "",
    note: reference.note ?? "",
    cite: reference.cite ?? null,
  }));
}

/** What stops a row being saved yet, or `null` when it is saved. A row left wholly blank is simply ignored. */
export function draftProblem(draft: ReferenceDraft): string | null {
  const blank = !draft.title.trim() && !draft.url.trim();
  if (blank) return null;
  if (!draft.title.trim()) return "Needs a title";
  if (!isWebAddress(draft.url)) return "Needs an address that starts with https://";
  return null;
}

/**
 * The rows to store: complete ones only, in order. A half-filled row stays in the editor with its
 * problem shown and is not sent, the way a half-filled CTF block is not (`buildDocMetadata`).
 */
export function referencesFromDrafts(drafts: ReferenceDraft[]): Reference[] {
  return drafts
    .filter((draft) => draft.title.trim() && draft.url.trim() && draftProblem(draft) === null)
    .map((draft) => {
      const author = draft.author.trim();
      const note = draft.note.trim();
      return {
        kind: kindForUrl(draft.url, draft.kind),
        title: draft.title.trim(),
        url: draft.url.trim(),
        ...(author ? { author } : {}),
        ...(note ? { note } : {}),
        ...(draft.cite ? { cite: draft.cite } : {}),
      };
    });
}

/** Moves the row at `from` to `to`, or returns the list as it is when either is outside it. */
export function moveDraft<T>(drafts: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= drafts.length || to >= drafts.length) return drafts;
  const next = [...drafts];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}
