import { describe, expect, it } from "vitest";
import { takeFrames } from "./stream";

describe("takeFrames", () => {
  it("returns whole lines as frames and keeps the unfinished tail", () => {
    const { frames, rest } = takeFrames('{"t":"text","text":"Hel"}\n{"t":"text","text":"lo"}\n{"t":"te');
    expect(frames).toEqual([
      { t: "text", text: "Hel" },
      { t: "text", text: "lo" },
    ]);
    expect(rest).toBe('{"t":"te');
  });

  it("completes a frame split across two chunks", () => {
    const first = takeFrames('{"t":"text","te');
    const second = takeFrames(first.rest + 'xt":"hi"}\n');
    expect(first.frames).toEqual([]);
    expect(second.frames).toEqual([{ t: "text", text: "hi" }]);
  });

  it("skips a line that is not JSON and a frame kind it does not know", () => {
    const { frames } = takeFrames('garbage\n{"t":"from_the_future","x":1}\n{"t":"failed","message":"m"}\n');
    expect(frames).toEqual([{ t: "failed", message: "m" }]);
  });
});
