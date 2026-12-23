// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { whenStill } from "./whenStill";

describe("whenStill", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("stores the last value once, after the scroll has ended", () => {
    const store = vi.fn();
    const kept = whenStill(store);
    for (let percent = 1; percent <= 30; percent += 1) {
      kept.later(percent);
      vi.advanceTimersByTime(16);
    }
    expect(store).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(store.mock.calls).toEqual([[30]]);
  });

  it("loses nothing when the page is left in the middle of a scroll", () => {
    const store = vi.fn();
    whenStill(store).later(42);
    window.dispatchEvent(new Event("pagehide"));
    vi.advanceTimersByTime(1000);
    expect(store.mock.calls).toEqual([[42]]);
  });
});
