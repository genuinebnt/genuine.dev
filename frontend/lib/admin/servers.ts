import { plural } from "../plural";
import { authed } from "./client";

/** Wire shapes of `/api/admin/agent/servers` (backend `api/agent_servers.rs`). */
export type ServerState = "suggested" | "off" | "ready" | "not_tried" | "unavailable" | "changed";

export interface ServerTool {
  /** Its name on the server. */
  name: string;
  /** What the assistant calls it. */
  called: string;
  description: string;
  asks: boolean;
}

export interface ToolServer {
  id: string;
  /** The name of its pack, which its switch uses. */
  name: string;
  title: string;
  url: string;
  note: string;
  token_hint: string | null;
  suggested: boolean;
  tools: ServerTool[];
  state: ServerState;
  detail: string[];
}

/** A tool a server offers, before the owner chose anything. The words are the server's own. */
export interface OfferedTool {
  name: string;
  description: string;
  reads_only: boolean;
  /** Sent back with the choice, so what is kept is what was read. */
  seen: string;
  unusable: string | null;
}

export interface Offer {
  server: string | null;
  tools: OfferedTool[];
}

/** What the owner lets the assistant do with one offered tool. */
export type Use = "off" | "ask" | "use";

export interface ServerInput {
  title: string;
  url: string;
  note: string;
  /** Left out to keep the one saved, empty to remove it. */
  token?: string;
  tools: { name: string; seen: string; asks: boolean }[];
}

const PATH = "/api/admin/agent/servers";
const at = (id: string) => `${PATH}/${encodeURIComponent(id)}`;

export const adminServers = async (): Promise<ToolServer[]> => (await authed(PATH)).json();

/** Asks a server what it offers. Without a `token` the one saved for `id` is used. */
export const adminLookAtServer = async (input: { url: string; token?: string; id?: string }): Promise<Offer> => (await authed(`${PATH}/look`, { method: "POST", body: JSON.stringify(input) })).json();

export const adminSaveServer = async (id: string | null, input: ServerInput): Promise<void> => {
  await authed(id ? at(id) : PATH, { method: id ? "PUT" : "POST", body: JSON.stringify(input) });
};

export const adminRemoveServer = async (id: string): Promise<void> => {
  await authed(at(id), { method: "DELETE" });
};

/** What each offered tool starts at: as it was saved, and off when it is new. */
export function startingUses(offer: Offer, saved: ServerTool[]): Record<string, Use> {
  return Object.fromEntries(
    offer.tools.map((tool) => {
      const before = saved.find((kept) => kept.name === tool.name);
      return [tool.name, !before || tool.unusable ? "off" : before.asks ? "ask" : "use"];
    }),
  );
}

export const picksOf = (offer: Offer, uses: Record<string, Use>): ServerInput["tools"] =>
  offer.tools.filter((tool) => !tool.unusable && (uses[tool.name] ?? "off") !== "off").map((tool) => ({ name: tool.name, seen: tool.seen, asks: uses[tool.name] === "ask" }));

/** The chosen tools a server no longer offers. */
export const goneTools = (offer: Offer, saved: ServerTool[]): string[] => saved.filter((kept) => !offer.tools.some((tool) => tool.name === kept.name)).map((kept) => kept.name);

/** "3 tools, 1 asks you first · papers.example.org" */
export function serverLine(server: ToolServer): string {
  const host = new URL(server.url).host;
  if (server.suggested) return host;
  const asking = server.tools.filter((tool) => tool.asks).length;
  const asks = asking === 0 ? "" : asking === server.tools.length ? ", asks you first" : `, ${plural(asking, "asks", "ask")} you first`;
  return `${plural(server.tools.length, "tool")}${asks} · ${host}`;
}

export const STATE_WORDS: Record<ServerState, string> = {
  suggested: "suggested",
  off: "off",
  ready: "connected",
  not_tried: "not used yet",
  unavailable: "not available",
  changed: "changed",
};
