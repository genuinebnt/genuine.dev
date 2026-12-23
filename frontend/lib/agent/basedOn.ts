import { ownerFetch } from "../auth/session";
import { AgentRefused } from "./client";
import { stepLabel } from "./steps";

/** One thing a run had read that the owner did not write, as the server names it (`infra/agent/based_on.rs`). */
export type Source =
  | { kind: "page"; title: string; url: string }
  | { kind: "comment"; by: string; words: string }
  | { kind: "file"; name: string }
  | { kind: "imported_draft"; slug: string }
  | { kind: "earlier_answer" }
  | { kind: "given_text" }
  | { kind: "lookup"; tool: string; args: unknown }
  | { kind: "unreadable" };

/** Which suggestion is asked about: the run that made it and when, as far as the asker knows. */
export type Asker = {
  run: string;
  /** When a suggestion that waits elsewhere was made; the run may have read more since. */
  asked_at?: string;
  /** How far a run on screen has come: what it had read is asked again once it has done more. */
  steps?: number;
};

/** How each kind is counted, in the order they are named. */
const COUNTED: Record<Source["kind"], (count: number) => string> = {
  page: (count) => (count === 1 ? "1 page" : `${count} pages`),
  comment: (count) => (count === 1 ? "1 comment" : `${count} comments`),
  file: (count) => (count === 1 ? "1 file" : `${count} files`),
  imported_draft: (count) => (count === 1 ? "1 imported draft" : `${count} imported drafts`),
  earlier_answer: () => "an earlier answer",
  given_text: () => "the text it was given",
  lookup: (count) => (count === 1 ? "1 look-up" : `${count} look-ups`),
  unreadable: () => "a step that can’t be shown",
};

function counted(sources: Source[], skip?: Source["kind"]): string[] {
  return (Object.keys(COUNTED) as Source["kind"][]).flatMap((kind) => {
    const count = sources.filter((source) => source.kind === kind).length;
    return count > 0 && kind !== skip ? [COUNTED[kind](count)] : [];
  });
}

const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

/** The line on a card, or nothing for a suggestion made from the owner's own words. */
export const basedOnLine = (sources: Source[]) => (sources.length > 0 ? `Based partly on words you didn’t write: ${counted(sources).join(", ")}` : "");

/** The same for a row of the inbox, where a single page is said by its site: "read postgresql.org and 1 comment". */
export function readWords(sources: Source[]): string {
  if (sources.length === 0) return "";
  const pages = sources.filter((source) => source.kind === "page");
  const named = pages.length === 1 ? [hostOf(pages[0].url), ...counted(sources, "page")] : counted(sources);
  return `read ${named.length > 1 ? `${named.slice(0, -1).join(", ")} and ${named[named.length - 1]}` : named[0]}`;
}

/** One source in words: what it is, what it said or how it got there, and where to look at it. */
export function sourceWords(source: Source): { title: string; detail?: string; href?: string } {
  switch (source.kind) {
    case "page":
      return { title: source.title === source.url ? hostOf(source.url) : `${hostOf(source.url)}, “${source.title}”`, href: source.url };
    case "comment":
      return { title: `Comment by ${source.by || "a reader"}`, detail: `“${source.words}”` };
    case "file":
      return { title: source.name, detail: "A file attached to the conversation" };
    case "imported_draft":
      return { title: `The draft “${source.slug}”`, detail: "It was made from someone else’s words and isn’t published yet", href: `/admin/edit/${encodeURIComponent(source.slug)}` };
    case "earlier_answer":
      return { title: "An earlier answer in this conversation", detail: "It had read words you didn’t write" };
    case "given_text":
      return { title: "The text it was given to start with", detail: "What was open when you asked, or what set the routine off" };
    case "lookup":
      return { title: stepLabel({ id: "", tool: source.tool, args: source.args }), detail: "Others wrote some of what came back" };
    case "unreadable":
      return { title: "A step that can’t be shown any more", detail: "An older version of the assistant recorded it" };
  }
}

/** What was read, by asker, so a card is drawn with its line at once. The oldest leave first. */
const known = new Map<string, Source[] | Promise<Source[]>>();
const MOST_KNOWN = 60;

export const keyOf = ({ run, asked_at, steps }: Asker) => `${run} ${asked_at ?? steps ?? ""}`;

/** Several lists as one, each source once. */
export const together = (all: Source[][]): Source[] => [...new Map(all.flat().map((source) => [JSON.stringify(source), source])).values()];

/** What was read, when it is already known for every asker. */
export function knownSources(askers: Asker[]): Source[] | undefined {
  const found = askers.map((asker) => known.get(keyOf(asker)));
  return found.every((one) => Array.isArray(one)) ? together(found as Source[][]) : undefined;
}

/** Asks the server what a suggestion was based on. The answer is kept, so it can be asked for before the card is there. */
export function loadSources(asker: Asker): Promise<Source[]> {
  const key = keyOf(asker);
  const found = known.get(key);
  if (found) return Promise.resolve(found);
  const query = asker.asked_at ? `?until=${encodeURIComponent(asker.asked_at)}` : "";
  const asked = ownerFetch(`/api/admin/agent/runs/${encodeURIComponent(asker.run)}/based-on${query}`, { cache: "no-store" }).then(async (res) => {
    if (!res.ok) throw new AgentRefused(res.status, "What this was based on couldn’t be read.");
    return (await res.json()) as Source[];
  });
  known.set(key, asked);
  if (known.size > MOST_KNOWN) known.delete(known.keys().next().value as string);
  asked.then(
    (sources) => known.set(key, sources),
    () => known.delete(key),
  );
  return asked;
}
