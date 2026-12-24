import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { FESTIVALS, WORLDS } from "../festivals";

/** `scripts/backupScene.mjs` tells the themes apart by the folder each is drawn in. */
it.each([...FESTIVALS, ...WORLDS])("%s is drawn in a folder of its own name", (theme) => {
  const folder = theme.replace(/_(.)/g, (_, letter: string) => letter.toUpperCase());
  expect(existsSync(join(__dirname, "../festival", folder, "index.ts"))).toBe(true);
});
