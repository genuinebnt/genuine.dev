/**
 * The ⌘K palette's logic (docs/redesign Search board), kept free of React:
 * its state machine, the fusion of the search tiers, and the grouped results.
 */

import type { CodeHit, IndexDocument, SearchResponse } from "../api";
import type { ThreadSummary } from "../agent/threads";
import type { ToolResult } from "../tools";
import type { PaletteCard } from "./cards";
import type { TypeaheadHit } from "./typeahead";

export type Scope = "all" | "post" | "wiki" | "code" | "cmd" | "ask";
/** The tabs that list results. Everything the assistant offers is in "ask" and nowhere else. */
export type ResultScope = Exclude<Scope, "ask">;

/** Why a document is in the results, strongest first. */
export type MatchKind = "title" | "tag" | "text" | "meaning";

// ── State ────────────────────────────────────────────────────────────────────

/** The results the assistant was opened over: their tab and the words searched for, which leaving it returns to. */
type Behind = { scope: ResultScope; query: string };

/** The list of what can be done with the selected row, over the results: its own box and its own selected row. */
type ActionsList = { query: string; selected: number };

export type PaletteState = { open: boolean; query: string; scope: Scope; behind: Behind; selected: number; actions: ActionsList | null; /** A command is asking for its post and time in the search bar. */ scheduling: boolean };

export type PaletteEvent =
  | { type: "open"; scope?: Scope }
  | { type: "close" }
  /** ⌘K: opens the palette, then the selected row's actions, then puts them away. */
  | { type: "toggle" }
  /** Esc: one step back, and out once there is nothing to go back from. */
  | { type: "back" }
  /** Typing, moving and selecting act on the actions while they are listed, else on the results. */
  | { type: "type"; query: string }
  | { type: "scope"; scope: Scope }
  /** The next or previous of the results tabs, wrapping round. */
  | { type: "cycle"; scopes: ResultScope[]; by: 1 | -1 }
  /** The post and the time to publish it at are asked for in the search bar. */
  | { type: "schedule" }
  /** From the results to the assistant, or back. */
  | { type: "toggleAssistant" }
  | { type: "move"; by: number; count: number }
  | { type: "select"; index: number };

export const CLOSED: PaletteState = { open: false, query: "", scope: "all", behind: { scope: "all", query: "" }, selected: 0, actions: null, scheduling: false };

/** The state with `scope` showing. The assistant starts with an empty box; the search it covered comes back with the results. */
function shown(before: PaletteState, scope: Scope): PaletteState {
  const state = { ...before, selected: 0, actions: null };
  if (scope === state.scope) return state;
  if (scope === "ask") return { ...state, scope, query: "", behind: { scope: state.scope as ResultScope, query: state.query } };
  return { ...state, scope, query: state.scope === "ask" ? state.behind.query : state.query };
}

/** The results tab that is showing, or the one behind the assistant. */
const resultScope = (state: PaletteState): ResultScope => (state.scope === "ask" ? state.behind.scope : state.scope);

/** Row `by` further on in a list of `count`, stopping at either end. */
const moved = (from: number, by: number, count: number) => Math.max(0, Math.min(from + by, count - 1));

export function paletteReducer(state: PaletteState, event: PaletteEvent): PaletteState {
  switch (event.type) {
    case "open":
      return shown({ ...CLOSED, open: true }, event.scope ?? "all");
    case "close":
      return CLOSED;
    case "toggle":
      if (!state.open) return { ...CLOSED, open: true };
      if (state.scheduling) return state;
      return { ...state, actions: state.actions ? null : { query: "", selected: 0 } };
    case "back":
      if (state.actions) return { ...state, actions: null };
      if (state.scheduling) return { ...state, scheduling: false };
      if (state.scope === "ask") return shown(state, state.behind.scope);
      return state.query ? { ...state, query: "", selected: 0 } : CLOSED;
    case "type":
      return state.actions ? { ...state, actions: { query: event.query, selected: 0 } } : { ...state, query: event.query, selected: 0 };
    case "scope":
      return shown(state, event.scope);
    case "cycle": {
      const at = event.scopes.indexOf(resultScope(state));
      return shown(state, event.scopes[(at + event.by + event.scopes.length) % event.scopes.length]);
    }
    case "schedule":
      return { ...state, scheduling: true, actions: null };
    case "toggleAssistant":
      return shown(state, state.scope === "ask" ? state.behind.scope : "ask");
    case "move":
      return state.actions
        ? { ...state, actions: { ...state.actions, selected: moved(state.actions.selected, event.by, event.count) } }
        : { ...state, selected: moved(state.selected, event.by, event.count) };
    case "select":
      return state.actions ? { ...state, actions: { ...state.actions, selected: event.index } } : { ...state, selected: event.index };
  }
}

