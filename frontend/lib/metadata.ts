import type { PostItem } from "./api";
import type { AdminItem } from "./admin/types";

type WithMetadata = { metadata?: Record<string, unknown> | null };

/** Typed access to document metadata JSON. */
export function docMetadata(doc: Pick<PostItem, "metadata"> | WithMetadata): Record<string, unknown> {
  return (doc.metadata ?? {}) as Record<string, unknown>;
}

export function adminMetadata(row: Pick<AdminItem, "metadata">): Record<string, unknown> {
  return docMetadata(row);
}

/**
 * The post's code glyph: a few short lines of code that stand for it (`metadata.glyph`), drawn
 * on its cover. The first line is the cover caption; covers without one show no caption.
 */
export function postGlyph(metadata?: Record<string, unknown>): string | null {
  const glyph = metadata?.glyph;
  return typeof glyph === "string" && glyph.trim() !== "" ? glyph.trim() : null;
}

/** The glyph's first line, the cover caption. */
export function glyphCaption(glyph: string | null): string | null {
  return glyph ? glyph.split("\n")[0] : null;
}

export function postTags(metadata?: Record<string, unknown>): string[] {
  return (metadata?.tags as string[] | undefined) ?? [];
}

/** A wiki chapter's tree placement — `book`/`parent` are slugs, `parent: null` marks a book root. */
export function docWiki(
  metadata?: Record<string, unknown>,
): { book: string; parent: string | null; order: number } | undefined {
  const wiki = metadata?.wiki;
  if (!wiki || typeof wiki !== "object") return undefined;
  const { book, parent, order } = wiki as { book?: unknown; parent?: unknown; order?: unknown };
  if (typeof book !== "string") return undefined;
  return {
    book,
    parent: typeof parent === "string" ? parent : null,
    order: typeof order === "number" ? order : 0,
  };
}

/** Difficulty rungs a CTF challenge can sit on, easiest first. */
export const CTF_DIFFICULTIES = ["easy", "medium", "hard", "insane"] as const;
export type CtfDifficulty = (typeof CTF_DIFFICULTIES)[number];

/** Challenge facts for a CTF write-up. Only `event` and `category` are required. */
export interface CtfMeta {
  event: string;
  category: string;
  difficulty?: CtfDifficulty;
  platform?: string;
  points?: number;
  solvedAt?: string;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

/**
 * Parse the `ctf` metadata block, or `undefined` when the post isn't a write-up.
 * Metadata is free-form JSON written by the editor, so every field is validated here
 * rather than trusted — a malformed block degrades to "not a CTF post", never a crash.
 */
export function postCtf(metadata?: Record<string, unknown>): CtfMeta | undefined {
  const ctf = metadata?.ctf;
  if (!ctf || typeof ctf !== "object") return undefined;

  const raw = ctf as Record<string, unknown>;
  const event = optionalString(raw.event);
  const category = optionalString(raw.category);
  if (!event || !category) return undefined;

  const difficulty = CTF_DIFFICULTIES.find((d) => d === raw.difficulty);
  const points = typeof raw.points === "number" && Number.isFinite(raw.points) ? raw.points : undefined;

  return {
    event,
    category,
    difficulty,
    platform: optionalString(raw.platform),
    points,
    solvedAt: optionalString(raw.solved_at) ?? optionalString(raw.solvedAt),
  };
}

/** True when the post carries a valid CTF challenge block. */
export function isCtfWriteup(metadata?: Record<string, unknown>): boolean {
  return postCtf(metadata) !== undefined;
}

/** How much a reader needs to know already (`metadata.level`), shown with "Read first" at the top of a post (M176). */
export const POST_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type PostLevel = (typeof POST_LEVELS)[number];

export function postLevel(metadata?: Record<string, unknown>): PostLevel | null {
  const level = metadata?.level;
  return POST_LEVELS.find((known) => known === level) ?? null;
}

/** The slugs named in `metadata.readFirst`, as the editor's comma-separated field shows them. */
export function readFirstSlugs(metadata?: Record<string, unknown>): string[] {
  const named = metadata?.readFirst;
  return Array.isArray(named) ? named.filter((slug): slug is string => typeof slug === "string") : [];
}
