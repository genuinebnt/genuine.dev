import type { OwnPages } from "../costume";

/** What is beside the title of each page in the Tiny world. */
export const tinyPages: OwnPages = {
  series: () => import("./pages/fourBits").then((m) => m.fourBits),
  serie: () => import("./pages/crumbForEverybody").then((m) => m.crumbForEverybody),
  wiki: () => import("./pages/underTheManual").then((m) => m.underTheManual),
  graph: () => import("./pages/alongTheHair").then((m) => m.alongTheHair),
  discover: () => import("./pages/coffeeOnTheScrew").then((m) => m.coffeeOnTheScrew),
  topics: () => import("./pages/museumOfWhatFellIn").then((m) => m.museumOfWhatFellIn),
  topic: () => import("./pages/dustBunnyOnALead").then((m) => m.dustBunnyOnALead),
  til: () => import("./pages/hairOnEnd").then((m) => m.hairOnEnd),
  glossary: () => import("./pages/theFirstBug").then((m) => m.theFirstBug),
  guestbook: () => import("./pages/dotOnTheI").then((m) => m.dotOnTheI),
  changelog: () => import("./pages/holdTight").then((m) => m.holdTight),
  follow: () => import("./pages/andAnotherOne").then((m) => m.andAnotherOne),
  status: () => import("./pages/catAndCup").then((m) => m.catAndCup),
};
