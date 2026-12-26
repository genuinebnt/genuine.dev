import type { OwnPages } from "../costume";

/** The thirteen simple pictures of the endless library, page by page. Each is loaded only when its page is. */
export const libraryPages: OwnPages = {
  series: () => import("./pages/volumeFour").then((m) => m.volumeFour),
  serie: () => import("./pages/oneMoreChapter").then((m) => m.oneMoreChapter),
  wiki: () => import("./pages/sheLiesOnTheAnswer").then((m) => m.sheLiesOnTheAnswer),
  graph: () => import("./pages/seeBelowSeeAbove").then((m) => m.seeBelowSeeAbove),
  discover: () => import("./pages/theBookmarkWasCheese").then((m) => m.theBookmarkWasCheese),
  topics: () => import("./pages/eachInAnotherBook").then((m) => m.eachInAnotherBook),
  topic: () => import("./pages/pageOnFoot").then((m) => m.pageOnFoot),
  til: () => import("./pages/mustNotLaugh").then((m) => m.mustNotLaugh),
  glossary: () => import("./pages/oneUpsideDown").then((m) => m.oneUpsideDown),
  guestbook: () => import("./pages/sixtyYearsLate").then((m) => m.sixtyYearsLate),
  changelog: () => import("./pages/bookInBed").then((m) => m.bookInBed),
  follow: () => import("./pages/stillWarm").then((m) => m.stillWarm),
  status: () => import("./pages/oneLampStaysOn").then((m) => m.oneLampStaysOn),
};
