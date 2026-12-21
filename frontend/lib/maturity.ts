/**
 * How settled a post is (`metadata.maturity`, board A6): a seedling is a first thought, a budding post is taking shape, an
 * evergreen post is one the author stands behind and keeps current. Shown to readers beside the level; promotion is only ever
 * suggested, from edits, links and age, never made.
 */
export const MATURITIES = ["seedling", "budding", "evergreen"] as const;
export type PostMaturity = (typeof MATURITIES)[number];

export const MATURITY_GLYPH: Record<PostMaturity, string> = { seedling: "○", budding: "◐", evergreen: "●" };

export function postMaturity(metadata?: Record<string, unknown>): PostMaturity | null {
  return MATURITIES.find((known) => known === metadata?.maturity) ?? null;
}

const DAY = 86_400_000;
/** A dismissed suggestion stays away this long. */
export const DISMISSED_DAYS = 90;
const RULES: Record<Exclude<PostMaturity, "evergreen">, { to: PostMaturity; edits: number; links: number; days: number }> = {
  seedling: { to: "budding", edits: 3, links: 0, days: 14 },
  budding: { to: "evergreen", edits: 4, links: 3, days: 90 },
};

export type PromotionInput = {
  maturity: PostMaturity | null;
  edits: number;
  /** Posts and pages that link here. */
  backlinks: number;
  /** When it went out, RFC 3339; null for a draft. */
  publishedAt: string | null;
  now: number;
  /** When the author last said "Not yet", as milliseconds since the epoch. */
  dismissedAt: number | null;
};

export type Promotion = { to: PostMaturity; because: string };

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function age(days: number): string {
  if (days >= 60) return `${Math.round(days / 30)} months old`;
  return `${plural(days, "day")} old`;
}

/** The promotion worth suggesting, or null: only for a published post that has a maturity, has earned the next one, and was not dismissed lately. */
export function promotion(input: PromotionInput): Promotion | null {
  if (!input.maturity || input.maturity === "evergreen" || !input.publishedAt) return null;
  if (input.dismissedAt !== null && input.now - input.dismissedAt < DISMISSED_DAYS * DAY) return null;
  const rule = RULES[input.maturity];
  const days = Math.floor((input.now - Date.parse(input.publishedAt)) / DAY);
  if (!Number.isFinite(days) || input.edits < rule.edits || input.backlinks < rule.links || days < rule.days) return null;
  return { to: rule.to, because: `Edited ${plural(input.edits, "time")}, linked from ${plural(input.backlinks, "post")}, ${age(days)}.` };
}
