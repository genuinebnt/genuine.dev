import { describe, expect, it } from "vitest";
import { agentsFor, connectorWords, effectWords, quotaWords, tierRange, usageByTool, usageWords, type PackAgent, type PackConnector, type PackTool } from "./packs";

const tool = (tier: PackTool["tier"], effect: PackTool["effect"]): PackTool => ({ name: "site.read", title: null, tier, effect, audiences: ["admin"], requires_owner: false, on: true, share: null, client_action: null });

describe("pack facts", () => {
  it("names one rank or the span", () => {
    expect(tierRange([tool("T1", "read")])).toBe("T1");
    expect(tierRange([tool("T0", "read"), tool("T2", "propose")])).toBe("T0 to T2");
    expect(tierRange([])).toBe("no tools");
  });

  it("says read only only when every tool just reads", () => {
    expect(effectWords([tool("T0", "read")])).toBe("read only");
    expect(effectWords([tool("T0", "read"), tool("T1", "propose")])).toBe("reads and proposes");
    expect(effectWords([tool("T0", "read"), tool("T1", "external")])).toBe("reaches outside");
  });

  it("words each audience's limits and skips an audience with none", () => {
    expect(quotaWords({ guest: { runs_per_day: 20, cost_micros_per_day: 3_000_000 }, admin: {} })).toEqual(["guest: 20 runs a day, $3.00 a day"]);
  });

  it("calls a changed MCP server what it is and an unused web API ready", () => {
    const base: PackConnector = { domain: "d", name: "n", kind: "mcp", origin: "https://x", audiences: [], state: "changed", detail: ["search"], pinned: 1, changes: [] };
    expect(connectorWords(base)).toBe("schema changed");
    expect(connectorWords({ ...base, state: "not_tried" })).toBe("not used yet");
    expect(connectorWords({ ...base, kind: "http", state: "not_tried" })).toBe("ready");
  });

  it("lists the owner's agents before the visitors'", () => {
    const agent = (name: string, audience: string): PackAgent => ({ name, domain: "d", audience, version: 1, packs: [], tier_ceiling: "T0", steps: null });
    expect(agentsFor([agent("reader", "guest"), agent("writer", "admin")]).map((a) => a.name)).toEqual(["writer", "reader"]);
  });
});

describe("tool usage", () => {
  it("reads the counts by tool name and words a tool nobody asked for", () => {
    const counts = usageByTool([{ tool: "docs.list", calls: 12, last_at: "2026-12-20T10:00:00Z" }]);
    expect(counts.get("docs.list")).toBe(12);
    expect(usageWords(counts.get("docs.list"))).toBe("12 calls in 30 days");
    expect(usageWords(1)).toBe("1 call in 30 days");
    expect(usageWords(counts.get("memory.remember"))).toBe("not used in 30 days");
  });
});

describe("importLines", () => {
  it("says a kept skill passes and names why another was not kept", async () => {
    const { importLines } = await import("./packs");
    const lines = importLines([
      { folder: "a", name: "a", problems: [], kept: true },
      { folder: "b", name: null, problems: ["the skill has no description", "the skill has no body"], kept: false },
    ]);
    expect(lines[0]).toMatchObject({ label: "a", ok: true });
    expect(lines[1]).toMatchObject({ label: "b", ok: false, why: "the skill has no description; the skill has no body" });
  });
});

describe("reloadLine", () => {
  it("shows the versions of a changed pack and the reason a pack was kept as it was", async () => {
    const { reloadLine } = await import("./packs");
    const changed = reloadLine({ pack: "calc", status: "changed", from_version: 1, to_version: 2, changes: ["tool `calc.sum` changed"], why: null });
    expect(changed).toEqual({ label: "changed: calc v1 → v2", detail: "tool `calc.sum` changed" });
    const refused = reloadLine({ pack: "stats", status: "refused", from_version: 2, to_version: 2, changes: [], why: "version 2 does not go above the live version 2" });
    expect(refused.label).toBe("kept as it was: stats v2");
    expect(refused.detail).toContain("does not go above");
  });
});
