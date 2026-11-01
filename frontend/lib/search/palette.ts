/**
 * The ⌘K palette's logic (docs/redesign Search board), kept free of React:
 * its state machine, the fusion of the search tiers, and the grouped results.
 */

import type { CodeHit, IndexDocument, SearchResponse } from "../api";
import type { TypeaheadHit } from "./typeahead";

export type Scope = "all" | "post" | "wiki" | "code" | "cmd" | "ask";

/** Why a document is in the results, strongest first. */
export type MatchKind = "title" | "tag" | "text" | "meaning";

// ── State ────────────────────────────────────────────────────────────────────

export type PaletteState = { open: boolean; query: string; scope: Scope; selected: number };

export type PaletteEvent =
  | { type: "open"; scope?: Scope }
  | { type: "close" }
  | { type: "toggle" }
  | { type: "type"; query: string }
  | { type: "scope"; scope: Scope }
  /** ⇥ / ⇧⇥: the next or previous of the scopes on offer, wrapping round. */
  | { type: "cycle"; scopes: Scope[]; by: 1 | -1 }
  | { type: "move"; by: number; count: number }
  | { type: "select"; index: number };

export const CLOSED: PaletteState = { open: false, query: "", scope: "all", selected: 0 };

export function paletteReducer(state: PaletteState, event: PaletteEvent): PaletteState {
  switch (event.type) {
    case "open":
      return { open: true, query: "", scope: event.scope ?? "all", selected: 0 };
    case "close":
      return CLOSED;
    case "toggle":
      return state.open ? CLOSED : { ...CLOSED, open: true };
    case "type":
      return { ...state, query: event.query, selected: 0 };
    case "scope":
      return { ...state, scope: event.scope, selected: 0 };
    case "cycle": {
      const at = event.scopes.indexOf(state.scope);
      const next = (at + event.by + event.scopes.length) % event.scopes.length;
      return { ...state, scope: event.scopes[next], selected: 0 };
    }
    case "move":
      return { ...state, selected: Math.max(0, Math.min(state.selected + event.by, event.count - 1)) };
    case "select":
      return { ...state, selected: event.index };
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

export type Command = {
  id: string;
  label: string;
  sub?: string;
  /** The keys that do the same thing outside the palette. */
  keys?: string;
  /** Offered only once a search finds it, not in the list before anything is typed. */
  typedOnly?: boolean;
  run: () => void;
};

export type PaletteItem =
  | { type: "doc"; doc: IndexDocument; match: MatchKind | null; snippet: string | null }
  | { type: "code"; hit: CodeHit; doc: IndexDocument | undefined }
  | { type: "tag"; tag: string; count: number }
  | { type: "command"; command: Command };

export type PaletteGroup = { key: string; label: string; items: PaletteItem[] };

const KIND_GROUPS: { kind: string; label: string }[] = [
  { kind: "post", label: "Posts" },
  { kind: "wiki", label: "Wiki" },
  { kind: "project", label: "Projects" },
  { kind: "page", label: "Pages" },
];

/** In "All", each group shows a few; a scope of its own shows more. */
const CAP_IN_ALL = 5;
const CAP_IN_SCOPE = 12;
/** Before anything is typed, each kind shows its latest few. */
const LATEST_IN_ALL = 3;

export type GroupInput = {
  query: string;
  scope: Scope;
  /** The type-ahead index's documents, newest first. */
  documents: IndexDocument[];
  typeahead: TypeaheadHit[];
  tags: { tag: string; count: number }[];
  /** `null` until the server has answered for this query. */
  server: SearchResponse | null;
  /** Already filtered to the query. */
  commands: Command[];
};

function inScope(scope: Scope, kind: string): boolean {
  return scope === "all" || scope === kind;
}

/** The palette's result groups, in display order, empty groups left out. */
export function buildGroups(input: GroupInput): PaletteGroup[] {
  const { scope, server } = input;
  const typed = input.query.trim().length > 0;
  const cap = scope !== "all" ? CAP_IN_SCOPE : typed ? CAP_IN_ALL : LATEST_IN_ALL;
  const bySlug = new Map(input.documents.map((doc) => [doc.slug, doc]));

  let docs: PaletteItem[];
  if (!typed) {
    // Newest first already; the per-group cap below keeps each kind's latest.
    docs = input.documents
      .filter((doc) => inScope(scope, doc.kind))
      .map((doc) => ({ type: "doc", doc, match: null, snippet: null }));
  } else {
    const snippets = new Map<string, string>();
    for (const hit of server?.meaning ?? []) snippets.set(hit.slug, hit.passage);
    for (const hit of server?.text ?? []) if (hit.snippet) snippets.set(hit.slug, hit.snippet);
    const fused = fuse([
      input.typeahead.map((hit) => ({ slug: hit.id, match: hit.field })),
      (server?.text ?? []).map((hit) => ({ slug: hit.slug, match: hit.title_match ? "title" : "text" }) as RankedMatch),
      (server?.meaning ?? []).map((hit) => ({ slug: hit.slug, match: "meaning" }) as RankedMatch),
    ]);
    docs = fused.flatMap(({ slug, match }): PaletteItem[] => {
      const doc = bySlug.get(slug);
      return doc && inScope(scope, doc.kind) ? [{ type: "doc", doc, match, snippet: snippets.get(slug) ?? null }] : [];
    });
  }

  const groups: PaletteGroup[] = KIND_GROUPS.map(({ kind, label }) => ({
    key: kind,
    label,
    items: docs.filter((item) => item.type === "doc" && item.doc.kind === kind).slice(0, cap),
  }));
  if (typed && (scope === "all" || scope === "code")) {
    groups.push({
      key: "code",
      label: "Code",
      items: (server?.code ?? []).slice(0, cap).map((hit) => ({ type: "code", hit, doc: bySlug.get(hit.slug) })),
    });
  }
  if (typed && scope === "all") {
    groups.push({ key: "tag", label: "Tags", items: input.tags.slice(0, 3).map((t) => ({ type: "tag", ...t })) });
  }
  if (scope === "all" || scope === "cmd") {
    groups.push({
      key: "cmd",
      label: "Commands",
      items: input.commands.slice(0, scope === "cmd" ? undefined : cap).map((command) => ({ type: "command", command })),
    });
  }
  return groups.filter((group) => group.items.length > 0);
}

/** Every tag across the documents, with how many documents carry it. */
export function tagCounts(documents: IndexDocument[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const doc of documents) for (const tag of doc.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count);
}
