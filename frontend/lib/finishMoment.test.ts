import { describe, expect, it } from "vitest";
import { nextFinishPhase } from "./finishMoment";

const base = { finished: true, inView: true, seen: false, mayPlay: true };

describe("nextFinishPhase", () => {
  it("shows nothing for a post that is not finished", () => {
    expect(nextFinishPhase("hidden", { ...base, finished: false })).toBe("hidden");
  });
  it("plays when a finished, unseen post's end comes into view", () => {
    expect(nextFinishPhase("hidden", base)).toBe("playing");
  });
  it("waits until the end is in view", () => {
    expect(nextFinishPhase("hidden", { ...base, inView: false })).toBe("hidden");
  });
  it("shows the finished state still for a post this device has seen finish", () => {
    expect(nextFinishPhase("hidden", { ...base, seen: true, inView: false })).toBe("done");
  });
  it("skips the motion when another moment is playing", () => {
    expect(nextFinishPhase("hidden", { ...base, mayPlay: false })).toBe("done");
  });
  it("keeps playing or done when the reader scrolls back up", () => {
    expect(nextFinishPhase("playing", { ...base, inView: false })).toBe("playing");
    expect(nextFinishPhase("done", { ...base, inView: false })).toBe("done");
  });
});
