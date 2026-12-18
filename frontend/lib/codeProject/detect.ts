import { parseJsonc } from "./jsonc";

/** What the manifests of an imported folder say about it. These only suggest; the writer confirms in the dialog. */
export interface Detected {
  readonly language: string;
  /** The manifest that told us. */
  readonly via: string;
  readonly entry: string | null;
  /** `.vscode/launch.json` named the same entry. */
  readonly confirmedBy: string | null;
}

const clean = (path: string) => path.replace(/^\.\//, "").replace(/^\/+/, "");

function firstExisting(paths: ReadonlySet<string>, candidates: readonly string[]): string | null {
  return candidates.find((c) => paths.has(c)) ?? null;
}

function launchProgram(read: (path: string) => string | null, paths: ReadonlySet<string>): string | null {
  const text = read(".vscode/launch.json");
  const data = text ? (parseJsonc(text) as { configurations?: { program?: unknown }[] } | null) : null;
  for (const config of data?.configurations ?? []) {
    if (typeof config.program !== "string") continue;
    const program = clean(config.program.replace("${workspaceFolder}", ""));
    if (paths.has(program)) return program;
  }
  return null;
}

/**
 * The language and entry file a project's own manifest implies, with VS Code's `launch.json` as a second
 * opinion. `paths` are every path in the folder (including ones that will not be imported); `read` gives
 * a file's text.
 */
export function detectProject(paths: readonly string[], read: (path: string) => string | null): Detected | null {
  const all = new Set(paths);
  const launched = launchProgram(read, all);
  const done = (language: string, via: string, entry: string | null): Detected => ({
    language,
    via,
    entry: launched ?? entry,
    confirmedBy: launched && (entry === null || launched === entry) ? ".vscode/launch.json" : null,
  });

  const cargo = read("Cargo.toml");
  if (cargo !== null) {
    const bin = /\[\[bin\]\][^[]*?\bpath\s*=\s*"([^"]+)"/s.exec(cargo)?.[1];
    return done("Rust", "Cargo.toml", bin ? clean(bin) : firstExisting(all, ["src/main.rs"]));
  }
  const pkg = read("package.json");
  if (pkg !== null) {
    const main = (parseJsonc(pkg) as { main?: unknown } | null)?.main;
    const entry = typeof main === "string" && all.has(clean(main)) ? clean(main) : firstExisting(all, ["index.js", "index.mjs", "src/index.js", "index.ts", "src/index.ts"]);
    return done("Node", "package.json", entry);
  }
  if (read("go.mod") !== null) {
    const cmd = paths.find((p) => /^cmd\/[^/]+\/main\.go$/.test(p)) ?? null;
    return done("Go", "go.mod", firstExisting(all, ["main.go"]) ?? cmd);
  }
  if (read("pyproject.toml") !== null || all.has("requirements.txt") || all.has("main.py")) {
    return done("Python", read("pyproject.toml") !== null ? "pyproject.toml" : all.has("requirements.txt") ? "requirements.txt" : "main.py", firstExisting(all, ["main.py", "__main__.py", "app.py", "src/main.py"]));
  }
  return null;
}
