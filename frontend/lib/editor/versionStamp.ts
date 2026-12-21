/**
 * "Version stamp" (AGENT-PLAN §64.3): the packages a code block imports, found by rule, and the one line that says which
 * releases they are. The versions come from the package lookup (crates.io and npm), never from the model. No React and no editor.
 */
import type { LookupAnswer, LookupItem } from "../referenceLookup";

export type Ecosystem = "crates" | "npm";

export type ImportedPackage = { ecosystem: Ecosystem; name: string };

const RUST_LANGUAGES = new Set(["rust", "rs"]);
const SCRIPT_LANGUAGES = new Set(["js", "jsx", "mjs", "cjs", "javascript", "ts", "tsx", "typescript"]);

/** Paths that are the language itself, not a package that has a version of its own. */
const RUST_BUILT_IN = new Set(["std", "core", "alloc", "crate", "self", "super", "proc_macro", "test"]);
const NODE_BUILT_IN = new Set(["assert", "buffer", "child_process", "cluster", "crypto", "dns", "events", "fs", "http", "http2", "https", "net", "os", "path", "perf_hooks", "process", "querystring", "readline", "stream", "string_decoder", "timers", "tls", "url", "util", "v8", "vm", "worker_threads", "zlib"]);

/** What the lookup can stamp for this language, or `null` when its packages are not in a registry the lookup knows. */
export function ecosystemOf(language: string | null): Ecosystem | null {
  const name = (language ?? "").toLowerCase();
  if (RUST_LANGUAGES.has(name)) return "crates";
  return SCRIPT_LANGUAGES.has(name) ? "npm" : null;
}

function rustPackages(code: string): string[] {
  const found = [
    ...code.matchAll(/^\s*(?:pub(?:\([^)]*\))?\s+)?use\s+(?:::)?([A-Za-z_]\w*)/gm),
    ...code.matchAll(/^\s*extern\s+crate\s+([A-Za-z_]\w*)/gm),
    ...code.matchAll(/#\[\s*([A-Za-z_]\w*)::/g),
  ].map((match) => match[1]);
  return found.filter((name) => !RUST_BUILT_IN.has(name));
}

function scriptPackages(code: string): string[] {
  const specifiers = [
    ...code.matchAll(/\bimport\s+(?:[^"';]*?\s+from\s+)?["']([^"']+)["']/g),
    ...code.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/g),
    ...code.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g),
  ].map((match) => match[1]);
  return specifiers
    .filter((specifier) => !/^(\.|\/|node:)/.test(specifier))
    .map((specifier) => (specifier.startsWith("@") ? specifier.split("/").slice(0, 2).join("/") : specifier.split("/")[0]))
    .filter((name) => !NODE_BUILT_IN.has(name));
}

/** The registry packages `code` imports, each once, in the order they first appear; empty for a language the lookup does not cover. */
export function importedPackages(code: string, language: string | null): ImportedPackage[] {
  const ecosystem = ecosystemOf(language);
  if (!ecosystem) return [];
  const names = ecosystem === "crates" ? rustPackages(code) : scriptPackages(code);
  return [...new Set(names)].map((name) => ({ ecosystem, name }));
}

/** The lookup request for a package; its key is its position, so an answer finds its row. */
export function lookupFor(entry: ImportedPackage, index: number): LookupItem {
  return { key: `pkg-${index}`, source: entry.ecosystem === "crates" ? "crate" : "npm", value: entry.name };
}

/** `1.44.2` as `1.44`, `0.9.1` as `0.9`: the part of a version that says which line of releases it is. A pre-release keeps its tail. */
export function shortVersion(version: string): string {
  const [core, ...tail] = version.split("-");
  const [major, minor] = core.split(".");
  return [minor === undefined ? major : `${major}.${minor}`, ...tail].join("-");
}

export type StampRow = { package: ImportedPackage; status: "asking" | "stamped" | "no-version"; label: string };

/** One row per package: its name with the release the lookup found, or why it has none. */
export function stampRows(packages: ImportedPackage[], answers: (LookupAnswer | "asking" | undefined)[]): StampRow[] {
  return packages.map((entry, index) => {
    const answer = answers[index];
    if (answer === undefined || answer === "asking") return { package: entry, status: "asking", label: entry.name };
    if (answer.status === "found" && answer.version) return { package: entry, status: "stamped", label: `${answer.title || entry.name} ${shortVersion(answer.version)}` };
    return { package: entry, status: "no-version", label: entry.name };
  });
}

/** The line to insert: only packages with a version found are named, so nothing is stamped that was not looked up. */
export function stampSentence(rows: StampRow[]): string {
  const stamped = rows.filter((row) => row.status === "stamped").map((row) => row.label);
  return stamped.length ? `Tested with ${stamped.join(", ")}` : "";
}
