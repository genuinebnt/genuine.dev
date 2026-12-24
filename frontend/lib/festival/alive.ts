import { backdrop } from "./backdrop";
import type { Costume, Found } from "./costume";
import { glow, type Look, type Pen, type Rgb } from "./look";
import { stroke } from "./pen";
import { twilight } from "./twilight";

/** What makes a theme more than a picture that is put up and taken down: each theme's own is in its `alive.ts`. */
export type Alive = Pick<Costume, "icon" | "sign" | "tale" | "secret">;

/** How far a scene's own story has come: through a festival from its first day (0) to its last (1), or in weeks for a world, which begins again after its last chapter. */
export type Along = { share: number } | { weeks: number };
export const chapterOf = (along: Along, chapters: number) => ("share" in along ? Math.round(along.share * (chapters - 1)) : along.weeks % chapters);

/**
 * Home's scene with its story and its hidden thing in it. They are drawn into the last layer that stands still, so they cost the page no
 * canvas of their own, and take on the light of dawn and dusk there.
 */
export function sceneOf({ scene, tale, secret }: Costume, look: Look, { along, found }: { along: Along; found: Found }): Costume["scene"] {
  const own = (g: Pen) => {
    g.save();
    tale.draw(g, chapterOf(along, tale.chapters));
    g.restore();
    g.save();
    secret.draw(g, found);
    g.restore();
  };
  const drawOwn = (g: Pen) => {
    if (!look.hour.warm) return own(g);
    const { aside, stamp } = backdrop(look);
    const { fall } = twilight(look, 0);
    stamp(
      g,
      aside((sheet) => {
        own(sheet);
        fall(sheet);
      }),
    );
  };
  const last = scene.findLastIndex(({ still }) => still);
  return scene.map((layer, i) => {
    if (i !== last) return layer;
    return {
      ...layer,
      still: (g) => {
        g.save();
        layer.still?.(g);
        g.restore();
        drawOwn(g);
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
