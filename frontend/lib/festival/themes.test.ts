import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DOES, PLACES, type Place } from "../../components/admin/settings/festivals/does";
import { FESTIVALS, WORLDS, loadCostume, outfitName, type Outfit } from "../festivals";
import { sceneOf } from "./alive";
import { SCENE } from "./backdrop";
import { PRESSABLE, dressed, drawnFor, type Area, type Costume, type LeftOut, type Part } from "./costume";
import { fakeBrowser, notesFrom, painted, type Notes } from "./fakePen";
import { hourAt, type Hour } from "./hour";
import { drawIcon } from "./icon";
import { ICONS } from "./icons";
import { lookOf } from "./look";

/**
 * The types make every theme fill in every part of `Costume`. This checks what a type cannot: that each part really draws something, and
 * that a theme is known to the few places that name themes outside TypeScript. docs/THEMES.md is written from the same list.
 */
const THEMES: readonly Outfit[] = [...FESTIVALS, ...WORLDS];
const FRONTEND = path.resolve(__dirname, "../..");
/** What a phone shows of the scene's sheet begins here. */
const PHONE_FROM = 840;
/** Where the three boxes with numbers stand in front of the scene on a wide screen. */
const BOXES = { left: 914, right: 1388, top: 183 };

const NOON = new Date(2027, 2, 20, 12);
const MIDNIGHT = new Date(2027, 2, 20, 23);
const [DUSK, DAWN] = [new Date(2027, 2, 20, 18), new Date(2027, 2, 20, 6)];

/** How a reader who has finished a few posts sees a scene. */
const wornAt = (light: boolean, hour: Hour) => lookOf(light ? [250, 251, 252] : [22, 26, 34], 1, { light, hour, finished: 5, series: { finished: 1, posts: 3 } });
const costumes = new Map<Outfit, (light: boolean, hour?: Hour) => Costume>();
/** In an article: between two blocks, and from a line of words to the block under it. */
const [BLOCK_GAP, LINE_GAP] = [18, 20];
const isLeftOut = (part: unknown): part is LeftOut => drawnFor(part) === null;

beforeAll(async () => {
  vi.stubGlobal("Path2D", fakeBrowser.Path2D);
  vi.stubGlobal("document", fakeBrowser.document);
  for (const theme of THEMES) {
    const make = await loadCostume(theme);
    costumes.set(theme, (light, hour = hourAt(NOON, light)) => make(wornAt(light, hour), false));
  }
});
afterAll(() => void vi.unstubAllGlobals());

const sceneAt = (theme: Outfit, light: boolean, hour: Hour): Notes => {
  const costume = costumes.get(theme)!(light, hour);
  return notesFrom((g) => {
    for (const { still, move } of sceneOf(costume, wornAt(light, hour), { along: { weeks: 0 }, found: 0 })) {
      still?.(g);
      move?.(g, 0);
    }
  });
};
const allDiffer = (pictures: Notes[]) => new Set(pictures.map((notes) => notes.join("\n"))).size === pictures.length;

