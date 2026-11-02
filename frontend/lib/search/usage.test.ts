import { describe, expect, it } from "vitest";
import { frecency, topUsed, withUse } from "./usage";

const DAY = 24 * 60 * 60 * 1000;

describe("usage", () => {
  it("counts repeat uses of one id once in the list", () => {
    const entries = withUse(withUse([], "cmd:theme", 1), "cmd:theme", 2);
    expect(entries).toEqual([{ id: "cmd:theme", count: 2, last: 2 }]);
  });

  it("lets a recent use outweigh an older, more frequent one", () => {
    const now = 100 * DAY;
    const old = { id: "a", count: 4, last: now - 60 * DAY };
    const fresh = { id: "b", count: 2, last: now - DAY };
    expect(frecency(fresh, now)).toBeGreaterThan(frecency(old, now));
  });

  it("lists only ids of the asked kind, most frecent first", () => {
    const now = 10 * DAY;
    const entries = [
      { id: "doc:a", count: 1, last: now },
      { id: "cmd:x", count: 9, last: now },
      { id: "doc:b", count: 3, last: now },
    ];
    expect(topUsed(entries, "doc:", now, 5)).toEqual(["doc:b", "doc:a"]);
  });
});
