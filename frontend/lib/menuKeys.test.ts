import { describe, expect, it } from "vitest";
import { menuTarget } from "./menuKeys";

const labels = ["✦ Ask", "# Link", "Shorten", "Suggest"];

describe("menuTarget", () => {
    it("goes round at both ends with the arrows", () => {
        expect(menuTarget("ArrowDown", 3, labels)).toBe(0);
        expect(menuTarget("ArrowUp", 0, labels)).toBe(3);
    });

    it("starts from an end when nothing has the focus yet", () => {
        expect(menuTarget("ArrowDown", -1, labels)).toBe(0);
        expect(menuTarget("ArrowUp", -1, labels)).toBe(3);
    });

    it("cycles the items a letter starts, past their leading mark", () => {
        expect(menuTarget("s", -1, labels)).toBe(2);
        expect(menuTarget("s", 2, labels)).toBe(3);
        expect(menuTarget("a", 3, labels)).toBe(0);
    });

    it("leaves other keys alone", () => {
        expect(menuTarget("Enter", 0, labels)).toBeNull();
        expect(menuTarget(" ", 0, labels)).toBeNull();
        expect(menuTarget("z", 0, labels)).toBeNull();
    });
});
