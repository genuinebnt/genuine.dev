import { plural } from "../plural";
import type { ToolCall } from "./wire";

/** One argument of a call as text, trimmed, or empty when the call did not pass it. */
function argument(call: ToolCall, ...names: string[]): string {
  const args = (call.args ?? {}) as Record<string, unknown>;
  for (const name of names) {
    const value = args[name];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

/** The first words of a text that may run to a paragraph. */
const clipped = (text: string) => (text.length > 80 ? `${text.slice(0, 80).trimEnd()}…` : text);

const quoted = (text: string) => (text ? ` “${text}”` : "");

/** What a step of a run is called in the run card: the tool's work in words, with the post or search it was about. */
export function stepLabel(call: ToolCall): string {
  switch (call.tool) {
    case "docs.get":
    case "docs.rendered":
      return `Read${quoted(argument(call, "slug"))}`;
    case "docs.list":
      return "Listed your documents";
    case "docs.related":
      return `Looked for posts related to${quoted(argument(call, "slug")) || " this one"}`;
    case "docs.offer_covers":
      return `Looked for covers for${quoted(argument(call, "slug")) || " a post"}`;
    case "docs.review_links":
      return `Checked the links in${quoted(argument(call, "slug")) || " your drafts"}`;
    case "docs.changes":
    case "docs.revision":
    case "docs.revisions":
      return `Read the history of${quoted(argument(call, "slug")) || " a post"}`;
    case "site.search":
      return `Searched the site for${quoted(argument(call, "query", "q"))}`;
    case "site.passages":
      return `Looked up passages about${quoted(argument(call, "query"))}`;
    case "docs.passages":
      return `Searched your writing for${quoted(argument(call, "query"))}`;
    case "site.list_recent":
      return "Listed the latest posts";
    case "admin.find":
      return `Looked through your library for${quoted(argument(call, "query", "q"))}`;
    case "admin.read":
      return `Opened${quoted(argument(call, "slug")) || " a page of the admin"}`;
    case "drafting.offer":
      return `Offered to write about${quoted(argument(call, "idea"))}`;
    case "drafting.suggest":
      return `Passed on${quoted(argument(call, "text"))}`;
    case "analytics.post":
      return `Read the numbers for${quoted(argument(call, "slug")) || " a post"}`;
    case "analytics.readers":
    case "analytics.server":
      return "Read your analytics";
    case "docs.outline":
      return `Read the outline of${quoted(argument(call, "slug")) || " a post"}`;
    case "docs.read_section":
      return `Read${quoted(argument(call, "section")) || " the opening"}`;
    case "docs.check":
      return `Checked${quoted(argument(call, "slug")) || " a draft"} by the site's rules`;
    case "docs.review":
      return `Reviewed${quoted(argument(call, "slug")) || " a draft"}: sources, other posts and code`;
    case "code.list_blocks":
      return `Listed the code in${quoted(argument(call, "slug")) || " a draft"}`;
    case "code.run_block":
      return `Ran ${argument(call, "code") || Array.isArray((call.args as { files?: unknown } | null)?.files) ? "a new version of the code" : "the code"} in${quoted(argument(call, "slug")) || " a draft"}`;
    case "editor.describe_directive":
      return `Read how ${argument(call, "name") ? `a ${argument(call, "name").replace(/^:+/, "")} block` : "a block"} is written`;
    case "docs.search":
      return `Searched your documents for${quoted(argument(call, "query", "q"))}`;
    case "docs.append_text":
    case "docs.replace_text":
    case "docs.propose_replace_text":
    case "docs.insert_block":
    case "docs.insert_demo":
    case "docs.insert_diagram":
    case "docs.change_diagram":
    case "docs.animate_diagram":
    case "docs.move_block":
    case "docs.wrap_in_directive":
    case "docs.set_directive_args":
    case "docs.split_section":
    case "docs.set_metadata":
      return `Prepared a change to${quoted(argument(call, "slug")) || " a draft"}`;
    case "research.ask":
      return "Asked a helper to research it";
    case "web.research":
      return `Searched the web for${quoted(clipped(argument(call, "question")))}`;
    case "series.list":
      return "Listed your series";
    case "comments.list":
    case "comments.new":
      return "Read the comments";
    case "media.list":
      return "Looked through your media";
    case "memory.search_conversations":
      return "Searched earlier conversations";
    case "skills.load":
      return `Opened the skill${quoted(argument(call, "name", "slug"))}`;
    case "run.open_tools":
      return "Looked for the right tools";
    default: {
      const words = call.tool.replace(/[._]/g, " ");
      return words.charAt(0).toUpperCase() + words.slice(1);
    }
  }
}

/** The same work while it is still going: "Reading “x”". */
export function doingLabel(call: ToolCall): string {
  const past = stepLabel(call);
  const [verb, ...rest] = past.split(" ");
  return PRESENT[verb] ? [PRESENT[verb], ...rest].join(" ") : `Running ${past.charAt(0).toLowerCase()}${past.slice(1)}`;
}

/** The verbs {@link stepLabel} opens with, as they are said while the work goes. */
const PRESENT: Record<string, string> = { Read: "Reading", Listed: "Listing", Looked: "Looking", Checked: "Checking", Searched: "Searching", Opened: "Opening", Prepared: "Preparing", Asked: "Asking", Reviewed: "Reviewing", Ran: "Running" };

const LOOKS = new Set(["Read", "Listed", "Looked", "Checked", "Searched", "Opened", "Reviewed"]);

/** What a run's steps come to, in a few words: "Looked in 2 places". A change it made is not a place it looked in. */
export function workDone(calls: ToolCall[]): string {
  const looks = calls.filter((call) => LOOKS.has(stepLabel(call).split(" ")[0])).length;
  return looks > 0 ? `Looked in ${plural(looks, "place")}` : calls.length > 0 ? plural(calls.length, "step") : "";
}

/** "14 ms", "2.1 s": how long a step took. */
export function took(ms: number): string {
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`;
}

/** "1.2k tokens · cache 92%": what a run used and how much of its input the provider had cached. */
export function tokensText(input: number, output: number, cacheRead = 0): string {
  const total = input + output;
  const tokens = `${total < 1000 ? total : `${(total / 1000).toFixed(total < 10_000 ? 1 : 0)}k`} tokens`;
  return cacheRead > 0 && input > 0 ? `${tokens} · cache ${Math.round((cacheRead / input) * 100)}%` : tokens;
}

/** A run's cost, as it is said. */
export function cents(micros: number): string {
  const value = micros / 10_000;
  return value < 0.1 && micros > 0 ? "<0.1 ¢" : `${value.toFixed(value < 10 ? 1 : 0)} ¢`;
}
