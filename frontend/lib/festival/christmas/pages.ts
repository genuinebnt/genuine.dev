import type { OwnPages } from "../costume";

/** What is beside the title of each page at Christmas. */
export const christmasPages: OwnPages = {
  series: () => import("./pages/calendarHouse").then((m) => m.calendarHouse),
  serie: () => import("./pages/starSingers").then((m) => m.starSingers),
  wiki: () => import("./pages/workshop").then((m) => m.workshop),
  graph: () => import("./pages/attic").then((m) => m.attic),
  discover: () => import("./pages/underTheTree").then((m) => m.underTheTree),
  topics: () => import("./pages/market").then((m) => m.market),
  topic: () => import("./pages/gingerbread").then((m) => m.gingerbread),
  til: () => import("./pages/nurserySlope").then((m) => m.nurserySlope),
  glossary: () => import("./pages/bakery").then((m) => m.bakery),
  guestbook: () => import("./pages/fireside").then((m) => m.fireside),
  changelog: () => import("./pages/bigTree").then((m) => m.bigTree),
  follow: () => import("./pages/northernPost").then((m) => m.northernPost),
  status: () => import("./pages/stables").then((m) => m.stables),
};
