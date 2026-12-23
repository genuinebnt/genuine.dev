// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { oncePageSettled } from "./pageSettled";

describe("oncePageSettled", () => {
  let frames: FrameRequestCallback[] = [];
  let moving = false;
  let now = 0;
  const nextFrame = () => frames.splice(0).forEach((run) => run(0));

  beforeEach(() => {
    frames = [];
    now = 0;
    vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => frames.push(run));
    vi.stubGlobal("CSS", { supports: () => true });
    vi.spyOn(performance, "now").mockImplementation(() => now);
    vi.spyOn(document.documentElement, "matches").mockImplementation(() => moving);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("runs at once on a page that is still", () => {
    moving = false;
    const run = vi.fn();

    oncePageSettled(run);

    expect(run).toHaveBeenCalledOnce();
  });

  it("waits until the page has come in, then spreads long work over frames in the order it was asked", () => {
    moving = true;
    const done: string[] = [];
    for (const name of ["a", "b"]) oncePageSettled(() => { done.push(name); now += 20; });

    nextFrame();
    expect(done).toEqual([]);
    moving = false;
    nextFrame();
    expect(done).toEqual(["a"]);
    nextFrame();
    expect(done).toEqual(["a", "b"]);
  });

  it("does not run what was called off while the page came in", () => {
    moving = true;
    const run = vi.fn();
    const callOff = oncePageSettled(run);

    callOff();
    moving = false;
    nextFrame();

    expect(run).not.toHaveBeenCalled();
  });
});
