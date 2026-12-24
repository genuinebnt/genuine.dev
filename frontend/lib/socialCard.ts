/**
 * A post's social card (docs/redesign AuthorTools, Social card): the 1200×630 share
 * image. The layout and wording live in the post's `metadata.social`; this module
 * turns a post into what the card draws, so the share image route and the Author
 * tools preview draw the same thing.
 */

import { objectPosition, parseCoverFocus } from "./cover/focus";
import type { World } from "./outfits";

export const SOCIAL_LAYOUTS = ["title", "diagram", "quote"] as const;
export type SocialLayout = (typeof SOCIAL_LAYOUTS)[number];

/** As stored in `metadata.social` (backend `domain::SocialCard`). */
export type SocialSettings = { layout: SocialLayout; title?: string; quote?: string };

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;
/**
 * A theme's scene on the card (`scripts/share-pictures.mjs`), along the foot of it: Home's scene as far down as there is something to see,
 * the rest is ground that fades out.
 */
export const SCENE_WIDTH = 925;
export const SCENE_HEIGHT = 300;
/** Matches `TITLE_MAX` and `QUOTE_MAX` in backend/src/domain/social.rs. */
export const CARD_TITLE_MAX = 120;
export const CARD_QUOTE_MAX = 280;

/** Everything the card draws, already resolved to text and colours. */
export interface SocialCardModel {
  layout: SocialLayout;
  title: string;
  /** "Rust · 18 min". */
  eyebrow: string;
  /** A fixed `#rrggbb`: the image has no theme to resolve a CSS variable against. */
  color: string;
  domain: string;
  quote: string | null;
  /** Absolute URL of the cover the Diagram layout shows. */
  image: string | null;
  /** CSS `object-position` of that cover's crop: around the author's focal point. */
  imagePosition: string;
}

/** The stored settings, or the Title layout when there are none or they don't parse. */
export function socialSettings(metadata: Record<string, unknown> | undefined): SocialSettings {
  const raw = metadata?.social as Partial<SocialSettings> | undefined;
  const layout = SOCIAL_LAYOUTS.includes(raw?.layout as SocialLayout) ? (raw?.layout as SocialLayout) : "title";
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);
  return { layout, title: text(raw?.title), quote: text(raw?.quote) };
}

/**
 * What the card draws for a post. A Diagram card without a cover, or a Quote card
 * without a quote, falls back to the Title layout rather than drawing a hole.
 */
export function cardModel(input: {
  settings: SocialSettings;
  title: string;
  topicLabel: string;
  /** The topic's custom hex, or its theme slot; the image resolves a slot in the genuine palette. */
  topicColor: { tone: string; color: string | null } | null;
  readingMin: number;
  siteUrl: string;
  coverUrl: string | null;
  /** The post's `metadata.coverFocus`, as stored. */
  coverFocus?: unknown;
}): SocialCardModel {
  const { settings } = input;
  const image = input.coverUrl ? new URL(input.coverUrl, input.siteUrl).toString() : null;
  const quote = settings.quote ?? null;
  const layout =
    (settings.layout === "diagram" && !image) || (settings.layout === "quote" && !quote) ? "title" : settings.layout;
  return {
    layout,
    title: settings.title ?? input.title,
    eyebrow: [input.topicLabel, `${input.readingMin} min`].filter(Boolean).join(" · "),
    color: cardInk(input.topicColor),
    domain: hostOf(input.siteUrl),
    quote,
    image,
    imagePosition: objectPosition(parseCoverFocus(input.coverFocus)),
  };
}

/** The genuine dark palette the card is drawn in (`_theme.scss`, `genuine`). */
export const CARD_COLORS = {
  bg: "#0a0d12",
  line: "#262a32",
  grid: "#11151b",
  fg: "#eceff2",
  muted: "#b6bbc2",
  dim: "#8e929b",
  accent: "#e79e6b",
  violet: "#9e8fe9",
  blue: "#67b5e1",
  green: "#5abf8d",
  warn: "#e3b667",
  bad: "#e2726a",
} as const;

const TONE_INK: Record<string, string> = {
  acc: CARD_COLORS.accent,
  fnc: CARD_COLORS.blue,
  vio: CARD_COLORS.violet,
  grn: CARD_COLORS.green,
  warn: CARD_COLORS.warn,
  bad: CARD_COLORS.bad,
};

