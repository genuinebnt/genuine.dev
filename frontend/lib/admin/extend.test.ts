import { describe, expect, it } from "vitest";
import { isJudged, issueUrl, limitsLine, parseTools, rungStates, sandboxedTools, testsFromText, vetBody } from "./extend";
import type { Catalogue } from "./packs";
import type { WorkflowList } from "./workflows";

const catalogue = (overrides: Partial<Catalogue> = {}): Catalogue => ({ packs: [], agents: [], connectors: [], refused: [], ...overrides });
const flows = (count: number) => ({ workflows: Array.from({ length: count }, () => ({})) }) as unknown as WorkflowList;

describe("rungStates", () => {
  it("says nothing is known while the lists are loading", () => {
    const states = rungStates(null, null);
    expect(states.map((s) => s.text).filter((t) => t === "…")).toHaveLength(5);
  });

  it("counts saved workflows and never invents a count for a rung with no list", () => {
    const states = rungStates(flows(3), catalogue());
    expect(states[0]).toEqual({ text: "on · 3 saved", tone: "g" });
    expect(states[1].text).toBe("no list to read yet");
    expect(states[4].text).toBe("not built");
  });

  it("warns on a mounted server whose tools changed", () => {
    const connector = { state: "changed" } as Catalogue["connectors"][number];
    expect(rungStates(flows(0), catalogue({ connectors: [connector] }))[7]).toEqual({ text: "1 changed · off", tone: "w" });
  });

  it("counts only packs that were added, not the built-in ones", () => {
    const packs = [{ built_in: true, tools: [] }, { built_in: false, tools: [] }] as unknown as Catalogue["packs"];
    expect(rungStates(flows(0), catalogue({ packs }))[5].text).toBe("1 pack added");
  });
});

describe("issueUrl", () => {
  const prepared = { markdown: "# Brief\n- a & b", branch: "brief/tool-x", issue_title: "Add tool x" };

  it("prefills the title and body for a connected repository", () => {
    const url = new URL(issueUrl("owner/repo", prepared) ?? "");
    expect(url.pathname).toBe("/owner/repo/issues/new");
    expect(url.searchParams.get("body")).toBe("# Brief\n- a & b");
  });

  it("gives nothing without a repository or with one that is not owner/name", () => {
    expect(issueUrl(null, prepared)).toBeNull();
    expect(issueUrl("../evil", prepared)).toBeNull();
  });

  it("cuts a body too long for an address and says so", () => {
    const url = new URL(issueUrl("o/r", { ...prepared, markdown: "x".repeat(7000) }) ?? "");
    expect(url.searchParams.get("body")).toContain("(cut; copy the full brief)");
  });
});

describe("testsFromText", () => {
  it("makes one scenario per non-empty line", () => {
    expect(testsFromText("  a \n\n b\n")).toEqual(["a", "b"]);
  });
});

describe("vetBody", () => {
  const base = { name: "pdf-tools", source: "https://github.com/a/b", licence: "MIT" };

  it("sends a skill as its text", () => {
    expect(vetBody({ ...base, kind: "skill", text: "# Skill" })).toEqual({ ...base, kind: "skill", text: "# Skill" });
  });

  it("turns a tools/list answer into tools and fills a missing schema", () => {
    const body = vetBody({ ...base, kind: "server", text: JSON.stringify({ tools: [{ name: "read_page" }] }) });
    expect(body).toEqual({ ...base, kind: "server", tools: [{ name: "read_page", description: "", inputSchema: {} }] });
  });

  it("says what is missing instead of sending", () => {
    expect(vetBody({ ...base, name: " ", kind: "skill", text: "x" })).toBe("Name it first.");
    expect(vetBody({ ...base, kind: "skill", text: "" })).toBe("Paste the skill's text.");
    expect(vetBody({ ...base, kind: "server", text: "{nope" })).toMatch(/not JSON/);
  });
});

describe("parseTools", () => {
  it("accepts a bare array and refuses an empty list or an unnamed tool", () => {
    expect(parseTools('[{"name":"a"}]')).toHaveLength(1);
    expect(parseTools('{"tools":[]}')).toMatch(/No tools/);
    expect(parseTools('{"tools":[{"description":"x"}]}')).toBe("Every tool needs a name.");
  });
});

describe("sandboxed tools", () => {
  const sandbox = { module: "m.wasm", sha256: "a".repeat(64), bytes: 10, allowed: [], imports: [], exports: ["run"], readable: true, fuel: 5_000_000, memory_pages: 16, host_calls: 8, timeout_ms: null, output_cap_bytes: null };
  const withTool = (on: boolean) =>
    catalogue({ packs: [{ name: "stats", on, tools: [{ name: "stats.measure", sandbox }, { name: "stats.plain" }] }] as unknown as Catalogue["packs"] });

  it("lists only tools that carry a module and counts the ones that are on", () => {
    expect(sandboxedTools(withTool(true)).map((entry) => entry.tool.name)).toEqual(["stats.measure"]);
    expect(rungStates(null, withTool(true))[8]).toEqual({ text: "1 tool · 1 on", tone: "g" });
    expect(rungStates(null, withTool(false))[8]).toEqual({ text: "1 tool · 0 on", tone: "a" });
  });

  it("says none rather than a count when nothing is sandboxed", () => {
    expect(rungStates(null, catalogue())[8].text).toBe("none · no way to write one yet");
  });

  it("writes the limits as a person reads them", () => {
    expect(limitsLine(sandbox)).toBe("Memory 1 MB · fuel 5 M · 8 host calls");
  });
});

describe("isJudged", () => {
  const brief = { purpose: "", name: "" } as unknown as Parameters<typeof isJudged>[1];
  const check = (id: string) => ({ id }) as Parameters<typeof isJudged>[0];

  it("leaves a check open until its field is touched or holds text, whatever the check is called", () => {
    expect(isJudged(check("kind-purpose"), brief, new Set())).toBe(false);
    expect(isJudged(check("kind-purpose"), brief, new Set(["purpose"]))).toBe(true);
    expect(isJudged(check("reserved-verb"), { ...brief, name: "deploy.now" }, new Set())).toBe(true);
  });
});
