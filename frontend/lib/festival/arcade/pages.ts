import type { OwnPages } from "../costume";

/** What is beside the title of each page in the Arcade world. */
export const arcadePages: OwnPages = {
  series: () => import("./pages/spareLives").then((m) => m.spareLives),
  serie: () => import("./pages/lunchAtTheLastCell").then((m) => m.lunchAtTheLastCell),
  wiki: () => import("./pages/threeDots").then((m) => m.threeDots),
  graph: () => import("./pages/somebodyMustStay").then((m) => m.somebodyMustStay),
  discover: () => import("./pages/whoCarriesTheCloud").then((m) => m.whoCarriesTheCloud),
  topics: () => import("./pages/whomWillYouBe").then((m) => m.whomWillYouBe),
  topic: () => import("./pages/bossOnHisBreak").then((m) => m.bossOnHisBreak),
  til: () => import("./pages/blowTheDustOut").then((m) => m.blowTheDustOut),
  glossary: () => import("./pages/pausedInMidAir").then((m) => m.pausedInMidAir),
  guestbook: () => import("./pages/firstPlaceIsHers").then((m) => m.firstPlaceIsHers),
  changelog: () => import("./pages/oldAndNewVersion").then((m) => m.oldAndNewVersion),
  follow: () => import("./pages/betterTheNextOne").then((m) => m.betterTheNextOne),
  status: () => import("./pages/wornPath").then((m) => m.wornPath),
};
