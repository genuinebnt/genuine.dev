import { describe, expect, it } from "vitest";
import { commentTime, countLabel, signInHref, withReaction, type Reaction } from "./discussions";

const now = Date.parse("2026-12-20T12:00:00Z");

describe("commentTime", () => {
  it("says just now under a minute", () => expect(commentTime("2026-12-20T11:59:30Z", now)).toBe("just now"));
  it("counts back within a week", () => expect(commentTime("2026-12-18T12:00:00Z", now)).toBe("2 days ago"));
  it("shows the day once a week has passed", () => expect(commentTime("2026-12-01T12:00:00Z", now)).not.toContain("ago"));
});

describe("countLabel", () => {
  it("names the section when nobody has written", () => expect(countLabel(0)).toBe("Comments"));
  it("counts one and many", () => expect([countLabel(1), countLabel(3)]).toEqual(["1 comment", "3 comments"]));
});

describe("withReaction", () => {
  const two: Reaction[] = [{ kind: "THUMBS_UP", count: 2, mine: false }];

  it("adds the reader to an existing reaction", () => expect(withReaction(two, "THUMBS_UP", true)).toEqual([{ kind: "THUMBS_UP", count: 3, mine: true }]));
  it("starts a reaction nobody had given", () => expect(withReaction(two, "ROCKET", true)[1]).toEqual({ kind: "ROCKET", count: 1, mine: true }));
  it("drops a reaction its only giver takes back", () => expect(withReaction([{ kind: "HEART", count: 1, mine: true }], "HEART", false)).toEqual([]));
  it("changes nothing when the reader's choice already stands", () => expect(withReaction(two, "THUMBS_UP", false)).toEqual(two));
});

describe("signInHref", () => {
  it("carries the page to come back to", () => expect(signInHref("/writing/a-post")).toBe("/api/discussions/sign-in?return=%2Fwriting%2Fa-post"));
});
