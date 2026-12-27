import type { OwnPages } from "../costume";

/** What is beside the title of each page in the Overgrown world. */
export const overgrownPages: OwnPages = {
  series: () => import("./pages/laneThree").then((m) => m.laneThree),
  serie: () => import("./pages/outgrewThePicture").then((m) => m.outgrewThePicture),
  wiki: () => import("./pages/geeseAtTheBoard").then((m) => m.geeseAtTheBoard),
  graph: () => import("./pages/itWasTheStarling").then((m) => m.itWasTheStarling),
  discover: () => import("./pages/nutsFromTheMachine").then((m) => m.nutsFromTheMachine),
  topics: () => import("./pages/freshUnderItsSign").then((m) => m.freshUnderItsSign),
  topic: () => import("./pages/theyWaitForGreen").then((m) => m.theyWaitForGreen),
  til: () => import("./pages/thePriceTagIsStillOn").then((m) => m.thePriceTagIsStillOn),
  glossary: () => import("./pages/zebraCrossing").then((m) => m.zebraCrossing),
  guestbook: () => import("./pages/theOtherOneWavesToo").then((m) => m.theOtherOneWavesToo),
  changelog: () => import("./pages/theVineWantsUp").then((m) => m.theVineWantsUp),
  follow: () => import("./pages/theBusHasFur").then((m) => m.theBusHasFur),
  status: () => import("./pages/doesNotDareToMove").then((m) => m.doesNotDareToMove),
};
