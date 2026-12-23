import { describe, expect, it } from "vitest";
import { parseIntent } from "./intent";

const now = new Date("2026-11-02T10:00:00Z");

describe("parseIntent", () => {
  it("reads a kind, a topic and a window out of a plain phrase", () => {
    const intent = parseIntent("posts about rust this month", now);
    expect(intent).toMatchObject({ kind: "post", text: "rust", since: "2026-10-03" });
    expect(intent.reading).toEqual(["posts", "the last 30 days"]);
  });

  it("leaves a phrase with nothing it can name untouched", () => {
    const intent = parseIntent("lock free queue", now);
    expect(intent).toMatchObject({ text: "lock free queue", kind: null, since: null, reading: [] });
  });

  it("does not take the topic word 'wiki' out of a plain two-word title", () => {
    expect(parseIntent("graph layout", now).text).toBe("graph layout");
  });

  it("treats a leading > as commands only", () => {
    expect(parseIntent(">theme", now)).toMatchObject({ commandsOnly: true, text: "theme" });
  });

  it("treats a leading # as a tag filter", () => {
    expect(parseIntent("#Rust", now)).toMatchObject({ tag: "rust", text: "" });
  });

  it("reads / as settings and @ as series, and ! as a question for the assistant", () => {
    expect(parseIntent("/comm", now)).toMatchObject({ commandsOnly: true, commandFilter: "settings", text: "comm" });
    expect(parseIntent("@lock", now)).toMatchObject({ commandsOnly: true, commandFilter: "series", text: "lock" });
    expect(parseIntent("!what changed", now)).toMatchObject({ ask: true, text: "what changed" });
  });

  it("leaves / and ! to readers as plain text, because settings and asking are the owner's", () => {
    expect(parseIntent("/comm", now, false)).toMatchObject({ commandFilter: null, text: "/comm" });
    expect(parseIntent("!hello", now, false).ask).toBe(false);
  });

  it("notices a publishing verb but keeps searching on the whole text", () => {
    const intent = parseIntent("publish rust ownership", now);
    expect(intent.lifecycle).toEqual({ verb: "publish", text: "rust ownership" });
    expect(parseIntent("publish rust ownership", now, false).lifecycle).toBeNull();
    expect(parseIntent("publish", now).lifecycle).toBeNull();
  });

  it("does not read what is to be scheduled as a kind of page to look for", () => {
    expect(parseIntent("schedule a post friday", now)).toMatchObject({ kind: null, since: null, text: "schedule a post friday", lifecycle: { verb: "schedule" } });
  });
});

describe("run phrases", () => {
  it("reads 'run …' as the owner's routines and keeps searching the whole text", () => {
    const intent = parseIntent("run weekly digest", new Date("2026-12-21T10:00:00Z"));
    expect(intent.run).toEqual({ text: "weekly digest" });
    expect(intent.text).toBe("run weekly digest");
  });

  it("offers every routine for a bare 'run' and nothing to a reader who is not the owner", () => {
    expect(parseIntent("run").run).toEqual({ text: "" });
    expect(parseIntent("run weekly digest", new Date(), false).run).toBeNull();
  });
});
