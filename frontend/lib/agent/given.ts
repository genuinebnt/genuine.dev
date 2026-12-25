/**
 * What the model is given besides the question (AGENT-PLAN §41, the Context drawer of docs/redesign/Agent.dc.html): the server
 * records it with each turn, and the owner may take a kind of it out of a conversation.
 */

/** The kinds the owner can take out; the server knows them by the same names. */
export type Removable = "style_sheet" | "memories" | "earlier" | "found";
export type GivenKind = Removable | "page" | "files" | "reply";
export type Given = { kind: GivenKind; count: number; chars: number; names: string[] };

const WORDS: Record<GivenKind, { one: string; many?: (count: number) => string; about: string }> = {
  style_sheet: { one: "Style sheet", about: "your writing rules" },
  memories: { one: "Memories", many: (count) => `Memories (${count})`, about: "what you asked it to remember" },
  earlier: { one: "This conversation", many: (count) => `This conversation (${count})`, about: "earlier questions and answers" },
  found: { one: "What it looked up", many: (count) => `What it looked up (${count})`, about: "results its tools brought back" },
  files: { one: "Files", many: (count) => `Files (${count})`, about: "what you attached, here and just before" },
  reply: { one: "What you replied to", about: "sent with that message only" },
  page: { one: "The page and posts", about: "sent with that message only" },
};
const ORDER = Object.keys(WORDS) as GivenKind[];
/** These go with one message because the owner put them there, so there is nothing to take out of the conversation. */
const SENT_WITH_ONE: readonly GivenKind[] = ["page", "files", "reply"];

/** Sizes are the characters the server counted. The board draws tokens, but only the model's provider can count those. */
const grouped = (count: number) => count.toLocaleString("en-US");
const characters = (count: number) => `${grouped(count)} character${count === 1 ? "" : "s"}`;

/** The total, against the most a message can carry when that is known (`limit` above 0). */
export const totalSize = (chars: number, limit: number) => (limit > 0 ? `${grouped(chars)} of ${characters(limit)}` : characters(chars));

export type GivenRow = { kind: GivenKind; label: string; about: string; size: string | null; names: string[]; out: boolean; removable: boolean };

/** The rows of the drawer: what the last message carried, then what was taken out and could be put back. */
export function rowsOf(given: Given[], leftOut: readonly string[]): GivenRow[] {
  return ORDER.flatMap((kind): GivenRow[] => {
    const item = given.find((one) => one.kind === kind);
    const out = leftOut.includes(kind);
    if (!item && !out) return [];
    const { one, many, about } = WORDS[kind];
    return [{ kind, label: item && many ? many(item.count) : one, about, size: item?.chars ? characters(item.chars) : null, names: item?.names ?? [], out, removable: !SENT_WITH_ONE.includes(kind) }];
  });
}

/** What the limit covers. Files have their own, so their size stays on their row. */
export const totalChars = (given: Given[]) => given.reduce((sum, item) => (item.kind === "files" ? sum : sum + item.chars), 0);

/** `leftOut` with `kind` taken out, or put back when it was out already. */
export const toggled = (leftOut: readonly string[], kind: GivenKind): string[] => (leftOut.includes(kind) ? leftOut.filter((one) => one !== kind) : [...leftOut, kind]);
