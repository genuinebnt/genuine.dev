import type { SeriesRecord } from "../series";
import type { AdminItem } from "../admin/types";
import { parseIsoDate } from "../calendar";
import { formatDay } from "../dates";
import { parseWhen } from "../naturalDate";

/** A post or a series a conversation can be about. */
export type ChatSubject = { of: "document" | "series"; slug: string; title: string };

/** One thing asked of the conversations besides words. Each also has a typed form ("has:drawing"), which is its identity. */
export type ChatFilter =
  | ({ key: "in" } & ChatSubject)
  | { key: "has"; what: keyof typeof HAS }
  | { key: "is"; what: keyof typeof IS }
  /** Asked in the last so many days. */
  | { key: "last"; days: number }
  /** Asked on a day, from it on, or before it. */
  | { key: "on" | "after" | "before"; day: string };

export type ChatSearch = { words: string; filters: ChatFilter[] };

const HAS = { drawing: "a drawing", code: "code", file: "a file", link: "a link", change: "a change it made" } as const;
const IS = { liked: "liked", wrong: "marked wrong", waiting: "waiting for you" } as const;
const LAST_DAYS = [7, 30];

const isKey = <T extends object>(names: T, name: string): name is keyof T & string => Object.hasOwn(names, name);

/** How the filter is typed. */
export function typedForm(filter: ChatFilter): string {
  if (filter.key === "in") return `in:${filter.slug}`;
  if (filter.key === "last") return `after:${filter.days}d`;
  return `${filter.key}:${"day" in filter ? filter.day : filter.what}`;
}

/** The filter in words: a small word for what it asks, and its own name. */
export function filterWords(filter: ChatFilter): { ask: string; name: string } {
  switch (filter.key) {
    case "in":
      return { ask: "in", name: filter.title };
    case "has":
      return { ask: "has", name: HAS[filter.what] };
    case "is":
      return { ask: "is", name: IS[filter.what] };
    case "last":
      return { ask: "from", name: `the last ${filter.days} days` };
    default:
      return { ask: filter.key === "after" ? "since" : filter.key, name: formatDay(filter.day, { year: "auto" }) };
  }
}

/** The posts and series, the ones last worked on first. */
export function chatSubjects(posts: AdminItem[], series: Pick<SeriesRecord, "slug" | "name">[]): ChatSubject[] {
  const newest = [...posts].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return [
    ...newest.map((post): ChatSubject => ({ of: "document", slug: post.slug, title: post.title })),
    ...series.map((one): ChatSubject => ({ of: "series", slug: one.slug, title: one.name })),
  ];
}

export type FilterOffer = { filter: ChatFilter; /** The heading it stands under. */ group: string };

const KEYS = ["in", "has", "is", "after", "before", "on"] as const;
type Key = (typeof KEYS)[number];

/** The filter being typed at the end of `query`: "in:" and the days take spaces, so they run to the end. */
function typing(query: string): { before: string; key: Key; rest: string } | null {
  const match = /(^|\s)(in|has|is|after|before|on):([^:]*)$/i.exec(query);
  if (!match) return null;
  return { before: query.slice(0, match.index), key: match[2].toLowerCase() as Key, rest: match[3].trim().toLowerCase() };
}

/** The most posts and series offered at once: a few while nothing says which, more once they were asked for. */
const [FEW_SUBJECTS, SUBJECTS] = [3, 8];

const startsAWord = (text: string, typed: string) => ` ${text.toLowerCase()}`.includes(` ${typed}`);

function subjectOffers(subjects: ChatSubject[], typed: string, most: number): FilterOffer[] {
  const asWords = typed.replaceAll("-", " ");
  const named = subjects.filter(({ title, slug }) => startsAWord(title, typed) || startsAWord(slug.replaceAll("-", " "), asWords));
  return named.slice(0, most).map((subject) => ({ group: "In a post or series", filter: { key: "in", ...subject } }));
}

function dayOffer(key: "on" | "after" | "before", typed: string, now: Date): FilterOffer[] {
  const day = typed && parseWhen(typed, now, "back")?.date;
  return day ? [{ group: "Date", filter: { key, day } }] : [];
}

const HAS_OFFERS = Object.keys(HAS).map((what): FilterOffer => ({ group: "Has", filter: { key: "has", what: what as keyof typeof HAS } }));
const IS_OFFERS = Object.keys(IS).map((what): FilterOffer => ({ group: "Is", filter: { key: "is", what: what as keyof typeof IS } }));
const LAST_OFFERS = LAST_DAYS.map((days): FilterOffer => ({ group: "Date", filter: { key: "last", days } }));

/**
 * The filters that go with what is typed: after "has:" those of that kind, after a word those whose name has it, and with an empty
 * field all of them. One already chosen is not offered again.
 */
