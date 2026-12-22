import { describe, expect, it } from "vitest";
import { checkCommand, checkComplexity, commandMarkdown, flagsIn, inlineCode, parseRegexSelection, readJson, readRegexAnswer, regexMarkdown, runExamples, settleExamples } from "./codeExplain";

describe("readJson", () => {
  it("finds the object in a fenced answer or one with a sentence around it", () => {
    expect(readJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(readJson('Here you go: {"a":1} hope that helps')).toEqual({ a: 1 });
  });

  it("gives nothing for prose, an array or broken JSON", () => {
    expect(readJson("no object here")).toBeNull();
    expect(readJson("[1,2]")).toBeNull();
    expect(readJson('{"a":')).toBeNull();
  });
});

describe("checkCommand", () => {
  const command = "tar -xzf archive.tar.gz --strip-components=1 -C /opt";

  it("keeps parts quoted from the command and drops a flag the command does not have", () => {
    const answer = JSON.stringify({
      parts: [
        { text: "tar", meaning: "the archiver" },
        { text: "-xzf", meaning: "extract, gunzip, read from a file" },
        { text: "--verbose", meaning: "print each file" },
      ],
    });
    const result = checkCommand(answer, command);
    expect(result?.parts.map((part) => part.text)).toEqual(["tar", "-xzf"]);
    expect(result?.dropped).toBe(1);
  });

  it("lists the command's flags that no kept part mentions", () => {
    const answer = JSON.stringify({ parts: [{ text: "-xzf", meaning: "extract" }] });
    expect(checkCommand(answer, command)?.unexplained).toEqual(["--strip-components", "-C"]);
  });

  it("takes the letters of flags written together one by one, and still drops a letter that is not there", () => {
    const parts = ["-x", "-z", "-f", "-v"].map((text) => ({ text, meaning: "x" }));
    const result = checkCommand(JSON.stringify({ parts }), command);
    expect(result?.parts.map((part) => part.text)).toEqual(["-x", "-z", "-f"]);
    expect(result?.unexplained).toEqual(["--strip-components", "-C"]);
  });

  it("gives nothing when every part was invented", () => {
    expect(checkCommand(JSON.stringify({ parts: [{ text: "--force", meaning: "x" }] }), command)).toBeNull();
  });

  it("reads flags with values as the flag alone", () => {
    expect(flagsIn(command)).toEqual(["-xzf", "--strip-components", "-C"]);
  });
});

describe("regular expressions", () => {
  it("reads a /pattern/flags literal and a bare pattern, and refuses what RegExp cannot", () => {
    expect(parseRegexSelection("/^v(\\d+)\\./gi")).toEqual({ source: "^v(\\d+)\\.", flags: "gi" });
    expect(parseRegexSelection("^v(\\d+)\\.")).toEqual({ source: "^v(\\d+)\\.", flags: "" });
    expect(parseRegexSelection("(unclosed")).toHaveProperty("error");
  });

  it("runs examples against the real expression, ignoring g and y so a repeat run gives the same answer", () => {
    expect(runExamples("^v(\\d+)\\.", "g", ["v1.2", "v1.2", "1.2"])).toEqual([true, true, false]);
  });

  it("drops an example the expression disproves and names it", () => {
    const source = "^v(\\d+)\\.(\\d+)$";
    const claims = readRegexAnswer(
      JSON.stringify({ parts: [{ text: "^v", meaning: "starts with v" }, { text: "(\\w+)", meaning: "not in it" }], matches: ["v1.2", "v1.x"], nonMatches: ["1.2", "v3.4"] }),
      source,
    );
    expect(claims?.dropped).toBe(1);
    const settled = settleExamples(claims!, {
      matches: runExamples(source, "", claims!.matches),
      nonMatches: runExamples(source, "", claims!.nonMatches),
    });
    expect(settled.confirmed).toEqual([
      { text: "v1.2", matches: true },
      { text: "1.2", matches: false },
    ]);
    expect(settled.wrong).toEqual([
      { text: "v1.x", claimed: "match" },
      { text: "v3.4", claimed: "no match" },
    ]);
  });

  it("ignores an example longer than the cap, so a pathological pattern gets only short input", () => {
    const claims = readRegexAnswer(JSON.stringify({ parts: [], matches: ["a".repeat(25), "aa"] }), "a+");
    expect(claims?.matches).toEqual(["aa"]);
  });

  it("writes the explanation as a list and the examples that held", () => {
    const settled = { parts: [{ text: "^v", meaning: "starts with v" }], droppedParts: 0, confirmed: [{ text: "v1.2", matches: true }, { text: "1.2", matches: false }], wrong: [] };
    expect(regexMarkdown(settled)).toBe("- `^v`: starts with v\n\nMatches `v1.2`. Does not match `1.2`.");
  });
});

describe("checkComplexity", () => {
  const code = "for x in items { total += x; }";

  it("composes the note and always says it is an estimate", () => {
    const result = checkComplexity(JSON.stringify({ time: "O(n)", space: "O(1)", why: "One pass over `items`." }), code);
    expect(result?.note.note).toBe("Time O(n), space O(1). One pass over `items`. This is an estimate from reading the code, not a measurement.");
    expect(result?.unquoted).toEqual([]);
  });

  it("flags a quote that is not in the code", () => {
    const result = checkComplexity(JSON.stringify({ time: "O(n log n)", space: "O(n)", why: "It calls `sort_unstable_by_key`." }), code);
    expect(result?.unquoted).toEqual(["sort_unstable_by_key"]);
  });

  it("refuses an answer that is not Big-O", () => {
    expect(checkComplexity(JSON.stringify({ time: "fast", space: "O(1)", why: "" }), code)).toBeNull();
  });
});

describe("markdown helpers", () => {
  it("fences inline code that itself holds backticks", () => {
    expect(inlineCode("a`b")).toBe("`` a`b ``");
    expect(inlineCode("ab")).toBe("`ab`");
  });

  it("lists a command's parts", () => {
    expect(commandMarkdown([{ text: "-x", meaning: "extract" }])).toBe("- `-x`: extract");
  });
});
