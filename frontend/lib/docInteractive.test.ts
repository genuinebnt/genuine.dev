// @vitest-environment jsdom
import { expect, it } from "vitest";
import { activateRenderedDoc } from "../components/DocInteractive";

it("a margin note's mark stays text, whatever the reference says", () => {
  const root = document.createElement("div");
  root.innerHTML =
    '<p>Text<sup class="footnote-ref"><a href="#fn-1">&lt;img src=x&gt;</a></sup></p>' +
    '<section class="footnotes"><ol><li id="fn-1"><p>The <em>note</em>.</p></li></ol></section>';
  const stop = activateRenderedDoc(root);
  const note = root.querySelector(".sidenote");
  expect(note?.querySelector("img")).toBeNull();
  expect(note?.innerHTML).toBe("<b>&lt;img src=x&gt;</b>The <em>note</em>.");
  stop();
});
