import { describe, expect, it } from "vitest";
import { isSynonymWord } from "./searchSettings";

describe("isSynonymWord", () => {
  it("accepts one word and refuses spaces, symbols and the empty string", () => {
    expect(isSynonymWord("postgres")).toBe(true);
    expect(isSynonymWord(" pg ")).toBe(true);
    expect(isSynonymWord("post gres")).toBe(false);
    expect(isSynonymWord("c++")).toBe(false);
    expect(isSynonymWord("")).toBe(false);
  });
});
