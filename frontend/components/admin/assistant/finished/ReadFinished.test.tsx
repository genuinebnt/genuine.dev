// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Asked } from "../../../../lib/agent/finished/open";
import type { Finished, Suggested, Words } from "../../../../lib/agent/finished/read";
import type { JournalEntry } from "../../../../lib/agent/journal";

const BODY = "A disk does not promiss it. Copied every time. The end is near.";
const post = { status: "draft" };
/** What reached the server, in order. */
const sent: string[] = [];
let journal: JournalEntry[] = [];

vi.mock("../../../../lib/admin/client", () => ({
  adminOpenDoc: async () => ({ slug: "wal", title: "Crash safety", summary: null, status: post.status, metadata: {}, body_markdown: BODY }),
  adminList: async () => [],
}));
vi.mock("../../../../lib/editor/renderWasm", () => ({ loadRenderer: async () => ({ setLinkTargets: () => {}, render: (markdown: string) => ({ html: `<p>${markdown}</p>` }) }) }));
vi.mock("../../../../lib/agent/finished/read", async (original) => ({
  ...(await original<object>()),
  readFinished: async (words: Words, changes: Suggested[]): Promise<Finished> => {
    let body = words.body;
    const places = changes.map((change) => {
      const { quote, replacement } = change.args as { quote: string; replacement: string };
      const at = body.indexOf(quote);
      const now = change.keep ? replacement : quote;
      body = body.replace(quote, now);
      return { change: change.id, part: "body" as const, was: quote, now: replacement, spelling: quote === "promiss", from: at, to: at + now.length, block: [0, 0] as [number, number] };
    });
    // Each change here is further down than the one before it, so no place moves.
    return { ...words, body, places, apart: [] };
  },
}));
vi.mock("../../../../lib/agent/jobsStore", () => ({
  useJobs: () => ({ jobs: { needs_you: [], running: [], recent: [] }, loaded: false, failed: false }),
  answerWaiting: async ({ run, call }: Asked, approve: boolean) => {
    sent.push(`${approve ? "accept" : "reject"} ${call}`);
    if (approve) journal.push({ id: `j-${call}`, run_id: run, call_id: call, actor: "assistant", tool: "docs.replace_text", target_kind: "document", target_id: "wal", before: { text: "a" }, after: { text: "b" }, state: "applied", parent_id: null, created_at: `2026-12-22T10:00:0${journal.length}Z` });
  },
}));
vi.mock("../../../../lib/agent/journal", async (original) => ({
  ...(await original<object>()),
  listJournal: async () => journal,
  undoChange: async (id: string) => {
    sent.push(`undo ${id}`);
    return { id: `${id}'` };
  },
}));

const { default: ReadFinished } = await import("./ReadFinished");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.scrollIntoView ??= () => {};
globalThis.CSS ??= { escape: (text: string) => text } as typeof CSS;

const edit = (call: string, quote: string, replacement: string): Asked => ({ run: "r", call, tool: "docs.replace_text", args: { slug: "wal", quote, replacement } });
const ASKED = [edit("spell", "promiss", "promise"), edit("fact", "every time", "once"), edit("last", "is near", "is far")];

let root: Root;
const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
const button = (name: RegExp) => [...document.querySelectorAll("button")].find((one) => name.test(one.textContent ?? "") || name.test(one.getAttribute("aria-label") ?? ""));
const press = async (name: RegExp) => {
  const found = button(name);
  if (!found || found.disabled) throw new Error(`no button to press for ${name}`);
  await act(async () => found.click());
  await settle();
};
const text = () => document.querySelector(".rfn-doc .px")?.textContent;
const foot = () => document.querySelector(".rfn-foot p")?.textContent;

beforeEach(async () => {
  sent.length = 0;
  journal = [];
  post.status = "draft";
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));
const open = async (slug: string) => {
  act(() => root.render(<ReadFinished slug={slug} asked={ASKED} />));
  await settle();
  await settle();
};
/** Waits for the record of changes to be read once after an answer. */
const recorded = () => act(async () => new Promise((resolve) => setTimeout(resolve, 300)));

it("applies what was kept in the order it was asked, never what was not decided, and takes it all back", async () => {
  await open("wal");
  expect(text()).toBe("A disk does not promise it. Copied once. The end is far.");
  expect(foot()).toContain("2 to look at");

  await press(/^Keep$/);
  await press(/^Apply 2$/);
  await recorded();

  expect(sent).toEqual(["accept spell", "accept fact"]);
  expect(foot()).toBe("2 changes applied1 still waiting for you");
  expect(text()).toBe("A disk does not promise it. Copied once. The end is near.");

  await press(/^Undo all$/);
  expect(sent.slice(2)).toEqual(["undo j-fact", "undo j-spell"]);
  expect(button(/^Apply 2$/)).toBeDefined();
});

it("one left out reads as it was, can be put back after Apply, and is turned down only when the screen is closed", async () => {
  await open("wal-2");
  await press(/^Leave out$/);
  await press(/^Leave out$/);
  expect(text()).toBe("A disk does not promise it. Copied every time. The end is near.");
  await press(/^Apply 1$/);
  await recorded();
  expect(sent).toEqual(["accept spell"]);

  await press(/Keep: Changes what it says/);
  await recorded();
  expect(sent).toEqual(["accept spell", "accept fact"]);

  await press(/^Close$/);
  expect(sent.slice(2)).toEqual(["reject last"]);
});

it("closing before Apply answers nothing and keeps what was ticked for the next time", async () => {
  await open("wal-3");
  await press(/^Leave out$/);
  await press(/^Close$/);
  expect(sent).toEqual([]);

  act(() => root.unmount());
  root = createRoot(document.createElement("div"));
  await open("wal-3");
  expect(foot()).toContain("1 to look at");
});

it("a live post's changes go into its pending changes, and can all be undone from there", async () => {
  post.status = "published";
  await open("wal-4");
  await press(/^Leave out$/);
  await press(/^Leave out$/);
  await press(/^Apply 1$/);
  await recorded();
  expect(foot()).toBe("1 change appliedReaders see them when you publish the pending changes");
  expect(button(/^Undo all$/)).toBeDefined();
});
