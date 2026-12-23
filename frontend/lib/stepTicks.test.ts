// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { attachSteps } from "./stepTicks";

const step = (title: string) => `<li><span class="step-n">1</span><h4>${title}</h4><div class="step-b"><ol><li>nested</li></ol></div></li>`;
const block = (...titles: string[]) => `<div class="steps-wrap"><div class="steps-top"><b>${titles.length} steps</b></div><ol>${titles.map(step).join("")}</ol></div>`;

function page(...blocks: string[]) {
  const root = document.createElement("div");
  root.innerHTML = blocks.join("");
  document.body.replaceChildren(root);
  const detach = attachSteps(root);
  const ticks = [...root.querySelectorAll<HTMLButtonElement>(".step-t")];
  return { root, detach, ticks, done: () => ticks.map((tick) => tick.getAttribute("aria-pressed") === "true"), said: () => [...root.querySelectorAll(".steps-top b")].map((line) => line.textContent) };
}

describe("ticking off steps", () => {
  beforeEach(() => localStorage.clear());

  it("counts what is done and says it on each number", () => {
    const { root, ticks, said } = page(block("Install", "Run", "Check"));
    expect(said()).toEqual(["0 of 3 done"]);
    expect(root.querySelector(".steps-top button")).toBeNull();
    ticks[1].click();
    expect(said()).toEqual(["1 of 3 done"]);
    expect(ticks.map((tick) => tick.getAttribute("aria-label"))).toEqual(["Step 1, not done", "Step 2, done", "Step 3, not done"]);
    ticks[1].click();
    expect(said()).toEqual(["0 of 3 done"]);
  });

  it("finds the ticks again on the next visit, also after a step was added before them", () => {
    page(block("Install", "Run")).ticks[1].click();
    expect(page(block("Read this first", "Install", "Run")).done()).toEqual([false, false, true]);
  });

  it("keeps two steps with one title apart", () => {
    page(block("Restart"), block("Restart")).ticks[1].click();
    expect(page(block("Restart"), block("Restart")).done()).toEqual([false, true]);
  });

  it("starts one block over and leaves the other", () => {
    const { root, ticks, done } = page(block("A", "B"), block("C"));
    ticks.forEach((tick) => tick.click());
    root.querySelector<HTMLButtonElement>(".steps-top button")!.click();
    expect(done()).toEqual([false, false, true]);
    expect(document.activeElement).toBe(ticks[0]);
    expect(page(block("A", "B"), block("C")).done()).toEqual([false, false, true]);
  });

  it("leaves the page as it was drawn when it is taken off", () => {
    const { root, ticks, detach } = page(block("A", "B"));
    ticks[0].click();
    detach();
    expect(root.innerHTML).toBe(block("A", "B"));
  });

  it("ticks even when the browser kept something it cannot read", () => {
    localStorage.setItem("stepsDone", '{"not":"a list"}');
    const { ticks, done } = page(block("A"));
    ticks[0].click();
    expect(done()).toEqual([true]);
  });
});
