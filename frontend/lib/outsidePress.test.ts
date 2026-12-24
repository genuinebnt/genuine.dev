// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { isWithin, onOutsidePress } from "./outsidePress";

const stops: (() => void)[] = [];
afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  document.body.replaceChildren();
});

/** A menu and some plain page beside it, with the listener on the menu. */
function listen() {
  const menu = document.body.appendChild(document.createElement("div"));
  const item = menu.appendChild(document.createElement("button"));
  const page = document.body.appendChild(document.createElement("p"));
  const pressed = vi.fn();
  stops.push(onOutsidePress((target) => menu.contains(target), pressed));
  return { item, page, pressed };
}

/** jsdom has no PointerEvent, so the two fields the listener reads are set on a plain event. */
function pointer(target: Element, type: string, pointerType: "mouse" | "touch", pointerId = 1) {
  target.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { pointerType, pointerId }));
}

describe("a press outside an open menu", () => {
  it("counts a mouse as soon as it goes down", () => {
    const { page, pressed } = listen();
    pointer(page, "pointerdown", "mouse");
    expect(pressed).toHaveBeenCalledOnce();
  });

  it("ignores a press inside the menu", () => {
    const { item, pressed } = listen();
    pointer(item, "pointerdown", "mouse");
    pointer(item, "pointerdown", "touch");
    pointer(item, "pointerup", "touch");
    expect(pressed).not.toHaveBeenCalled();
  });

  it("counts a finger once it lifts", () => {
    const { page, pressed } = listen();
    pointer(page, "pointerdown", "touch");
    expect(pressed).not.toHaveBeenCalled();
    pointer(page, "pointerup", "touch");
    expect(pressed).toHaveBeenCalledOnce();
  });

  it("leaves the menu open when the finger was scrolling", () => {
    const { page, pressed } = listen();
    pointer(page, "pointerdown", "touch");
    pointer(page, "pointercancel", "touch");
    pointer(page, "pointerup", "touch");
    expect(pressed).not.toHaveBeenCalled();
  });

  it("still counts when the page stops the press from spreading", () => {
    const { page, pressed } = listen();
    page.addEventListener("pointerdown", (event) => event.stopPropagation());
    pointer(page, "pointerdown", "mouse");
    expect(pressed).toHaveBeenCalledOnce();
  });

  it("counts the focus going into an embedded page, whose presses are not sent here", () => {
    const { pressed } = listen();
    window.dispatchEvent(new Event("blur"));
    expect(pressed).not.toHaveBeenCalled();
    document.body.appendChild(document.createElement("iframe")).focus();
    window.dispatchEvent(new Event("blur"));
    expect(pressed).toHaveBeenCalledOnce();
  });

  it("stops listening when undone", () => {
    const { page, pressed } = listen();
    stops.splice(0).forEach((stop) => stop());
    pointer(page, "pointerdown", "mouse");
    expect(pressed).not.toHaveBeenCalled();
  });
});

describe("what counts as inside a popup", () => {
  const popupWith = (expanded: boolean) => {
    const popup = document.body.appendChild(document.createElement("div"));
    popup.innerHTML = `<button aria-haspopup="dialog" aria-expanded="${expanded}"></button>`;
    const calendar = document.body.appendChild(document.createElement("div"));
    calendar.className = "k-menu";
    return { popup, day: calendar.appendChild(document.createElement("button")), page: document.body.appendChild(document.createElement("p")) };
  };

  it("counts a calendar that is open from inside it, though it hangs at the end of the page", () => {
    const { popup, day, page } = popupWith(true);
    expect(isWithin(popup, day)).toBe(true);
    expect(isWithin(popup, page)).toBe(false);
  });

  it("does not count a menu that belongs to something else", () => {
    const { popup, day } = popupWith(false);
    expect(isWithin(popup, day)).toBe(false);
  });
});
