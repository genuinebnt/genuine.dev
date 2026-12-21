/**
 * Sorting what reviewers said (board A7, X1), the parts that need no model: the comments grouped by the passage they quote or by
 * who wrote them. A comment is matched to its section by the quote it carries, so a group still finds its place after the draft
 * is edited, and nothing is guessed: a quote that is no longer in the draft goes under "Elsewhere".
 */
import type { ReviewComment } from "./authorTools";

export type TriageView = "newest" | "passage" | "reviewer";

export type TriageGroup = { key: string; title: string; subtitle: string; comments: ReviewComment[] };

const flat = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

/** The heading above the first place `anchor` appears in the Markdown, or null when it is not there. */
export function sectionOf(markdown: string, anchor: string): string | null {
  const wanted = flat(anchor);
  if (!wanted) return null;
  const lines = markdown.split("\n");
  let heading: string | null = null;
  let seen = "";
  const starts: { heading: string | null; offset: number }[] = [];
  for (const line of lines) {
    const match = /^#{1,6}\s+(.*)$/.exec(line);
    if (match) heading = match[1].trim();
    starts.push({ heading, offset: seen.length });
    seen += `${flat(line)} `;
  }
  const at = seen.indexOf(wanted);
  if (at < 0) return null;
  let found: string | null = null;
  for (const start of starts) {
    if (start.offset > at) break;
    found = start.heading;
  }
  return found ?? "Opening";
}

const reviewersOf = (comments: ReviewComment[]) => [...new Set(comments.map((comment) => comment.author))];

/** "14 comments from 3 reviewers": the reviewers' own comments, not the owner's replies. */
export function triageSummary(comments: ReviewComment[]): string {
  const theirs = comments.filter((comment) => !comment.from_owner);
  const people = reviewersOf(theirs).length;
  return `${theirs.length} comment${theirs.length === 1 ? "" : "s"} from ${people} reviewer${people === 1 ? "" : "s"}`;
}

/** The reviewers' comments in groups: by the section of the draft they are about (in the draft's order) or by who wrote them. */
export function groupComments(view: Exclude<TriageView, "newest">, comments: ReviewComment[], markdown: string): TriageGroup[] {
  const theirs = comments.filter((comment) => !comment.from_owner);
  const groups = new Map<string, TriageGroup>();
  const add = (key: string, title: string, subtitle: string, comment: ReviewComment) => {
    const group = groups.get(key) ?? { key, title, subtitle, comments: [] };
    group.comments.push(comment);
    groups.set(key, group);
  };
  if (view === "reviewer") {
    for (const comment of theirs) add(comment.author, comment.author, "", comment);
  } else {
    for (const comment of theirs) {
      if (!comment.anchor.trim()) add("whole", "The whole draft", "", comment);
      else {
        const heading = sectionOf(markdown, comment.anchor);
        add(heading ?? "elsewhere", heading ?? "Elsewhere", heading ? "" : "the quoted words are no longer in the draft", comment);
      }
    }
  }
  const order = (group: TriageGroup) => {
    if (view !== "passage") return -group.comments.length;
    if (group.key === "whole") return -1;
    if (group.key === "elsewhere") return Number.MAX_SAFE_INTEGER;
    const at = markdown.indexOf(group.title);
    return at < 0 ? Number.MAX_SAFE_INTEGER - 1 : at;
  };
  return [...groups.values()]
    .map((group) => ({ ...group, subtitle: group.subtitle || `${group.comments.length} comment${group.comments.length === 1 ? "" : "s"} · ${reviewersOf(group.comments).join(", ")}` }))
    .sort((a, b) => order(a) - order(b));
}
