import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PHONE_MAX_WIDTH, TABLET_MAX_WIDTH } from "./phone";

const tokens = readFileSync(new URL("../styles/_tokens.scss", import.meta.url), "utf8");

/** The pixel value of a Sass variable such as `$phone-max: 760px;`. */
function sassPixels(name: string): number {
  const declaration = tokens.split("\n").find((line) => line.startsWith(`$${name}:`));
  return Number(declaration?.match(/(\d+)px/)?.[1]);
}

describe("named sizes", () => {
  it("keeps the phone and tablet widths the stylesheet uses and the ones TypeScript reads in step", () => {
    expect(sassPixels("phone-max")).toBe(PHONE_MAX_WIDTH);
    expect(sassPixels("tablet-max")).toBe(TABLET_MAX_WIDTH);
  });
});
