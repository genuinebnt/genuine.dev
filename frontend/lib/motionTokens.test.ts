import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { claimMoment, releaseMoment, resetMoments } from "./oneMoment";
import { DURATION_MS, EASING, STAGGER_LIMIT, STAGGER_STEP_MS, staggerDelayMs } from "./motionTokens";

const tokensScss = readFileSync(join(__dirname, "../styles/_tokens.scss"), "utf8");

describe("motion tokens", () => {
  it("match the CSS variables, so script and stylesheet never time the same motion differently", () => {
    expect(tokensScss).toContain(`--dur-fast: calc(${DURATION_MS.fast}ms * var(--motion-scale))`);
    expect(tokensScss).toContain(`--dur: calc(${DURATION_MS.base}ms * var(--motion-scale))`);
    expect(tokensScss).toContain(`--dur-slow: calc(${DURATION_MS.slow}ms * var(--motion-scale))`);
    expect(tokensScss).toContain(`--stagger: calc(${STAGGER_STEP_MS}ms * var(--motion-scale))`);
    expect(tokensScss).toContain(`--ease: ${EASING.standard}`);
    expect(tokensScss).toContain(`--spring: ${EASING.spring}`);
  });
});

describe("staggerDelayMs", () => {
  it("steps by 45ms per item", () => {
    expect(staggerDelayMs(0)).toBe(0);
    expect(staggerDelayMs(3)).toBe(135);
  });

  it("stops growing after the eighth item so a long list does not crawl in", () => {
    expect(staggerDelayMs(STAGGER_LIMIT)).toBe(staggerDelayMs(STAGGER_LIMIT + 50));
  });
});

describe("one moment at a time", () => {
  beforeEach(resetMoments);

  it("refuses a second moment while the first plays", () => {
    expect(claimMoment("finished")).toBe(true);
    expect(claimMoment("home-stats")).toBe(false);
  });

  it("lets the next moment play once the first is released", () => {
    claimMoment("finished");
    releaseMoment("finished");
    expect(claimMoment("home-stats")).toBe(true);
  });

  it("ignores a release from a moment that was refused", () => {
    claimMoment("finished");
    releaseMoment("home-stats");
    expect(claimMoment("home-stats")).toBe(false);
  });
});
