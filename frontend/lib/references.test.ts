import { describe, expect, it } from "vitest";
import {
  blankReference,
  draftProblem,
  kindForUrl,
  moveDraft,
  draftsFromMetadata,
  postReferences,
  referenceHost,
  referencesFromDrafts,
  youtubeVideoId,
} from "./references";

describe("postReferences", () => {
  it("reads the stored rows in order and skips ones that are not shaped right", () => {
    const references = postReferences({
      references: [
        { kind: "paper", title: "Hazard Pointers", url: "https://example.com/hp", author: "Michael", note: " " },
        { kind: "podcast", title: "Unknown kind", url: "https://example.com/p" },
        { kind: "blog", title: "No address", url: "javascript:alert(1)" },
        "not an object",
        { kind: "video", title: "Talk", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" },
      ],
    });
    expect(references.map((reference) => reference.title)).toEqual(["Hazard Pointers", "Talk"]);
    expect(references[0]).toMatchObject({ author: "Michael", note: undefined });
  });

  it("is empty when the document has none", () => {
    expect(postReferences({})).toEqual([]);
    expect(postReferences({ references: "nope" })).toEqual([]);
  });
});

describe("youtubeVideoId", () => {
  it.each([
    ["https://youtu.be/dQw4w9WgXcQ?t=42", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1", "dQw4w9WgXcQ"],
    ["https://m.youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
  ])("finds the video in %s", (url, id) => {
    expect(youtubeVideoId(url)).toBe(id);
  });

  it("finds none on a channel, a lookalike host or text that is not an address", () => {
    expect(youtubeVideoId("https://www.youtube.com/@jonhoo")).toBeNull();
    expect(youtubeVideoId("https://notyoutube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(youtubeVideoId("dQw4w9WgXcQ")).toBeNull();
  });

  it("makes a pasted video link a video whatever kind was chosen", () => {
    expect(kindForUrl("https://youtu.be/dQw4w9WgXcQ", "article")).toBe("video");
    expect(kindForUrl("https://example.com/x", "paper")).toBe("paper");
  });
});

describe("drafts", () => {
  const draft = (patch: Partial<ReturnType<typeof blankReference>>) => ({ ...blankReference(), ...patch });

  it("ignores a blank row, and says what a half-filled one lacks", () => {
    expect(draftProblem(draft({}))).toBeNull();
    expect(draftProblem(draft({ url: "https://example.com" }))).toBe("Needs a title");
    expect(draftProblem(draft({ title: "A post" }))).toMatch(/address/);
    expect(draftProblem(draft({ title: "A post", url: "example.com" }))).toMatch(/https/);
    expect(draftProblem(draft({ title: "A post", url: "https://example.com" }))).toBeNull();
  });

  it("sends only complete rows, trimmed, with optional text left out when blank", () => {
    const rows = referencesFromDrafts([
      draft({ kind: "paper", title: " Hazard Pointers ", url: " https://example.com/hp ", author: " Michael ", note: "" }),
      draft({ title: "Half done" }),
      draft({}),
      draft({ title: "Talk", url: "https://youtu.be/dQw4w9WgXcQ", kind: "article" }),
    ]);
    expect(rows).toEqual([
      { kind: "paper", title: "Hazard Pointers", url: "https://example.com/hp", author: "Michael" },
      { kind: "video", title: "Talk", url: "https://youtu.be/dQw4w9WgXcQ" },
    ]);
  });

  it("gives each new row its own key", () => {
    expect(blankReference().key).not.toBe(blankReference().key);
  });
});

describe("moveDraft", () => {
  it("moves a row and leaves the list alone when the move is outside it", () => {
    expect(moveDraft(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    const list = ["a", "b"];
    expect(moveDraft(list, 0, -1)).toBe(list);
    expect(moveDraft(list, 1, 2)).toBe(list);
  });
});

describe("referenceHost", () => {
  it("drops www and is empty for text that is not an address", () => {
    expect(referenceHost("https://www.example.com/a/b")).toBe("example.com");
    expect(referenceHost("nope")).toBe("");
  });
});

describe("a reference tied to a sentence", () => {
  const stored = { kind: "paper", title: "Hazard Pointers", url: "https://example.com/hp", cite: { quote: " a recycled address ", prefix: "so", suffix: "", junk: 1 } };

  it("reads the anchor, trimmed and without empty parts or unknown keys", () => {
    expect(postReferences({ references: [stored] })[0].cite).toEqual({ quote: "a recycled address", prefix: "so" });
    expect(postReferences({ references: [{ ...stored, cite: { quote: "  " } }] })[0].cite).toBeUndefined();
  });

  it("keeps the anchor when a row is edited and sent back", () => {
    const [row] = draftsFromMetadata({ references: [stored] });
    expect(referencesFromDrafts([{ ...row, title: "Hazard pointers (2004)" }])[0]).toMatchObject({ title: "Hazard pointers (2004)", cite: { quote: "a recycled address", prefix: "so" } });
    expect(referencesFromDrafts([{ ...row, cite: null }])[0]).not.toHaveProperty("cite");
  });
});
