import { describe, expect, it } from "vitest";
import { fullness, millis, runsByClass, tone, type ClassLoad } from "./capacity";

const classes = (live: [number, number, number, number]): ClassLoad[] =>
  (["interactive", "edit", "check", "background"] as const).map((name, index) => ({ class: name, live: live[index], limit: 4 }));

describe("fullness", () => {
  it("is a whole percentage that never passes 100 and is 0 without a limit", () => {
    expect(fullness(41, 96)).toBe(43);
    expect(fullness(120, 96)).toBe(100);
    expect(fullness(5, 0)).toBe(0);
  });
});

describe("millis", () => {
  it("keeps a tenth for small figures and rounds large ones", () => {
    expect(millis(0.4)).toBe("0.4 ms");
    expect(millis(18.4)).toBe("18 ms");
    expect(millis(2)).toBe("2 ms");
    expect(millis(null)).toBe("–");
  });
});

describe("runsByClass", () => {
  it("names only the classes that have something going, in order", () => {
    expect(runsByClass(classes([1, 0, 0, 1]))).toBe("1 interactive · 1 background");
    expect(runsByClass(classes([0, 0, 0, 0]))).toBe("none going");
  });
});

describe("tone", () => {
  it("warns past half the budget and flags what is over it", () => {
    expect(tone(18, 50)).toBe("ok");
    expect(tone(30, 50)).toBe("warn");
    expect(tone(51, 50)).toBe("bad");
    expect(tone(null, 50)).toBe("ok");
  });
});
