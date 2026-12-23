/**
 * The live facts ⌘K opens on (docs/redesign/Refresh54-Palette-one-window.html): what is next, who is reading and what waits for the
 * owner; for a reader, where they stopped and what is new. Never a suggestion of the assistant's. Each can be hidden, in this
 * browser, and shown again.
 */

import type { AdminNotificationList } from "../admin/types";
import type { Readers } from "../admin/analytics";
import { compactNumber } from "../admin/analytics";
import { groupTitle, splitNotifications, timeAgo } from "../admin/notifications";
import type { IndexDocument } from "../api";
import { formatDateTime } from "../dates";
import type { StartedDocument } from "../readHistory";

export type CardId = "next" | "readers" | "waiting" | "continue" | "newest";

export type PaletteCard = {
  id: CardId;
  /** What it is about, over the fact itself. */
  label: string;
  title: string;
  sub: string;
  /** Where it leads; null opens the bell, where what waits is answered. */
  href: string | null;
  /** How far the reader got, drawn as a bar. */
  percent?: number;
};

export const CARD_NAMES: Record<CardId, string> = { next: "Next up", readers: "Readers", waiting: "Waiting for you", continue: "Continue reading", newest: "Newest post" };

const MOST = 3;

function difference(now: number, before: number | null): string {
  if (before === null) return "in the last 24 hours";
  const by = now - before;
  return by === 0 ? "the same as the day before" : `${compactNumber(Math.abs(by))} ${by > 0 ? "more" : "fewer"} than the day before`;
}

export function ownerCards(notices: AdminNotificationList | null, readers: Readers | null, now: Date): PaletteCard[] {
  const cards: PaletteCard[] = [];
  const next = notices?.next_scheduled;
  if (next) cards.push({ id: "next", label: CARD_NAMES.next, title: next.title, sub: formatDateTime(next.scheduled_at, { weekday: "short", local: true }), href: `/admin/edit/${next.slug}` });
  const visitors = readers?.has_views ? readers.kpis.visitors : null;
  if (visitors) cards.push({ id: "readers", label: "Readers, 24 hours", title: compactNumber(visitors.value), sub: difference(visitors.value, visitors.previous), href: "/admin/analytics" });
  const waiting = notices ? splitNotifications(notices.items).needsYou : [];
  if (waiting.length > 0) {
    const oldest = waiting.reduce((a, b) => (a.latest.created_at < b.latest.created_at ? a : b));
    const only = waiting.length === 1;
    cards.push({ id: "waiting", label: CARD_NAMES.waiting, title: only ? groupTitle(waiting[0]) : `${waiting.length} things`, sub: only ? timeAgo(oldest.latest.created_at, now) : `the oldest ${timeAgo(oldest.latest.created_at, now)}`, href: only ? waiting[0].latest.href : null });
  }
  return cards;
}

export function readerCards(documents: IndexDocument[], started: StartedDocument[]): PaletteCard[] {
  const bySlug = new Map(documents.map((doc) => [doc.slug, doc]));
  const cards: PaletteCard[] = [];
  const last = started.find(({ slug }) => bySlug.has(slug));
  if (last) {
    const doc = bySlug.get(last.slug) as IndexDocument;
    const left = Math.max(1, Math.round((doc.reading_min * (100 - last.percent)) / 100));
    cards.push({ id: "continue", label: CARD_NAMES.continue, title: doc.title, sub: `${left} min left`, href: doc.href, percent: last.percent });
  }
  // The index comes newest first.
  const newest = documents.find((doc) => doc.kind === "post" && doc.slug !== last?.slug);
  if (newest) cards.push({ id: "newest", label: CARD_NAMES.newest, title: newest.title, sub: `${newest.reading_min} min`, href: newest.href });
  return cards;
}

export const shownCards = (cards: PaletteCard[], hidden: readonly CardId[]): PaletteCard[] => cards.filter(({ id }) => !hidden.includes(id)).slice(0, MOST);

const KEY = "genuine:palette-cards-hidden";

export function readHiddenCards(): CardId[] {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(stored) ? stored.filter((id): id is CardId => typeof id === "string" && id in CARD_NAMES) : [];
  } catch {
    return [];
  }
}

export function writeHiddenCards(hidden: readonly CardId[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(hidden));
  } catch {
    // Storage blocked (private mode): the choice lasts until the page is closed.
  }
}
