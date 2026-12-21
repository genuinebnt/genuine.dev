// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { classDiagram, lintMermaid, mermaidType, parseRustTypes } from "./rustTypes";

const QUEUE = `
use std::sync::atomic::AtomicPtr;

/// A lock-free queue.
#[derive(Debug)]
pub struct Queue<T: Clone> {
    pub head: AtomicPtr<Node<T>>, // points at the dummy node
    tail: AtomicPtr<Node<T>>,
    callback: Box<dyn Fn(&str) -> usize + Send>,
}

struct Node<T> {
    value: Option<T>,
    next: AtomicPtr<Node<T>>,
}

pub enum Event<'a> {
    Quit,
    Move { x: i32, y: i32 },
    Write(&'a str, Queue<u8>),
    Code = 7,
}

struct Meters(f64);
struct Marker;
`;

describe("parseRustTypes", () => {
  it("reads structs with generics, visibility, comments, attributes and function-typed fields", () => {
    const { types } = parseRustTypes(QUEUE);
    expect(types.map((type) => type.name)).toEqual(["Queue", "Node", "Event", "Meters", "Marker"]);
    const queue = types[0];
    expect(queue).toMatchObject({ kind: "struct", generics: ["T"] });
    expect(queue.kind === "struct" && queue.fields.map((field) => field.name)).toEqual(["head", "tail", "callback"]);
    expect(queue.kind === "struct" && queue.fields[2].type).toBe("Box<dyn Fn(&str) -> usize + Send>");
  });

  it("reads enum variants as unit, named and tuple, and ignores a discriminant", () => {
    const event = parseRustTypes(QUEUE).types[2];
    expect(event.kind === "enum" && event.variants.map((variant) => [variant.name, variant.shape])).toEqual([
      ["Quit", "unit"],
      ["Move", "named"],
      ["Write", "tuple"],
      ["Code", "unit"],
    ]);
  });

  it("does not read declarations inside comments or strings", () => {
    const { types } = parseRustTypes('// struct Ghost {}\n/* enum Hidden { A } */\nconst S: &str = "struct Fake { a: u8 }";\nstruct Real { a: u8 }');
    expect(types.map((type) => type.name)).toEqual(["Real"]);
  });

  it("names a cut-off declaration and a union instead of guessing", () => {
    const { types, notes } = parseRustTypes("union Bits { a: u32 }\nstruct Half { a: Vec<u8>,");
    expect(types).toEqual([]);
    expect(notes).toEqual(["union Bits is not drawn", "Half is cut off: its brackets never close"]);
  });

  it("leaves out types past the limit and says how many", () => {
    const many = Array.from({ length: 27 }, (_, index) => `struct T${index};`).join("\n");
    const { types, notes } = parseRustTypes(many);
    expect(types).toHaveLength(24);
    expect(notes).toEqual(["3 more types are not drawn: select fewer"]);
  });
});

describe("mermaidType", () => {
  it("prints Rust types the way a Mermaid class box accepts them", () => {
    expect(mermaidType("&'a mut [u8]")).toBe("Slice~u8~");
    expect(mermaidType("[u8; 32]")).toBe("Array~u8~");
    expect(mermaidType("HashMap<String, Vec<u8>>")).toBe("HashMap~String, Vec~u8~~");
    expect(mermaidType("*const Node")).toBe("Node");
    expect(mermaidType("Box<dyn Fn(&str) -> usize + Send>")).toBe("Box~Fn(str) to usize, Send~");
    expect(mermaidType("(u8, String)")).toBe("Tuple~u8, String~");
  });
});

describe("classDiagram", () => {
  const diagram = classDiagram(parseRustTypes(QUEUE).types);

  it("draws an arrow for each field that names another type in the selection", () => {
    expect(diagram).toContain("Queue --> Node : head");
    expect(diagram).toContain("Event --> Queue : Write");
  });

  it("does not draw an arrow from a type to itself or to a type that is not selected", () => {
    expect(diagram).not.toContain("Node --> Node");
    expect(diagram).not.toContain("--> AtomicPtr");
  });

  it("marks an enum as an enumeration with its variants as lines", () => {
    expect(diagram).toContain("<<enumeration>>");
    expect(diagram).toContain("Move(x: i32, y: i32)");
  });

  it("is source Mermaid's own parser accepts", async () => {
    expect(await lintMermaid(diagram)).toEqual({ ok: true });
  });
});

describe("lintMermaid", () => {
  it("reports a diagram Mermaid cannot read, with its message", async () => {
    const result = await lintMermaid("classDiagram\n  class {{ broken");
    expect(result.ok).toBe(false);
  });
});
