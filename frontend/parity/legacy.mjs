/**
 * Fails when old-design code is back: a stylesheet class nothing renders, or a token, theme family or
 * selector that belongs to the design before the redesign. No browser or server needed, so it runs in CI
 * with the other frontend checks.
 *
 *   node parity/legacy.mjs
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function walk(dir, extensions, found = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, extensions, found);
    else if (extensions.some((e) => path.endsWith(e))) found.push(path);
  }
  return found;
}
const read = (files) => files.map((f) => readFileSync(f, "utf8")).join("\n");

const styles = walk(join(root, "frontend/styles"), [".scss"]);
const stylesheet = read(styles);
const rendering = read([
  ...walk(join(root, "frontend/app"), [".ts", ".tsx"]),
  ...walk(join(root, "frontend/components"), [".ts", ".tsx"]),
  ...walk(join(root, "frontend/lib"), [".ts", ".tsx"]),
  ...walk(join(root, "frontend/hooks"), [".ts", ".tsx"]),
  ...walk(join(root, "backend/src"), [".rs"]),
  ...walk(join(root, "backend/crates"), [".rs"]),
]);

/** Classes added by libraries or composed at runtime, which a text search cannot see. */
const NOT_OURS = /^(hljs-|ProseMirror|mermaid|katex-|edge|node|label|flowchart|arrow|actor|message|divider|class_|function_|grammar-|column-resize|has-focus|is-empty|exited|hl-|media-error|selectedCell|tableWrapper|cov-|k-st-|ctf-diff|callout-)/;

const problems = [];
const classes = new Set(
  [...stylesheet.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "").matchAll(/\.([a-zA-Z_][\w-]*)(?![\w-]|\()/g)].map((m) => m[1]).filter((c) => !/^\d/.test(c)),
);
for (const name of classes) {
  if (NOT_OURS.test(name) || rendering.includes(name)) continue;
  const prefix = name.split("-")[0];
  if (new RegExp(`${prefix}-\\$\\{`).test(rendering)) continue;
  if (/^(woff2?|ttf|svg|png)$/.test(name)) continue;
  problems.push(`stylesheet class .${name} is not rendered by any component (old design?)`);
}

const FORBIDDEN = [
  [/--teal\b/, "the --teal token (old palette); use --grn"],
  [/data-theme="(dark|light|ayu|ayu-light)"/, "a retired theme family (Default, Ayu)"],
  [/\.(fg-input|feat-card|pcard|post-table|modal-bg|dt-picker)/, "a selector from the old design"],
];
for (const file of styles) {
  const text = readFileSync(file, "utf8");
  for (const [pattern, why] of FORBIDDEN) if (pattern.test(text)) problems.push(`${file.replace(root + "/", "")}: ${why}`);
}

if (problems.length) {
  console.error(`Old-design code found:\n${problems.map((p) => `  ${p}`).join("\n")}`);
  process.exit(1);
}
console.log("No old-design code found.");
