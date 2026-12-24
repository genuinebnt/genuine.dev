import { randomUUID } from "node:crypto";
import { copyFile, mkdir, readdir, rename, rm, stat, utimes } from "node:fs/promises";
import { dirname, join, relative } from "node:path";

/** How long a version's files stay after the last start of a version that had them: a tab left open for longer has to load again. */
const KEPT_FOR_MS = 7 * 24 * 60 * 60 * 1000;

async function filesUnder(folder) {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => relative(folder, join(entry.parentPath, entry.name)));
}

/** What keeps its name from version to version (`backupScene.mjs`), with its compressed copy. */
const SAME_NAME = /^backup\/(scene\.js|files\.json)(\.br)?$/;

const sizeOf = (file) => stat(file).then(({ size }) => size, () => null);

/**
 * Copies every file of `built` into `kept` and removes from there what no version has had for a week. A file's name says
 * what is in it, so one that is there already only has its date renewed. The exceptions are in `SAME_NAME`.
 */
export async function keepBuildFiles(built, kept, now = new Date()) {
  let added = 0;
  for (const name of await filesUnder(built)) {
    const [from, to] = [join(built, name), join(kept, name)];
    if (SAME_NAME.test(name) || await sizeOf(to) !== await sizeOf(from)) {
      await mkdir(dirname(to), { recursive: true });
      // Under its real name only once it is whole: the gateway may be asked for it at any moment.
      const unfinished = `${to}.${randomUUID()}.unfinished`;
      await copyFile(from, unfinished);
      await rename(unfinished, to);
      added += 1;
    }
    await utimes(to, now, now);
  }

  let removed = 0;
  for (const name of await filesUnder(kept)) {
    const file = join(kept, name);
    if (now.getTime() - (await stat(file)).mtimeMs <= KEPT_FOR_MS) continue;
    await rm(file, { force: true });
    removed += 1;
  }
  return { added, removed };
}
