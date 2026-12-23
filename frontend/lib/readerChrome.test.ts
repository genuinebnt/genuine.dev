import { describe, expect, it } from "vitest";
import { CHROME_AT_START, stepReaderChrome } from "./readerChrome";

/** The bars after the page has been at each of `places` in turn. */
const after = (...places: number[]) => places.slice(1).reduce((state, to, at) => stepReaderChrome(state, places[at], to), CHROME_AT_START);

describe("stepReaderChrome", () => {
  it("puts the bars away once the reader is under way", () => {
    expect(after(0, 30).away).toBe(false);
    expect(after(0, 30, 60).away).toBe(true);
  });

  it("keeps them away for a look back of a few lines", () => {
    expect(after(0, 900, 850, 820).away).toBe(true);
  });

  it("brings them back on a real scroll up, however small its steps", () => {
    expect(after(0, 900, 860, 820, 780).away).toBe(false);
  });

  it("starts counting again when the reader goes on down", () => {
    expect(after(0, 900, 820, 840, 760).away).toBe(true);
  });

  it("always shows them at the top", () => {
    expect(after(0, 90, 4).away).toBe(false);
  });
});
