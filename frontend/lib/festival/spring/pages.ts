import type { OwnPages } from "../costume";

/** What is beside the title of each page in spring. */
export const springPages: OwnPages = {
  series: () => import("./pages/threeCarp").then((m) => m.threeCarp),
  serie: () => import("./pages/hatOfShell").then((m) => m.hatOfShell),
  wiki: () => import("./pages/smallPrint").then((m) => m.smallPrint),
  graph: () => import("./pages/yellowTrousers").then((m) => m.yellowTrousers),
  discover: () => import("./pages/fourBeaks").then((m) => m.fourBeaks),
  topics: () => import("./pages/firstIceCream").then((m) => m.firstIceCream),
  topic: () => import("./pages/inTheTea").then((m) => m.inTheTea),
  til: () => import("./pages/oneBreath").then((m) => m.oneBreath),
  glossary: () => import("./pages/wetPaint").then((m) => m.wetPaint),
  guestbook: () => import("./pages/overTheHedge").then((m) => m.overTheHedge),
  changelog: () => import("./pages/allWindowsOpen").then((m) => m.allWindowsOpen),
  follow: () => import("./pages/keepsThePlace").then((m) => m.keepsThePlace),
  status: () => import("./pages/underThePetals").then((m) => m.underThePetals),
};
