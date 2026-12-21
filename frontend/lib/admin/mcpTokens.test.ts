import { describe, expect, it } from "vitest";
import { daysLeft, desktopSetting, tokenState, type McpToken } from "./mcpTokens";

const token = (more: Partial<McpToken>): McpToken => ({
  id: "t1",
  label: "Claude Desktop",
  scope: "propose",
  created_at: "2026-12-01T00:00:00Z",
  expires_at: "2026-12-31T00:00:00Z",
  last_used_at: null,
  revoked_at: null,
  ...more,
});

describe("access tokens", () => {
  const now = Date.parse("2026-12-21T00:00:00Z");

  it("says why a token no longer opens anything, revoked before expired", () => {
    expect(tokenState(token({}), now)).toBe("live");
    expect(tokenState(token({ expires_at: "2026-12-20T00:00:00Z" }), now)).toBe("expired");
    expect(tokenState(token({ expires_at: "2026-12-20T00:00:00Z", revoked_at: "2026-12-19T00:00:00Z" }), now)).toBe("revoked");
  });

  it("counts whole days left, rounding up so the last day still reads as one", () => {
    expect(daysLeft("2026-12-31T00:00:00Z", now)).toBe(10);
    expect(daysLeft("2026-12-21T06:00:00Z", now)).toBe(1);
  });

  it("writes the Claude Desktop setting with the token in the header and parses as JSON", () => {
    const setting = JSON.parse(desktopSetting("https://genuine.dev", "mcp_abc"));
    expect(setting.mcpServers.genuine.args).toContain("https://genuine.dev/api/mcp");
    expect(setting.mcpServers.genuine.args).toContain("Authorization: Bearer mcp_abc");
  });
});
