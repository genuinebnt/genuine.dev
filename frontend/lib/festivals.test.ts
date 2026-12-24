import { afterEach, describe, expect, it, vi } from "vitest";
import { storyOn, type Outfit, DEFAULT_FESTIVALS, FESTIVALS, NO_PICK, PACES, SCENERY, VISIT_KEY, WORLDS, daysOf, easterSunday, festivalBootScript, isWorld, outfitOn, sceneryBack, nextSpan, partsOf, spanLength, turnAt, yearAhead, withEveryFestival, type FestivalSettings, type Pace, type SceneryPick, type Seasons } from "./festivals";
import { chapterOf } from "./festival/alive";
import { clockNow, countVisit, parseSceneryPick } from "./scenery";

const having = (change: Partial<Seasons>): FestivalSettings => ({ ...DEFAULT_FESTIVALS, seasons: { ...DEFAULT_FESTIVALS.seasons, ...change } });
const on = (iso: string) => Date.parse(iso) / 86_400_000;
const iso = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10);
const { seasons } = DEFAULT_FESTIVALS;

describe("the days a festival has", () => {
  it("hold both ends", () => {
    expect(["2026-11-30", "2026-12-01", "2026-12-26", "2026-12-27"].map((day) => outfitOn(having({}), on(day)))).toEqual(["autumn", "christmas", "christmas", "new_year"]);
  });

  it("run over New Year", () => {
    expect(["2026-12-31", "2027-01-01", "2027-01-03", "2027-01-04"].map((day) => outfitOn(having({}), on(day)))).toEqual(["new_year", "new_year", "new_year", "winter"]);
    expect(spanLength(nextSpan(seasons, "new_year", on("2027-01-02"))!)).toBe(8);
  });

  it("follow Easter Sunday from year to year", () => {
    expect([2024, 2025, 2026, 2027, 2038].map((year) => iso(easterSunday(year)))).toEqual(["2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28", "2038-04-25"]);
    const { first, last } = nextSpan(seasons, "easter", on("2026-12-23"))!;
    expect([iso(first), iso(last)]).toEqual(["2027-03-26", "2027-03-29"]);
    expect(iso(nextSpan({ ...seasons, easter: { on: true, lasts: "week" } }, "easter", on("2026-12-23"))!.first)).toBe("2027-03-21");
  });

  it("are the next meteor shower's for the night sky, and none without one", () => {
    expect(nextSpan(seasons, "night_sky", on("2026-12-23"))).toEqual({ first: on("2027-04-22"), last: on("2027-04-23"), shower: "lyrids" });
    expect(nextSpan({ ...seasons, night_sky: { on: true, showers: [] } }, "night_sky", on("2026-12-23"))).toBeNull();
  });

  it("are written down for the festival that goes by the moon, with the days that belong to it", () => {
    const next = (from: string) => {
      const { first, last } = nextSpan(seasons, "lunar_new_year", on(from))!;
      return [iso(first), iso(last)];
    };
    expect(next("2026-12-23")).toEqual(["2027-02-05", "2027-02-20"]);
    expect(next("2027-02-21")).toEqual(["2028-01-25", "2028-02-09"]);
    expect(nextSpan(seasons, "lunar_new_year", on("2036-02-12"))).toBeNull();
  });

  it("follow the owner's correction in its year only", () => {
    const corrected = { ...seasons, lunar_new_year: { on: true, days: { 2027: "02-07" } } };
    expect(iso(nextSpan(corrected, "lunar_new_year", on("2027-01-01"))!.last)).toBe("2027-02-21");
    expect(iso(nextSpan(corrected, "lunar_new_year", on("2028-01-01"))!.last)).toBe("2028-02-09");
    expect(daysOf(corrected, "lunar_new_year").slice(0, 2)).toEqual(["2027-02-07", "2028-01-26"]);
  });

  it("end on the 28th in a year without a 29 February", () => {
    const winter = { on: true, from: "01-04", to: "02-29" };
    expect(iso(nextSpan({ ...seasons, winter }, "winter", on("2027-01-10"))!.last)).toBe("2027-02-28");
    expect(iso(nextSpan({ ...seasons, winter }, "winter", on("2028-01-10"))!.last)).toBe("2028-02-29");
  });
});

