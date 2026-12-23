import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FESTIVALS, FESTIVALS, easterSunday, festivalBootScript, festivalOn, nextSpan, partsOf, spanLength, yearAhead, withEveryFestival, type FestivalSettings, type Seasons } from "./festivals";

const having = (change: Partial<Seasons>): FestivalSettings => ({ ...DEFAULT_FESTIVALS, seasons: { ...DEFAULT_FESTIVALS.seasons, ...change } });
const on = (iso: string) => Date.parse(iso) / 86_400_000;
const iso = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10);
const { seasons } = DEFAULT_FESTIVALS;

describe("the days a festival has", () => {
  it("hold both ends", () => {
    expect(["2026-11-30", "2026-12-01", "2026-12-26", "2026-12-27"].map((day) => festivalOn(having({}), on(day)))).toEqual(["autumn", "christmas", "christmas", "new_year"]);
  });

  it("run over New Year", () => {
    expect(["2026-12-31", "2027-01-01", "2027-01-03", "2027-01-04"].map((day) => festivalOn(having({}), on(day)))).toEqual(["new_year", "new_year", "new_year", "winter"]);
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

  it("end on the 28th in a year without a 29 February", () => {
    const winter = { on: true, from: "01-04", to: "02-29" };
    expect(iso(nextSpan({ ...seasons, winter }, "winter", on("2027-01-10"))!.last)).toBe("2027-02-28");
    expect(iso(nextSpan({ ...seasons, winter }, "winter", on("2028-01-10"))!.last)).toBe("2028-02-29");
  });
});

describe("the festival that shows", () => {
  it("is the shorter one where two overlap", () => {
    expect(["2027-02-14", "2027-03-28", "2027-04-22", "2027-10-31"].map((day) => festivalOn(having({}), on(day)))).toEqual(["valentine", "easter", "night_sky", "halloween"]);
  });

  it("is none when it, or all of them, are switched off", () => {
    expect(festivalOn(having({ christmas: { ...seasons.christmas, on: false } }), on("2026-12-24"))).toBeNull();
    expect(festivalOn({ ...DEFAULT_FESTIVALS, on: false }, on("2026-12-24"))).toBeNull();
  });
});

describe("settings from a server that is older than the site", () => {
  it("keep what it sent and have the festivals it does not know yet", () => {
    const christmas = { on: false, from: "12-10", to: "12-25" };
    const settings = withEveryFestival({ on: true, animation: false, seasons: { christmas } });
    expect([settings.animation, settings.seasons.christmas]).toEqual([false, christmas]);
    expect(festivalOn(settings, on("2027-10-31"))).toBe("halloween");
  });
});

describe("the year ahead", () => {
  it("starts with this month and cuts a season where a shorter one shows", () => {
    const { first, days, parts } = yearAhead(having({}), on("2026-12-23"));
    expect([iso(first), days]).toEqual(["2026-12-01", 365]);
    expect(parts.slice(0, 5).map(({ festival, from, days: length }) => [festival, from, length])).toEqual([
      ["christmas", 0, 12],
      ["night_sky", 12, 2],
      ["christmas", 14, 12],
      ["new_year", 26, 8],
      ["winter", 34, 40],
    ]);
  });

  it("shows every festival that is on, whatever month it is", () => {
    for (const day of ["2027-01-15", "2027-06-01", "2027-12-31"]) {
      const { parts } = yearAhead(DEFAULT_FESTIVALS, on(day));
      expect(new Set(parts.map((part) => part.festival))).toEqual(new Set(FESTIVALS));
    }
  });

  it("splits a day into its parts", () => {
    expect(partsOf(on("2027-02-28"))).toEqual({ year: 2027, month: 2, day: 28 });
  });
});

describe("the script that names the festival before the first paint", () => {
  /** What the page is named by a server on one day for a reader whose own clock shows another. */
  const named = (serverDay: string, readerNow: string, address = "/", kept: string | null = null) => {
    vi.useFakeTimers({ now: new Date(readerNow) });
    const document = { documentElement: { dataset: {} as Record<string, string> } };
    new Function("document", "location", "sessionStorage", festivalBootScript(having({}), on(serverDay)))(document, new URL(address, "https://blog.test"), { getItem: () => kept });
    return document.documentElement.dataset.festival;
  };
  afterEach(() => vi.useRealTimers());

  it("goes by the reader's date, a day before or after the server's", () => {
    expect(named("2026-12-26", "2026-12-27T01:00:00")).toBe("new_year");
    expect(named("2026-12-27", "2026-12-26T23:00:00")).toBe("christmas");
  });

  it("names none for a page that was kept for longer, or on a plain day", () => {
    expect(named("2026-12-20", "2026-12-24T12:00:00")).toBeUndefined();
    expect(named("2027-06-20", "2027-06-20T12:00:00")).toBeUndefined();
  });

  it("follows a preview before the date", () => {
    expect(named("2026-12-24", "2026-12-24T12:00:00", "/?festival=halloween")).toBe("halloween");
    expect(named("2026-12-24", "2026-12-24T12:00:00", "/", "easter")).toBe("easter");
    expect(named("2026-12-24", "2026-12-24T12:00:00", "/?festival=none")).toBeUndefined();
    expect(named("2026-12-24", "2026-12-24T12:00:00", "/?festival=midsummer")).toBe("christmas");
  });
});
