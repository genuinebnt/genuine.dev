import type { OwnPages } from "../costume";

/** What is beside the title of each page at New Year. */
export const newYearPages: OwnPages = {
  series: () => import("./pages/balconies").then((m) => m.balconies),
  serie: () => import("./pages/sparklerRelay").then((m) => m.sparklerRelay),
  wiki: () => import("./pages/rocketStore").then((m) => m.rocketStore),
  graph: () => import("./pages/paperNet").then((m) => m.paperNet),
  discover: () => import("./pages/whoIsOut").then((m) => m.whoIsOut),
  topics: () => import("./pages/customs").then((m) => m.customs),
  topic: () => import("./pages/oneFlower").then((m) => m.oneFlower),
  til: () => import("./pages/lightWriting").then((m) => m.lightWriting),
  glossary: () => import("./pages/letterShop").then((m) => m.letterShop),
  guestbook: () => import("./pages/wishes").then((m) => m.wishes),
  changelog: () => import("./pages/towerClock").then((m) => m.towerClock),
  follow: () => import("./pages/lastBoat").then((m) => m.lastBoat),
  status: () => import("./pages/morningAfter").then((m) => m.morningAfter),
};
