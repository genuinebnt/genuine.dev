import type { OwnPages } from "../costume";

/** What is beside the title of each page at New Year. */
export const newYearPages: OwnPages = {
  series: () => import("./pages/fiveBottles").then((m) => m.fiveBottles),
  serie: () => import("./pages/longSparkler").then((m) => m.longSparkler),
  wiki: () => import("./pages/bigCalendar").then((m) => m.bigCalendar),
  graph: () => import("./pages/paperChain").then((m) => m.paperChain),
  discover: () => import("./pages/underTheHat").then((m) => m.underTheHat),
  topics: () => import("./pages/fourBalloons").then((m) => m.fourBalloons),
  topic: () => import("./pages/starBalloon").then((m) => m.starBalloon),
  til: () => import("./pages/luckyCookie").then((m) => m.luckyCookie),
  glossary: () => import("./pages/foilLetters").then((m) => m.foilLetters),
  guestbook: () => import("./pages/warmPunch").then((m) => m.warmPunch),
  changelog: () => import("./pages/greenClock").then((m) => m.greenClock),
  follow: () => import("./pages/postGull").then((m) => m.postGull),
  status: () => import("./pages/harbourLight").then((m) => m.harbourLight),
};
