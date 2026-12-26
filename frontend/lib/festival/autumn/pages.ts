import type { OwnPages } from "../costume";

/** What is beside the title of each page in autumn. */
export const autumnPages: OwnPages = {
  series: () => import("./pages/summerInJars").then((m) => m.summerInJars),
  serie: () => import("./pages/itFallsOver").then((m) => m.itFallsOver),
  wiki: () => import("./pages/sameOnBothPages").then((m) => m.sameOnBothPages),
  graph: () => import("./pages/kiteInTheTree").then((m) => m.kiteInTheTree),
  discover: () => import("./pages/intoTheLeaves").then((m) => m.intoTheLeaves),
  topics: () => import("./pages/hatOnTheCock").then((m) => m.hatOnTheCock),
  topic: () => import("./pages/bootStays").then((m) => m.bootStays),
  til: () => import("./pages/onTheOtherSide").then((m) => m.onTheOtherSide),
  glossary: () => import("./pages/pressedFlat").then((m) => m.pressedFlat),
  guestbook: () => import("./pages/tooHot").then((m) => m.tooHot),
  changelog: () => import("./pages/oneMoreLeaf").then((m) => m.oneMoreLeaf),
  follow: () => import("./pages/secondSock").then((m) => m.secondSock),
  status: () => import("./pages/heatingIsOn").then((m) => m.heatingIsOn),
};