describe("the festival that shows", () => {
  it("is the shorter one where two overlap", () => {
    expect(["2027-02-14", "2027-03-28", "2027-04-22", "2027-10-31"].map((day) => outfitOn(having({}), on(day)))).toEqual(["valentine", "easter", "night_sky", "halloween"]);
  });

  it("is none when it, or all of them, are switched off", () => {
    expect(outfitOn(having({ christmas: { ...seasons.christmas, on: false } }), on("2026-12-24"))).toBeNull();
    expect(outfitOn({ ...DEFAULT_FESTIVALS, on: false }, on("2026-12-24"))).toBeNull();
  });
});

describe("scenery for the time between the holidays", () => {
  const days = ["2027-01-20", "2027-02-14", "2027-04-22", "2027-07-01", "2027-12-24"].map(on);
  const shown = (between: FestivalSettings["between"], pick?: Partial<SceneryPick>, readers_choose = true) => days.map((day) => outfitOn({ ...DEFAULT_FESTIVALS, between, readers_choose }, day, { ...NO_PICK, ...pick }));

  it("takes the place of the long seasons and of the plain days, and gives way to a holiday", () => {
    expect(shown("space")).toEqual(["space", "valentine", "night_sky", "space", "christmas"]);
    expect(shown("plain")).toEqual([null, "valentine", "night_sky", null, "christmas"]);
  });

  it("is the reader's own once they pick, whatever the owner set", () => {
    expect(shown("space", { scenery: "quest" })).toEqual(["quest", "valentine", "night_sky", "quest", "christmas"]);
    expect(shown("space", { scenery: "seasons" })).toEqual(["winter", "valentine", "night_sky", null, "christmas"]);
  });

  it("is the owner's where readers do not choose, whatever a browser kept from before", () => {
    expect(shown("space", { scenery: "quest", holidays: false }, false)).toEqual(shown("space"));
  });

  it("stays through the holidays for a reader who switched them off", () => {
    expect(shown("seasons", { scenery: "arcade", holidays: false })).toEqual(Array(5).fill("arcade"));
    expect(shown("seasons", { holidays: false })).toEqual(["winter", "winter", "spring", null, null]);
  });

  it("shows also where the owner switched the festivals off", () => {
    expect(outfitOn({ ...DEFAULT_FESTIVALS, on: false, between: "quest" }, on("2026-12-24"))).toBe("quest");
  });

  it("comes back on the first day after holidays that follow each other", () => {
    const choosing = { ...DEFAULT_FESTIVALS, readers_choose: true };
    expect(iso(sceneryBack(choosing, on("2026-12-10"), { ...NO_PICK, scenery: "space" })!)).toBe("2027-01-04");
    expect(iso(sceneryBack(choosing, on("2027-02-13"), { ...NO_PICK, scenery: "space" })!)).toBe("2027-02-21");
  });

  it("fills every gap of the year ahead", () => {
    const { days: length, parts } = yearAhead({ ...DEFAULT_FESTIVALS, between: "arcade" }, on("2026-12-23"));
    expect(parts.reduce((sum, part) => sum + part.days, 0)).toBe(length);
    expect(parts.filter(({ outfit }) => isWorld(outfit)).every(({ outfit, span }) => outfit === "arcade" && span === null)).toBe(true);
  });
});

