import { describe, expect, it } from "vitest";
import { heldBetween, settleOn } from "./sideSwipe";

const STOPS = [-300, 0, 300];

describe("settleOn", () => {
  it("goes to the neighbour once the drag is far enough", () => {
    expect(settleOn(STOPS, 0, 130, 0)).toBe(300);
    expect(settleOn(STOPS, 0, -130, 0)).toBe(-300);
  });

  it("stays after a short, slow drag", () => {
    expect(settleOn(STOPS, 0, 80, 0.1)).toBe(0);
  });

  it("goes on a quick flick from much less", () => {
    expect(settleOn(STOPS, 0, 40, 0.8)).toBe(300);
  });

  it("stays when the finger was already on its way back", () => {
    expect(settleOn(STOPS, 0, 200, -0.6)).toBe(0);
  });

  it("moves one place at a time, and not past the last one", () => {
    expect(settleOn(STOPS, 300, -280, -2)).toBe(0);
    expect(settleOn(STOPS, 300, 380, 2)).toBe(300);
  });
});

describe("heldBetween", () => {
  it("follows the finger inside the ends", () => {
    expect(heldBetween(120, 0, 300, 390)).toBe(120);
  });

  it("gives less and less past them", () => {
    const near = heldBetween(340, 0, 300, 390) - 300;
    const far = heldBetween(600, 0, 300, 390) - 300;
    expect(near).toBeGreaterThan(0);
    expect(near).toBeLessThan(40);
    expect(far).toBeLessThan(390 * 0.55);
    expect(far).toBeGreaterThan(near);
  });
});
