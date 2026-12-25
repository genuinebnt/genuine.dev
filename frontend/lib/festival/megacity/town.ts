import type { Look } from "../look";
import { megaAfar } from "./afar";
import { catAbout } from "./cat";
import { megaHomes } from "./homes";
import { megaInks } from "./inks";
import { megaPeople } from "./people";
import { megaSigns } from "./signs";
import { megaTraffic } from "./traffic";

/** What every part of the megacity is drawn with. */
export function megaTown(look: Look) {
  const mega = megaInks(look);
  return { ...mega, afar: megaAfar(mega), cat: catAbout(mega), homes: megaHomes(mega), people: megaPeople(mega), signs: megaSigns(mega), traffic: megaTraffic(mega) };
}
export type Town = ReturnType<typeof megaTown>;
