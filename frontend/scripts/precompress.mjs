/**
 * Writes a brotli copy beside every script and stylesheet of the build (`x.css` gets `x.css.br`); `next.config.mjs` answers with it.
 *
 * Next compresses these files as they are asked for, with gzip, and the cache in front of the site keeps what it is given. Brotli at its
 * best level is a quarter smaller for the stylesheet, and far too slow to do while a reader waits.
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants } from "node:zlib";

const compress = promisify(brotliCompress);
const root = new URL("../.next/static", import.meta.url).pathname;

const entries = await readdir(root, { recursive: true });
const files = entries.filter((name) => /\.(js|css)$/.test(name)).map((name) => join(root, name));

const sizes = await Promise.all(files.map(async (file) => {
  const source = await readFile(file);
  const packed = await compress(source, { params: { [constants.BROTLI_PARAM_SIZE_HINT]: source.length } });
  await writeFile(`${file}.br`, packed);
  return [source.length, packed.length];
}));

const total = (at) => Math.round(sizes.reduce((sum, size) => sum + size[at], 0) / 1024);
console.log(`Brotli: ${files.length} files, ${total(0)} KB to ${total(1)} KB`);
