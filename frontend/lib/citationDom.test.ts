// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { citationsOf, placeCitationMarks } from "./citationDom";

function article(html: string): HTMLElement {
  document.body.innerHTML = `<div id="root">${html}</div><ol><li id="ref-1">one</li><li id="ref-2">two</li></ol>`;
  return document.getElementById("root") as HTMLElement;
}

const text = (root: HTMLElement) => root.textContent;

describe("placeCitationMarks", () => {
  it("puts [n] right after the tied sentence, even where the sentence runs through inline markup", () => {
    const root = article("<p>So a <em>recycled</em> address looks identical to the old one. Next sentence.</p>");
    const { found } = placeCitationMarks(root, [{ number: 1, title: "Hazard pointers", cite: { quote: "a recycled address looks identical to the old one" } }]);
    expect(found).toEqual([1]);
    expect(text(root)).toBe("So a recycled address looks identical to the old one[1]. Next sentence.");
    expect(root.querySelector("sup.cite a")?.getAttribute("href")).toBe("#ref-1");
  });

  it("puts the mark after a link the sentence ends in instead of inside it", () => {
    const root = article('<p>It is described in <a href="https://e.com">the original paper</a>. More.</p>');
    placeCitationMarks(root, [{ number: 1, title: "T", cite: { quote: "described in the original paper" } }]);
    expect(root.querySelector("a a")).toBeNull();
    expect(root.querySelector("a + sup.cite")).not.toBeNull();
  });

  it("marks two sources of one sentence in list order", () => {
    const root = article("<p>One claim, well supported. Done.</p>");
    placeCitationMarks(root, [
      { number: 1, title: "A", cite: { quote: "One claim, well supported" } },
      { number: 2, title: "B", cite: { quote: "One claim, well supported" } },
    ]);
    expect(text(root)).toBe("One claim, well supported[1][2]. Done.");
  });

  it("adds no mark when the sentence is gone, and ignores code blocks", () => {
    const root = article("<p>Rewritten entirely.</p><pre><code>a recycled address looks identical</code></pre>");
    const { found } = placeCitationMarks(root, [{ number: 1, title: "T", cite: { quote: "a recycled address looks identical" } }]);
    expect(found).toEqual([]);
    expect(root.querySelector("sup")).toBeNull();
  });

  it("lights the source's row while the mark is hovered and takes the marks away on undo", () => {
    const root = article("<p>Cited sentence here.</p>");
    const { undo } = placeCitationMarks(root, [{ number: 2, title: "T", cite: { quote: "Cited sentence here" } }]);
    const mark = root.querySelector("sup.cite") as HTMLElement;
    mark.dispatchEvent(new MouseEvent("mouseenter"));
    expect(document.getElementById("ref-2")?.classList.contains("on")).toBe(true);
    mark.dispatchEvent(new MouseEvent("mouseleave"));
    expect(document.getElementById("ref-2")?.classList.contains("on")).toBe(false);
    undo();
    expect(root.innerHTML).toBe("<p>Cited sentence here.</p>");
  });
});

describe("citationsOf", () => {
  it("numbers by list position and skips references that are not tied", () => {
    const base = { kind: "paper" as const, url: "https://e.com" };
    const list = citationsOf([{ ...base, title: "A" }, { ...base, title: "B", cite: { quote: "q" } }]);
    expect(list).toEqual([{ number: 2, title: "B", cite: { quote: "q" } }]);
  });
});
