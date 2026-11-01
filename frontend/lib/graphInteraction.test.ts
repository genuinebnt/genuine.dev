import { describe, expect, it } from "vitest";
import { initialInteraction, interact, routeEnds } from "./graphInteraction";

const start = initialInteraction("a");

describe("graph interaction", () => {
  it("exploring from a starting point switches to neighbours", () => {
    expect(interact(start, { type: "select", slug: "b" })).toMatchObject({ selected: "b", mode: "neighbours" });
  });

  it("keeps the path mode when a page is selected there", () => {
    const path = interact(start, { type: "mode", mode: "path" });
    expect(interact(path, { type: "select", slug: "b" }).mode).toBe("path");
  });

  it("picks both route ends with two canvas clicks", () => {
    let s = interact(start, { type: "pick-route" });
    s = interact(s, { type: "select", slug: "x" });
    expect(s).toMatchObject({ pathFrom: "x", picking: "to" });
    s = interact(s, { type: "select", slug: "y" });
    expect(s).toMatchObject({ pathTo: "y", picking: null });
    expect(routeEnds(s)).toEqual({ from: "x", to: "y" });
  });

  it("ignores a second click on the first page", () => {
    const s = interact(interact(start, { type: "route-from", slug: "x" }), { type: "select", slug: "x" });
    expect(s.picking).toBe("to");
    expect(routeEnds(s)).toBeNull();
  });

  it("abandons a pick on a click on empty canvas, and on Escape", () => {
    const picking = interact(start, { type: "pick-route" });
    expect(interact(picking, { type: "select", slug: null }).picking).toBeNull();
    expect(interact(picking, { type: "clear" })).toMatchObject({ picking: null, selected: null });
  });

  it("leaving path mode drops an unfinished pick", () => {
    const picking = interact(start, { type: "pick-route" });
    expect(interact(picking, { type: "mode", mode: "start" }).picking).toBeNull();
  });
});