describe("worlds that take turns", () => {
  const taking = (turns: Pace): FestivalSettings => ({ ...DEFAULT_FESTIVALS, between: "turns", turns });
  const summer = on("2027-07-01");
  const at = (turns: Pace, day: number, hour = 0, visit = 0) => outfitOn(taking(turns), day, NO_PICK, { hour, visit });

  it("have all had one after as many days, visits or hours as there are worlds", () => {
    const round = [...WORLDS.keys()];
    for (const seen of [round.map((n) => at("day", summer + n)), round.map((n) => at("visit", summer, 0, n)), round.map((n) => at("hour", summer, n))]) expect(new Set(seen)).toEqual(new Set(WORLDS));
  });

  it("change only with what they go by", () => {
    expect(at("day", summer, 9, 3)).toBe(at("day", summer, 22, 8));
    expect(at("visit", summer, 9, 3)).toBe(at("visit", summer + 1, 22, 3));
  });

  it("do not give the same hour the same world every day", () => {
    expect(new Set([...WORLDS.keys()].map((n) => at("hour", summer + n, 20)))).toEqual(new Set(WORLDS));
  });

  it("say which is next, also over midnight", () => {
    for (const hour of [9, 23]) {
      const next = hour === 23 ? at("hour", summer + 1, 0) : at("hour", summer, hour + 1);
      expect(turnAt(taking("hour"), summer, NO_PICK, { hour, visit: 0 }).world).toEqual({ now: at("hour", summer, hour), next });
    }
    expect(turnAt(taking("day"), summer, NO_PICK, { hour: 23, visit: 0 }).world?.next).toBe(at("day", summer + 1));
  });

  it("give way to a holiday, and are one part of the year ahead", () => {
    expect(at("day", on("2027-12-24"))).toBe("christmas");
    expect(turnAt(taking("day"), on("2027-12-24"), NO_PICK, { hour: 0, visit: 0 })).toEqual({ pace: "day", world: null, from: on("2028-01-04") });
    const { parts } = yearAhead(taking("day"), on("2027-06-10"));
    expect(parts.slice(0, 2).map(({ outfit, days }) => [outfit, days])).toEqual([
      ["turns", 72],
      ["night_sky", 2],
    ]);
  });

  it("follow the pace a reader picked, where they may", () => {
    const pick: SceneryPick = { ...NO_PICK, turns: "visit" };
    const clock = { hour: 0, visit: 5 };
    expect(outfitOn({ ...taking("day"), readers_choose: true }, summer, pick, clock)).toBe(WORLDS[5]);
    expect(outfitOn(taking("day"), summer, pick, clock)).toBe(at("day", summer));
  });

  it("count a visit once the last page is half an hour old", () => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) });
    vi.useFakeTimers({ now: new Date("2027-07-01T09:00:00") });
    const visits = [0, 20, 20, 31, 5].map((minutes) => {
      vi.advanceTimersByTime(minutes * 60_000);
      countVisit();
      return clockNow().visit;
    });
    vi.useRealTimers();
    vi.unstubAllGlobals();
    expect(visits).toEqual([0, 0, 0, 1, 1]);
  });
});

describe("settings from a server that is older than the site", () => {
  it("keep what it sent and have the festivals it does not know yet", () => {
    const christmas = { on: false, from: "12-10", to: "12-25" };
    const settings = withEveryFestival({ on: true, animation: false, seasons: { christmas } });
    expect([settings.animation, settings.seasons.christmas]).toEqual([false, christmas]);
    expect(outfitOn(settings, on("2027-10-31"))).toBe("halloween");
    expect([settings.between, settings.turns, settings.readers_choose]).toEqual(["seasons", "day", false]);
  });
});

describe("the year ahead", () => {
  it("starts with this month and cuts a season where a shorter one shows", () => {
    const { first, days, parts } = yearAhead(having({}), on("2026-12-23"));
    expect([iso(first), days]).toEqual(["2026-12-01", 365]);
    expect(parts.slice(0, 8).map(({ outfit, from, days: length }) => [outfit, from, length])).toEqual([
      ["christmas", 0, 12],
      ["night_sky", 12, 2],
      ["christmas", 14, 12],
      ["new_year", 26, 8],
      ["winter", 34, 32],
      ["lunar_new_year", 66, 8],
      ["valentine", 74, 2],
      ["lunar_new_year", 76, 6],
    ]);
  });

  it("shows every festival that is on, whatever month it is", () => {
    for (const day of ["2027-01-15", "2027-06-01", "2027-12-31"]) {
      const { parts } = yearAhead(DEFAULT_FESTIVALS, on(day));
      expect(new Set(parts.map((part) => part.outfit))).toEqual(new Set(FESTIVALS));
    }
  });

  it("splits a day into its parts", () => {
    expect(partsOf(on("2027-02-28"))).toEqual({ year: 2027, month: 2, day: 28 });
  });
});