// ── Fusion ───────────────────────────────────────────────────────────────────

export type RankedMatch = { slug: string; match: MatchKind };

/** Reciprocal rank fusion's damping: a hit's weight in one list is 1 / (K + rank). */
const RRF_K = 60;
const STRENGTH: Record<MatchKind, number> = { title: 3, tag: 2, text: 1, meaning: 0 };

/**
 * Merges ranked lists into one by reciprocal rank fusion: a document found by
 * several tiers rises. Each keeps the strongest reason any tier found it for.
 */
export function fuse(lists: RankedMatch[][]): RankedMatch[] {
  const fused = new Map<string, { score: number; match: MatchKind }>();
  for (const list of lists) {
    list.forEach(({ slug, match }, rank) => {
      const entry = fused.get(slug) ?? { score: 0, match };
      entry.score += 1 / (RRF_K + rank + 1);
      if (STRENGTH[match] > STRENGTH[entry.match]) entry.match = match;
      fused.set(slug, entry);
    });
  }
  return [...fused.entries()]
    .sort(([, a], [, b]) => b.score - a.score || STRENGTH[b.match] - STRENGTH[a.match])
    .map(([slug, { match }]) => ({ slug, match }));
}

// ── Results ──────────────────────────────────────────────────────────────────

/** What the assistant offers to do, in display order: listed only once the reader goes to it. */
const ASSISTANT_SECTIONS = [
  { section: "agent", label: "On this page" },
  { section: "next", label: "What should I do next?" },
] as const;

/** Where every other command is listed among the results, in display order. */
const RESULT_SECTIONS = [
  { section: "change", label: "Publishing" },
  { section: "workflows", label: "Routines" },
  { section: "page", label: "This page" },
  { section: "headings", label: "On this page" },
  { section: "go", label: "Go to" },
  { section: "read", label: "Reading" },
  { section: "author", label: "Author" },
  { section: "settings", label: "Settings" },
  { section: "site", label: "Site" },
] as const;
export type CommandSection = (typeof ASSISTANT_SECTIONS | typeof RESULT_SECTIONS)[number]["section"];

const isAssistants = (command: Command) => ASSISTANT_SECTIONS.some(({ section }) => section === command.section);

export type Command = {
  id: string;
  section: CommandSection;
  label: string;
  /** Other words that find it: "dark" finds "Toggle theme". */
  keywords?: string[];
  sub?: string;
  /** What the group is called when this command opens it, for a group whose name depends on the page ("On this post"). */
  sectionLabel?: string;
  /** The keys that do the same thing outside the palette. */
  keys?: string;
  /** Offered only once a search finds it, not in the list before anything is typed. */
  typedOnly?: boolean;
  /** Works inside the palette, which stays open for it. */
  stays?: boolean;
  run: () => void;
};

export type PaletteItem =
  | { type: "doc"; doc: IndexDocument; match: MatchKind | null; snippet: string | null }
  | { type: "code"; hit: CodeHit; doc: IndexDocument | undefined }
  | { type: "tag"; tag: string; count: number }
  | { type: "command"; command: Command }
  | { type: "tool"; tool: ToolResult }
  | { type: "chat"; chat: ThreadSummary }
  /** The conversation the assistant was left at, with a few words about how it stands. */
  | { type: "kept"; title: string; sub: string }
  | { type: "card"; card: PaletteCard };

/** `found` is set where the group shows only the first few of what was found. */
export type PaletteGroup = { key: string; label: string; items: PaletteItem[]; found?: number };

/** `more` heads what the server adds to a kind whose first rows already stand further up. */
const KIND_GROUPS: { kind: string; label: string; more: string }[] = [
  { kind: "post", label: "Posts", more: "More posts" },
  { kind: "wiki", label: "Wiki", more: "More from the wiki" },
  { kind: "page", label: "Pages", more: "More pages" },
];

