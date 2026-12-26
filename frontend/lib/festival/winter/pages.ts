import type { OwnPages } from "../costume";

/** What is beside the title of each page in winter. */
export const winterPages: OwnPages = {
  series: () => import("./pages/slipperyWay").then((m) => m.slipperyWay),
  serie: () => import("./pages/tallSnowball").then((m) => m.tallSnowball),
  wiki: () => import("./pages/booksInAntlers").then((m) => m.booksInAntlers),
  graph: () => import("./pages/frostWeb").then((m) => m.frostWeb),
  discover: () => import("./pages/threeHoles").then((m) => m.threeHoles),
  topics: () => import("./pages/fourDoors").then((m) => m.fourDoors),
  topic: () => import("./pages/fatBall").then((m) => m.fatBall),
  til: () => import("./pages/oneFlake").then((m) => m.oneFlake),
  glossary: () => import("./pages/howledMoon").then((m) => m.howledMoon),
  guestbook: () => import("./pages/hotSpring").then((m) => m.hotSpring),
  changelog: () => import("./pages/longScarf").then((m) => m.longScarf),
  follow: () => import("./pages/readyToGo").then((m) => m.readyToGo),
  status: () => import("./pages/bearsDen").then((m) => m.bearsDen),
};