function cardInk(topic: { tone: string; color: string | null } | null): string {
  if (!topic) return ACCENT;
  return topic.color && /^#[0-9a-f]{6}$/i.test(topic.color) ? topic.color : (TONE_INK[topic.tone] ?? ACCENT);
}
const ACCENT = CARD_COLORS.accent;

function hostOf(siteUrl: string): string {
  try {
    return new URL(siteUrl).host;
  } catch {
    return siteUrl;
  }
}

/** "Writing a lock-free queue." → ["Writing a lock-free ", "queue."]: the board colours the last word. */
export function splitLastWord(title: string): [string, string] {
  const trimmed = title.trimEnd();
  const at = trimmed.lastIndexOf(" ");
  return at < 0 ? ["", trimmed] : [trimmed.slice(0, at + 1), trimmed.slice(at + 1)];
}

/** The card title's size: the board's 26 px preview scales to 64 px at full size, smaller for long titles. */
export function titleSize(title: string): number {
  if (title.length <= 40) return 76;
  if (title.length <= 70) return 64;
  return 52;
}

/** The small type of the card's first and last line, and what is left between the two when a scene puts them on one. */
export const SMALL_TYPE = 26;
const SMALL_TYPE_MIN = 20;
/** JetBrains Mono: every letter is this much of its size wide. */
const MONO_WIDTH = 0.6;
/** The row between the card's paddings, less the dot before the words and the space before the address. */
const SMALL_TYPE_ROOM = CARD_WIDTH - 2 * 74 - 28 - 36;

/** The size at which the words above the title and the address fit on one line. Words too long for the smallest one wrap. */
export function smallTypeSize({ eyebrow, domain }: Pick<SocialCardModel, "eyebrow" | "domain">): number {
  const fits = Math.floor(SMALL_TYPE_ROOM / ((eyebrow.length + domain.length) * MONO_WIDTH));
  return Math.max(SMALL_TYPE_MIN, Math.min(SMALL_TYPE, fits));
}

/**
 * Whether the title reads whole where the card is shared. X cuts a link card's title
 * at about 70 characters and LinkedIn at about 119; past that a reader sees "…".
 */
export function shareFits(title: string): { x: boolean; linkedin: boolean } {
  const length = [...title.trim()].length;
  return { x: length <= 70, linkedin: length <= 119 };
}

/**
 * The share image's address. The version is a hash of what the card draws from, so
 * the image can be cached for good and a change to any of it is a new URL. A festival
 * is not part of it: it only shows to who keeps nothing (`lib/shareTheme.ts`).
 */
export function socialImagePath(
  slug: string,
  doc: { title: string; reading_min: number; cover_image: string | null; metadata?: Record<string, unknown> },
  world: World | null,
): string {
  const inputs = JSON.stringify([
    doc.title,
    doc.reading_min,
    doc.cover_image,
    doc.metadata?.topic,
    doc.metadata?.tags,
    doc.metadata?.social,
    doc.metadata?.coverFocus,
    ...drawnWorld(world),
  ]);
  return `/social/${encodeURIComponent(slug)}?v=${fnv1a(inputs)}`;
}

/** A section card (home, a series, a topic): the Title layout over the section's own name and colour. */
export function sectionCardModel(input: {
  eyebrow: string;
  title: string;
  topicColor: { tone: string; color: string | null } | null;
  siteUrl: string;
}): SocialCardModel {
  return {
    layout: "title",
    title: input.title,
    eyebrow: input.eyebrow,
    color: cardInk(input.topicColor),
    domain: hostOf(input.siteUrl),
    quote: null,
    image: null,
    imagePosition: objectPosition(null),
  };
}

/** A section card's address, versioned by what it draws from like a post's. */
export function sectionImagePath(path: string, inputs: unknown[], world: World | null): string {
  return `/social/${path}?v=${fnv1a(JSON.stringify([...inputs, ...drawnWorld(world)]))}`;
}

/** The world that everyone's picture shows (`worldForAll`). Without one the addresses stay as they were, and so do the copies others have. */
const drawnWorld = (world: World | null) => (world ? [world] : []);

/** The longest quote a quote card holds, cut at a word boundary with an ellipsis. */
export function truncateQuote(quote: string, max = CARD_QUOTE_MAX): string {
  const text = quote.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const room = text.slice(0, max - 1);
  const at = room.lastIndexOf(" ");
  return `${(at > max / 2 ? room.slice(0, at) : room).trimEnd().replace(/[.,;:!?\-–—]+$/, "")}…`;
}

/** 32-bit FNV-1a, as base 36: a short, stable cache key, not a security measure. */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}
