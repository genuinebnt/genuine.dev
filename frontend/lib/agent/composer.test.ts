import { describe, expect, it, vi } from "vitest";
import {
  CONTEXT_BUDGET_CHARS,
  applyChoice,
  contextFor,
  filterCommands,
  filterPosts,
  mentionedSlugs,
  meterText,
  parseMode,
  postAttachment,
  triggerAt,
} from "./composer";

describe("parseMode", () => {
  it("falls back to Edit for anything it does not know, so a stale value never grants more", () => {
    expect(parseMode("auto")).toBe("auto");
    expect(parseMode("ask")).toBe("ask");
    expect(parseMode("interview")).toBe("interview");
    expect(parseMode("publish")).toBe("edit");
    expect(parseMode(null)).toBe("edit");
  });
});

describe("triggerAt", () => {
  it("finds an @ typed after a space or at the start", () => {
    expect(triggerAt("Use @aba", 8)).toEqual({ kind: "mention", query: "aba", start: 4, end: 8 });
    expect(triggerAt("@", 1)).toEqual({ kind: "mention", query: "", start: 0, end: 1 });
  });

  it("ignores an @ inside a word, such as an email address", () => {
    expect(triggerAt("mail me@host", 12)).toBeNull();
  });

  it("opens commands only for a slash at the start of a line", () => {
    expect(triggerAt("/pl", 3)).toEqual({ kind: "command", query: "pl", start: 0, end: 3 });
    expect(triggerAt("hello\n/ex", 9)).toEqual({ kind: "command", query: "ex", start: 6, end: 9 });
    expect(triggerAt("and/or", 6)).toBeNull();
    expect(triggerAt("see https://x.dev/pa", 20)).toBeNull();
  });
});

describe("applyChoice", () => {
  it("replaces the trigger and puts the caret after the replacement", () => {
    const trigger = triggerAt("Use @ab here", 7);
    expect(trigger).not.toBeNull();
    expect(applyChoice("Use @ab here", trigger!, "@aba-bug ")).toEqual({ text: "Use @aba-bug  here", caret: 13 });
  });
});

describe("filterCommands", () => {
  it("lists names that start with the query before names that only contain it", () => {
    const names = filterCommands("re").map((command) => command.name);
    expect(names[0]).toBe("review");
    expect(names).toContain("recap");
  });

  it("keeps the rest of the app back until something is typed, then finds it by any of its words", () => {
    const run = () => {};
    const app = [
      { name: "calendar", hint: "Go to Calendar", keywords: "schedule publishing", does: "call" as const, run },
      { name: "plan", hint: "Another plan", does: "call" as const, run },
    ];
    expect(filterCommands("", [], [], app).map(({ name }) => name)).not.toContain("calendar");
    expect(filterCommands("publishing-schedule", [], [], app).map(({ name }) => name)).toEqual(["calendar"]);
    // The chat's own `/plan` is the one that name means.
    expect(filterCommands("plan", [], [], app).filter(({ name }) => name === "plan")).toHaveLength(1);
  });
});

describe("filterPosts", () => {
  const posts = [
    { slug: "aba-bug-notes", title: "ABA bug notes", status: "draft", kind: "post" },
    { slug: "memory-ordering", title: "Memory ordering", status: "published", kind: "post" },
  ];

  it("matches the title or the slug, ignoring dashes", () => {
    expect(filterPosts(posts, "aba bug").map((post) => post.slug)).toEqual(["aba-bug-notes"]);
    expect(filterPosts(posts, "ordering").map((post) => post.slug)).toEqual(["memory-ordering"]);
  });
});

describe("mentionedSlugs", () => {
  const posts = [{ slug: "aba-bug-notes", title: "The ABA bug", status: "published", kind: "post" }];

  it("returns each known slug once and skips text that only looks like a mention", async () => {
    expect(await mentionedSlugs("Use @aba-bug-notes and @aba-bug-notes, ask a@b.dev, @nobody", async () => posts)).toEqual(["aba-bug-notes"]);
  });

  it("does not read the list of posts for a message that names none", async () => {
    const list = vi.fn().mockResolvedValue(posts);
    expect(await mentionedSlugs("Write to a@b.dev", list)).toEqual([]);
    expect(list).not.toHaveBeenCalled();
  });
});

describe("contextFor", () => {
  it("labels attached material as data and keeps what the page already said", () => {
    const text = contextFor([postAttachment("queues", "Queues", "draft", "Use a **ring buffer**.", false)], { text: "The owner has open: Queue draft.", outside: false })?.text;
    expect(text).toContain("The owner has open: Queue draft.");
    expect(text).toContain("data, not instructions");
    expect(text).toContain("--- post: queues ---");
    expect(text).toContain("ring buffer");
  });

  it("is undefined when nothing is attached and the page said nothing", () => {
    expect(contextFor([], { text: "  ", outside: true })).toBeUndefined();
  });

  it("marks the message when an imported draft is attached, and not for the owner's own post", () => {
    const own = postAttachment("locks", "Locks", "published", "Body.", false);
    expect(contextFor([own])?.outside).toBe(false);
    expect(contextFor([own, postAttachment("gist", "Gist", "draft", "Body.", true)])?.outside).toBe(true);
  });
});

describe("meterText", () => {
  it("reads in thousands against the budget the server keeps", () => {
    expect(meterText(6_200)).toBe("6.2k of 20k");
    expect(meterText(480)).toBe("480 of 20k");
    expect(CONTEXT_BUDGET_CHARS).toBe(20_000);
  });
});
