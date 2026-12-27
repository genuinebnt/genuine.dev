import type { OwnPages } from "../costume";

/** What is beside the title of each page: a village where the art is not to be seen, and it fails because of small everyday things. */
export const ninjaPages: OwnPages = {
  series: () => import("./pages/floorThatSings").then((m) => m.floorThatSings),
  serie: () => import("./pages/higherEveryDay").then((m) => m.higherEveryDay),
  wiki: () => import("./pages/howToComeBack").then((m) => m.howToComeBack),
  graph: () => import("./pages/tooLazyToGetUp").then((m) => m.tooLazyToGetUp),
  discover: () => import("./pages/bambooIsTooThin").then((m) => m.bambooIsTooThin),
  topics: () => import("./pages/whoComesRound").then((m) => m.whoComesRound),
  topic: () => import("./pages/theSafestPlace").then((m) => m.theSafestPlace),
  til: () => import("./pages/frogOnTheReed").then((m) => m.frogOnTheReed),
  glossary: () => import("./pages/whatSilentMeans").then((m) => m.whatSilentMeans),
  guestbook: () => import("./pages/overTheSameWall").then((m) => m.overTheSameWall),
  changelog: () => import("./pages/holeInHisShape").then((m) => m.holeInHisShape),
  follow: () => import("./pages/theCatKnowsTheWay").then((m) => m.theCatKnowsTheWay),
  status: () => import("./pages/soupIsReady").then((m) => m.soupIsReady),
};
