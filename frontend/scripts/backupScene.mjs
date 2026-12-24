/**
 * Builds the drawings for the page the gateway gives while the site cannot answer (`lib/backup/scene.ts`) into the build's own files, from
 * where every version leaves them with the gateway (`serve.mjs`). `scene.js` and `files.json` keep their names, because what asks for them
 * was not made with this build. `files.json` lists what each theme needs, for a browser that keeps it for when the server is gone (`public/sw.js`).
 */
import { writeFile } from "node:fs/promises";
import { rolldown } from "rolldown";

const root = new URL("..", import.meta.url).pathname;
const folder = `${root}.next/static/backup`;
const PAGE_CODE = /^(react|next)(\/|$)/;

const bundle = await rolldown({
  input: { scene: `${root}lib/backup/scene.ts` },
  platform: "browser",
  // Some of the files it reads also hold hooks. Only what is used of them comes along, so neither React nor Next does.
  external: PAGE_CODE,
  treeshake: { moduleSideEffects: false },
});
const { output } = await bundle.write({ dir: folder, format: "esm", minify: true, entryFileNames: "[name].js", chunkFileNames: "[name]-[hash].js" });

const needsThePage = output.find(({ code }) => /(from|import)\s*["'`](react|next)\b/.test(code));
if (needsThePage) throw new Error(`${needsThePage.fileName} needs React or Next, and the backup page has neither`);

const chunks = new Map(output.map((chunk) => [chunk.fileName, chunk]));
function withImports(name, seen = new Set()) {
  // The list still names React where only a hook that was left out asked for it.
  if (seen.has(name) || !chunks.has(name)) return seen;
  seen.add(name);
  chunks.get(name).imports.forEach((each) => withImports(each, seen));
  return seen;
}

/** `new_year` is drawn in `lib/festival/newYear/index.ts`. */
const themeOf = (folder) => folder.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const themes = output.filter((chunk) => chunk.isDynamicEntry).map((chunk) => [themeOf(chunk.name), [...withImports(chunk.fileName, withImports("scene.js"))]]);
await writeFile(`${folder}/files.json`, JSON.stringify(Object.fromEntries(themes)));

const kilobytes = (names) => Math.round(names.reduce((sum, name) => sum + chunks.get(name).code.length, 0) / 1024);
console.log(`Backup page: ${themes.length} themes, ${Math.min(...themes.map(([, files]) => kilobytes(files)))} to ${Math.max(...themes.map(([, files]) => kilobytes(files)))} KB each`);
