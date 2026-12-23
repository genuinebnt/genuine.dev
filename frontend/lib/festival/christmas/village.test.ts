import { describe, expect, it } from "vitest";
import { litVillage } from "./village";

const windows = (finished: number) => litVillage(finished).reduce((sum, { lit }) => sum + lit, 0);

describe("the village a reader lights", () => {
  it("lights one window for each finished post, one house after another", () => {
    expect([0, 1, 7, 24].map(windows)).toEqual([0, 1, 7, 24]);
    expect(litVillage(5).map(({ lit }) => lit)).toEqual([4, 1, 0, 0, 0, 0]);
    expect(litVillage(5).map(({ whole }) => whole)).toEqual([true, false, false, false, false, false]);
  });

  it("hangs lights on the houses once every window is lit, and then stays as it is", () => {
    const strung = (finished: number) => litVillage(finished).filter((house) => house.strung).length;
    expect([24, 25, 30, 200].map(strung)).toEqual([0, 1, 6, 6]);
    expect(windows(200)).toBe(24);
  });
});
