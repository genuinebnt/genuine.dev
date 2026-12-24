// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { onReadingRest } from "./readingRest";

const heldInTheHand = (coarse: boolean) => vi.stubGlobal("matchMedia", (query: string) => ({ matches: coarse && query === "(pointer: coarse)" }));

let told: boolean[];
let stop: () => void;
const listen = () => {
  told = [];
  stop = onReadingRest((resting) => told.push(resting));
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  document.body.innerHTML = '<article class="post-main"></article>';
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a phone held still over an article", () => {
  it("rests after a while and wakes with the next scroll", () => {
    heldInTheHand(true);
    listen();
    vi.advanceTimersByTime(3900);
    expect(told).toEqual([]);
    vi.advanceTimersByTime(200);
    expect(told).toEqual([true]);
    window.dispatchEvent(new Event("scroll"));
    expect(told).toEqual([true, false]);
  });

  it("counts from the last sign of the reader, not the first", () => {
    heldInTheHand(true);
    listen();
    for (let i = 0; i < 5; i++) {
      vi.advanceTimersByTime(3000);
      window.dispatchEvent(new Event("scroll"));
    }
    expect(told).toEqual([]);
    vi.advanceTimersByTime(4100);
    expect(told).toEqual([true]);
  });

  it("never rests on a page that is not an article", () => {
    heldInTheHand(true);
    document.body.innerHTML = '<main class="hp"></main>';
    listen();
    vi.advanceTimersByTime(20000);
    expect(told).toEqual([]);
  });

  it("never rests on a computer", () => {
    heldInTheHand(false);
    listen();
    vi.advanceTimersByTime(20000);
    expect(told).toEqual([]);
  });
});
