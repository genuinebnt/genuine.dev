import { describe, expect, it } from "vitest";
import { definedEarlier, definitionsIn } from "./symbols";

describe("definitionsIn", () => {
  it("finds Rust functions, types and traits with their first lines", () => {
    const code = ["pub fn evict(&mut self) -> Idx {", "    self.arena.free(self.tail)", "}", "", "struct Node<K, V> {", "    key: K,", "}"];
    const found = definitionsIn(code);
    expect(found.map((d) => d.name)).toEqual(["evict", "Node"]);
    expect(found[0].snippet).toBe("pub fn evict(&mut self) -> Idx {\n    self.arena.free(self.tail)\n}");
  });

  it("reads other languages' keywords", () => {
    const names = definitionsIn(["def parse(tokens):", "class Lexer:", "export function scan() {", "func Run() {"]).map((d) => d.name);
    expect(names).toEqual(["parse", "Lexer", "scan", "Run"]);
  });

  it("keeps the first definition of a name and ignores calls", () => {
    const found = definitionsIn(["fn push() {}", "push();", "fn push() { again }"]);
    expect(found).toHaveLength(1);
    expect(found[0].snippet).toContain("fn push() {}");
  });
});

describe("definedEarlier", () => {
  const parts = [
    { slug: "a", title: "Part one", part: 1, definitions: [{ name: "Arena", snippet: "struct Arena" }] },
    { slug: "b", title: "Part two", part: 2, definitions: [{ name: "Arena", snippet: "struct Arena2" }, { name: "evict", snippet: "fn evict()" }] },
  ];

  it("prefers the nearest earlier part", () => {
    expect(definedEarlier("Arena", parts)?.part.slug).toBe("b");
  });

  it("is null for a name no earlier part defines", () => {
    expect(definedEarlier("missing", parts)).toBeNull();
  });
});
