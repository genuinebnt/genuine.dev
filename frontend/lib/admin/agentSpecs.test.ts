import { describe, expect, it } from "vitest";
import { formFromSpec, lineDiff, listFromText, namesOf, specFromForm, STARTER, versionsOf, withVersion, type AgentSpec, type StoredVersion } from "./agentSpecs";

const spec: AgentSpec = {
  name: "tidy",
  version: 3,
  role: "tidy",
  route: { primary: "fast", fallback: ["small"] },
  skills: ["tidy-notes"],
  packs: ["editor"],
  tools_extra: [],
  tier_ceiling: "T1",
  limits: { steps: 8, tokens: 60000, output_tokens: null, cost_cents: 5, wall_seconds: null, parallel_tools: null },
  stop: ["budget", "owner_cancel"],
  memory: { read: [], propose: false },
  must_pass: [],
};

describe("specFromForm", () => {
  it("changes only the fields the form shows and keeps the rest of the spec", () => {
    const form = { ...formFromSpec(spec), tier: "T0" as const, steps: "4", packs: [] };
    const next = specFromForm(spec, form);
    expect(next.tier_ceiling).toBe("T0");
    expect(next.limits.steps).toBe(4);
    expect(next.packs).toEqual([]);
    expect(next.route.fallback).toEqual(["small"]);
    expect(next.limits.tokens).toBe(60000);
    expect(next.stop).toEqual(spec.stop);
  });

  it("clears a limit when its box is emptied and ignores text that is not a whole number", () => {
    const form = { ...formFromSpec(spec), steps: "", cost: "2.5" };
    const next = specFromForm(spec, form);
    expect(next.limits.steps).toBeNull();
    expect(next.limits.cost_cents).toBeNull();
  });
});

describe("listFromText", () => {
  it("splits on commas and lines, trims and drops repeats", () => {
    expect(listFromText("a, b\n b ,, c")).toEqual(["a", "b", "c"]);
  });
});

describe("withVersion", () => {
  it("rewrites the top-level version line only", () => {
    expect(withVersion('name = "x"\nversion = 3\nrole = "x"\n', 4)).toBe('name = "x"\nversion = 4\nrole = "x"\n');
    expect(withVersion(STARTER, 2)).toContain("version = 2\n");
  });
});

describe("lineDiff", () => {
  it("marks removed and added lines and keeps the unchanged ones in order", () => {
    const diff = lineDiff("a\nb\nc", "a\nx\nc");
    expect(diff.map((line) => `${line.kind}:${line.text}`)).toEqual(["same:a", "removed:b", "added:x", "same:c"]);
  });

  it("says nothing changed for equal texts", () => {
    expect(lineDiff("a\nb", "a\nb").every((line) => line.kind === "same")).toBe(true);
  });
});

describe("versions", () => {
  const all: StoredVersion[] = [
    { name: "tidy", version: 1, content_hash: "a", note: "", created_at: "" },
    { name: "tidy", version: 2, content_hash: "b", note: "", created_at: "" },
    { name: "audit", version: 1, content_hash: "c", note: "", created_at: "" },
  ];
  it("lists a name's versions newest first and the names once", () => {
    expect(versionsOf(all, "tidy").map((version) => version.version)).toEqual([2, 1]);
    expect(namesOf(all)).toEqual(["audit", "tidy"]);
  });
});
