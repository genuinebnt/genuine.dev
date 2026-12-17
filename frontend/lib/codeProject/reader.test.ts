import { describe, expect, it } from "vitest";
import { deepLinkHash, initialState, isHiddenByFolder, parseDeepLink, reduce, type ReaderState } from "./reader";

const files = ["Cargo.toml", "src/main.rs", "src/queue.rs"];
const steps = [
  { file: "src/queue.rs", ranges: [[1, 2]] as const },
  { file: "src/main.rs", ranges: [[2, 2]] as const },
  { file: "src/queue.rs", ranges: [[5, 9]] as const },
];

function start(over: Partial<Parameters<typeof initialState>[0]> = {}): ReaderState {
  return initialState({ files, steps, open: ["src/queue.rs"], active: "src/queue.rs", ...over });
}

describe("the walkthrough", () => {
  it("starts on step 1 with its file open and its lines lit", () => {
    const s = start();
    expect(s.step).toBe(0);
    expect(s.focus).toEqual({ file: "src/queue.rs", ranges: [[1, 2]] });
  });

  it("opens the next step's file in a tab and switches to it", () => {
    const s = reduce(start(), { type: "next" });
    expect(s.step).toBe(1);
    expect(s.active).toBe("src/main.rs");
    expect(s.open).toEqual(["src/queue.rs", "src/main.rs"]);
  });

  it("clamps at both ends", () => {
    expect(reduce(start(), { type: "back" }).step).toBe(0);
    expect(reduce(start(), { type: "goToStep", step: 99 }).step).toBe(2);
  });

  it("does not move, or change the state, when Next or Back is pressed past an end", () => {
    const first = start();
    expect(reduce(first, { type: "back" })).toBe(first);
    const last = reduce(first, { type: "goToStep", step: 2 });
    expect(reduce(last, { type: "next" })).toBe(last);
  });

  it("keeps the focus on the step when the reader wanders to another file", () => {
    const s = reduce(start(), { type: "openFile", path: "Cargo.toml" });
    expect(s.active).toBe("Cargo.toml");
    expect(s.focus?.file).toBe("src/queue.rs");
  });

  it("does nothing for a project without steps", () => {
    const s = start({ steps: [] });
    expect(s.step).toBeNull();
    expect(reduce(s, { type: "next" })).toEqual(s);
    expect(reduce(s, { type: "play" }).playing).toBe(false);
  });
});

describe("play", () => {
  it("advances on each tick and stops at the last step", () => {
    let s = reduce(start(), { type: "play" });
    expect(s.playing).toBe(true);
    s = reduce(s, { type: "tick" });
    expect(s.step).toBe(1);
    expect(s.playing).toBe(true);
    s = reduce(s, { type: "tick" });
    expect(s.step).toBe(2);
    expect(s.playing).toBe(false);
  });

  it("starts over when played from the end", () => {
    const s = reduce(reduce(start(), { type: "goToStep", step: 2 }), { type: "play" });
    expect(s.step).toBe(0);
    expect(s.playing).toBe(true);
  });

  it("pauses when the reader steps by hand", () => {
    const s = reduce(reduce(start(), { type: "play" }), { type: "next" });
    expect(s.playing).toBe(false);
  });
});

describe("tabs", () => {
  it("moves to the neighbour when the active tab closes", () => {
    let s = start({ open: ["Cargo.toml", "src/queue.rs", "src/main.rs"], active: "src/queue.rs" });
    s = reduce(s, { type: "closeTab", path: "src/queue.rs" });
    expect(s.active).toBe("src/main.rs");
    expect(s.open).toEqual(["Cargo.toml", "src/main.rs"]);
  });

  it("shows the empty state after the last tab closes", () => {
    const s = reduce(start(), { type: "closeTab", path: "src/queue.rs" });
    expect(s.active).toBeNull();
    expect(s.open).toEqual([]);
  });

  it("ignores a file the project does not have", () => {
    expect(reduce(start(), { type: "openFile", path: "nope.rs" })).toEqual(start());
  });

  it("closes the Files sheet when a file is picked", () => {
    const s = reduce(reduce(start(), { type: "openSheet" }), { type: "openFile", path: "Cargo.toml" });
    expect(s.sheet).toBe(false);
  });
});

describe("folders and deep links", () => {
  it("hides rows under a collapsed folder, not the folder row itself", () => {
    expect(isHiddenByFolder("src/main.rs", ["src/"])).toBe(true);
    expect(isHiddenByFolder("src/", ["src/"])).toBe(false);
    expect(isHiddenByFolder("Cargo.toml", ["src/"])).toBe(false);
  });

  it("lights the lines of a deep link without a step", () => {
    const ok = parseDeepLink("#msqueue:src/queue.rs:1-2", "msqueue", files);
    expect(ok).toEqual({ file: "src/queue.rs", ranges: [[1, 2]] });
    const s = reduce(start(), { type: "showLines", file: ok!.file, ranges: ok!.ranges });
    expect(s.step).toBeNull();
    expect(s.focus).toEqual({ file: "src/queue.rs", ranges: [[1, 2]] });
  });

  it("ignores other hashes and unknown paths", () => {
    expect(parseDeepLink("#intro", "msqueue", files)).toBeNull();
    expect(parseDeepLink("#msqueue:nope.rs:1", "msqueue", files)).toBeNull();
    expect(parseDeepLink("#msqueue:src/main.rs:x", "msqueue", files)).toBeNull();
    // A stray `%` in a pasted link must not throw out of the hashchange handler.
    expect(parseDeepLink("#msqueue:src/main.rs:100%", "msqueue", files)).toBeNull();
  });

  it("builds the link a reader copies", () => {
    expect(deepLinkHash("msqueue", "src/queue.rs", [[23, 28], [30, 30]])).toBe("#msqueue:src/queue.rs:23-28,30");
  });
});
