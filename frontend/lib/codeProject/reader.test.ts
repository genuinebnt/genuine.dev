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

describe("selecting lines", () => {
  it("picks one line, extends it with Shift from the first pick, and clears", () => {
    let s = reduce(start(), { type: "selectLine", file: "src/queue.rs", line: 22, extend: false });
    expect(s.selection).toMatchObject({ from: 22, to: 22, anchor: 22 });
    s = reduce(s, { type: "selectLine", file: "src/queue.rs", line: 25, extend: true });
    expect(s.selection).toMatchObject({ from: 22, to: 25 });
    s = reduce(s, { type: "selectLine", file: "src/queue.rs", line: 20, extend: true });
    expect(s.selection).toMatchObject({ from: 20, to: 22, anchor: 22 });
    expect(reduce(s, { type: "clearSelection" }).selection).toBeNull();
  });

  it("a drag grows from the line it started on", () => {
    let s = reduce(start(), { type: "selectLine", file: "src/queue.rs", line: 5, extend: false });
    s = reduce(s, { type: "selectRange", file: "src/queue.rs", from: 5, to: 8 });
    expect(s.selection).toMatchObject({ from: 5, to: 8 });
    const same = reduce(s, { type: "selectRange", file: "src/queue.rs", from: 5, to: 8 });
    expect(same).toBe(s);
  });

  it("drops the selection when its file is no longer shown", () => {
    let s = reduce(start(), { type: "selectLine", file: "src/queue.rs", line: 3, extend: false });
    s = reduce(s, { type: "openFile", path: "src/main.rs" });
    expect(s.selection).toBeNull();
  });
});

describe("folding", () => {
  const regions = { "src/queue.rs": [{ start: 3, end: 9 }, { start: 5, end: 7 }] };

  it("toggles one fold and folds or unfolds a whole file", () => {
    const s0 = start({ regions });
    const s1 = reduce(s0, { type: "toggleFold", file: "src/queue.rs", start: 3 });
    expect(s1.folded["src/queue.rs"]).toEqual([3]);
    expect(reduce(s1, { type: "toggleFold", file: "src/queue.rs", start: 3 }).folded["src/queue.rs"]).toEqual([]);
    expect(reduce(s0, { type: "foldAll", file: "src/queue.rs" }).folded["src/queue.rs"]).toEqual([3, 5]);
    expect(reduce(reduce(s0, { type: "foldAll", file: "src/queue.rs" }), { type: "unfoldAll", file: "src/queue.rs" }).folded["src/queue.rs"]).toEqual([]);
  });

  it("opens a fold that hides the lines a step lights", () => {
    const folded = reduce(start({ regions }), { type: "foldAll", file: "src/queue.rs" });
    const s = reduce(folded, { type: "goToStep", step: 2 }); // lines 5-9 of queue.rs
    expect(s.folded["src/queue.rs"]).toEqual([]);
  });

  it("opens a fold that hides a deep link or a search hit", () => {
    const folded = reduce(start({ regions }), { type: "foldAll", file: "src/queue.rs" });
    const s = reduce(folded, { type: "showLines", file: "src/queue.rs", ranges: [[6, 6]] });
    expect(s.folded["src/queue.rs"]).toEqual([]);
  });
});

describe("the side pane", () => {
  it("shows the most recent other file, and a second toggle puts it away", () => {
    let s = reduce(start(), { type: "openFile", path: "src/main.rs" });
    s = reduce(s, { type: "toggleSplit" });
    expect(s.split).toBe("src/queue.rs");
    expect(reduce(s, { type: "toggleSplit" }).split).toBeNull();
  });

  it("opening the side file in the main pane swaps the two", () => {
    let s = reduce(start(), { type: "openToSide", path: "src/main.rs" });
    expect(s.split).toBe("src/main.rs");
    s = reduce(s, { type: "openFile", path: "src/main.rs" });
    expect(s).toMatchObject({ active: "src/main.rs", split: "src/queue.rs" });
  });

  it("a step that names the side file lights it there and leaves the main pane alone", () => {
    const s = reduce(start(), { type: "openToSide", path: "src/main.rs" });
    const next = reduce(s, { type: "next" }); // step 2 is main.rs
    expect(next).toMatchObject({ active: "src/queue.rs", split: "src/main.rs" });
    expect(next.focus?.file).toBe("src/main.rs");
  });

  it("closing the side file's tab puts the side pane away", () => {
    const s = reduce(start(), { type: "openToSide", path: "src/main.rs" });
    expect(reduce(s, { type: "closeTab", path: "src/main.rs" }).split).toBeNull();
  });

  it("does nothing with a single file", () => {
    const one = initialState({ files: ["a.rs"], steps: [], open: ["a.rs"], active: "a.rs" });
    expect(reduce(one, { type: "toggleSplit" })).toBe(one);
  });
});

describe("overlays, expand and view options", () => {
  it("opening one overlay closes the file sheet, and Expand closes both", () => {
    let s = reduce(start(), { type: "openSheet" });
    s = reduce(s, { type: "openQuickOpen" });
    expect(s).toMatchObject({ overlay: "quickOpen", sheet: false });
    s = reduce(s, { type: "setExpanded", on: true });
    expect(s).toMatchObject({ expanded: true, overlay: null });
  });

  it("shows one pane at a time on a narrow popup, and opening a file returns to the code", () => {
    let s = reduce(start(), { type: "setExpanded", on: true });
    s = reduce(s, { type: "setPane", pane: "files" });
    expect(s.pane).toBe("files");
    s = reduce(s, { type: "openFile", path: "src/queue.rs" });
    expect(s).toMatchObject({ pane: "code", active: "src/queue.rs" });
    expect(reduce(reduce(s, { type: "setPane", pane: "steps" }), { type: "setExpanded", on: false }).pane).toBe("code");
  });

  it("goes from a line named in the output to the code", () => {
    const s = reduce(reduce(start(), { type: "setExpanded", on: true }), { type: "setPane", pane: "output" });
    expect(reduce(s, { type: "showLines", file: "src/queue.rs", ranges: [[6, 6]] }).pane).toBe("code");
  });

  it("opens the project search inside the expanded popup, which keeps its file list", () => {
    const expanded = reduce(start(), { type: "setExpanded", on: true });
    expect(reduce(expanded, { type: "openFind" })).toMatchObject({ expanded: true, overlay: "find" });
  });

  it("remembers the files opened lately, newest first, without repeats", () => {
    let s = reduce(start(), { type: "openFile", path: "src/main.rs" });
    s = reduce(s, { type: "openFile", path: "src/queue.rs" });
    expect(s.recent).toEqual(["src/queue.rs", "src/main.rs"]);
  });

  it("merges a view option into the rest", () => {
    const s = reduce(start(), { type: "setView", patch: { wrap: true } });
    expect(s.view).toMatchObject({ wrap: true, lineNumbers: true });
  });
});
