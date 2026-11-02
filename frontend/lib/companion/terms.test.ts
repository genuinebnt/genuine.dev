import { describe, expect, it } from "vitest";
import { termsIn } from "./terms";

const term = (id: string, name: string) => ({ id, term: name, definition: `${name} means…`, used_in: 1 });

describe("termsIn", () => {
  const glossary = [term("1", "memory order"), term("2", "memory"), term("3", "borrow")];

  it("prefers the longer term and lists each once", () => {
    const found = termsIn("The memory order of memory order loads", glossary);
    expect(found.map((t) => t.term)).toEqual(["memory order"]);
  });

  it("matches whole words only", () => {
    expect(termsIn("borrowed time", glossary)).toEqual([]);
  });
});
