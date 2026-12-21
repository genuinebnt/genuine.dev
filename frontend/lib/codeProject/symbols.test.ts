import { describe, expect, it } from "vitest";
import { outlineAt, scanSymbols, SymbolIndex, wordAt } from "./symbols";

const RUST = `/// A fixed-size queue.
pub struct Ring<T> {
    slots: Vec<T>,
}

impl<T> Ring<T> {
    /// Adds an item, dropping the oldest when full.
    pub fn push(&mut self, item: T) -> Option<T> {
        if self.full() {
            return None;
        }
        None
    }

    fn full(&self) -> bool { false }
}

const LIMIT: usize = 4;
`;

describe("symbol scan", () => {
  it("finds Rust types, impls, methods and constants with their extent and doc", () => {
    const symbols = scanSymbols("src/ring.rs", RUST);
    expect(symbols.map((s) => [s.kind, s.name, s.line, s.endLine])).toEqual([
      ["type", "Ring", 2, 4],
      ["impl", "Ring", 6, 16],
      ["method", "push", 8, 13],
      ["method", "full", 15, 15],
      ["const", "LIMIT", 18, 18],
    ]);
    const push = symbols.find((s) => s.name === "push")!;
    expect(push.container).toBe("Ring");
    expect(push.doc).toBe("Adds an item, dropping the oldest when full.");
    expect(push.signature).toBe("pub fn push(&mut self, item: T) -> Option<T>");
  });

  it("reads Python by indentation and takes the docstring", () => {
    const text = 'class Bucket:\n    """Holds tokens."""\n\n    def take(self, n):\n        return n\n\n\ndef refill(b):\n    pass\n\nRATE = 5\n';
    const symbols = scanSymbols("limiter.py", text);
    expect(symbols.map((s) => [s.kind, s.name, s.line, s.endLine, s.container])).toEqual([
      ["type", "Bucket", 1, 5, null],
      ["method", "take", 4, 5, "Bucket"],
      ["fn", "refill", 8, 9, null],
      ["const", "RATE", 11, 11, null],
    ]);
    expect(symbols[0].doc).toBe("Holds tokens.");
  });

  it("gives a Go method the type of its receiver", () => {
    const text = "package kv\n\ntype Store struct {\n\tm map[string]string\n}\n\n// Get reads a key.\nfunc (s *Store) Get(k string) string {\n\treturn s.m[k]\n}\n\nfunc New() *Store { return nil }\n";
    const symbols = scanSymbols("kv.go", text);
    expect(symbols.map((s) => [s.kind, s.name, s.container])).toEqual([["type", "Store", null], ["method", "Get", "Store"], ["fn", "New", null]]);
    expect(symbols[1].doc).toBe("Get reads a key.");
  });

  it("finds functions, classes and arrow functions in TypeScript and ignores keywords", () => {
    const text = "export function run(a: number) {\n  if (a) {\n    return 1;\n  }\n}\nexport const double = (n: number) => n * 2;\nexport class Box {\n  open(x: number) {\n    while (x) {\n    }\n  }\n}\n";
    expect(scanSymbols("a.ts", text).map((s) => [s.kind, s.name])).toEqual([["fn", "run"], ["fn", "double"], ["type", "Box"], ["method", "open"]]);
  });

  it("knows nothing about other file kinds", () => {
    expect(scanSymbols("README.md", "# fn main")).toEqual([]);
  });
});

describe("outline, words and references", () => {
  it("lists the symbols around a line, outermost first", () => {
    const symbols = scanSymbols("src/ring.rs", RUST);
    expect(outlineAt(symbols, 10).map((s) => s.name)).toEqual(["Ring", "push"]);
    expect(outlineAt(symbols, 1)).toEqual([]);
  });

  it("finds the identifier under a position", () => {
    expect(wordAt("let oldest = self.slots;", 6)).toEqual({ word: "oldest", start: 4 });
    expect(wordAt("a + b", 2)).toBeNull();
    expect(wordAt("x = 42", 5)).toBeNull();
  });

  it("looks a name up across files and lists every place it is written", () => {
    const index = new SymbolIndex([
      { path: "src/ring.rs", text: RUST },
      { path: "src/main.rs", text: "fn main() {\n    let r = Ring::new();\n    r.push(1);\n}\n" },
    ]);
    expect(index.definitions("Ring").map((s) => s.kind)).toEqual(["type"]);
    expect(index.definitions("push")[0].file).toBe("src/ring.rs");
    const refs = index.references("push");
    expect(refs.map((r) => [r.file, r.line, r.declaration])).toEqual([["src/ring.rs", 8, true], ["src/main.rs", 3, false]]);
    expect(index.references("Rin")).toEqual([]);
  });
});
