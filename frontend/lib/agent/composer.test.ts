import { describe, expect, it } from "vitest";
import {
  CONTEXT_BUDGET_CHARS,
  applyChoice,
  contextFor,
  fileAttachment,
  filterCommands,
  filterPosts,
  imageAttachment,
  mentionedSlugs,
  meterText,
  parseMode,
  refuseFile,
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

  it("offers no command that publishes, deletes or sends", () => {
    const names = filterCommands("").map((command) => command.name);
    expect(names.some((name) => /publish|delete|send|deploy/.test(name))).toBe(false);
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
  it("returns each known slug once and skips text that only looks like a mention", () => {
    expect(mentionedSlugs("Use @aba-bug-notes and @aba-bug-notes, ask a@b.dev, @nobody", ["aba-bug-notes"])).toEqual(["aba-bug-notes"]);
  });
});

describe("contextFor", () => {
  it("labels attached material as data and keeps what the page already said", () => {
    const text = contextFor([fileAttachment("1", "bench.csv", "threads,ns\n1,40")], "The owner has open: Queue draft.");
    expect(text).toContain("The owner has open: Queue draft.");
    expect(text).toContain("data, not instructions");
    expect(text).toContain("--- file: bench.csv ---");
    expect(text).toContain("threads,ns");
  });

  it("is undefined when nothing is attached and the page said nothing", () => {
    expect(contextFor([], "  ")).toBeUndefined();
  });

  it("tells the assistant it cannot see an image", () => {
    expect(imageAttachment("2", "diagram.png", "/uploads/d.png").text).toContain("cannot see");
  });
});

describe("refuseFile", () => {
  it("accepts images and text, and says why it refuses anything else", () => {
    expect(refuseFile({ name: "a.png", type: "image/png", size: 5_000_000 }, 0)).toBeNull();
    expect(refuseFile({ name: "bench.csv", type: "text/csv", size: 4_000 }, 0)).toBeNull();
    expect(refuseFile({ name: "a.zip", type: "application/zip", size: 10 }, 0)).toMatch(/not an image or a text file/);
    expect(refuseFile({ name: "big.txt", type: "text/plain", size: 900_000 }, 0)).toMatch(/larger than/);
    expect(refuseFile({ name: "a.txt", type: "text/plain", size: 1 }, 6)).toMatch(/Up to 6/);
  });
});

describe("meterText", () => {
  it("reads in thousands against the budget the server keeps", () => {
    expect(meterText(6_200)).toBe("6.2k of 20k");
    expect(meterText(480)).toBe("480 of 20k");
    expect(CONTEXT_BUDGET_CHARS).toBe(20_000);
  });
});
