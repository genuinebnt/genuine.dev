import type { OwnPages } from "../costume";

/** What is beside the title of each page: a town that has to be wound up, where the time is always exact and nobody has any of it. */
export const clockworkPages: OwnPages = {
  series: () => import("./pages/lateForTheHour").then((m) => m.lateForTheHour),
  serie: () => import("./pages/dogWithEightLegs").then((m) => m.dogWithEightLegs),
  wiki: () => import("./pages/whatTimeIsIt").then((m) => m.whatTimeIsIt),
  graph: () => import("./pages/oneFootForAll").then((m) => m.oneFootForAll),
  discover: () => import("./pages/somethingTicksInIt").then((m) => m.somethingTicksInIt),
  topics: () => import("./pages/awayBeforeTheFirstSip").then((m) => m.awayBeforeTheFirstSip),
  topic: () => import("./pages/fiveMoreMinutes").then((m) => m.fiveMoreMinutes),
  til: () => import("./pages/oneDropIsEnough").then((m) => m.oneDropIsEnough),
  glossary: () => import("./pages/timeFlies").then((m) => m.timeFlies),
  guestbook: () => import("./pages/eachTheOthersKey").then((m) => m.eachTheOthersKey),
  changelog: () => import("./pages/oneWheelIsLeft").then((m) => m.oneWheelIsLeft),
  follow: () => import("./pages/sparrowTakesTheHand").then((m) => m.sparrowTakesTheHand),
  status: () => import("./pages/eggByTheGreatClock").then((m) => m.eggByTheGreatClock),
};
