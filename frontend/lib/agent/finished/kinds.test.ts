import { describe, expect, it } from "vitest";
import { reasonGiven, tellChange } from "./kinds";
import type { Place } from "./read";

const place = (was: string, now: string, more: Partial<Place> = {}): Place => ({ change: "c", part: "body", was, now, spelling: false, from: 0, to: now.length, ...more });
const reworded = (quote: string, replacement: string, spelling = false) => tellChange({ tool: "docs.replace_text", args: { slug: "wal", quote, replacement } }, [place(quote, replacement, { spelling })]);

describe("what starts ticked", () => {
  it.each([
    ["Spelling", reworded("does not promiss to", "does not promise to", true)],
    ["Shorter wording", reworded("This is known in the literature as what is commonly called a torn page.", "This is called a torn page.")],
    ["Shorter wording", reworded("The purpose of the log is to basically keep the page safe.", "The purpose of the log is to keep the page safe.")],
    ["New link address", reworded("see [the manual](https://www.postgresql.org/docs/9/wal.html)", "see [the manual](https://postgresql.org/docs/current/wal.html)")],
    ["Adds a link", reworded("a torn page is", "a [[torn-pages|torn page]] is")],
    ["Punctuation", reworded("the log the page and the commit", "the log, the page, and the commit")],
  ])("%s", (name, told) => {
    expect(told).toMatchObject({ kind: "small", name });
  });

  it("a picture's description, which the text does not show", () => {
    const told = tellChange({ tool: "docs.set_metadata", args: { slug: "wal", alt_text: [] } }, [place("", "Three steps of a safe write")]);

    expect(told).toMatchObject({ kind: "small", name: "Describes the picture", hidden: { was: "", now: "Three steps of a safe write" } });
  });
});

describe("what waits for a look", () => {
  it.each([
    ["Changes what it says", reworded("copies the page every time it changes", "copies the page the first time it changes after a checkpoint")],
    ["Changes a number", reworded("A page is 8 KB", "A page is 16 KB")],
    // Shorter, and the sentence now says the opposite or more than it did.
    ["Changes what it says", reworded("The page is not written at once.", "The page is written at once.")],
    ["Changes what it says", reworded("This is usually safe.", "This is safe.")],
    ["Changes what it says", reworded("It is safe. The disk may lie.", "It is safe.")],
    ["Links to another site", reworded("see [the manual](https://postgresql.org/docs)", "see [the manual](https://postgres.example/docs)")],
    ["Links to another site", reworded("see the manual", "see [the manual](//elsewhere.example)")],
    ["Takes a link out", reworded("see [the manual](/docs)", "see the manual")],
    ["Changes code", reworded("set `fsync` to on", "set `sync` to on")],
    ["Changes code", reworded("```sql\nselect 1;\n```", "```sql\nselect 2;\n```")],
    ["Redraws the drawing", reworded(":::flow\na -> b\n:::", ":::flow\nb -> a\n:::")],
    ["Takes something out", reworded("The end.", "")],
  ])("%s", (name, told) => {
    expect(told).toMatchObject({ kind: "look", name });
  });

  it("text added to the end, a moved block and a new title", () => {
    expect(tellChange({ tool: "docs.append_text", args: { markdown: "More." } }, [place("", "More.")])).toMatchObject({ kind: "look", name: "Adds text" });
    expect(tellChange({ tool: "docs.move_block", args: {} }, [])).toMatchObject({ kind: "look", name: "Moves a block" });
    const both = [place("Crash", "Crash safety", { part: "title" }), place("db", "db, wal", { part: "tags" })];
    expect(tellChange({ tool: "docs.set_metadata", args: {} }, both)).toMatchObject({ kind: "look", name: "New title and tags" });
  });
});

it("a reason of the assistant's is used and a blank one is not", () => {
  expect(reasonGiven({ args: { why: " The manual says so. " } })).toBe("The manual says so.");
  expect(reasonGiven({ args: { why: " " } })).toBeNull();
});

describe("a change inside a block's own lines", () => {
  const inside = (body: string, quote: string, replacement: string) => {
    const from = body.indexOf(quote);
    return tellChange({ tool: "docs.replace_text", args: { slug: "wal", quote, replacement } }, [place(quote, replacement, { spelling: true, from, to: from + quote.length, block: [0, body.length] })], body);
  };

  it.each([
    ["Redraws the drawing", ":::flow \"Three steps\"\npage -> log\n:::"],
    ["Redraws the drawing", "```mermaid\ngraph TD\npage --> b\n```"],
    ["Changes code", "```sql\nselect page;\n```"],
    ["Changes code", ":::note\n```sql\nselect page;\n```\n:::"],
  ])("%s, and is never ticked by itself", (name, body) => {
    expect(inside(body, "page", "log")).toMatchObject({ kind: "look", name });
  });

  it("words in a callout, or after the code in it, are still words", () => {
    expect(inside(":::note\nA promiss.\n:::", "promiss", "promise")).toMatchObject({ kind: "small", name: "Spelling" });
    expect(inside(":::note\n```sql\nselect 1;\n```\nA promiss.\n:::", "promiss", "promise")).toMatchObject({ kind: "small", name: "Spelling" });
  });
});
