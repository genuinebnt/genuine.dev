import { describe, expect, it } from "vitest";
import { READ_PERCENT } from "./readPercent";
import { bucketPips, pipLabel, pipState, type PipState } from "./readPips";

describe("pipState", () => {
  it("counts a post as read from the read line, started from the first scroll", () => {
    expect(pipState(READ_PERCENT)).toBe("read");
    expect(pipState(READ_PERCENT - 1)).toBe("started");
    expect(pipState(0)).toBe("new");
  });
});

describe("bucketPips", () => {
  it("keeps one square per post while they fit", () => {
    const states: PipState[] = ["read", "new", "started"];
    expect(bucketPips(states, 18)).toEqual(states);
  });

  it("marks a run read only when every post in it is read", () => {
    const states: PipState[] = [...Array<PipState>(4).fill("read"), ...Array<PipState>(4).fill("new")];
    expect(bucketPips(states, 4)).toEqual(["read", "read", "new", "new"]);
  });

  it("shows a run with a mix of states as started", () => {
    const states: PipState[] = ["read", "new", "new", "new"];
    expect(bucketPips(states, 2)).toEqual(["started", "new"]);
  });
});

describe("pipLabel", () => {
  it("says none, some or all", () => {
    expect(pipLabel(["new", "started"])).toBe("none read");
    expect(pipLabel(["read", "new", "read"])).toBe("2 of 3 read");
    expect(pipLabel(["read", "read"])).toBe("all read");
  });
});
