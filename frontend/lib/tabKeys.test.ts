import { describe, expect, it } from "vitest";
import { tabTarget } from "./tabKeys";

describe("tabTarget", () => {
    it("goes round at both ends with the arrows", () => {
        expect(tabTarget("ArrowRight", 4, 5)).toBe(0);
        expect(tabTarget("ArrowLeft", 0, 5)).toBe(4);
    });

    it("jumps to the first and last with Home and End", () => {
        expect(tabTarget("Home", 3, 5)).toBe(0);
        expect(tabTarget("End", 1, 5)).toBe(4);
    });

    it("leaves other keys, and keys from outside the row, alone", () => {
        expect(tabTarget("ArrowDown", 1, 5)).toBeNull();
        expect(tabTarget("ArrowRight", -1, 5)).toBeNull();
    });
});