describe("the script that names the festival before the first paint", () => {
  type Kept = { preview?: string; pick?: string | null; visit?: string };
  /** The page as a server sends it on one day: opened by a reader whose own clock shows another, it says what it is named. */
  const sent = (serverDay: string, change: Partial<FestivalSettings> = {}) => {
    const script = new Function("window", "document", "location", "sessionStorage", "localStorage", festivalBootScript({ ...DEFAULT_FESTIVALS, ...change }, on(serverDay)));
    return (readerNow: string, address = "/", { preview, pick, visit }: Kept = {}) => {
      vi.useFakeTimers({ now: new Date(readerNow) });
      const document = { documentElement: { dataset: {} as Record<string, string> } };
      const window: { __siteFestivals?: FestivalSettings } = {};
      const local = { getItem: (key: string) => (key === VISIT_KEY ? visit : pick) ?? null };
      script(window, document, new URL(address, "https://blog.test"), { getItem: () => preview ?? null }, local);
      return { outfit: document.documentElement.dataset.festival, window };
    };
  };
  const named = (serverDay: string, readerNow: string, address?: string, kept?: Kept, change?: Partial<FestivalSettings>) => sent(serverDay, change)(readerNow, address, kept);
  afterEach(() => vi.useRealTimers());

  it("goes by the reader's date, a day before or after the server's", () => {
    expect(named("2026-12-26", "2026-12-27T01:00:00").outfit).toBe("new_year");
    expect(named("2026-12-27", "2026-12-26T23:00:00").outfit).toBe("christmas");
  });

  it("names none for a page that was kept for longer, or on a plain day", () => {
    expect(named("2026-12-20", "2026-12-24T12:00:00").outfit).toBeUndefined();
    expect(named("2027-06-20", "2027-06-20T12:00:00").outfit).toBeUndefined();
  });

  it("follows a preview before the date", () => {
    expect(named("2026-12-24", "2026-12-24T12:00:00", "/?festival=halloween").outfit).toBe("halloween");
    expect(named("2026-12-24", "2026-12-24T12:00:00", "/", { preview: "easter" }).outfit).toBe("easter");
    expect(named("2026-12-24", "2026-12-24T12:00:00", "/?festival=none").outfit).toBeUndefined();
    expect(named("2026-12-24", "2026-12-24T12:00:00", "/?festival=midsummer").outfit).toBe("christmas");
  });

  it("chooses as the page does, for every setting and pick", () => {
    const picks = [null, "{", ...[...SCENERY, null, "swamp"].flatMap((scenery) => [true, false].map((holidays) => JSON.stringify({ scenery, holidays }))), JSON.stringify({ scenery: "turns", turns: "hour" }), JSON.stringify({ turns: "visit" })];
    for (const readers_choose of [false, true])
      for (const between of SCENERY)
        for (const turns of between === "turns" ? PACES : PACES.slice(0, 1))
          for (const day of ["2026-12-24", "2027-01-20", "2027-02-14", "2027-07-01"]) {
            const settings = { ...DEFAULT_FESTIVALS, readers_choose, between, turns };
            const open = sent(day, settings);
            const clock = { hour: 21, visit: 4 };
            const visit = JSON.stringify({ count: 3, last: new Date(`${day}T20:15:00`).getTime() });
            for (const pick of picks)
              expect(open(`${day}T21:00:00`, "/", { pick, visit }).outfit ?? null, `${readers_choose} ${between} ${turns} ${pick} ${day}`).toBe(outfitOn(settings, on(day), parseSceneryPick(pick), clock));
          }
  });

  it("still shows scenery on a page that was kept for longer than its three days", () => {
    expect(named("2026-12-20", "2027-01-24T12:00:00", "/", {}, { between: "space" }).outfit).toBe("space");
    const later = named("2026-12-20", "2027-01-24T12:00:00", "/", {}, { between: "turns" }).outfit;
    expect(later).toBe(outfitOn({ ...DEFAULT_FESTIVALS, between: "turns" }, on("2027-01-24")));
  });

  it("hands the settings to the Appearance menu only where readers choose", () => {
    expect(named("2027-07-01", "2027-07-01T12:00:00").window.__siteFestivals).toBeUndefined();
    expect(named("2027-07-01", "2027-07-01T12:00:00", "/", {}, { readers_choose: true }).window.__siteFestivals?.between).toBe("seasons");
  });
});

describe("the story over the days", () => {
  const chapterOn = (outfit: Outfit, day: string, chapters: number) => chapterOf(storyOn(DEFAULT_FESTIVALS, outfit, on(day)), chapters);

  it("begins on a festival's first day and ends on its last, over New Year too", () => {
    expect(["2026-12-01", "2026-12-26"].map((day) => chapterOn("christmas", day, 26))).toEqual([0, 25]);
    expect(["2026-12-27", "2026-12-31", "2027-01-03"].map((day) => chapterOn("new_year", day, 8))).toEqual([0, 4, 7]);
  });

  it("is told to its end when a festival is looked at out of its days", () => {
    expect(chapterOn("halloween", "2027-07-01", 8)).toBe(7);
  });

  it("goes on by one chapter a week in a world, and begins again", () => {
    const monday = on("2027-01-04");
    const chapters = Array.from({ length: 13 }, (_, week) => chapterOf(storyOn(DEFAULT_FESTIVALS, "tiny", monday + week * 7), 12));
    expect(new Set(chapters).size).toBe(12);
    expect(chapters[12]).toBe(chapters[0]);
    expect(chapterOf(storyOn(DEFAULT_FESTIVALS, "tiny", monday + 6), 12)).toBe(chapters[0]);
  });
});