/** In "All", each group shows a few; a scope of its own shows more. */
const CAP_IN_ALL = 5;
const CAP_IN_SCOPE = 12;
/** Before anything is typed, each kind shows its latest few. */
const LATEST_IN_ALL = 3;
/** As many as ⌥1 to ⌥9 reach. */
const EARLIER_CHATS = 9;

export type DocFilter = { kind: string | null; tag: string | null; since: string | null };

export const NO_FILTER: DocFilter = { kind: null, tag: null, since: null };

export type GroupInput = {
  /** The words to search for, with any recognised prefix or phrase already taken out. */
  query: string;
  filter?: DocFilter;
  /** Slugs the reader opened from here before, most frecent first; listed while the box is empty. */
  recentDocs?: string[];
  /** Ids of commands run before, most frecent first. */
  recentCommands?: string[];
  /** What the owner pinned (`doc:<slug>`, `cmd:<id>`), newest first; listed above everything while the box is empty. */
  pinned?: string[];
  /** Every command, so a pinned one that waits for a search (`typedOnly`) can still be listed. */
  pinnable?: Command[];
  scope: Scope;
  /** The type-ahead index's documents, newest first. */
  documents: IndexDocument[];
  typeahead: TypeaheadHit[];
  /** Title and tag matches that came after rows were already listed for these words; added below, like the server's. */
  lateTypeahead?: TypeaheadHit[];
  tags: { tag: string; count: number }[];
  /** `null` until the server has answered for this query. */
  server: SearchResponse | null;
  /** Already filtered to the query. */
  commands: Command[];
  /** The owner's earlier conversations, listed in the assistant. */
  chats?: ThreadSummary[];
  kept?: Extract<PaletteItem, { type: "kept" }> | null;
  /** What the utilities made of the text: answers above the results, or below the documents for command-like text. */
  tools?: { results: ToolResult[]; forced: boolean; commandLike: boolean } | null;
};

function inScope(scope: Scope, kind: string): boolean {
  return scope === "all" || scope === kind;
}

function passesFilter(doc: IndexDocument, filter: DocFilter): boolean {
  if (filter.kind && doc.kind !== filter.kind) return false;
  if (filter.tag && !doc.tags.some((tag) => tag.toLowerCase() === filter.tag)) return false;
  return !filter.since || (doc.date !== null && doc.date.slice(0, 10) >= filter.since);
}

/** At most `limit` of the listed ids, in that order, as the things they name. */
function pick<T>(ids: string[] | undefined, byId: Map<string, T>, limit: number): T[] {
  return (ids ?? []).flatMap((id) => byId.get(id) ?? []).slice(0, limit);
}

/** One group for each of `sections` that has a command in `commands`. */
function commandGroups(sections: typeof ASSISTANT_SECTIONS | typeof RESULT_SECTIONS, commands: Command[]): PaletteGroup[] {
  return sections.flatMap(({ section, label }): PaletteGroup[] => {
    const own = commands.filter((command) => command.section === section);
    return own.length === 0 ? [] : [{ key: `cmd-${section}`, label: own[0].sectionLabel ?? label, items: own.map((command) => ({ type: "command", command })) }];
  });
}

type DocItem = Extract<PaletteItem, { type: "doc" }>;

/** The first `room` of a group's items, and how many there are when that leaves some out. */
const firstOf = (items: PaletteItem[], room: number) => (items.length > room ? { items: items.slice(0, room), found: items.length } : { items });

/**
 * `groups` with what was found later added below them. The server answers half a second after the browser's own matches are
 * on screen, so it only ever adds rows underneath: one that moved would leave Enter opening something else.
 */
function withLater(groups: PaletteGroup[], later: DocItem[], code: PaletteItem[], cap: number): PaletteGroup[] {
  const all = groups.filter((group) => group.items.length > 0);
  for (const { kind, label, more } of KIND_GROUPS) {
    const added = later.filter((item) => item.doc.kind === kind);
    if (added.length === 0) continue;
    const at = all.findIndex((group) => group.key === kind);
    if (at === -1) {
      all.push({ key: kind, label, ...firstOf(added, cap) });
      continue;
    }
    const shown = all[at];
    const total = (shown.found ?? shown.items.length) + added.length;
    if (at === all.length - 1 || shown.items.length >= cap) all[at] = { ...shown, items: [...shown.items, ...added].slice(0, cap), ...(total > cap && { found: total }) };
    else all.push({ key: `${kind}-more`, label: more, ...firstOf(added, cap - shown.items.length) });
  }
  if (code.length > 0) all.push({ key: "code", label: "Code", ...firstOf(code, cap) });
  return all;
}

