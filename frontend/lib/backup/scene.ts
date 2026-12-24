import { timeOfDay } from "../festival/timeOfDay";
import { wear } from "../festival/wear";
import { daysOf, isMoving, isWorld, loadCostume, outfitOn, previewedFestival, today, withEveryFestival, type FestivalSettings, type SentFestivals } from "../festivals";
import { festivalMoves, motionIsReduced, readMotionPrefs } from "../motion";
import { clockNow, readSceneryPick } from "../scenery";
import { isLightTheme } from "../theme";

/**
 * Dresses the page the gateway gives while the site cannot answer (`gateway/unavailable.html`) in the theme that is on, with the same drawings
 * as the site's own error pages. It is built by itself (`scripts/backupScene.mjs`), and neither React nor the site's servers have a part in it.
 *
 * The owner's settings are on the page where the API has left them for the gateway; without them the page stays plain.
 */
function settingsOnPage(): FestivalSettings | null {
  try {
    return withEveryFestival(JSON.parse(document.documentElement.dataset.festivals ?? "") as SentFestivals);
  } catch {
    return null;
  }
}

async function dress(settings: FestivalSettings) {
  const root = document.documentElement;
  const outfit = previewedFestival() ?? outfitOn(settings, today(), readSceneryPick(), clockNow());
  const [back, front] = [".fest-back", ".fest-front"].map((layer) => document.querySelector<HTMLElement>(layer));
  if (!outfit || outfit === "none" || !back || !front) return;
  const costume = await loadCostume(outfit);
  root.dataset.festival = outfit;
  if (!settings.animation) root.dataset.festivalStill = "";
  const light = isLightTheme();
  wear(costume, { back, front }, {
    light,
    time: timeOfDay(new Date().getHours(), light),
    // Only Home's scene goes by what a reader has read.
    finished: 0,
    series: { finished: 0, posts: 0 },
    days: !isWorld(outfit) && isMoving(outfit) ? daysOf(settings.seasons, outfit) : undefined,
    home: false,
    admin: false,
    motion: festivalMoves(readMotionPrefs()) && !motionIsReduced(),
    slowdown: 1,
    atOnce: false,
  });
}

const settings = settingsOnPage();
if (settings) void dress(settings);
