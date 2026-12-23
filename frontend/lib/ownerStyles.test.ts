import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import postcss from "postcss";
import { compile } from "sass";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");
const COMPILE_MS = 30_000;

/** The page frame puts the first two on `<main>` for pages under /admin only; the next are parts of an editor dialog, whose names a
 * reader's page uses for something else; `set-…` is the id of a row in Settings. */
const OWNER_ONLY = [/^\.(board-main|editor-fullbleed)$/, /^\.ed-dialog \.(st|k-ai-acts)\b/, /^#set-/];

/** In the header everyone has, but drawn only under /admin. */
const OWNERS_PARTS = [join(root, "components/header/SpeedPill.tsx")];

const files = new Map(["app", "components", "lib"].flatMap((folder) =>
  readdirSync(join(root, folder), { recursive: true, encoding: "utf8" })
    .map((name) => join(root, folder, name))
    .filter((path) => /(?<!\.test)\.tsx?$/.test(path))
    .map((path) => [path, readFileSync(path, "utf8")] as const)));

/** Everything a page can draw: what it imports, and what that imports, at once or later. */
function reachedFrom(pages: string[]): Set<string> {
  const reached = new Set<string>();
  const waiting = [...pages];
  for (let file = waiting.pop(); file; file = waiting.pop()) {
    const source = files.get(file);
    if (source === undefined || reached.has(file) || OWNERS_PARTS.includes(file)) continue;
    reached.add(file);
    for (const [, , wanted] of source.matchAll(/(from|import\(?)\s*"(\.[^"]+)"/g)) {
      const path = join(dirname(file), wanted);
      waiting.push(path, `${path}.ts`, `${path}.tsx`, join(path, "index.ts"), join(path, "index.tsx"));
    }
  }
  return reached;
}

/** The class names written in a file's `className`s, also the ones in a template or a condition. */
function classesIn(source: string): string[] {
  return [...source.matchAll(/className=("[^"]*"|\{(?:[^{}]|\{[^{}]*\})*\})/g)]
    .flatMap(([, value]) => [...value.matchAll(/["`]([^"`]*)["`]/g)])
    .flatMap(([, text]) => text.replace(/\$\{[^}]*\}?/g, " ").split(/\s+/))
    .filter(Boolean);
}

describe("owner.scss", () => {
  it("styles nothing a reader's page draws, since it only loads under /admin", { timeout: COMPILE_MS }, () => {
    const pages = [...files.keys()].filter((path) => /^app\/(?!admin\/)/.test(relative(root, path)));
    const drawn = new Set([...reachedFrom(pages)].flatMap((path) => classesIn(files.get(path)!)));
    const found: string[] = [];
    postcss.parse(compile(join(root, "styles/owner.scss"), { quietDeps: true }).css).walkRules((rule) => {
      found.push(...rule.selectors.filter((selector) => {
        const classes = [...selector.matchAll(/\.([A-Za-z][\w-]*)/g)].map(([, name]) => name);
        return classes.length > 0 && classes.every((name) => drawn.has(name)) && !OWNER_ONLY.some((known) => known.test(selector));
      }));
    });
    expect(found).toEqual([]);
  });
});
