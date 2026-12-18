import { describe, expect, it } from "vitest";
import { highlightLines, languageFor } from "./highlight";

describe("languageFor", () => {
  it("prefers the fence token, then the extension", () => {
    expect(languageFor("a.txt", "rust")).toBe("rust");
    expect(languageFor("src/main.rs", "")).toBe("rust");
    expect(languageFor("Cargo.toml", "")).toBe("ini");
    expect(languageFor("notes", "")).toBeNull();
    expect(languageFor("a.rs", "klingon")).toBe("rust");
  });
});

describe("highlightLines", () => {
  it("gives one line of HTML per line of code, coloured by token", () => {
    const lines = highlightLines('fn main() {\n    let s = "hi";\n}', "rust");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('<span class="hljs-keyword">fn</span>');
    expect(lines[1]).toContain('hljs-string');
  });

  it("closes and reopens a token that runs over lines, so each line stands alone", () => {
    const lines = highlightLines("/* one\ntwo */\nlet x = 1;", "rust");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatch(/^<span class="hljs-comment">.*<\/span>$/);
    expect(lines[1]).toMatch(/^<span class="hljs-comment">.*<\/span>$/);
  });

  it("escapes code and falls back to plain text without a language", () => {
    expect(highlightLines("a < b\n\nc", null)).toEqual(["a &lt; b", "", "c"]);
  });

  it("keeps blank lines and a trailing empty line", () => {
    expect(highlightLines("a\n\n", "rust")).toHaveLength(3);
  });
});
