import type { OwnPages } from "../costume";

/** What is beside the title of each page in the Quest world. */
export const questPages: OwnPages = {
  series: () => import("./pages/giantWentBy").then((m) => m.giantWentBy),
  serie: () => import("./pages/cowGoesUp").then((m) => m.cowGoesUp),
  wiki: () => import("./pages/eatenFromTheEnd").then((m) => m.eatenFromTheEnd),
  graph: () => import("./pages/threeHeadsOneKnot").then((m) => m.threeHeadsOneKnot),
  discover: () => import("./pages/rodKnowsBetter").then((m) => m.rodKnowsBetter),
  topics: () => import("./pages/tiedToTheRail").then((m) => m.tiedToTheRail),
  topic: () => import("./pages/appleOnTheHorn").then((m) => m.appleOnTheHorn),
  til: () => import("./pages/phewAndOut").then((m) => m.phewAndOut),
  glossary: () => import("./pages/oneStepAhead").then((m) => m.oneStepAhead),
  guestbook: () => import("./pages/acornCup").then((m) => m.acornCup),
  changelog: () => import("./pages/nowThereAreTwo").then((m) => m.nowThereAreTwo),
  follow: () => import("./pages/postByCatapult").then((m) => m.postByCatapult),
  status: () => import("./pages/armourStandsGuard").then((m) => m.armourStandsGuard),
};
