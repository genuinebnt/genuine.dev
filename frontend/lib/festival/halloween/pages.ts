import type { OwnPages } from "../costume";

/** What is beside the title of each page at Halloween. */
export const halloweenPages: OwnPages = {
  series: () => import("./pages/sweetsInARow").then((m) => m.sweetsInARow),
  serie: () => import("./pages/rollIsAtItsEnd").then((m) => m.rollIsAtItsEnd),
  wiki: () => import("./pages/thatIsHim").then((m) => m.thatIsHim),
  graph: () => import("./pages/whoHasTheArm").then((m) => m.whoHasTheArm),
  discover: () => import("./pages/twoInOneCoat").then((m) => m.twoInOneCoat),
  topics: () => import("./pages/oneInTheWindow").then((m) => m.oneInTheWindow),
  topic: () => import("./pages/dogAsABee").then((m) => m.dogAsABee),
  til: () => import("./pages/armInThePumpkin").then((m) => m.armInThePumpkin),
  glossary: () => import("./pages/booOnTheStairs").then((m) => m.booOnTheStairs),
  guestbook: () => import("./pages/trickOrTreat").then((m) => m.trickOrTreat),
  changelog: () => import("./pages/houseMakesAFace").then((m) => m.houseMakesAFace),
  follow: () => import("./pages/nowAtLast").then((m) => m.nowAtLast),
  status: () => import("./pages/firstPumpkin").then((m) => m.firstPumpkin),
};
