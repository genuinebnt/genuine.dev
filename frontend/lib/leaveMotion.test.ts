// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { leaveMotion } from "./leaveMotion";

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
    expect(copy?.getAttribute("role")).toBeNull();
    expect(copy?.id).toBe("");
    expect(copy?.getAttribute("aria-hidden")).toBe("true");
  });

  it("makes no copy when the ref only moved", async () => {
    leaveMotion(menu())!();
    await settled();
    expect(document.querySelector(".k-leaving")).toBeNull();
  });
});
