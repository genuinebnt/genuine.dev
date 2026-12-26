import type { OwnPages } from "../costume";

/** What is beside the title of each page in the Deep world. */
export const deepPages: OwnPages = {
  series: () => import("./pages/everybodyMovesUp").then((m) => m.everybodyMovesUp),
  serie: () => import("./pages/blowsARoom").then((m) => m.blowsARoom),
  wiki: () => import("./pages/classVisitsTheWindow").then((m) => m.classVisitsTheWindow),
  graph: () => import("./pages/everybodyAfterTheNext").then((m) => m.everybodyAfterTheNext),
  discover: () => import("./pages/betterNot").then((m) => m.betterNot),
  topics: () => import("./pages/theJoiners").then((m) => m.theJoiners),
  topic: () => import("./pages/tooRoundForItsDoor").then((m) => m.tooRoundForItsDoor),
  til: () => import("./pages/fatherHasThem").then((m) => m.fatherHasThem),
  glossary: () => import("./pages/whereSepiaComesFrom").then((m) => m.whereSepiaComesFrom),
  guestbook: () => import("./pages/handToFlipper").then((m) => m.handToFlipper),
  changelog: () => import("./pages/pleaseKeepItOpen").then((m) => m.pleaseKeepItOpen),
  follow: () => import("./pages/whatFallsToday").then((m) => m.whatFallsToday),
  status: () => import("./pages/asleepStandingUp").then((m) => m.asleepStandingUp),
};
