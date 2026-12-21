// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { readPageContent, registerPageContent } from "./pageContent";

// jsdom does not lay a page out, so it has no `innerText`; a real browser's is the rendered text, which is what the page shows.
function shows(main: HTMLElement, text: string) {
  Object.defineProperty(main, "innerText", { value: text });
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("page content", () => {
  it("reads what the main area shows when the page gave no account of itself", () => {
    document.body.innerHTML = "<nav>menu</nav><main></main>";
    shows(document.querySelector("main")!, "Queues  \n\n\n\nThree drafts\n");
    expect(readPageContent()).toBe("Queues\n\nThree drafts");
  });

  it("prefers what a page registered, the newest first, and falls back once it is taken back", () => {
    document.body.innerHTML = "<main></main>";
    shows(document.querySelector("main")!, "on screen");
    const first = registerPageContent(() => ({ text: "first" }));
    const second = registerPageContent(() => ({ text: "second" }));
    expect(readPageContent()).toBe("second");
    second();
    expect(readPageContent()).toBe("first");
    first();
    expect(readPageContent()).toBe("on screen");
  });
});
