import { describe, expect, it } from "vitest";
import { parseDirective, serializeDirective, type Directive } from "./directives";

/**
 * The editor round-trips model → serialize → parse on **every keystroke**, so
 * `parse(serialize(x))` must return `x` exactly. Anything that trims here is a
 * field the author cannot type a space into: at the instant the space is typed
 * it is trailing, and a trim deletes it before the next letter arrives.
 */
function roundTrip(directive: Directive): Directive {
  return parseDirective(directive.kind, serializeDirective(directive));
}

describe("timeline round trip", () => {
  const item = (over: Partial<{ year: string; title: string; desc: string; icon: string; current: boolean }> = {}) => ({
    year: "2026",
    title: "genuine.dev",
    desc: "Built this site.",
    icon: "",
    current: false,
    ...over,
  });

  it("survives a trailing space mid-word", () => {
    const before: Directive = { kind: "timeline", items: [item({ title: "genuine " })] };
    expect(roundTrip(before)).toEqual(before);
  });

  it("keeps a trailing space in the last field", () => {
    const before: Directive = { kind: "timeline", items: [item({ desc: "Built this " })] };
    expect(roundTrip(before)).toEqual(before);
  });

  it("keeps spaces between words", () => {
    const before: Directive = {
      kind: "timeline",
      items: [item({ title: "genuine dev site", desc: "Built this site, started writing." })],
    };
    expect(roundTrip(before)).toEqual(before);
  });

  it("carries the icon and the current marker", () => {
    const before: Directive = {
      kind: "timeline",
      items: [item({ icon: "home", current: true }), item({ year: "2025", icon: "work" })],
    };
    expect(roundTrip(before)).toEqual(before);
  });

  it("still reads the legacy `YEAR Title — description` form", () => {
    const parsed = parseDirective("timeline", ":::timeline\n2026 genuine.dev — built this site\n:::");
    expect(parsed).toEqual({
      kind: "timeline",
      items: [{ year: "2026", title: "genuine.dev", desc: "built this site", icon: "", current: false }],
    });
  });
});

describe("icon-cards round trip", () => {
  it("keeps a trailing space in the description", () => {
    const before: Directive = {
      kind: "icon-cards",
      accent: false,
      cards: [{ icon: "chip", title: "Systems programming", desc: "Lock-free concurrency " }],
    };
    expect(roundTrip(before)).toEqual(before);
  });

  it("keeps a trailing space in the title", () => {
    const before: Directive = {
      kind: "icon-cards",
      accent: false,
      cards: [{ icon: "chip", title: "Systems ", desc: "Lock-free concurrency." }],
    };
    expect(roundTrip(before)).toEqual(before);
  });

  it("carries the accent flag", () => {
    const before: Directive = {
      kind: "icon-cards",
      accent: true,
      cards: [{ icon: "clock", title: "Currently", desc: "Building everything myself." }],
    };
    expect(roundTrip(before)).toEqual(before);
  });
});
