import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CONTRACT_VERSION, EFFECT_KINDS, FRAME_KINDS, RUN_STATES } from "./wire";

type Schema = {
  version: string;
  $defs: Record<string, { oneOf: { properties: Record<string, { const?: string }> }[] }>;
};

const schema = JSON.parse(
  readFileSync(resolve(__dirname, "../../../backend/crates/agent-core/contract/agent-wire.schema.json"), "utf8"),
) as Schema;

/** The constants the contract gives to a tagged union's tag field. */
function tags(definition: string, field: string): string[] {
  return schema.$defs[definition].oneOf.map((variant) => variant.properties[field].const ?? "").sort();
}

describe("the wire types follow the committed contract", () => {
  it("speaks the contract's version", () => {
    expect(CONTRACT_VERSION).toBe(schema.version);
  });

  it("knows every frame kind", () => {
    expect([...FRAME_KINDS].sort()).toEqual(tags("Frame", "t"));
  });

  it("knows every effect", () => {
    expect([...EFFECT_KINDS].sort()).toEqual(tags("Effect", "effect"));
  });

  it("knows every run state", () => {
    expect([...RUN_STATES].sort()).toEqual(tags("RunState", "state"));
  });
});
