import type { Outfit } from "../festivals";
import type { Icon } from "./icon";
import { arcadeIcon } from "./arcade/icon";
import { autumnIcon } from "./autumn/icon";
import { christmasIcon } from "./christmas/icon";
import { clockworkIcon } from "./clockwork/icon";
import { deepIcon } from "./deep/icon";
import { easterIcon } from "./easter/icon";
import { halloweenIcon } from "./halloween/icon";
import { libraryIcon } from "./library/icon";
import { lunarNewYearIcon } from "./lunarNewYear/icon";
import { megacityIcon } from "./megacity/icon";
import { neonIcon } from "./neon/icon";
import { newYearIcon } from "./newYear/icon";
import { nightSkyIcon } from "./nightSky/icon";
import { ninjaIcon } from "./ninja/icon";
import { overgrownIcon } from "./overgrown/icon";
import { questIcon } from "./quest/icon";
import { skyIcon } from "./sky/icon";
import { sliceIcon } from "./slice/icon";
import { spaceIcon } from "./space/icon";
import { springIcon } from "./spring/icon";
import { tinyIcon } from "./tiny/icon";
import { valentineIcon } from "./valentine/icon";
import { winterIcon } from "./winter/icon";

/** Every theme's own sign without the rest of its drawings, for a page that shows them side by side. */
export const ICONS: Record<Outfit, Icon> = {
  christmas: christmasIcon,
  new_year: newYearIcon,
  winter: winterIcon,
  lunar_new_year: lunarNewYearIcon,
  valentine: valentineIcon,
  spring: springIcon,
  easter: easterIcon,
  night_sky: nightSkyIcon,
  autumn: autumnIcon,
  halloween: halloweenIcon,
  quest: questIcon,
  space: spaceIcon,
  arcade: arcadeIcon,
  neon: neonIcon,
  sky: skyIcon,
  deep: deepIcon,
  ninja: ninjaIcon,
  slice: sliceIcon,
  tiny: tinyIcon,
  clockwork: clockworkIcon,
  library: libraryIcon,
  overgrown: overgrownIcon,
  megacity: megacityIcon,
};
