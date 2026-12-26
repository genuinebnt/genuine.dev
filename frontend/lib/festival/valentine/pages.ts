import type { OwnPages } from "../costume";

/** What is beside the title of each page on Valentine's Day. */
export const valentinePages: OwnPages = {
  series: () => import("./pages/sameRoses").then((m) => m.sameRoses),
  serie: () => import("./pages/finestPebble").then((m) => m.finestPebble),
  wiki: () => import("./pages/oldLetters").then((m) => m.oldLetters),
  graph: () => import("./pages/bicycleLock").then((m) => m.bicycleLock),
  discover: () => import("./pages/cardInThePocket").then((m) => m.cardInThePocket),
  topics: () => import("./pages/lastRose").then((m) => m.lastRose),
  topic: () => import("./pages/oneUmbrella").then((m) => m.oneUmbrella),
  til: () => import("./pages/pawInPaw").then((m) => m.pawInPaw),
  glossary: () => import("./pages/onePeckMore").then((m) => m.onePeckMore),
  guestbook: () => import("./pages/paperHeart").then((m) => m.paperHeart),
  changelog: () => import("./pages/threeFrames").then((m) => m.threeFrames),
  follow: () => import("./pages/atTheDoor").then((m) => m.atTheDoor),
  status: () => import("./pages/tiredDance").then((m) => m.tiredDance),
};