export function filterOffers(query: string, chosen: ChatFilter[], subjects: ChatSubject[], now: Date): FilterOffer[] {
  const taken = new Set(chosen.map(typedForm));
  const free = (offers: FilterOffer[]) => offers.filter(({ filter }) => !taken.has(typedForm(filter)));
  const open = typing(query);
  if (open) {
    const { key, rest } = open;
    const named = (offers: FilterOffer[]) => free(offers).filter(({ filter }) => !rest || typedForm(filter).startsWith(`${key}:${rest}`) || startsAWord(filterWords(filter).name, rest));
    if (key === "in") return free(subjectOffers(subjects, rest, SUBJECTS));
    if (key === "has") return named(HAS_OFFERS);
    if (key === "is") return named(IS_OFFERS);
    const last = key === "after" ? named(LAST_OFFERS) : [];
    return last.length > 0 ? last : free(dayOffer(key, rest, now));
  }
  const fixed = free([...HAS_OFFERS, ...IS_OFFERS, ...LAST_OFFERS]);
  if (!query.trim()) return [...free(subjectOffers(subjects, "", FEW_SUBJECTS)), ...fixed];
  const word = query.toLowerCase().split(/\s+/).at(-1) ?? "";
  // One letter starts a word of nearly every name.
  if (word.length < 2) return [];
  const names = fixed.filter(({ filter }) => typedForm(filter).startsWith(word) || startsAWord(filterWords(filter).name, word));
  return [...free(subjectOffers(subjects, word, FEW_SUBJECTS)), ...names];
}

/** Whether a filter is being typed by its key, so Enter means the first one offered. */
export const typesAFilter = (query: string): boolean => typing(query) !== null;

/** What is left of `query` once the filter typed at its end was taken. */
export const withoutTyped = (query: string): string => typing(query)?.before.trimEnd() ?? query.replace(/\S+$/, "").trimEnd();

/** The words to look for: what is typed, without a filter that is still being typed. */
export function wordsToFind(query: string, offers: FilterOffer[]): string {
  const open = typing(query);
  return (open && (open.rest === "" || offers.length > 0) ? open.before : query).trim();
}

/** `chosen` with `filter` too. A time takes the place of the one it cannot hold together with. */
export function withFilter(chosen: ChatFilter[], filter: ChatFilter): ChatFilter[] {
  const starts = (one: ChatFilter) => one.key === "last" || one.key === "after";
  const isTime = (one: ChatFilter) => "day" in one || one.key === "last";
  const gives = (one: ChatFilter) => {
    if (typedForm(one) === typedForm(filter)) return true;
    if (!isTime(one) || !isTime(filter)) return false;
    return one.key === "on" || filter.key === "on" || one.key === filter.key || (starts(one) && starts(filter));
  };
  return [...chosen.filter((one) => !gives(one)), filter];
}

/** Filters typed out in full and ended with a space ("has:code is:wrong "), taken out of the text. */
export function takeTyped(query: string, subjects: ChatSubject[]): { filters: ChatFilter[]; rest: string } {
  const filters: ChatFilter[] = [];
  const rest = query.replace(/(^|\s)(in|has|is|after):(\S+)(?=\s)/gi, (typed, _space, key: string, name: string) => {
    const filter = readFilter(key.toLowerCase(), name.toLowerCase(), subjects);
    if (!filter) return typed;
    filters.push(filter);
    return "";
  });
  return { filters, rest: filters.length > 0 ? rest.trimStart() : query };
}

function readFilter(key: string, name: string, subjects: ChatSubject[]): ChatFilter | null {
  if (key === "has") return isKey(HAS, name) ? { key, what: name } : null;
  if (key === "is") return isKey(IS, name) ? { key, what: name } : null;
  if (key === "in") {
    const subject = subjects.find(({ slug }) => slug === name);
    return subject ? { key, ...subject } : null;
  }
  const days = /^([1-9]\d{0,3})d$/.exec(name);
  return days ? { key: "last", days: Number(days[1]) } : null;
}

const dayStart = (iso: string, daysOn = 0): number => {
  const { year, month, day } = parseIsoDate(iso) ?? { year: NaN, month: 1, day: 1 };
  return new Date(year, month - 1, day + daysOn).getTime();
};

/** The search as the address of the list asks for it. */
export function searchParams({ words, filters }: ChatSearch, now: Date): Record<string, string> {
  const params: Record<string, string> = {};
  const add = (name: string, value: string) => (params[name] = params[name] ? `${params[name]},${value}` : value);
  if (words.trim()) params.q = words.trim();
  for (const filter of filters) {
    if (filter.key === "in") add("in", `${filter.of}:${filter.slug}`);
    else if (filter.key === "has") add("has", filter.what);
    else if (filter.key === "is") add("is", filter.what);
    else if (filter.key === "last") params.after = String(new Date(now.getFullYear(), now.getMonth(), now.getDate() - filter.days + 1).getTime());
    else {
      if (filter.key !== "before") params.after = String(dayStart(filter.day));
      if (filter.key !== "after") params.before = String(dayStart(filter.day, filter.key === "on" ? 1 : 0));
    }
  }
  return params;
}

/** "No chat has all of this: in Why queues stall, has a drawing “retry”." */
export function nothingFound({ words, filters }: ChatSearch): string {
  if (filters.length === 0) return `Nothing matches “${words}”.`;
  const asked = filters.map((filter) => Object.values(filterWords(filter)).join(" ")).join(", ");
  return `No chat has all of this: ${asked}${words ? ` “${words}”` : ""}.`;
}
