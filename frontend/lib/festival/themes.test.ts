import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { doesAt } from "../../components/admin/settings/festivals/does";
import { contrastRatio, parseHex } from "../contrast";
import { ONE_FOR_EVERY_PAGE, PLACES, placesOf, type Place } from "../themeChoices";
import { THEME_OPTIONS, type OwnChoices, type ThemeOption } from "../themeOptions";
import { FESTIVALS, WORLDS, loadCostume, outfitName, type Outfit } from "../festivals";
import { sceneOf } from "./alive";
import { SCENE } from "./backdrop";
import { PRESSABLE, dressed, drawnFor, type Air, type Area, type Costume, type Drawing, type LeftOut, type Part, type PartKind } from "./costume";
import { fakeBrowser, notesFrom, painted, type Notes } from "./fakePen";
import { hourAt, type Hour } from "./hour";
import { drawIcon } from "./icon";
import { ICONS } from "./icons";
import { lookOf } from "./look";
import { TITLED, type SitePage } from "./sitePage";

/**
 * The types make every theme fill in every part of `Costume`. This checks what a type cannot: that each part really draws something, and
 * that a theme is known to the few places that name themes outside TypeScript. docs/THEMES.md is written from the same list.
 */
const THEMES: readonly Outfit[] = [...FESTIVALS, ...WORLDS];
/** The others keep the small things they are known by, and have only another picture on each page. */
const OTHER_THINGS_ON_EVERY_PAGE: readonly Outfit[] = ["megacity"];
const FRONTEND = path.resolve(__dirname, "../..");
/** Under the ground and behind the screens there is no sky. */
const WITHOUT_A_SKY: Partial<Record<Outfit, SitePage[]>> = { megacity: ["graph", "til"] };
/** Rooms without a window: at dusk they are darker and their lamps burn, but dawn is no different. */
const WITHOUT_A_WINDOW: Partial<Record<Outfit, SitePage[]>> = { lunar_new_year: ["topics", "status"], valentine: ["guestbook"], easter: ["wiki"], halloween: ["serie", "wiki"] };
/** The room beside a title on a wide page. */
const BESIDE_TITLE = { x: 500, w: 540, free: 860, floor: 110, tall: 100 };
/** What a phone shows of the scene's sheet begins here. */
const PHONE_FROM = 840;
/** Where the three boxes with numbers stand in front of the scene on a wide screen. */
const BOXES = { left: 914, right: 1388, top: 183 };

const NOON = new Date(2027, 2, 20, 12);
const MIDNIGHT = new Date(2027, 2, 20, 23);
const [DUSK, DAWN] = [new Date(2027, 2, 20, 18), new Date(2027, 2, 20, 6)];

/** How a reader who has finished a few posts sees a scene. */
const wornAt = (light: boolean, hour: Hour, own: OwnChoices = {}) => lookOf(light ? [250, 251, 252] : [22, 26, 34], 1, { light, hour, finished: 5, series: { finished: 1, posts: 3 }, own });
const costumes = new Map<Outfit, (light: boolean, hour?: Hour, own?: OwnChoices, moving?: boolean) => Costume>();
/** In an article: between two blocks, and from a line of words to the block under it. */
const [BLOCK_GAP, LINE_GAP] = [18, 20];
/** What the mark and the menu stand on: the page, and the bars over it. */
const GROUND = { light: "#ffffff", dark: "#161a22" };
/** How far two colours are from each other, as a straight line through red, green and blue. */
const apart = (a: string, b: string) => Math.hypot(...parseHex(a)!.map((channel, i) => channel - parseHex(b)![i]));
/** Between two cards at the side of a page. */
const CARD_GAP = 8;
const isLeftOut = (part: unknown): part is LeftOut => drawnFor(part) === null;

