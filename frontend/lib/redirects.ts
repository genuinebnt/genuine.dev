import { API } from "./api";
import { PROXY_PATIENCE_MS } from "./speed/answers";

/** A permanent redirect from an old site path to its replacement (Settings → Redirects, or a rename). */
export type RedirectRule = { from: string; to: string };

const REFRESH_MS = 60_000;
let cached: { rules: Map<string, string>; fetchedAt: number } | null = null;

/** The rules, remembered for a minute: the proxy asks on every request. An unreachable API means none, so the site keeps serving. */
async function loadRules(): Promise<Map<string, string>> {
  if (cached && Date.now() - cached.fetchedAt < REFRESH_MS) return cached.rules;
  let rules = new Map<string, string>();
  try {
    const res = await fetch(`${API}/api/redirects`, { cache: "no-store", signal: AbortSignal.timeout(PROXY_PATIENCE_MS) });
    if (res.ok) rules = new Map(((await res.json()) as RedirectRule[]).map((rule) => [rule.from, rule.to]));
  } catch {
    // Served without redirects until the next refresh.
  }
  cached = { rules, fetchedAt: Date.now() };
  return rules;
}

/** Drops a trailing slash so `/writing/x/` and `/writing/x` are one address, as the rules are stored. */
export function normalisePath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

/** Where `pathname` now lives, or null when no rule covers it. */
export async function findRedirect(pathname: string): Promise<string | null> {
  return (await loadRules()).get(normalisePath(pathname)) ?? null;
}

type TagAlias = { alias: string; tag: string };

let cachedAliases: { aliases: Map<string, string>; fetchedAt: number } | null = null;

/** Old tag spelling → surviving tag, remembered like the rules. An unreachable API means none. */
async function loadTagAliases(): Promise<Map<string, string>> {
  if (cachedAliases && Date.now() - cachedAliases.fetchedAt < REFRESH_MS) return cachedAliases.aliases;
  let aliases = new Map<string, string>();
  try {
    const res = await fetch(`${API}/api/tags/aliases`, { cache: "no-store", signal: AbortSignal.timeout(PROXY_PATIENCE_MS) });
    if (res.ok) aliases = new Map(((await res.json()) as TagAlias[]).map(({ alias, tag }) => [alias, tag]));
  } catch {
    // Served without aliases until the next refresh.
  }
  cachedAliases = { aliases, fetchedAt: Date.now() };
  return aliases;
}

/**
 * `params` with every `tag` that is an old spelling replaced by the tag it now means, or null
 * when none was. One rewrite here covers every page that filters by `?tag=`.
 */
export function rewriteOldTags(params: URLSearchParams, aliases: Map<string, string>): URLSearchParams | null {
  let changed = false;
  const next = new URLSearchParams();
  for (const [key, value] of params) {
    const replacement = key === "tag" ? aliases.get(value.toLowerCase()) : undefined;
    if (replacement !== undefined) changed = true;
    next.append(key, replacement ?? value);
  }
  return changed ? next : null;
}

export async function findTagRedirect(params: URLSearchParams): Promise<URLSearchParams | null> {
  if (!params.has("tag")) return null;
  return rewriteOldTags(params, await loadTagAliases());
}
