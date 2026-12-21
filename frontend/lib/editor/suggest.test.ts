import { describe, expect, it } from "vitest";
import { lengthChange, mixText, parseVersions, sentencesOf, togglePick, type Pick } from "./suggest";

describe("parseVersions", () => {
  const original = "A recycled address looks identical.";

  it.each([
    ["a bare array", '["One.", "Two.", "Three."]', ["One.", "Two.", "Three."]],
    ["an array in a json fence", '```json\n["One.", "Two."]\n```', ["One.", "Two."]],
    ["a fence with no language", '```\n["One.", "Two."]\n```', ["One.", "Two."]],
    ["repeats and blanks", '["One.", "One.", "", "Two."]', ["One.", "Two."]],
    ["a version equal to the original", '["A recycled address looks identical.", "One.", "Two."]', ["One.", "Two."]],
    ["more than three", '["1", "2", "3", "4"]', ["1", "2", "3"]],
  ])("reads %s", (_name, answer, expected) => {
    expect(parseVersions(answer, original)).toEqual(expected);
  });

  it.each([
    ["prose instead of JSON", "Here are three versions: ..."],
    ["an object", '{"a": "One."}'],
    ["a single usable version", '["Only one."]'],
    ["non-strings", "[1, 2, 3]"],
  ])("gives no choice for %s", (_name, answer) => {
    expect(parseVersions(answer, original)).toBeNull();
  });
});

describe("lengthChange", () => {
  it.each([
    ["one two three four", "one two", "−2 words"],
    ["one two", "one two three", "+1 word"],
    ["one two", "uno dos", "same length"],
  ])("says %s → %s is %s", (before, after, expected) => {
    expect(lengthChange(before, after)).toBe(expected);
  });
});

describe("the mix", () => {
  const versions = ["Counters help. They make reuse visible.", "Tag the pointer. The same address now compares unequal."];

  it("splits a version into its sentences", () => {
    expect(sentencesOf(versions[1])).toEqual(["Tag the pointer.", "The same address now compares unequal."]);
    expect(sentencesOf("No full stop")).toEqual(["No full stop"]);
  });

  it("joins the picked sentences in the order they were picked", () => {
    const picks: Pick[] = [
      { version: 1, sentence: 0 },
      { version: 0, sentence: 1 },
    ];
    expect(mixText(versions, picks)).toBe("Tag the pointer. They make reuse visible.");
  });

  it("takes a pick back when it is made again, and keeps the others in order", () => {
    let picks: Pick[] = [];
    picks = togglePick(picks, { version: 0, sentence: 0 });
    picks = togglePick(picks, { version: 1, sentence: 1 });
    picks = togglePick(picks, { version: 0, sentence: 0 });
    expect(picks).toEqual([{ version: 1, sentence: 1 }]);
  });

  it("is empty with nothing picked, so Use the mix has nothing to write", () => {
    expect(mixText(versions, [])).toBe("");
  });
});
