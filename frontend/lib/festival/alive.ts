import { drawnFor, type Costume, type Found, type Lamp } from "./costume";
import { glow, type Look, type Pen, type Rgb } from "./look";
import { stroke } from "./pen";
import { EVENING_LAMP, lendLight } from "./twilight";

/** What makes a theme more than a picture that is put up and taken down: each theme's own is in its `alive.ts`. */
export type Alive = Pick<Costume, "icon" | "sign" | "tale" | "secret" | "lamps">;

/** How far a scene's own story has come: through a festival from its first day (0) to its last (1), or in weeks for a world, which begins again after its last chapter. */
export type Along = { share: number } | { weeks: number };
export const chapterOf = (along: Along, chapters: number) => ("share" in along ? Math.round(along.share * (chapters - 1)) : along.weeks % chapters);

/** The lamps in their turn: by day's look each that is on shines, by night's one that is still off, or off again, stands in the dark. */
function light(g: Pen, look: Look, lamps: readonly Lamp[]) {
  const ink = look.ground.slice(4, -1).split(",").map(Number);
  for (const [x, y, reach] of lamps) {
    const isOn = look.isLit(x + y);
    if (isOn === !look.light) continue;
    if (!isOn) glow(g, x, y, reach * 1.2, ink, 0.8);
    else {
      glow(g, x, y, reach, EVENING_LAMP, 0.55);
      glow(g, x, y, reach * 0.3, [255, 244, 206], 0.95);
    }
  }
}

/** Home's scene with its story, its hidden thing and the light of dawn and dusk in it. All of it is drawn into the layers that stand still, so it costs the page no canvas of its own. */
export function sceneOf({ scene, tale, secret, lamps }: Costume, look: Look, { along, found }: { along: Along; found: Found }): Costume["scene"] {
  const apart = (g: Pen, draw: () => void) => {
    g.save();
    draw();
    g.restore();
  };
  const last = scene.findLastIndex(({ still }) => still);
  return scene.map((layer, i) => {
    if (!layer.still) return layer;
    return {
      ...layer,
      still: (g) => {
        apart(g, () => layer.still?.(g));
        if (i === last) {
          apart(g, () => tale.draw(g, chapterOf(along, tale.chapters)));
          apart(g, () => secret.draw(g, found));
        }
        lendLight(g, look);
        if (i === last) light(g, look, drawnFor(lamps) ?? []);
      },
    };
  });
}

/** Seconds in which the hidden thing answers. */
export const ANSWERS = 1.1;
const SPARKS = 9;
/** The answer to a press on it: a few sparks that fly out and are gone. `p` goes from 0 to 1. */
export function sparks(g: Pen, x: number, y: number, p: number, light: boolean) {
  if (p >= 1) return;
  const ink: Rgb = light ? [226, 140, 20] : [255, 220, 140];
  const gone = p * p;
  glow(g, x, y, 26, ink, 0.4 * (1 - gone));
  for (let i = 0; i < SPARKS; i++) {
    const a = (i / SPARKS) * Math.PI * 2 + 0.3;
    const from = 7 + 22 * (1 - (1 - p) ** 3) * (i % 2 ? 1 : 0.76);
    const long = 5 * (1 - p);
    stroke(g, `rgba(${ink},${1 - gone})`, 1.4, x + Math.cos(a) * from, y + Math.sin(a) * from, x + Math.cos(a) * (from + long), y + Math.sin(a) * (from + long));
  }
}