/** The palette's result groups, in display order, empty groups left out. */
export function buildGroups(input: GroupInput): PaletteGroup[] {
  const { scope, server } = input;
  if (scope === "ask") {
    const earlier = (input.chats ?? []).slice(0, EARLIER_CHATS).map((chat): PaletteItem => ({ type: "chat", chat }));
    return [...(input.kept ? [{ key: "kept", label: "Go on where you were", items: [input.kept] }] : []), ...commandGroups(ASSISTANT_SECTIONS, input.commands), ...(earlier.length > 0 ? [{ key: "earlier", label: "Earlier", items: earlier }] : [])];
  }
  const commands = input.commands.filter((command) => !isAssistants(command));
  const filter = input.filter ?? NO_FILTER;
  const filtered = filter.kind !== null || filter.tag !== null || filter.since !== null;
  const typed = input.query.trim().length > 0;
  const cap = scope !== "all" || filtered ? CAP_IN_SCOPE : typed ? CAP_IN_ALL : LATEST_IN_ALL;
  const bySlug = new Map(input.documents.map((doc) => [doc.slug, doc]));

  const snippets = new Map<string, string>();
  for (const hit of server?.meaning ?? []) snippets.set(hit.slug, hit.passage);
  for (const hit of server?.text ?? []) if (hit.snippet) snippets.set(hit.slug, hit.snippet);
  const docItems = (matches: { slug: string; match: MatchKind | null }[]): DocItem[] =>
    matches.flatMap(({ slug, match }): DocItem[] => {
      const doc = bySlug.get(slug);
      return doc && inScope(scope, doc.kind) && passesFilter(doc, filter) ? [{ type: "doc", doc, match, snippet: snippets.get(slug) ?? null }] : [];
    });
  // Before anything is typed, every document: newest first already, and the per-group cap keeps each kind's latest.
  const docs = docItems(typed ? input.typeahead.map((hit) => ({ slug: hit.id, match: hit.field })) : input.documents.map(({ slug }) => ({ slug, match: null })));
  const shown = new Set(docs.map((item) => item.doc.slug));
  const later = typed
    ? docItems(
        fuse([
          (input.lateTypeahead ?? []).map((hit): RankedMatch => ({ slug: hit.id, match: hit.field })),
          (server?.text ?? []).map((hit): RankedMatch => ({ slug: hit.slug, match: hit.title_match ? "title" : "text" })),
          (server?.meaning ?? []).map((hit): RankedMatch => ({ slug: hit.slug, match: "meaning" })),
        ]),
      ).filter((item) => !shown.has(item.doc.slug))
    : [];

  const groups: PaletteGroup[] = [];
  const toolGroup: PaletteGroup | null = input.tools
    ? { key: "tool", label: input.tools.commandLike ? "Tools" : "Result", items: input.tools.results.map((tool): PaletteItem => ({ type: "tool", tool })) }
    : null;
  // A leading "=" asks for the utilities alone.
  if (toolGroup && input.tools?.forced) return [toolGroup];
  if (toolGroup && !input.tools?.commandLike) groups.push(toolGroup);
  if (!typed && !filtered && scope === "all") {
    const commandById = new Map((input.pinnable ?? input.commands).map((c) => [c.id, c]));
    const pins = (input.pinned ?? []).flatMap((id): PaletteItem[] => {
      const doc = id.startsWith("doc:") ? bySlug.get(id.slice(4)) : undefined;
      const command = id.startsWith("cmd:") ? commandById.get(id.slice(4)) : undefined;
      return doc ? [{ type: "doc", doc, match: null, snippet: null }] : command ? [{ type: "command", command }] : [];
    });
    groups.push({ key: "pinned", label: "Pinned", items: pins });
    const recent: PaletteItem[] = [
      ...pick(input.recentDocs, bySlug, 4).map((doc): PaletteItem => ({ type: "doc", doc, match: null, snippet: null })),
      ...pick(input.recentCommands, new Map(commands.map((c) => [c.id, c])), 3).map(
        (command): PaletteItem => ({ type: "command", command }),
      ),
    ];
    groups.push({ key: "recent", label: "Recent", items: recent });
  }
  groups.push(...KIND_GROUPS.map(({ kind, label }) => ({ key: kind, label, ...firstOf(docs.filter((item) => item.doc.kind === kind), cap) })));
  if (typed && !filtered && scope === "all") {
    groups.push({ key: "tag", label: "Tags", items: input.tags.slice(0, 3).map((t) => ({ type: "tag", ...t })) });
  }
  // Text that starts like a command ("hash map") must not push the documents it may mean off the top.
  if (toolGroup && input.tools?.commandLike && scope === "all") groups.push(toolGroup);
  if ((scope === "all" || scope === "cmd") && !filtered) {
    groups.push(...commandGroups(RESULT_SECTIONS, commands).map((group) => (scope === "cmd" ? group : { ...group, ...firstOf(group.items, cap) })));
  }
  // What the owner pinned leads, then the posts a publishing verb was typed for.
  const lead = (group: PaletteGroup) => (group.key === "pinned" ? 0 : group.key === "cmd-change" ? 1 : 2);
  const code = typed && !filtered && (scope === "all" || scope === "code") ? (server?.code ?? []).map((hit): PaletteItem => ({ type: "code", hit, doc: bySlug.get(hit.slug) })) : [];
  return withLater(groups.sort((a, b) => lead(a) - lead(b)), later, code, cap);
}

