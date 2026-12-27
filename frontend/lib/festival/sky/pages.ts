import type { OwnPages } from "../costume";

/** What is beside the title of each page in the Sky world. */
export const skyPages: OwnPages = {
  series: () => import("./pages/backToTheEndOfTheLine").then((m) => m.backToTheEndOfTheLine),
  serie: () => import("./pages/whenPigsFly").then((m) => m.whenPigsFly),
  wiki: () => import("./pages/changedAgain").then((m) => m.changedAgain),
  graph: () => import("./pages/cakeOnTheLine").then((m) => m.cakeOnTheLine),
  discover: () => import("./pages/itRainsOnHim").then((m) => m.itRainsOnHim),
  topics: () => import("./pages/everyFloorItsWeather").then((m) => m.everyFloorItsWeather),
  topic: () => import("./pages/milkingTheCloud").then((m) => m.milkingTheCloud),
  til: () => import("./pages/softlyPastTheTower").then((m) => m.softlyPastTheTower),
  glossary: () => import("./pages/headInTheClouds").then((m) => m.headInTheClouds),
  guestbook: () => import("./pages/cherriesInPassing").then((m) => m.cherriesInPassing),
  changelog: () => import("./pages/shortAtTheSides").then((m) => m.shortAtTheSides),
  follow: () => import("./pages/clearedToLand").then((m) => m.clearedToLand),
  status: () => import("./pages/pedalsForTheStork").then((m) => m.pedalsForTheStork),
};
