// @vitest-environment jsdom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { placeCard } from "../../lib/placement";
import { useBeside } from "../../hooks/useBeside";

/** Where the words are on the screen, as the browser would say. */
let words = { top: 300, left: 100, width: 200, height: 20 };
let root: Root;

function Card({ beside }: { beside: Element }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const { floating } = useBeside({
    cardRef,
    shown: beside,
    anchor: () => beside,
    put: (element, card, room) => placeCard(element.getBoundingClientRect(), card, room),
  });
  return <div ref={cardRef} id="card" {...floating} />;
}

function open(position: "static" | "fixed") {
  const around = document.body.appendChild(document.createElement("section"));
  around.style.position = position;
  const beside = around.appendChild(document.createElement("a"));
  beside.getBoundingClientRect = () => new DOMRect(words.left, words.top, words.width, words.height);
  act(() => root.render(<Card beside={beside} />));
}

const card = () => document.querySelector<HTMLElement>("#card")!;

/** Scrolls something, which leaves the words `by` pixels higher, and draws the next frame. */
async function scroll(what: EventTarget, by: number) {
  words = { ...words, top: words.top - by };
  if (what === window) window.scrollY += by;
  what.dispatchEvent(new Event("scroll"));
  await act(() => new Promise((done) => requestAnimationFrame(done)));
}

describe("useBeside", () => {
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal(
      "DOMRect",
      class {
        constructor(public left: number, public top: number, public width: number, public height: number) {}
        get right() { return this.left + this.width; }
        get bottom() { return this.top + this.height; }
      },
    );
    words = { top: 300, left: 100, width: 200, height: 20 };
    window.scrollY = 1000;
    root = createRoot(document.body.appendChild(document.createElement("div")));
  });
  afterEach(() => {
    act(() => root.unmount());
    document.body.replaceChildren();
    vi.unstubAllGlobals();
  });

  it("is a part of the page beside words in the page, so scrolling the page never moves it against them", async () => {
    open("static");
    expect(card().dataset.inPage).toBe("");
    expect(card().style.top).toBe("1328px");
    await scroll(window, 250);
    expect(card().style.top).toBe("1328px");
  });

  it("goes along when something inside the page moves the words", async () => {
    open("static");
    await scroll(document.querySelector("section")!, 40);
    expect(card().style.top).toBe("1288px");
  });

  it("stays on the window beside something fixed to it, and follows what scrolls in there", async () => {
    open("fixed");
    expect(card().dataset.inPage).toBeUndefined();
    expect(card().style.top).toBe("328px");
    await scroll(document.querySelector("section")!, 40);
    expect(card().style.top).toBe("288px");
  });
});
