import type { OwnPages } from "../costume";

/** What is beside the title of each page under the night sky. */
export const nightSkyPages: OwnPages = {
  series: () => import("./pages/nowTheToes").then((m) => m.nowTheToes),
  serie: () => import("./pages/villageGoesToBed").then((m) => m.villageGoesToBed),
  wiki: () => import("./pages/chartTurns").then((m) => m.chartTurns),
  graph: () => import("./pages/dogOfStars").then((m) => m.dogOfStars),
  discover: () => import("./pages/capStillOn").then((m) => m.capStillOn),
  topics: () => import("./pages/starsOverTheBed").then((m) => m.starsOverTheBed),
  topic: () => import("./pages/moonBetweenFingers").then((m) => m.moonBetweenFingers),
  til: () => import("./pages/didYouSeeIt").then((m) => m.didYouSeeIt),
  glossary: () => import("./pages/soupLadle").then((m) => m.soupLadle),
  guestbook: () => import("./pages/lampDoesNotAnswer").then((m) => m.lampDoesNotAnswer),
  changelog: () => import("./pages/moonOfTonight").then((m) => m.moonOfTonight),
  follow: () => import("./pages/moonAtLast").then((m) => m.moonAtLast),
  status: () => import("./pages/sheepAndCloud").then((m) => m.sheepAndCloud),
};
