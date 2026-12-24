import { expect, it } from "vitest";
import { withTitles } from "./pageTitles";
import { standingOf } from "./useKeptRow";

const now = new Date("2026-12-24T10:03:00Z");
const at = "2026-12-24T10:00:00Z";

it("says first that a conversation waits for the owner, else when it was and what it changed", () => {
  expect(standingOf("waits", at, 1, now)).toBe("Waits for your yes");
  expect(standingOf(null, at, 1, now)).toBe("3 min ago · 1 change made");
  expect(standingOf(null, at, 0, now)).toBe("3 min ago");
});

it("names a page by its title and leaves other quoted words", () => {
  expect(withTitles("Change “raft” near “the log”", [{ slug: "raft", title: "Consensus with Raft" }])).toBe("Change “Consensus with Raft” near “the log”");
});