describe.each(THEMES)("the theme %s", (theme) => {
  describe.each([["light", true], ["dark", false]] as const)("in the %s look", (_, light) => {
    it("tells a story in which every chapter looks different", () => {
      const { tale } = costumes.get(theme)!(light);
      const chapters = Array.from({ length: tale.chapters }, (_, chapter) => notesFrom((g) => tale.draw(g, chapter)));
      expect(tale.chapters).toBeGreaterThan(2);
      expect(painted(chapters.at(-1)!)).toBe(true);
      expect(allDiffer(chapters)).toBe(true);
    });

    it("hides something that changes when it is found, and again by the next day", () => {
      const { secret } = costumes.get(theme)!(light);
      const states = ([0, 1, 2] as const).map((found) => notesFrom((g) => secret.draw(g, found)));
      expect(states.every(painted)).toBe(true);
      expect(allDiffer(states)).toBe(true);
    });

    it("has a dawn and a dusk of its own", () => {
      expect(allDiffer([DUSK, DAWN, light ? NOON : MIDNIGHT].map((now) => sceneAt(theme, light, hourAt(now, light))))).toBe(true);
    });

    it("has lights that come on at dusk", () => {
      const dusk = hourAt(DUSK, light);
      expect(allDiffer([0, 1].map((lamps) => sceneAt(theme, light, { ...dusk, lamps })))).toBe(true);
    });

    it("draws the board of its error pages", () => {
      const { sign } = costumes.get(theme)!(light);
      expect(painted(notesFrom(sign.board))).toBe(true);
    });
  });

  it("hides that thing where a phone shows it too", () => {
    const { x, y, w, h } = costumes.get(theme)!(true).secret.spot;
    expect(x).toBeGreaterThanOrEqual(PHONE_FROM);
    expect(x + w).toBeLessThanOrEqual(SCENE.sheet);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(y + h).toBeLessThanOrEqual(SCENE.height);
  });

  it("keeps what is pressed there off the boxes with numbers", () => {
    const { x, y, w, h } = costumes.get(theme)!(true).secret.spot;
    const middle = { x: x + w / 2, y: y + h / 2 };
    const isBesideThem = middle.x < BOXES.left || middle.x > BOXES.right;
    expect(isBesideThem || middle.y + Math.max(PRESSABLE, h) / 2 <= BOXES.top).toBe(true);
  });

  it("says why for every part of a page it leaves out", () => {
    for (const part of Object.values(costumes.get(theme)!(true).parts)) if (isLeftOut(part)) expect(part.leftOut).toMatch(/\w.*\.$/);
  });

  it("puts something on every block of an article, next to another block, close to something that stands and under words too", () => {
    const box = { x: 0, y: 0, w: 720, h: 120, r: 8 };
    const { parts } = costumes.get(theme)!(false);
    for (const [over, isQuiet] of [[Infinity, false], [BLOCK_GAP, false], [Infinity, true]] as const)
      for (const free of [Infinity, LINE_GAP])
        for (let index = 0; index < 8; index++) {
          const part = { kind: "card", isBlock: true, isQuiet, box, index, sheetX: 0, share: 0, rows: [], room: null, row: null, roomOver: () => over, isEmpty: () => true, isBare: () => true, isClearOver: ({ h }: Area) => h <= free } as unknown as Part;
          expect(dressed(parts, part), `block ${index}, ${over} under a block, ${free} under words`).not.toBeNull();
        }
  });

  it("wears the same icon on the tab as in the settings", () => {
    expect(costumes.get(theme)!(true).icon).toBe(ICONS[theme]);
    expect(painted(notesFrom((g) => drawIcon(g, ICONS[theme], 64)))).toBe(true);
  });

  it("has its pictures for the settings and for shared links (scripts/festival-pictures.mjs, scripts/share-pictures.mjs)", () => {
    const wanted = ["home", "article", "footer"].flatMap((view) => ["light", "dark"].map((look) => `${theme}-${view}-${look}.webp`)).concat(`${theme}-share.png`);
    expect(wanted.filter((name) => !existsSync(path.join(FRONTEND, "public/festivals", name)))).toEqual([]);
  });
});

it("every world can be saved in the settings", () => {
  const server = readFileSync(path.join(FRONTEND, "../backend/src/domain/festivals.rs"), "utf8");
  expect(WORLDS.filter((world) => !new RegExp(`^\\s+${world[0].toUpperCase()}${world.slice(1)},$`, "m").test(server))).toEqual([]);
});

/** docs/THEMES.md, written from what the themes are. */
function guide(): string {
  const intro = readFileSync(path.join(FRONTEND, "lib/festival/themes.intro.md"), "utf8").trimEnd();
  const code = (names: string[]) => names.map((name) => `\`${name}\``).join(", ");
  const { parts: pageParts, ...whole } = costumes.get("christmas")!(true);
  const section = (theme: Outfit) => [`### ${outfitName(theme)}`, "", ...(Object.keys(PLACES) as Place[]).map((place) => `- **${PLACES[place]}:** ${DOES[theme][place]}`), ""];
  const reasons = new Map<string, string[]>();
  for (const theme of THEMES) {
    const { parts, ...rest } = costumes.get(theme)!(true);
    for (const [name, part] of Object.entries({ ...rest, ...parts })) {
      if (!isLeftOut(part)) continue;
      const key = `\`${name}\`: ${part.leftOut}`;
      reasons.set(key, [...(reasons.get(key) ?? []), outfitName(theme)]);
    }
  }
  return [
    intro,
    "",
    "## What every theme fills in",
    "",
    `- The theme as a whole: ${code(Object.keys(whole))}.`,
    `- The parts of a page (\`parts\`): ${code(Object.keys(pageParts))}.`,
    "",
    "## Festivals",
    "",
    ...FESTIVALS.flatMap(section),
    "## Worlds",
    "",
    ...WORLDS.flatMap(section),
    "## Left out, and why",
    "",
    ...[...reasons].map(([reason, themes]) => `- ${reason} (${themes.length === THEMES.length ? "every theme" : themes.join(", ")})`),
    "",
  ].join("\n");
}

it("docs/THEMES.md says what the themes have (`npx vitest run lib/festival/themes.test.ts -u` writes it)", async () => {
  await expect(guide()).toMatchFileSnapshot(path.join(FRONTEND, "../docs/THEMES.md"));
});
