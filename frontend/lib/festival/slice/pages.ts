import type { OwnPages } from "../costume";

/** What is beside the title of each page in the Slice of life world. */
export const slicePages: OwnPages = {
  series: () => import("./pages/armsToTheLeft").then((m) => m.armsToTheLeft),
  serie: () => import("./pages/fishLooksThrough").then((m) => m.fishLooksThrough),
  wiki: () => import("./pages/rubbedAway").then((m) => m.rubbedAway),
  graph: () => import("./pages/nowBothAreTied").then((m) => m.nowBothAreTied),
  discover: () => import("./pages/theCatsHaveAMeeting").then((m) => m.theCatsHaveAMeeting),
  topics: () => import("./pages/greenTongue").then((m) => m.greenTongue),
  topic: () => import("./pages/walksOnTheMelon").then((m) => m.walksOnTheMelon),
  til: () => import("./pages/aaaah").then((m) => m.aaaah),
  glossary: () => import("./pages/bewareOfTheDog").then((m) => m.bewareOfTheDog),
  guestbook: () => import("./pages/bowsToTheTelephone").then((m) => m.bowsToTheTelephone),
  changelog: () => import("./pages/toothOnTheRoof").then((m) => m.toothOnTheRoof),
  follow: () => import("./pages/andTheNextWave").then((m) => m.andTheNextWave),
  status: () => import("./pages/threeBottlesOfMilk").then((m) => m.threeBottlesOfMilk),
};
