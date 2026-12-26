import type { OwnPages } from "../costume";

/** What is beside the title of each page at Christmas. */
export const christmasPages: OwnPages = {
  series: () => import("./pages/windowHouse").then((m) => m.windowHouse),
  serie: () => import("./pages/adventWreath").then((m) => m.adventWreath),
  wiki: () => import("./pages/threeBooks").then((m) => m.threeBooks),
  graph: () => import("./pages/stringOfLights").then((m) => m.stringOfLights),
  discover: () => import("./pages/threeParcels").then((m) => m.threeParcels),
  topics: () => import("./pages/pyramid").then((m) => m.pyramid),
  topic: () => import("./pages/sweetHouse").then((m) => m.sweetHouse),
  til: () => import("./pages/snowGlobe").then((m) => m.snowGlobe),
  glossary: () => import("./pages/threeLetters").then((m) => m.threeLetters),
  guestbook: () => import("./pages/smallFire").then((m) => m.smallFire),
  changelog: () => import("./pages/lastStar").then((m) => m.lastStar),
  follow: () => import("./pages/letterBox").then((m) => m.letterBox),
  status: () => import("./pages/redNose").then((m) => m.redNose),
};
