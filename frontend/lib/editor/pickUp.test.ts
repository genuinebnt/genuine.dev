import { describe, expect, it } from "vitest";
import { lastEdited, notesToSelf, pickUp, placeWords, waitingFor } from "./pickUp";

const now = Date.parse("2026-12-21T12:00:00Z");
const nothing = { count: 0, words: "" };

describe("pick up where I left off", () => {
  it("welcomes a draft back after a day or more, never one touched today or an empty one", () => {
    const base = { now, markdown: "Some words.", where: null, missing: [], waiting: nothing };
    expect(pickUp({ ...base, updatedAt: "2026-12-18T12:00:00Z" })).toMatchObject({ ago: "3 days ago" });
    expect(pickUp({ ...base, updatedAt: "2026-12-20T11:00:00Z" })?.ago).toBe("yesterday");
    expect(pickUp({ ...base, updatedAt: "2026-12-21T09:00:00Z" })).toBeNull();
    expect(pickUp({ ...base, markdown: "  ", updatedAt: "2026-12-01T00:00:00Z" })).toBeNull();
  });

  it("lists the notes to self outside code fences, as written after TODO", () => {
    const md = "TODO: you check the epoch number\n- TODO add the fix PR link\n```\nTODO not a note\n```\nA TODO in the middle is prose.\nTODO: check this — the 32 bits\nTODO: you — add your timings";
    expect(notesToSelf(md)).toEqual(["check the epoch number", "add the fix PR link", "check this — the 32 bits", "add your timings"]);
  });

  const draft = "Intro.\n\n## Alert\n\nOne.\n\n## The `cause`\n\nTwo.\n\nThree.\n\n```\n## not a heading\n\nstill code\n```";

  it("names the section and paragraph of the last edit between two versions", () => {
    const place = lastEdited(draft, draft.replace("Three.", "Three, rewritten."));
    expect(place && placeWords(place)).toBe("§2 The cause, second paragraph");
    const added = lastEdited(draft, `${draft}\n\nFour.`);
    expect(added && placeWords(added)).toBe("§2 The cause, fourth paragraph");
    const intro = lastEdited(draft, draft.replace("Intro.", "A new intro."));
    expect(intro && placeWords(intro)).toBe("the introduction, first paragraph");
  });

  it("points at the block before the gap when text was only taken out, and nowhere when nothing changed", () => {
    const place = lastEdited(draft, draft.replace("Three.\n\n", ""));
    expect(place && placeWords(place)).toBe("§2 The cause, first paragraph");
    expect(lastEdited(draft, draft)).toBeNull();
    expect(lastEdited(draft, "")).toBeNull();
  });

  it("counts the proposals waiting for this post and leaves other posts' out", () => {
    const item = (tool: string, args: Record<string, unknown>) => ({ tool, args });
    const inbox = [
      item("docs.replace_text", { slug: "mine" }),
      item("docs.set_metadata", { slug: "mine", alt_text: [{ src: "a", alt: "b" }] }),
      item("docs.set_status", { slug: "mine" }),
      item("docs.replace_text", { slug: "theirs" }),
      item("series.delete", { slug: "mine" }),
    ];
    expect(waitingFor("mine", inbox)).toEqual({ count: 3, words: "1 rewrite, 1 alt text, 1 other change" });
    expect(waitingFor("none", inbox)).toEqual(nothing);
  });
});
