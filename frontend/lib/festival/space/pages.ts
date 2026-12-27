import type { OwnPages } from "../costume";

/** What is beside the title of each page in space. */
export const spacePages: OwnPages = {
  series: () => import("./pages/lastSuitcase").then((m) => m.lastSuitcase),
  serie: () => import("./pages/plaitStandsUp").then((m) => m.plaitStandsUp),
  wiki: () => import("./pages/bonnetUp").then((m) => m.bonnetUp),
  graph: () => import("./pages/allOnAString").then((m) => m.allOnAString),
  discover: () => import("./pages/whereTheSocksAre").then((m) => m.whereTheSocksAre),
  topics: () => import("./pages/eightLegsToPeg").then((m) => m.eightLegsToPeg),
  topic: () => import("./pages/whereIsDown").then((m) => m.whereIsDown),
  til: () => import("./pages/whoTurnsIt").then((m) => m.whoTurnsIt),
  glossary: () => import("./pages/homeIsThere").then((m) => m.homeIsThere),
  guestbook: () => import("./pages/bothTurnRound").then((m) => m.bothTurnRound),
  changelog: () => import("./pages/fingerInTheLeak").then((m) => m.fingerInTheLeak),
  follow: () => import("./pages/smallMoonFollows").then((m) => m.smallMoonFollows),
  status: () => import("./pages/armsFloatUp").then((m) => m.armsFloatUp),
};
