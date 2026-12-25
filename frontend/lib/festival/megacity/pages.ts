import type { MakeOwnPage, OwnPages } from "../costume";
import type { District } from "./districts/district";
import { megaTown, type Town } from "./town";

const inTown = (district: (town: Town) => District): MakeOwnPage => (look) => district(megaTown(look));

/** Which part of the city each page is. The living block, beside the title of Articles, comes with the city itself. */
export const districts: OwnPages = {
  series: () => import("./districts/port").then((m) => inTown(m.portDistrict)),
  wiki: () => import("./districts/market").then((m) => inTown(m.marketDistrict)),
  graph: () => import("./districts/cyberspace").then((m) => inTown(m.cyberspaceDistrict)),
  discover: () => import("./districts/harbour").then((m) => inTown(m.harbourDistrict)),
  topics: () => import("./districts/towns").then((m) => inTown(m.townsDistrict)),
  til: () => import("./districts/metro").then((m) => inTown(m.metroDistrict)),
  glossary: () => import("./districts/letters").then((m) => inTown(m.lettersDistrict)),
  guestbook: () => import("./districts/wall").then((m) => inTown(m.wallDistrict)),
  changelog: () => import("./districts/site").then((m) => inTown(m.siteDistrict)),
  follow: () => import("./districts/post").then((m) => inTown(m.postDistrict)),
  status: () => import("./districts/power").then((m) => inTown(m.powerDistrict)),
  serie: () => import("./districts/loop").then((m) => inTown(m.loopDistrict)),
  topic: () => import("./districts/glasstown").then((m) => inTown(m.glasstownDistrict)),
};