/** A number of results, and whether it stops at what a tab lists while more were found. */
export type Tally = { count: number; more: boolean };

const tally = (groups: PaletteGroup[]): Tally => ({
  count: groups.reduce((sum, group) => sum + group.items.length, 0),
  more: groups.some((group) => group.found !== undefined),
});

/** "7", or "12+" where a tab lists the first twelve. */
export const tallyText = ({ count, more }: Tally): string => (more ? `${count}+` : `${count}`);

/**
 * How many rows each scope would list for the typed text. "All" is everything found, not the few of each kind it
 * shows, so it is never less than the tabs beside it.
 */
export function scopeCounts(input: GroupInput): Record<ResultScope, Tally> {
  const rows = (scope: ResultScope, own: (key: string) => boolean) => buildGroups({ ...input, scope }).filter((group) => own(group.key));
  const post = rows("post", (key) => key === "post");
  const wiki = rows("wiki", (key) => key === "wiki");
  const code = rows("code", (key) => key === "code");
  const cmd = rows("cmd", (key) => key.startsWith("cmd-"));
  const elsewhere = rows("all", (key) => scopeOfGroup(key) === null);
  return { all: tally([...post, ...wiki, ...code, ...cmd, ...elsewhere]), post: tally(post), wiki: tally(wiki), code: tally(code), cmd: tally(cmd) };
}

/** The tab that lists all of a group the first few of which stand under "All". */
export function scopeOfGroup(key: string): ResultScope | null {
  const [kind] = key.split("-");
  return kind === "post" || kind === "wiki" || kind === "code" || kind === "cmd" ? kind : null;
}

/** The commands `filter` (`/` settings, `@` series) names, in the order given. */
export function commandsFor(commands: Command[], filter: "settings" | "series" | null): Command[] {
  if (filter === "settings") return commands.filter((command) => command.section === "settings");
  if (filter === "series") return commands.filter((command) => command.id.startsWith("series-"));
  return commands;
}

/** Every tag across the documents, with how many documents carry it. */
export function tagCounts(documents: IndexDocument[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const doc of documents) for (const tag of doc.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count);
}

/** The topics the matched documents belong to, with how many of the results each has (board 42, M451); only topics with a hit appear. */
export function topicHits(groups: PaletteGroup[], topicOf: (doc: IndexDocument) => string): { topic: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const group of groups) {
    for (const item of group.items) {
      if (item.type !== "doc") continue;
      const topic = topicOf(item.doc);
      if (topic) counts.set(topic, (counts.get(topic) ?? 0) + 1);
    }
  }
  return [...counts].map(([topic, count]) => ({ topic, count })).sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));
}

/** The groups narrowed to the documents of one topic; commands, tools and tags go, as they have no topic. */
export function onlyTopic(groups: PaletteGroup[], topic: string, topicOf: (doc: IndexDocument) => string): PaletteGroup[] {
  return groups
    .map(({ key, label, items }) => ({ key, label, items: items.filter((item) => item.type === "doc" && topicOf(item.doc) === topic) }))
    .filter((group) => group.items.length > 0);
}
