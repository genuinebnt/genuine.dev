// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { READER_VIEWS, wordsAt, whereSeen, withView } from "./readerPass";

const [phoneLight, phoneDark, , wideDark] = READER_VIEWS;
const faint = { rule: "color-contrast", title: "Text is too faint", words: "A pale note" };

describe("reading the finished page", () => {
  it("says a problem once with every view it shows in", () => {
    const once = withView([], phoneLight, [faint]);
    const twice = withView(once, phoneDark, [faint, { ...faint, words: "Another" }]);
    expect(twice.map((problem) => problem.views.length)).toEqual([2, 1]);
    expect(once[0].views).toEqual([phoneLight]);
  });

  it("names the theme and the width only when the problem is limited to them", () => {
    expect(whereSeen(READER_VIEWS)).toBe("");
    expect(whereSeen([phoneDark, wideDark])).toBe("in dark");
    expect(whereSeen([phoneLight, phoneDark])).toBe("on a phone");
    expect(whereSeen([wideDark])).toBe("in dark, on a wide screen");
  });

  it("places an element with no words by the nearest words around it", () => {
    document.body.innerHTML = `<main><p>Unrelated</p><p>See the <b>full log</b> <a href="/x"><svg><style>.a{fill:red}</style></svg></a></p></main>`;
    const main = document.querySelector("main")!;
    expect(wordsAt(document.querySelector("a")!, main)).toBe("See the");
    expect(wordsAt(document.querySelector("b")!, main)).toBe("full log");
  });
});
