// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { followPage } from "./pageFrame";

describe("followPage", () => {
  let frames: FrameRequestCallback[] = [];
  const nextFrame = () => frames.splice(0).forEach((run) => run(0));
  const stops: Array<() => void> = [];

  beforeEach(() => {
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => frames.push(run));
    vi.stubGlobal("cancelAnimationFrame", () => {});
  });
  afterEach(() => {
    stops.splice(0).forEach((stop) => stop());
    vi.unstubAllGlobals();
  });

  it("measures for every part before any of them changes the page, once a frame", () => {
    const log: string[] = [];
    for (const name of ["a", "b"]) stops.push(followPage(() => log.push(`read ${name}`), () => log.push(`write ${name}`)));
    log.length = 0;

    window.dispatchEvent(new Event("scroll"));
    window.dispatchEvent(new Event("scroll"));
    nextFrame();

    expect(log).toEqual(["read a", "read b", "write a", "write b"]);
  });

  it("does not write to a part that left between the measuring and the frame", () => {
    const write = vi.fn();
    const stop = followPage(() => null, write);
    write.mockClear();

    window.dispatchEvent(new Event("scroll"));
    stop();
    nextFrame();

    expect(write).not.toHaveBeenCalled();
  });
});
