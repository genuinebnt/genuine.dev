import { describe, expect, it } from "vitest";
import { placeOf } from "./showPlace";
import { h, p, testDoc, text } from "./testing";

describe("placeOf", () => {
  it("finds a comment's quote as a range of the text", () => {
    const doc = testDoc([h(2, "Terms"), p(text("A leader holds one term."))]);
    const place = placeOf(doc, "one term");
    expect(place && doc.textBetween(place.pos, place.to!)).toBe("one term");
  });

  it("answers nothing when the words are gone", () => {
    expect(placeOf(testDoc([p(text("Words"))]), "one term")).toBeNull();
  });
});
