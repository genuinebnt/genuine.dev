import type { Kind, Length, ReadState, Sort, WritingQuery } from "../../lib/writing";

type Group<K extends keyof WritingQuery, V extends string> = { name: string; key: K; options: [V, string][] };

/** The phone's filter sheet, group by group, in the order they are drawn. */
export const FILTER_GROUPS: [Group<"state", ReadState>, Group<"length", Length>, Group<"kind", Kind>, Group<"sort", Sort>] = [
  { name: "Show", key: "state", options: [["all", "All"], ["unread", "Unread"], ["started", "Started"], ["read", "Read"], ["saved", "Saved"]] },
  { name: "Time", key: "length", options: [["any", "Any"], ["short", "Under 8 min"], ["long", "15 min or more"]] },
  { name: "Series", key: "kind", options: [["all", "All"], ["series", "In a series"], ["standalone", "Standalone"]] },
  { name: "Order", key: "sort", options: [["newest", "Newest first"], ["oldest", "Oldest first"], ["shortest", "Shortest first"], ["longest", "Longest first"]] },
];