beforeAll(async () => {
  vi.stubGlobal("Path2D", fakeBrowser.Path2D);
  vi.stubGlobal("document", fakeBrowser.document);
  for (const theme of THEMES) {
    const make = await loadCostume(theme, "home");
    costumes.set(theme, (light, hour = hourAt(NOON, light), own = {}, moving = false) => make(wornAt(light, hour, own), moving));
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
/** One part of every kind, with room round it for anything. */
const partOf = (kind: PartKind, index: number): Part => ({
  kind,
  element: { matches: () => false, querySelector: () => null } as unknown as HTMLElement,
  box: { x: 0, y: 0, w: kind === "avatar" ? 34 : 620, h: kind === "avatar" ? 34 : kind === "parts" ? 700 : 150, r: 12 },
  index, page: "home", sheetX: 400, isBlock: false, isCalm: false, share: 0.6, fresh: false,
  rows: [60, 180, 300].map((y, i) => ({ y, read: i < 2 })),
  room: { x: 200, w: 400, floor: 150, tall: 140, free: 400 },
  row: { x: 0, w: 620, after: index },
  margin: null, roomOver: () => 90, isEmpty: () => true, isBare: () => true, isClearOver: () => true,
});
const AIR: Air = { w: 1440, h: 900, ends: 900, left: 120, right: 120, margins: [{ from: 0, to: 44 }, { from: 1396, to: 1440 }], sides: [{ from: 0, to: 44 }, { from: 1396, to: 1440 }], page: "home", reading: false, home: true, overScene: true, clear: () => "margin" };
const FOOTER = { w: 1440, field: { x: 900, y: 80, w: 400, h: 60, r: 10 }, bars: [{ x: 200, y: 260, w: 12, h: 40, r: 2 }], ground: 300, isLow: false };
/** The parts that an option of some theme is about. */
const WITH_OPTIONS = ["card", "rule", "avatar", "lost", "parts"] as const satisfies PartKind[];
/** A short name for all that a theme draws, over its whole loop: what comes by once and what answers a pointer too. */
function everythingOf(theme: Outfit, own: OwnChoices, light: boolean, now: Date): string {
  const costume = costumes.get(theme)!(light, hourAt(now, light), own, true);
  const times = Array.from({ length: 12 }, (_, i) => (i / 12) * costume.period);
  const notes = notesFrom((g) => {
    const draw = ({ still, move, touched, follows, arrives }: Omit<Drawing, "area">, moments = times) => {
      still?.(g);
      for (const t of moments) move?.(g, t);
      for (const since of [0.3, 1.1]) touched?.draw(g, 0.7, since);
      follows?.draw(g, 0.6);
      arrives?.draw(g, 1);
    };
    for (const layer of costume.scene) draw(layer);
    for (const footer of costume.footer(FOOTER)) draw(footer);
    for (const kind of WITH_OPTIONS) for (const index of [0, 1, 2]) {
      const drawing = drawnFor(costume.parts[kind])?.(partOf(kind, index));
      if (drawing) draw(drawing, [0, 2]);
    }
    for (const t of times) costume.air(g, t, AIR);
  });
  return createHash("sha1").update(notes.join("\n")).digest("hex");
}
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

  it.each([["on a wide page", { x: 500, w: 560, free: 860 }], ["on a phone", { x: 130, w: 110, free: 110 }]] as const)("has something that moves beside the title of Articles, %s", (_, stretch) => {
    for (const light of [true, false]) {
      const costume = costumes.get(theme)!(light, undefined, undefined, true);
      const scene = drawnFor(costume.parts.shelf)!({ ...partOf("shelf", 0), room: { ...stretch, floor: 150, tall: 140 } })!;
      expect(allDiffer([0, 0.13, 0.31].map((share) => notesFrom((g) => scene.move?.(g, share * costume.period))))).toBe(true);
    }
  });

  it.runIf(ONE_FOR_EVERY_PAGE.includes(theme))("has another picture beside every title, and each of them moves", async () => {
    const strip = { x: -16, w: 390, free: 390, floor: 0, tall: 92, isStrip: true } as const;
    const pages: SitePage[] = ["articles", ...TITLED];
    const makes = await Promise.all(pages.map((page) => loadCostume(theme, page)));
    for (const light of [true, false]) for (const room of [BESIDE_TITLE, strip]) {
      const beside = pages.map((page, i) => {
        const { parts, period } = makes[i](wornAt(light, hourAt(NOON, light)), true);
        return { period, ...drawnFor(parts.place)!({ ...partOf("place", 0), page, room })! };
      });
      expect(allDiffer(beside.map(({ still }) => notesFrom((g) => still!(g))))).toBe(true);
      // Any wider than the screen and the page can be pushed sideways.
      if (room === strip) for (const [i, { area }] of beside.entries()) expect([area.x >= room.x, area.x + area.w <= room.x + room.w], pages[i]).toEqual([true, true]);
      for (const [i, { move, period, loop = period }] of beside.entries()) expect(allDiffer([0, 0.13, 0.31].map((share) => notesFrom((g) => move?.(g, share * loop)))), pages[i]).toBe(true);
    }
  });

  it.runIf(ONE_FOR_EVERY_PAGE.includes(theme)).each(TITLED)("has a picture for %s with a dawn and a dusk, in which more moves than what comes down", async (page) => {
    const make = await loadCostume(theme, page);
    for (const light of [true, false]) {
      const picture = (now: Date) => drawnFor(make(wornAt(light, hourAt(now, light)), false).parts.place)!({ ...partOf("place", 0), page, room: BESIDE_TITLE })!;
      const hours = [DUSK, ...(WITHOUT_A_WINDOW[theme]?.includes(page) ? [] : [DAWN]), light ? NOON : MIDNIGHT];
      if (!WITHOUT_A_SKY[theme]?.includes(page)) expect(allDiffer(hours.map((now) => {
        const { still, move } = picture(now);
        return notesFrom((g) => { still!(g); move?.(g, 0); });
      }))).toBe(true);
      const { move, loop } = picture(light ? NOON : MIDNIGHT);
      expect(allDiffer([0, 0.13, 0.31].map((share) => notesFrom((g) => move?.(g, share * loop!))))).toBe(true);
    }
  });

  it.runIf(OTHER_THINGS_ON_EVERY_PAGE.includes(theme))("has other small things on the cards and in the margins of every page", async () => {
    const pages: SitePage[] = ["home", "articles", "post", ...TITLED];
    const makes = await Promise.all(pages.map((page) => loadCostume(theme, page)));
    for (const light of [true, false]) {
      const here = pages.map((page, i) => ({ page, ...makes[i](wornAt(light, hourAt(NOON, light)), true) }));
      expect(allDiffer(here.map(({ page, parts }) => notesFrom((g) => [0, 1, 2, 3].forEach((index) => dressed(parts, { ...partOf("card", index), page })?.still?.(g)))))).toBe(true);
      expect(allDiffer(here.map(({ page, air }) => notesFrom((g) => air(g, 1, { ...AIR, page }))))).toBe(true);
    }
  });

  it("says why for every part of a page it leaves out, and where nothing comes down", () => {
    const { parts, falls } = costumes.get(theme)!(true);
    for (const part of [...Object.values(parts), falls]) if (isLeftOut(part)) expect(part.leftOut).toMatch(/\w.*\.$/);
  });

  it("puts something on every block of an article and every card at the side, next to another and under words too", () => {
    const box = { x: 0, y: 0, w: 720, h: 120, r: 8 };
    const { parts } = costumes.get(theme)!(false);
    for (const [over, isCalm] of [[Infinity, true], [BLOCK_GAP, true], [Infinity, false], [CARD_GAP, false]] as const)
      for (const free of [Infinity, LINE_GAP])
        for (let index = 0; index < 8; index++) {
          const part = { kind: "card", isBlock: true, isCalm, box, index, sheetX: 0, share: 0, rows: [], room: null, row: null, roomOver: () => over, isEmpty: () => true, isBare: () => true, isClearOver: ({ h }: Area) => h <= free } as unknown as Part;
          expect(dressed(parts, part), `block ${index}, ${over} under a block, ${free} under words`).not.toBeNull();
        }
  });

  describe("has options of its own", () => {
    const looks: (readonly [light: boolean, now: Date])[] = [[false, DUSK], [true, DUSK], [true, NOON]];
    const usual = new Map<number, string>();
    const asItComes = (i: number) => usual.get(i) ?? usual.set(i, everythingOf(theme, {}, ...looks[i])).get(i);

    it.each(Object.entries<ThemeOption>(THEME_OPTIONS[theme]))("and draws something else for every choice of: %s", (name, option) => {
      const choices = option.kind === "switch" ? [!option.usual] : Object.keys(option.from).filter((value) => value !== option.usual);
      expect(choices.filter((value) => looks.every((look, i) => everythingOf(theme, { [name]: value }, ...look) === asItComes(i)))).toEqual([]);
    });
  });

  it("wears the same icon on the tab as in the settings", () => {
    expect(costumes.get(theme)!(true).icon).toBe(ICONS[theme]);
    expect(painted(notesFrom((g) => drawIcon(g, ICONS[theme], 64)))).toBe(true);
  });

  it.each(["light", "dark"] as const)("has four colours for the menu and the mark, each seen well and told from the others: %s", (look) => {
    const { [look]: colours } = ICONS[theme].colours;
    expect(colours.filter((colour) => contrastRatio(colour, GROUND[look]) < 3)).toEqual([]);
    expect(colours.flatMap((a, i) => colours.slice(i + 1).map((b) => [a, b])).filter(([a, b]) => apart(a, b) < 45)).toEqual([]);
  });

  it("has its pictures for the settings and for shared links (scripts/festival-pictures.mjs, scripts/share-pictures.mjs)", () => {
    const wanted = ["light", "dark"].map((look) => `${theme}-home-${look}.webp`).concat(`${theme}-share.png`);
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
  const optionWords = (option: ThemeOption) => `${option.label} (${option.kind === "switch" ? (option.usual ? "on" : "off") : Object.entries(option.from).map(([value, label]) => (value === option.usual ? `**${label}**` : label)).join(", ")})`;
  const code = (names: string[]) => names.map((name) => `\`${name}\``).join(", ");
  const { parts: pageParts, ...whole } = costumes.get("christmas")!(true);
  const section = (theme: Outfit) => [`### ${outfitName(theme)}`, "", ...placesOf(theme).map((place) => `- **${PLACES[place]}:** ${doesAt(theme, place)}`), `- **Its own options:** ${Object.values<ThemeOption>(THEME_OPTIONS[theme]).map(optionWords).join("; ")}.`, ""];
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

/** How high the strip is that a phone's page keeps for its scene. */
const STRIP = 92;
/** The page takes these colours from the stylesheet, so that they are right from the first paint and no script has to run for them. */
const colourStyles = () =>
  [
    "// Written by `npx vitest run lib/festival/themes.test.ts -u` from the `colours` of every theme's icon.ts.",
    ...THEMES.flatMap((theme) => {
      const { light, dark } = ICONS[theme].colours;
      const set = (names: string[]) => names.map((name, i) => `--${name}: light-dark(${light[i]}, ${dark[i]});`).join(" ");
      const where = (place: Place) => `html[data-festival="${theme}"]:not([data-festival-off~="${place}"])`;
      return [`${where("menu")} { ${set(["area-writing", "area-series", "area-wiki", "area-explore"])} }`, `${where("logo")} { ${set(["mark-a", "mark-b", "mark-c"])} }`, ...(ONE_FOR_EVERY_PAGE.includes(theme) ? [`${where("places")} { --fest-strip: ${STRIP}px; }`] : [])];
    }),
    "",
  ].join("\n");

it("the stylesheet has every theme's colours for the menu and the mark", async () => {
  await expect(colourStyles()).toMatchFileSnapshot(path.join(FRONTEND, "styles/_festival-colours.scss"));
});
