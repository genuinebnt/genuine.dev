// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { isLayerOpen, leaveMotion } from "./leaveMotion";

const settled = () => new Promise<void>((done) => queueMicrotask(done));

function menu() {
  document.body.innerHTML = '<div id="menu" role="menu" class="k-menu">Delete</div>';
  const node = document.getElementById("menu") as HTMLElement;
  // jsdom has no animations; the helper only needs to see that the browser does.
  node.animate = () => ({}) as Animation;
  return node;
}

describe("leaveMotion", () => {
  beforeEach(() => {
    window.matchMedia = () => ({ matches: false }) as MediaQueryList;
  });

  it("leaves an unreachable copy where a removed menu was", async () => {
    const node = menu();
    const detach = leaveMotion(node)!;
    detach();
    node.remove();
    await settled();
    const copy = document.querySelector<HTMLElement>(".k-leaving");
    expect(copy?.textContent).toBe("Delete");
    expect(copy?.id).toBe("");
    expect(copy?.inert).toBe(true);
    expect(copy?.getAttribute("aria-hidden")).toBe("true");
  });

  it("leaves a copy that is styled like the menu, and does not count as an open one", async () => {
    const node = menu();
    node.innerHTML = '<button role="menuitem" class="k-mi">Listen</button>';
    expect(isLayerOpen("[role=menu]")).toBe(true);
    const detach = leaveMotion(node)!;
    detach();
    node.remove();
    await settled();
    // What the stylesheet sizes a row's icon by (`styles/_menu.scss`).
    expect(document.querySelector(".k-leaving .k-mi[role]")).not.toBeNull();
    expect(isLayerOpen("[role=menu]")).toBe(false);
  });

  it("makes no copy when the ref only moved", async () => {
    leaveMotion(menu())!();
    await settled();
    expect(document.querySelector(".k-leaving")).toBeNull();
  });
});
