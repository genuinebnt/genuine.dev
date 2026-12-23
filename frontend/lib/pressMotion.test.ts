// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leaveMotion } from "./leaveMotion";
import { foldsIn, keyActs, watchPresses } from "./pressMotion";

const settled = () => new Promise<void>((done) => setTimeout(done));

describe("what counts as a press", () => {
  const key = (name: string, held = {}) => ({ key: name, ctrlKey: false, metaKey: false, ...held });

  it("is not typing, or walking along a list", () => {
    expect(keyActs(key("r"), true)).toBe(false);
    expect(keyActs(key("Backspace"), true)).toBe(false);
    expect(keyActs(key("ArrowDown"), false)).toBe(false);
  });

  it("is a shortcut, or a key that sends or closes", () => {
    expect(keyActs(key("t"), false)).toBe(true);
    expect(keyActs(key("k", { metaKey: true }), true)).toBe(true);
    expect(keyActs(key("Enter"), true)).toBe(true);
    expect(keyActs(key("Escape"), true)).toBe(true);
  });
});

describe("where a part folds up", () => {
  const box = (display: string, flexDirection = "row", gridTemplateColumns = "none") => ({ display, flexDirection, gridTemplateColumns });

  it("is where parts stand under each other", () => {
    expect(foldsIn(box("block"), false)).toBe(true);
    expect(foldsIn(box("flex", "column"), false)).toBe(true);
    expect(foldsIn(box("grid", "row", "640px"), false)).toBe(true);
  });

  it("is not where parts stand side by side", () => {
    expect(foldsIn(box("flex"), true)).toBe(false);
    expect(foldsIn(box("grid", "row", "300px 300px"), false)).toBe(false);
    expect(foldsIn(box("table-row-group"), true)).toBe(false);
  });
});

describe("what a press brings in and takes away", () => {
  let stop = () => {};
  const moved: HTMLElement[] = [];
  const list = () => document.getElementById("list") as HTMLElement;
  const part = (text: string) => Object.assign(document.createElement("section"), { textContent: text, className: "row" });

  beforeEach(() => {
    moved.length = 0;
    document.body.innerHTML = '<div id="list" style="display: block"><section class="row">First</section></div>';
    // jsdom has no layout and no animations: every part is large, and what moves is written down.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 300, height: 100, top: 0, bottom: 100 } as DOMRect);
    HTMLElement.prototype.getAnimations = () => [];
    HTMLElement.prototype.checkVisibility = () => true;
    HTMLElement.prototype.animate = function (this: HTMLElement) {
      moved.push(this);
      return {} as Animation;
    };
    window.matchMedia = () => ({ matches: false }) as MediaQueryList;
    stop = watchPresses();
  });
  afterEach(() => {
    stop();
    vi.restoreAllMocks();
  });
  const press = () => list().dispatchEvent(new MouseEvent("click", { bubbles: true }));

  it("moves a part that appears after a press", async () => {
    press();
    const added = part("Second");
    list().append(added);
    await settled();
    expect(moved).toEqual([added]);
  });

  it("shows what a page loads by itself at once", async () => {
    list().append(part("Second"));
    await settled();
    expect(moved).toEqual([]);
  });

  it("leaves results still while someone types", async () => {
    const field = document.body.appendChild(document.createElement("input"));
    press();
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "r", bubbles: true }));
    list().append(part("Second"));
    await settled();
    expect(moved).toEqual([]);
  });

  it("does not play a part that was only drawn again", async () => {
    press();
    list().replaceChildren(part("First"));
    await settled();
    expect(moved).toEqual([]);
  });

  it("moves only what is new in a view that was drawn again", async () => {
    const view = (rows: string) => Object.assign(document.createElement("div"), { className: "view", innerHTML: `<h1>All articles</h1><nav>Filter</nav>${rows}` });
    list().replaceChildren(view("<ul><li>A post</li></ul>"));
    await settled();
    press();
    const next = view("<ol><li>December</li></ol>");
    list().replaceChildren(next);
    await settled();
    expect(moved).toEqual([next.lastElementChild]);
  });

  it("moves a list or a file that is drawn again as one", async () => {
    const file = (name: string) => Object.assign(document.createElement("pre"), { className: "view", innerHTML: Array.from({ length: 20 }, (_, line) => `<span>${line % 2 ? "}" : `${name} ${line}`}</span>`).join("") });
    list().replaceChildren(file("ring"));
    await settled();
    press();
    const next = file("stats");
    list().replaceChildren(next);
    await settled();
    expect(moved).toEqual([next]);
  });

  it("moves the whole part when all of it is new", async () => {
    const view = (inside: string) => Object.assign(document.createElement("div"), { className: "view", innerHTML: inside });
    list().replaceChildren(view("<p>Outline</p><p>History</p>"));
    await settled();
    press();
    const next = view("<p>Topic</p><p>Tags</p>");
    list().replaceChildren(next);
    await settled();
    expect(moved).toEqual([next]);
  });

  it("folds up a part that goes, as a copy nobody can reach", async () => {
    press();
    list().firstElementChild!.remove();
    await settled();
    const [copy] = moved;
    expect(copy.className).toBe("row k-leaving k-folding");
    expect(copy.getAttribute("aria-hidden")).toBe("true");
  });

  it("treats a part that is shown and hidden like one that comes and goes", async () => {
    const row = list().firstElementChild as HTMLElement;
    row.hidden = true;
    await settled();
    press();
    row.hidden = false;
    await settled();
    expect(moved).toEqual([row]);
    row.hidden = true;
    await settled();
    expect(moved[1].className).toBe("row k-leaving k-folding");
    expect(moved[1].hidden).toBe(false);
  });

  it("has no exit for a part whose place is taken by another", async () => {
    press();
    const other = part("Second");
    list().replaceChildren(other);
    await settled();
    expect(moved).toEqual([other]);
  });

  it("leaves a part with an exit of its own alone", async () => {
    press();
    const own = list().firstElementChild as HTMLElement;
    leaveMotion(own)!();
    own.remove();
    await settled();
    expect(document.querySelectorAll(".k-leaving")).toHaveLength(1);
    expect(moved).toEqual([]);
  });

  it("keeps still under reduced motion", async () => {
    window.matchMedia = () => ({ matches: true }) as MediaQueryList;
    press();
    list().append(part("Second"));
    await settled();
    expect(moved).toEqual([]);
  });
});
