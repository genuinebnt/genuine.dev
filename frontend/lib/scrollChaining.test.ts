import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const stylesDirectory = join(__dirname, "..", "styles");

const scrollsSideways = /overflow-x:\s*auto/;
const scrollsVertically = /overflow-y:\s*auto|overflow:\s*auto/;

describe("scroll chaining", () => {
    it("never contains the vertical wheel on a sideways-only scroller", () => {
        // `overscroll-behavior: contain` on a code block or table swallows the vertical wheel
        // even though the region cannot scroll vertically, so the page stops moving under the pointer.
        const offenders: string[] = [];
        for (const file of readdirSync(stylesDirectory).filter((name) => name.endsWith(".scss"))) {
            readFileSync(join(stylesDirectory, file), "utf8")
                .split("\n")
                .forEach((line, index) => {
                    const sidewaysOnly = scrollsSideways.test(line) && !scrollsVertically.test(line);
                    if (sidewaysOnly && /overscroll-behavior:\s*contain/.test(line)) {
                        offenders.push(`${file}:${index + 1}`);
                    }
                });
        }
        expect(offenders).toEqual([]);
    });
});
