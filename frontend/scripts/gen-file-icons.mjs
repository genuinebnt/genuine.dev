// Writes styles/_file-icons.scss: the explorer's file-type icons, from the open-source Devicon set (MIT, https://devicon.dev).
//   npm pack devicon && tar xzf devicon-*.tgz -C /tmp/devicon && node scripts/gen-file-icons.mjs /tmp/devicon/package
// Each icon is reduced to its shapes and used as a CSS mask, so one hue (--fc) tints it and it follows light and dark.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const source = process.argv[2];
if (!source) throw new Error("Usage: node scripts/gen-file-icons.mjs <unpacked devicon package dir>");

// Devicon name, the colour token that tints it, and the file extensions (or lower-cased file names) it stands for.
const ICONS = [
    ["go", "fnc", ["go", "mod", "sum", "work"]],
    ["rust", "warn", ["rs"]],
    ["python", "vio", ["py", "pyi", "pyw"]],
    ["typescript", "fnc", ["ts", "mts", "cts"]],
    ["react", "fnc", ["tsx", "jsx"]],
    ["javascript", "warn", ["js", "mjs", "cjs"]],
    ["json", "grn", ["json", "jsonc", "json5"]],
    ["yaml", "bad", ["yaml", "yml"]],
    ["html5", "warn", ["html", "htm"]],
    ["css3", "fnc", ["css"]],
    ["sass", "vio", ["scss", "sass"]],
    ["java", "warn", ["java"]],
    ["c", "fnc", ["c", "h"]],
    ["cplusplus", "fnc", ["cpp", "cc", "cxx", "hpp", "hh"]],
    ["csharp", "vio", ["cs"]],
    ["ruby", "bad", ["rb", "rake", "gemspec"]],
    ["php", "vio", ["php"]],
    ["swift", "warn", ["swift"]],
    ["kotlin", "vio", ["kt", "kts"]],
    ["bash", "grn", ["sh", "bash", "zsh"]],
    ["docker", "fnc", ["dockerfile"]],
    ["vuejs", "grn", ["vue"]],
    ["svelte", "bad", ["svelte"]],
    ["zig", "warn", ["zig"]],
    ["haskell", "vio", ["hs"]],
    ["scala", "bad", ["scala"]],
    ["dart", "fnc", ["dart"]],
    ["r", "fnc", ["r"]],
    ["cmake", "mut", ["cmake", "cmakelists.txt"]],
    ["terraform", "vio", ["tf", "tfvars"]],
    ["graphql", "bad", ["graphql", "gql"]],
];
// Not in Devicon in a size worth shipping, or not a language at all: drawn here as plain shapes on a 16-unit grid.
const DRAWN = [
    ["markdown", "mut", ["md", "markdown", "mdx"], "<path d='M2 3h12a.9.9 0 01.9.9v8.2a.9.9 0 01-.9.9H2a.9.9 0 01-.9-.9V3.9A.9.9 0 012 3zm1.4 7.6h1.3V7.4l1.3 1.6 1.3-1.6v3.2h1.3V5.4H7.3L6 7 4.7 5.4H3.4zm7.4-5.2v2.6H9.3L11.4 11l2.1-3H12V5.4z' fill-rule='evenodd'/>"],
    ["sql", "fnc", ["sql", "db", "sqlite"], "<ellipse cx='8' cy='3.8' rx='5.2' ry='2'/><path d='M2.8 6v4c0 1.1 2.3 2 5.2 2s5.2-.9 5.2-2V6c0 1.1-2.3 2-5.2 2S2.8 7.1 2.8 6z'/>"],
    ["toml", "dim", ["toml", "ini", "cfg", "conf", "env"], "<path d='M8 1.5l1.2 1.6 2-.5.6 1.9 1.9.7-.6 1.9L14.5 8l-1.4 1.4.6 1.9-1.9.7-.6 1.9-2-.5L8 14.5l-1.2-1.6-2 .5-.6-1.9-1.9-.7.6-1.9L1.5 8l1.4-1.4-.6-1.9 1.9-.7.6-1.9 2 .5zM8 5.6a2.4 2.4 0 100 4.8 2.4 2.4 0 000-4.8z' fill-rule='evenodd'/>"],
    ["make", "mut", ["makefile", "mk", "justfile"], "<path d='M2 3h12v2.2H2zM2 6.9h12v2.2H2zM2 10.8h8v2.2H2z'/>"],
    ["lock", "dim", ["lock", "sum.lock"], "<path d='M4.5 7V5.2a3.5 3.5 0 017 0V7h.8c.4 0 .7.3.7.7v6c0 .4-.3.7-.7.7H3.7c-.4 0-.7-.3-.7-.7v-6c0-.4.3-.7.7-.7zm1.5 0h4V5.2a2 2 0 00-4 0z' fill-rule='evenodd'/>"],
];
const VARIANTS = ["plain", "original"];

function shapesOf(svg) {
    const viewBox = /viewBox="([^"]+)"/.exec(svg)?.[1] ?? "0 0 128 128";
    const body = svg.replace(/<\?xml[^>]*>|<!--[\s\S]*?-->/g, "");
    const inner = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(body)?.[1] ?? "";
    // Only the geometry is kept: colours and ids do not matter to a mask, and `defs`, gradients and clip paths would not survive it anyway.
    const shapes = (inner.match(/<(path|circle|ellipse|rect|polygon|polyline)\b[^>]*>/g) ?? [])
        .filter((tag) => !/fill="none"/.test(tag) || /stroke=/.test(tag))
        .map((tag) => tag.replace(/\s(fill|stroke|stroke-[a-z]+|style|class|id|opacity|fill-opacity)="[^"]*"/g, "").replace(/\/?>$/, "/>"));
    // Cutting digits (never rounding or dropping zeros) keeps compact path data like "1.2.3" tokenised the same.
    const rounded = shapes.map((tag) => tag.replace(/(\d*\.\d{2})\d+/g, "$1"));
    return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${viewBox}'>${rounded.join("")}</svg>`;
}

const dataUri = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/%20/g, " ").replace(/%3D/g, "=").replace(/%3A/g, ":").replace(/%2F/g, "/").replace(/%22/g, "'")}")`;

const rules = [];
for (const [name, token, extensions] of ICONS) {
    const file = VARIANTS.map((variant) => join(source, "icons", name, `${name}-${variant}.svg`)).find(existsSync);
    if (!file) throw new Error(`No Devicon file for ${name}`);
    const selector = extensions.map((extension) => `.fi[data-ext="${extension}"]`).join(",\n");
    rules.push(`${selector} { --ico: ${dataUri(shapesOf(readFileSync(file, "utf8")))}; --fc: var(--${token}); }`);
}

for (const [, token, extensions, shapes] of DRAWN) {
    const selector = extensions.map((extension) => `.fi[data-ext="${extension}"]`).join(",\n");
    rules.push(`${selector} { --ico: ${dataUri(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'>${shapes}</svg>`)}; --fc: var(--${token}); }`);
}

const out = `// GENERATED by scripts/gen-file-icons.mjs from the Devicon set (MIT, https://devicon.dev). Do not edit by hand.
// The explorer's file-type icons: .fi[data-ext] is a mask tinted by --fc, so one hue follows light and dark.
${rules.join("\n")}
`;
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "../styles/_file-icons.scss"), out);
console.log(`${ICONS.length + DRAWN.length} icons, ${(out.length / 1024).toFixed(1)} KB`);
