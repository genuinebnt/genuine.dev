import { DEFAULT_QUERY, type Kind, type Length, type ReadState, type Sort, type WritingQuery } from "../../lib/writing";

type Group<K extends keyof WritingQuery, V extends string> = { name: string; key: K; options: [V, string][] };

/** The filter groups both the desktop bar and the phone sheet offer, in the order they are drawn. */
export const FILTER_GROUPS: [Group<"state", ReadState>, Group<"length", Length>, Group<"kind", Kind>, Group<"sort", Sort>] = [
  { name: "Read state", key: "state", options: [["all", "All"], ["unread", "Unread"], ["started", "Started"], ["read", "Read"], ["saved", "Saved"]] },
  { name: "Minutes", key: "length", options: [["short", "<8m"], ["any", "any"], ["long", "15m+"]] },
  { name: "Show", key: "kind", options: [["all", "All"], ["series", "Series"], ["standalone", "Standalone"]] },
  { name: "Sort", key: "sort", options: [["newest", "Newest"], ["oldest", "Oldest"], ["shortest", "Shortest"], ["longest", "Longest"]] },
];

/** How many of the phone sheet's controls are away from their defaults, for the badge on its button. */
export function activeFilterCount(query: WritingQuery): number {
  return FILTER_GROUPS.filter((group) => query[group.key] !== DEFAULT_QUERY[group.key]).length;
}
