import { describe, expect, it } from "vitest";
import { scrubSections, sectionAt } from "./readerSections";

const heading = (name: string, at: number, level = 2) => ({ name, level, at });

describe("scrubSections", () => {
  it("gives every section its stretch, the introduction first", () => {
    expect(scrubSections([heading("One", 0.2), heading("Detail", 0.3, 3), heading("Two", 0.7)])).toEqual([
      { name: "Introduction", from: 0, to: 0.2 },
      { name: "One", from: 0.2, to: 0.7 },
      { name: "Two", from: 0.7, to: 1 },
    ]);
  });

  it("starts with the first heading when nothing stands before it", () => {
    expect(scrubSections([heading("One", 0), heading("Two", 0.5)]).map((section) => section.name)).toEqual(["One", "Two"]);
  });

  it("leaves out a heading on the last screen, which has nothing left to scroll", () => {
    expect(scrubSections([heading("One", 0.4), heading("Last", 1)]).map((section) => section.name)).toEqual(["Introduction", "One"]);
  });

  it("is one stretch for an article without headings", () => {
    expect(scrubSections([])).toEqual([{ name: "Introduction", from: 0, to: 1 }]);
  });
});

it("finds the section a place lies in", () => {
  const sections = scrubSections([heading("One", 0.2), heading("Two", 0.7)]);
  expect([0, 0.2, 0.69, 1].map((share) => sections[sectionAt(sections, share)].name)).toEqual(["Introduction", "One", "One", "Two"]);
});
