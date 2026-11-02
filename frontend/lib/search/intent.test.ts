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
});
