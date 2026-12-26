import type { OwnPages } from "../costume";

/** What is beside the title of each page at Chinese New Year. */
export const lunarNewYearPages: OwnPages = {
  series: () => import("./pages/behindHerCoat").then((m) => m.behindHerCoat),
  serie: () => import("./pages/theCrookedOne").then((m) => m.theCrookedOne),
  wiki: () => import("./pages/threeOnARaft").then((m) => m.threeOnARaft),
  graph: () => import("./pages/fullBowl").then((m) => m.fullBowl),
  discover: () => import("./pages/lionDance").then((m) => m.lionDance),
  topics: () => import("./pages/theGoodOnes").then((m) => m.theGoodOnes),
  topic: () => import("./pages/notTheLastBite").then((m) => m.notTheLastBite),
  til: () => import("./pages/overTheMoon").then((m) => m.overTheMoon),
  glossary: () => import("./pages/pawPrints").then((m) => m.pawPrints),
  guestbook: () => import("./pages/noNoReally").then((m) => m.noNoReally),
  changelog: () => import("./pages/leftABitHigher").then((m) => m.leftABitHigher),
  follow: () => import("./pages/theTrainHome").then((m) => m.theTrainHome),
  status: () => import("./pages/everybodyHome").then((m) => m.everybodyHome),
};
