import type { OwnPages } from "../costume";

/** What is beside the title of each page: the city after rain, and whoever is still awake in it. */
export const neonPages: OwnPages = {
  series: () => import("./pages/numberZero").then((m) => m.numberZero),
  serie: () => import("./pages/twiceAsMany").then((m) => m.twiceAsMany),
  wiki: () => import("./pages/sheKnowsTheWay").then((m) => m.sheKnowsTheWay),
  graph: () => import("./pages/onlyForTheKettle").then((m) => m.onlyForTheKettle),
  discover: () => import("./pages/oneIsASausage").then((m) => m.oneIsASausage),
  topics: () => import("./pages/threeTaxis").then((m) => m.threeTaxis),
  topic: () => import("./pages/backsOutToTurnRound").then((m) => m.backsOutToTurnRound),
  til: () => import("./pages/nothingToLeanOn").then((m) => m.nothingToLeanOn),
  glossary: () => import("./pages/headOnOneSide").then((m) => m.headOnOneSide),
  guestbook: () => import("./pages/doorLikesPigeons").then((m) => m.doorLikesPigeons),
  changelog: () => import("./pages/theNewArm").then((m) => m.theNewArm),
  follow: () => import("./pages/shakesLikeADog").then((m) => m.shakesLikeADog),
  status: () => import("./pages/roundAndRound").then((m) => m.roundAndRound),
};
