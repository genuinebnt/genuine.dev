// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Scrim } from "./Scrim";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let box: HTMLElement;
const onClose = vi.fn();

beforeEach(() => {
  onClose.mockClear();
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  act(() => root.render(<Scrim onClose={onClose}><p>Words to select</p></Scrim>));
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
});

const send = (target: Element, type: string) => act(() => void target.dispatchEvent(new Event(type, { bubbles: true })));

describe("the page behind a dialog", () => {
  it("closes the dialog on a press", () => {
    const scrim = box.firstElementChild!;
    send(scrim, "pointerdown");
    send(scrim, "click");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("does not take text selected in the dialog and let go beside it for a press", () => {
    const scrim = box.firstElementChild!;
    send(scrim.querySelector("p")!, "pointerdown");
    send(scrim, "click");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("leaves the dialog open on a press in it", () => {
    const words = box.querySelector("p")!;
    send(words, "pointerdown");
    send(words, "click");
    expect(onClose).not.toHaveBeenCalled();
  });
});
