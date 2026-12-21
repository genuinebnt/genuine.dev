/**
 * Review comments by theme (board A7, X1): the model groups what reviewers said by meaning, and everything it says is checked
 * here. A comment it does not place goes under "Other", an id it invents is dropped, a comment is shown once, and a group
 * marked as a conflict must hold at least two reviewers. It proposes a fix per theme and never takes a side in a conflict.
 */
import type { AiComposeReq } from "./client";
import type { ReviewComment } from "./authorTools";
import { sectionOf } from "./reviewTriage";

export interface Theme {
  title: string;
  ids: string[];
  /** One sentence the model proposes for the writer; empty when it has none. */
  fix: string;
  /** Two reviewers asked for opposite things. */
  conflict: boolean;
}

export const themeInstruction = () =>
  'You are sorting reviewers\' comments on a technical blog draft. You receive a JSON array of comments {"id","author","section","text"}. Group comments that ask for the same thing or hit the same problem. Answer with ONLY a JSON array of {"title","ids","fix","conflict"}: title is a short sentence naming the problem, ids are the comments in the group, fix is one sentence the writer could act on ("" when you have none), conflict is true only when two different reviewers ask for opposite things, and then fix must be "" because you take no side. Use each id once. Do not invent comments.';

/** The request for the model: the reviewers' comments with the section each is about. */
export function themeRequest(comments: ReviewComment[], markdown: string, title: string): AiComposeReq {
  const items = comments
    .filter((comment) => !comment.from_owner)
    .map((comment) => ({ id: comment.id, author: comment.author, section: comment.anchor ? sectionOf(markdown, comment.anchor) ?? "" : "", text: comment.body }));
  return {
    instruction: themeInstruction(),
    selection: JSON.stringify(items),
    before: "",
    after: "",
    document: "",
    meta: { title, summary: "", tags: [], kind: "", series: "" },
    text_only: true,
  };
}

function jsonArray(answer: string): unknown {
  const start = answer.indexOf("[");
  const end = answer.lastIndexOf("]");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(answer.slice(start, end + 1));
  } catch {
    return null;
  }
}

/** The model's grouping, kept only as far as it is true of these comments; null when the answer was not a list. */
export function parseThemes(answer: string, comments: ReviewComment[]): Theme[] | null {
  const list = jsonArray(answer);
  if (!Array.isArray(list)) return null;
  const theirs = comments.filter((comment) => !comment.from_owner);
  const byId = new Map(theirs.map((comment) => [comment.id, comment]));
  const placed = new Set<string>();
  const themes: Theme[] = [];
  for (const item of list) {
    if (typeof item !== "object" || item === null) continue;
    const { title, ids, fix, conflict } = item as { title?: unknown; ids?: unknown; fix?: unknown; conflict?: unknown };
    if (typeof title !== "string" || !title.trim() || !Array.isArray(ids)) continue;
    const own = ids.filter((id): id is string => typeof id === "string" && byId.has(id) && !placed.has(id));
    if (own.length === 0) continue;
    own.forEach((id) => placed.add(id));
    const reviewers = new Set(own.map((id) => byId.get(id)?.author));
    const isConflict = conflict === true && reviewers.size >= 2;
    themes.push({ title: title.trim(), ids: own, fix: isConflict || typeof fix !== "string" ? "" : fix.trim(), conflict: isConflict });
  }
  const left = theirs.filter((comment) => !placed.has(comment.id)).map((comment) => comment.id);
  if (left.length > 0) themes.push({ title: "Other", ids: left, fix: "", conflict: false });
  return themes.sort((a, b) => Number(b.conflict) - Number(a.conflict) || b.ids.length - a.ids.length);
}

/** "5 comments · 3 reviewers", the chip on a theme. */
export function themeChip(theme: Theme, comments: ReviewComment[]): string {
  const own = comments.filter((comment) => theme.ids.includes(comment.id));
  const people = new Set(own.map((comment) => comment.author)).size;
  return `${own.length} comment${own.length === 1 ? "" : "s"} · ${people} reviewer${people === 1 ? "" : "s"}`;
}

/** What the reply drafter is told about a comment: the words it quotes ride along, because the draft should answer that place. */
export function replyMaterial(comment: ReviewComment): string {
  return comment.anchor ? `On the passage "${comment.anchor}": ${comment.body}` : comment.body;
}
