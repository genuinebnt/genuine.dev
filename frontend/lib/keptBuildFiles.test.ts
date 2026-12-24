import { mkdir, mkdtemp, readFile, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { keepBuildFiles } from "../scripts/keptBuildFiles.mjs";

const DAY = 24 * 60 * 60 * 1000;
let folder: string;
let built: string;
let kept: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "build-files-"));
  [built, kept] = [join(folder, "built"), join(folder, "kept")];
  await mkdir(join(built, "chunks"), { recursive: true });
  await mkdir(kept);
});
afterEach(() => rm(folder, { recursive: true }));

const files = async () => (await readdir(kept, { recursive: true })).filter((name) => name.endsWith(".js")).sort();

it("keeps the files of the version before beside those of the new one", async () => {
  await writeFile(join(built, "chunks/a.js"), "one");
  await keepBuildFiles(built, kept);
  await rm(join(built, "chunks/a.js"));
  await writeFile(join(built, "chunks/b.js"), "two");
  await keepBuildFiles(built, kept);
  expect(await files()).toEqual(["chunks/a.js", "chunks/b.js"]);
});

it("removes a file a week after the last version that had it, and only then", async () => {
  await writeFile(join(built, "chunks/still-used.js"), "one");
  await keepBuildFiles(built, kept);
  for (const [name, age] of [["six-days.js", 6], ["eight-days.js", 8]] as const) {
    await writeFile(join(kept, name), "");
    const then = new Date(Date.now() - age * DAY);
    await utimes(join(kept, name), then, then);
  }
  const old = new Date(Date.now() - 30 * DAY);
  await utimes(join(kept, "chunks/still-used.js"), old, old);
  await keepBuildFiles(built, kept);
  expect(await files()).toEqual(["chunks/still-used.js", "six-days.js"]);
});

it("replaces a copy that was cut short", async () => {
  await writeFile(join(built, "chunks/a.js"), "whole");
  await mkdir(join(kept, "chunks"));
  await writeFile(join(kept, "chunks/a.js"), "who");
  await keepBuildFiles(built, kept);
  expect(await readFile(join(kept, "chunks/a.js"), "utf8")).toBe("whole");
});

it("replaces what keeps its name from version to version, even by something as long", async () => {
  await mkdir(join(built, "backup"));
  for (const version of ["one", "two"]) {
    await writeFile(join(built, "backup/scene.js"), version);
    await keepBuildFiles(built, kept);
  }
  expect(await readFile(join(kept, "backup/scene.js"), "utf8")).toBe("two");
});
