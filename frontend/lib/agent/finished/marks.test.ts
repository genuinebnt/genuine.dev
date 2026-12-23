// @vitest-environment jsdom
import { expect, it } from "vitest";
import { markedHtml, pressable } from "./marks";
import type { Place } from "./read";

/** Enough of the site's renderer for these: paragraphs, headings, items, links, code spans, bold, and a drawing it copies whole. */
function draw(markdown: string): string {
  const inline = (text: string) =>
    text
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/!\[([^\]]*)\]\(([^)]*)\)/g, '<img alt="$1" src="$2">')
      .replace(/\[([^\]]*)\]\(([^)]*)\)/g, '<a href="$2">$1</a>')
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  return markdown
    .split(/\n{2,}/)
    .filter((block) => block.trim())
    .map((block) => {
      const heading = /^## (.*)/.exec(block);
      if (heading) return `<h2>${inline(heading[1])}</h2>`;
      if (block.startsWith("- ")) return `<ul>${block.split("\n").map((item) => `<li>${inline(item.slice(2))}</li>`).join("")}</ul>`;
      if (block.startsWith(":::")) return `<figure><svg><text>${block.slice(3)}</text></svg></figure>`;
      return `<p>${inline(block)}</p>`;
    })
    .join("\n");
}

/** Puts `now` where `was` stands and says where that is. */
function changed(body: string, swaps: [was: string, now: string][]): { body: string; places: Place[] } {
  const places: Place[] = [];
  let made = body;
  for (const [change, [was, now]] of swaps.entries()) {
    const from = made.indexOf(was);
    made = made.slice(0, from) + now + made.slice(from + was.length);
    const to = from + now.length;
    const start = made.lastIndexOf("\n\n", from) + 1 && made.lastIndexOf("\n\n", from) + 2;
    const end = made.indexOf("\n\n", to) < 0 ? made.length : made.indexOf("\n\n", to);
    places.push({ change: String(change), part: "body", was, now, spelling: false, from, to, block: [start, end] });
  }
  return { body: made, places };
}

function page(body: string, places: Place[], both = false) {
  const marked = markedHtml(body, places, draw, () => both);
  const holder = document.createElement("div");
  holder.append(pressable(marked.html, places, (change) => `Change ${change}`));
  expect(holder.innerHTML).not.toMatch(/[\ue000-\uf8ff]/);
  return { holder, unmarked: marked.unmarked, textOf: (change: string) => [...holder.querySelectorAll(`[data-change="${change}"]`)].map((piece) => piece.textContent) };
}

it("marks the changed words where they stand and leaves the page as it would be", () => {
  const { body, places } = changed("## The log\n\nA disk does not promiss it.\n\n- one\n- two", [
    ["## The log", "## The write-ahead log"],
    ["promiss", "promise"],
    ["two", "a second"],
  ]);

  const { holder, textOf, unmarked } = page(body, places);

  expect(unmarked).toEqual([]);
  expect(textOf("0")).toEqual(["The write-ahead log"]);
  expect(textOf("1")).toEqual(["promise"]);
  expect(textOf("2")).toEqual(["a second"]);
  holder.querySelectorAll("[data-change]").forEach((piece) => piece.replaceWith(...piece.childNodes));
  holder.normalize();
  expect(holder.innerHTML).toBe(draw(body));
});

it("a change of several paragraphs is one stop for the keyboard and marked in each", () => {
  const { body, places } = changed("One.\n\nTwo.", [["Two.", "Two **and a half**.\n\nThree."]]);

  const { holder, textOf } = page(body, places);

  expect(textOf("0")).toEqual(["Two ", "and a half", ".", "Three."]);
  expect(holder.querySelectorAll("[data-change][tabindex]")).toHaveLength(1);
});

it("a new address marks the link's words, and a picture's description marks the picture's block", () => {
  const link = changed("See [the manual](/old) first.", [["old", "new"]]);
  const picture = changed("Look:\n\n![](/u/box.png)", [["![]", "![A box]"]]);
  picture.places[0] = { ...picture.places[0], from: picture.places[0].from + 2, to: picture.places[0].to - 1, was: "", now: "A box" };

  expect(page(link.body, link.places).textOf("0")).toEqual(["the manual"]);
  const { holder } = page(picture.body, picture.places);
  expect(holder.querySelector("div.rfn-blk[data-change='0'] img")?.getAttribute("alt")).toBe("A box");
});

it("a drawing is marked as a whole and its text is never touched", () => {
  const { body, places } = changed("One.\n\n:::a to b\n\nTwo.", [["a to b", "b to a"]]);

  const { holder } = page(body, places);

  expect(holder.querySelector("[data-change='0'] svg text")?.innerHTML).toBe("b to a");
  expect(holder.querySelector("[data-change='0']")?.getAttribute("aria-label")).toBe("Change 0");
});

it("shows the old words struck beside the new ones", () => {
  const { body, places } = changed("It is copied every time.\n\n:::a to b", [
    ["every time", "once"],
    ["a to b", "b to a"],
  ]);

  const { holder } = page(body, places, true);

  expect([holder.querySelector("del")?.textContent, holder.querySelector("ins")?.textContent]).toEqual(["every time", "once"]);
  const drawings = [...holder.querySelectorAll("[data-change='1']")];
  expect(drawings.map((one) => [one.getAttribute("data-side"), one.textContent?.trim()])).toEqual([["del", "a to b"], ["ins", "b to a"]]);
});

it("says so where words were taken out or left out", () => {
  const taken = changed("One. Two.", [["One. ", ""]]);
  const left: Place = { change: "0", part: "body", was: "", now: "\n\n:::a", spelling: false, from: 4, to: 4, block: [0, 4] };

  expect(page(taken.body, taken.places).textOf("0")).toEqual(["(taken out)"]);
  const { holder } = page("One.", [left]);
  expect(holder.innerHTML).toContain("<p>One.</p>");
  expect(holder.querySelector("[data-change='0']")?.textContent).toBe("(not added)");
});

it("two changes in one drawing are both on it, and one inside a marked block keeps its own mark", () => {
  const drawing = changed(":::a to b to c", [["a to", "x to"], ["c", "z"]]);

  const { holder, unmarked } = page(drawing.body, drawing.places);

  expect(unmarked).toEqual([]);
  expect(holder.querySelector("[data-change='0'] [data-change='1'] svg")).not.toBeNull();
});

it("a post that uses the same characters itself is read without marks", () => {
  const { body, places } = changed("An icon \ue0a0 here.", [["here", "there"]]);

  expect(markedHtml(body, places, draw)).toEqual({ html: draw(body), unmarked: ["0"] });
});
