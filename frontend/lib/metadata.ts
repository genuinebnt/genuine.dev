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

export function projectTech(metadata?: Record<string, unknown>): string[] {
  return (metadata?.tech as string[] | undefined) ?? [];
}

export function projectGithub(metadata?: Record<string, unknown>): string | undefined {
  return metadata?.github as string | undefined;
}

export function projectBrowseUrl(metadata?: Record<string, unknown>): string | undefined {
  return metadata?.browse as string | undefined;
}

export function projectIsFeatured(metadata?: Record<string, unknown>): boolean {
  return metadata?.featured === true;
}

export function postTags(metadata?: Record<string, unknown>): string[] {
  return (metadata?.tags as string[] | undefined) ?? [];
}

export function postSeries(
  metadata?: Record<string, unknown>,
): { name: string; part: number } | undefined {
  const series = metadata?.series;
  if (!series || typeof series !== "object") return undefined;
  const { name, part } = series as { name?: unknown; part?: unknown };
  if (typeof name !== "string" || typeof part !== "number") return undefined;
  return { name, part };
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
