import { DAY_MS } from "../dates";
import { authed } from "./client";

export type McpScope = "read" | "propose";

/** One access token as the list shows it; never the token itself. */
export type McpToken = {
  id: string;
  label: string;
  scope: McpScope;
  created_at: string;
  expires_at: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
};

export const adminMcpTokens = async (): Promise<McpToken[]> => (await authed("/api/admin/mcp/tokens")).json();

/** The token text comes back here only: the server keeps a hash. */
export const adminMakeMcpToken = async (input: { label: string; scope: McpScope; days: number }): Promise<McpToken & { token: string }> =>
  (await authed("/api/admin/mcp/tokens", { method: "POST", body: JSON.stringify(input) })).json();

export const adminRevokeMcpToken = (id: string) => authed(`/api/admin/mcp/tokens/${encodeURIComponent(id)}`, { method: "DELETE" });

/** Where a token stands: live, or why it no longer opens anything. */
export function tokenState(token: McpToken, now: number = Date.now()): "live" | "revoked" | "expired" {
  if (token.revoked_at) return "revoked";
  if (token.expires_at && Date.parse(token.expires_at) <= now) return "expired";
  return "live";
}

/** The setting Claude Desktop reads to reach the server: `mcp-remote` carries the bearer token, since Desktop speaks to local commands. */
export function desktopSetting(origin: string, token: string): string {
  return JSON.stringify(
    { mcpServers: { genuine: { command: "npx", args: ["-y", "mcp-remote", `${origin}/api/mcp`, "--header", `Authorization: Bearer ${token}`] } } },
    null,
    2,
  );
}

/** Days from `now` to `iso`, for "expires in 29 days"; zero or less once passed. */
export function daysLeft(iso: string, now: number = Date.now()): number {
  return Math.ceil((Date.parse(iso) - now) / DAY_MS);
}
