import { describe, expect, it } from "vitest";
import { matchSlashText } from "./slashMatch";

describe("matchSlashText", () => {
  it("opens on a bare slash and follows the query", () => {
    expect(matchSlashText("/", 1)).toMatchObject({ query: "", range: { from: 0, to: 1 } });
    expect(matchSlashText("see /cal", 8)).toMatchObject({ query: "cal", range: { from: 4, to: 8 } });
  });

  it("closes a plain query at the first space", () => {
    expect(matchSlashText("and/or then", 11)).toBeNull();
    expect(matchSlashText("/call out", 9)).toBeNull();
  });

  it("leaves a slash inside a word alone, so Enter there ends the line", () => {
    for (const prose of ["client/server", "src/main", "https://example.com/post", "either/ai", "../list"]) expect(matchSlashText(prose, prose.length), prose).toBeNull();
    expect(matchSlashText("(/cal", 5)?.query).toBe("cal");
  });

  it("keeps /ai open across spaces so the whole sentence is the request", () => {
    const typed = "/ai a timeline of the three releases";
    expect(matchSlashText(typed, typed.length)).toMatchObject({ query: "ai a timeline of the three releases", range: { from: 0, to: typed.length } });
  });

  it("does not treat /air or /aim as the ai command", () => {
    expect(matchSlashText("/air flow", 9)).toBeNull();
  });

  it("lets a slash inside the ai request stay part of it", () => {
    const typed = "/ai compare read/write paths";
    expect(matchSlashText(typed, typed.length)?.range.from).toBe(0);
  });

  it("finds the latest /ai when an earlier one was left behind", () => {
    const typed = "/ai one then /ai two";
    expect(matchSlashText(typed, typed.length)?.range.from).toBe(13);
  });

  it("leaves the slashes of code alone, so a comment or a path never opens the menu", () => {
    for (const code of ["//", "let half = total /", "open(\"/tmp", "// see /ai notes"]) expect(matchSlashText(code, code.length, true), code).toBeNull();
  });

  it("opens in code for /ai on a line of its own, indented or not", () => {
    const typed = "fn main() {\n    /ai add a test";
    expect(matchSlashText(typed, typed.length, true)).toMatchObject({ query: "ai add a test", range: { from: 16, to: typed.length } });
  });
});
