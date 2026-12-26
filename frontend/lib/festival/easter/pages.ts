import type { OwnPages } from "../costume";

/** What is beside the title of each page at Easter. */
export const easterPages: OwnPages = {
  series: () => import("./pages/hatTooLarge").then((m) => m.hatTooLarge),
  serie: () => import("./pages/paintedEgg").then((m) => m.paintedEgg),
  wiki: () => import("./pages/lambCake").then((m) => m.lambCake),
  graph: () => import("./pages/knockedEggs").then((m) => m.knockedEggs),
  discover: () => import("./pages/eggOnTheHat").then((m) => m.eggOnTheHat),
  topics: () => import("./pages/noseForSausage").then((m) => m.noseForSausage),
  topic: () => import("./pages/earsGone").then((m) => m.earsGone),
  til: () => import("./pages/shellForAHat").then((m) => m.shellForAHat),
  glossary: () => import("./pages/threeSigns").then((m) => m.threeSigns),
  guestbook: () => import("./pages/halfForYou").then((m) => m.halfForYou),
  changelog: () => import("./pages/fountainCrown").then((m) => m.fountainCrown),
  follow: () => import("./pages/bellsComeHome").then((m) => m.bellsComeHome),
  status: () => import("./pages/lightCarriedHome").then((m) => m.lightCarriedHome),
};
