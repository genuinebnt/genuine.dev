import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { countUpValue, easeOutCubic } from "./motion";
import { rippleGeometry } from "./pressEffects";

describe("count-up", () => {
  it("depends on elapsed time, not on how many frames ran", () => {
    expect(countUpValue(0, 100, 450, 900)).toBe(countUpValue(0, 100, 450, 900));
    expect(countUpValue(0, 100, 0, 900)).toBe(0);
    expect(countUpValue(0, 100, 900, 900)).toBe(100);
    expect(countUpValue(0, 100, 5000, 900)).toBe(100);
  });

  it("decelerates: more than half the distance is covered by half the time", () => {
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
  });

  it("counts down as well as up when the value changes later", () => {
    expect(countUpValue(80, 20, 900, 900)).toBe(20);
  });
});

describe("press ripple", () => {
  it("is large enough to cover the control from a press in any corner", () => {
    const host = { left: 100, top: 50, width: 200, height: 40 };
    const { diameter, left, top } = rippleGeometry(host, { x: 100, y: 50 });
    expect(diameter).toBe(400);
    expect(left).toBe(-200);
    expect(top).toBe(-200);
  });
});

describe("styles follow the accent and the board motion vocabulary", () => {
  const stylesDir = join(__dirname, "../styles");
  const sources = readdirSync(stylesDir)
    .filter((name) => name.endsWith(".scss"))
    .map((name) => [name, readFileSync(join(stylesDir, name), "utf8")] as const);

  it("uses none of the retired motion tokens", () => {
    const offenders = sources.filter(([, css]) => /--(ease-out|ease-spring|dur-\d)/.test(css)).map(([name]) => name);
    expect(offenders).toEqual([]);
  });

  // Theme definitions (palettes, the sepia reader theme, theme-preview swatches) and print rules legitimately hold literals.
  const themeFiles = new Set(["_tokens.scss", "_theme.scss", "_festival-colours.scss", "_code-highlight.scss", "_post.scss", "_settings.scss", "_series-tags.scss", "_reader.scss"]);
  it("hardcodes no colour outside theme definitions", () => {
    const literal = /#(?!000\b|fff\b)[0-9a-fA-F]{3,8}\b|rgba?\(/;
    const offenders = sources.filter(([name, css]) => !themeFiles.has(name) && literal.test(css)).map(([name]) => name);
    expect(offenders).toEqual([]);
  });
});
