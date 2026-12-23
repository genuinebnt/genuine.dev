import { expect, it } from "vitest";
import { changeText, countryName, msText, namedSteps, readSpeedView, speedViewHref } from "./speed";

it("keeps a view through its address and drops what it does not know", () => {
  const href = "/admin/analytics/speed?view=log&range=24h&who=owner&page=%2Fwriting%2F*&country=&shown=slow&held_up_by=database";
  const view = readSpeedView(new URL(href, "https://x.example").searchParams);
  expect(view).toMatchObject({ view: "log", page: "/writing/*", country: "", heldUpBy: "database" });
  expect(speedViewHref(view)).toBe(href);
  expect(readSpeedView(new URLSearchParams("range=1y&who=me&page=/x"))).toEqual({ view: "overview", range: "7d", who: null, device: null, page: null, country: null, shown: "all", heldUpBy: null });
});

it("writes a time as short as it can be read", () => {
  expect([null, 0, 0.42, 9.96, 38.4, 994, 1_340, 12_400].map(msText)).toEqual(["–", "0 ms", "0.4 ms", "10 ms", "38 ms", "994 ms", "1.3 s", "12 s"]);
});

it("leaves a change too small to matter as the same", () => {
  expect([changeText(100, 98), changeText(118, 100), changeText(80, 100), changeText(80, null), changeText(80, 0)]).toEqual(["same", "▲ 18%", "▼ 20%", null, null]);
});

it("names countries, and says so where there is none", () => {
  expect(["IN", "", "XX", "T1", "nonsense"].map(countryName)).toEqual(["India", "Country not known", "Country not known", "Tor", "nonsense"]);
});

it("says of each request in a row that it waited for the one before", () => {
  const names = namedSteps([["page", 0, 50], ["server", 50, 5], ["asked", 60, 50], ["asked", 120, 50], ["asked", 180, 50], ["asked", 240, 50], ["asked", 300, 50]]).map(({ name }) => name);
  expect(names).toEqual(["The page: on the way", "Server worked", "What it asks the API: on the way", "Needed the answer before it: on the way", "And that one too: on the way", "And one more: on the way", "And one more: on the way"]);
});
