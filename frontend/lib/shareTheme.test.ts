import { describe, expect, it } from "vitest";
import { DEFAULT_FESTIVALS, WORLDS } from "./festivals";
import { keepsPictures, shareTheme } from "./shareTheme";
import { switchPart } from "./themeChoices";

const WHATSAPP = "WhatsApp/2.26.1.72 A";
const MESSAGES = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0";
const FACEBOOK = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
const at = (moment: string) => new Date(moment);
const CHRISTMAS_EVE = at("2026-12-24T12:00Z");

describe("who gets a picture of a festival", () => {
  it.each([["WhatsApp", WHATSAPP], ["Signal", "WhatsApp/2"], ["Messages", MESSAGES]])("%s, which asks anew for each message", (_, agent) => {
    expect(shareTheme(DEFAULT_FESTIVALS, CHRISTMAS_EVE, agent)).toBe("christmas");
  });

  it.each([
    ["Facebook", FACEBOOK],
    ["X", "Twitterbot/1.0"],
    ["Telegram", "TelegramBot (like TwitterBot)"],
    ["Slack", "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)"],
    ["Discord", "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)"],
    ["a browser", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15"],
    ["one that does not say who it is", null],
  ])("not %s, which keeps it", (_, agent) => {
    expect(keepsPictures(agent)).toBe(true);
    expect(shareTheme(DEFAULT_FESTIVALS, CHRISTMAS_EVE, agent)).toBeNull();
  });
});

describe("the last day of a festival", () => {
  // Christmas goes until 26 December.
  it("shows it while that day is on everywhere", () => {
    expect(shareTheme(DEFAULT_FESTIVALS, at("2026-12-26T09:59Z"), WHATSAPP)).toBe("christmas");
  });

  it("ends it once the next day has begun anywhere", () => {
    expect(shareTheme(DEFAULT_FESTIVALS, at("2026-12-26T10:00Z"), WHATSAPP)).toBeNull();
  });
});

describe("a world for the whole year", () => {
  const quest = { ...DEFAULT_FESTIVALS, between: "quest" as const };

  it("goes to everyone, and to who keeps it also during a festival", () => {
    expect(shareTheme(quest, at("2026-07-01T12:00Z"), FACEBOOK)).toBe("quest");
    expect(shareTheme(quest, CHRISTMAS_EVE, FACEBOOK)).toBe("quest");
  });

  it("gives way to a festival where nothing is kept, and is back on the day it ends", () => {
    expect(shareTheme(quest, CHRISTMAS_EVE, WHATSAPP)).toBe("christmas");
    expect(shareTheme({ ...quest, seasons: { ...quest.seasons, new_year: { ...quest.seasons.new_year, on: false } } }, at("2026-12-26T12:00Z"), WHATSAPP)).toBe("quest");
  });

  it("is only for who keeps nothing where the worlds take turns", () => {
    const turns = { ...DEFAULT_FESTIVALS, between: "turns" as const };
    expect(shareTheme(turns, at("2026-07-01T12:00Z"), FACEBOOK)).toBeNull();
    expect(WORLDS).toContain(shareTheme(turns, at("2026-07-01T12:00Z"), WHATSAPP));
  });
});

it("a theme whose scene on Home is switched off has the plain card", () => {
  const themes = switchPart(switchPart({}, "christmas", "home", false), "quest", "home", false);
  expect(shareTheme({ ...DEFAULT_FESTIVALS, themes }, CHRISTMAS_EVE, WHATSAPP)).toBeNull();
  expect(shareTheme({ ...DEFAULT_FESTIVALS, themes, between: "quest" }, CHRISTMAS_EVE, FACEBOOK)).toBeNull();
});
