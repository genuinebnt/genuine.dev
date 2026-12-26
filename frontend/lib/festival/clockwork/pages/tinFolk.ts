import type { Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place, Skin } from "../../people";
import { eyes } from "../../small";
import type { Cloth, WoundUp } from "./woundUp";

export type TinHat = "bowler" | "bonnet" | "cap" | "paper" | "wig" | "painted";
export type TinPerson = { skin: Skin; lacquer: Cloth; hat: TinHat; ofHat?: Cloth; hair?: string; moustache?: string; lashes?: boolean };
/** `gaze` is where the face turns to, each from -1 to 1. `open` is how far the lids are up, `says` how round the mouth is, `laughs` how wide it is open, and `turned` how far the whole head has gone round, in radians. */
export type TinMood = { gaze?: Place; open?: number; says?: number; laughs?: number; brows?: number; isMerry?: boolean; turned?: number };

/** The head, all of it. */
const SKULL = "M-9 -4.6C-10 -20 10 -20 9 -4.6Q8 1.4 0 1.4Q-8 1.4 -9 -4.6Z";

/** The people of tin: heads that turn on a screw, limbs that turn round a rivet, and faces painted as warm as anybody's. They are friendly, and a little stiff. */
export function tinFolk(kit: WoundUp) {
  const { pick, rim, brass, brassDark, steel, steelDark, white, cloths, plate, mouthInk } = kit;
  const ink = pick("#38364a", "#1d1d2a");

  const hats: Record<TinHat, (g: Pen, lacquer: Cloth, hair: string) => void> = {
    bowler: (g, { cloth, shade }, hair) => {
      fill(g, hair, "M-9.4 -8C-10.4 -13 -9.6 -17 -8.4 -19H8.4C9.6 -17 10.4 -13 9.4 -8Q8 -12.6 4 -15.4H-4Q-8 -12.6 -9.4 -8Z");
      plate(g, cloth, "M-8.6 -18.4C-9 -30 9 -30 8.6 -18.4Z", 0.7);
      line(g, shade, 2.2, "M-8 -19.8Q0 -21.4 8 -19.8");
      plate(g, cloth, "M-13.4 -18.6Q0 -21.4 13.4 -18.6Q12.6 -16 0 -17.4Q-12.6 -16 -13.4 -18.6Z", 0.7);
    },
    bonnet: (g, { cloth, shade }, hair) => {
      fill(g, hair, "M-10.8 -5C-13 -21 13 -21 10.8 -5Q9.4 -13.4 1 -15.6Q-8 -13.6 -10.8 -5Z");
      plate(g, cloth, "M-11.4 -8C-14 -28 14 -28 11.4 -8Q9.6 -16.6 0 -17Q-9.6 -16.6 -11.4 -8Z", 0.7);
      line(g, shade, 1, "M-10 -14.6Q-6 -21.6 0 -21.8Q6 -21.6 10 -14.6");
      oval(g, brass, 0, -23.4, 1.7);
    },
    cap: (g, { cloth, shade }) => {
      plate(g, cloth, "M-9.4 -17C-11.6 -22 -11 -26.4 0 -26.4C11 -26.4 11.6 -22 9.4 -17Z", 0.7);
      plate(g, shade, "M-9.4 -16.6V-20Q0 -21.6 9.4 -20V-16.6Q0 -18 -9.4 -16.6Z", 0.6);
      fill(g, ink, "M-8.6 -16.8Q0 -19 8.6 -16.8Q6 -13.6 0 -13.8Q-6 -13.6 -8.6 -16.8Z");
      oval(g, brass, 0, -19.6, 2);
    },
    paper: (g, _, hair) => {
      fill(g, hair, "M-9.5 -8.6C-11 -18 -9 -20 -8 -20H8C9 -20 11 -18 9.5 -8.6Q8.2 -13 3 -15.6H-3Q-8.2 -13 -9.5 -8.6Z");
      plate(g, white, "M-9.6 -16.4L-8 -23.6Q0 -25.6 8 -23.6L9.6 -16.4Q0 -18.6 -9.6 -16.4Z", 0.7);
      line(g, cloths.linen.shade, 0.7, "M-8.8 -19.4Q0 -21.4 8.8 -19.4");
    },
    // Hair of black lacquer with a parting, and a light on it.
    painted: (g, _, hair) => {
      plate(g, hair, "M-9.3 -8.6C-11.6 -21.4 11.6 -21.4 9.3 -8.6Q8.4 -13.4 3.4 -15.2Q-4 -14.6 -9.3 -8.6Z", 0.6);
      line(g, pick("#7f7f9c", "#5a5a72"), 1.1, "M3.4 -15Q3.8 -17 3 -18.2M-6.4 -14.4Q-4 -17 -.6 -17.4");
    },
    wig: (g) => {
      const [hair, curl] = [pick("#eceaf2", "#c9c7d4"), pick("#c2c2d4", "#9794a8")];
      for (const side of [-1, 1]) for (const y of [-13.6, -8.8, -4]) {
        oval(g, hair, side * 11, y, 3.4, 2.7);
        line(g, curl, 0.7, `M${side * 11 - 1.8} ${y}q1.8 1.6 3.4 0`);
      }
      fill(g, hair, "M-9.8 -12C-12 -26 12 -26 9.8 -12Q7 -15.6 0 -15.6Q-7 -15.6 -9.8 -12Z");
      line(g, curl, 0.7, "M-7 -19Q0 -22.4 7 -19");
    },
  };

  /** A tin head, 25 high with its hat, its chin at 0, 0. */
  const tinHead = (g: Pen, { skin: { skin, shade, blush }, lacquer, hat, ofHat = lacquer, hair = ink, moustache, lashes }: TinPerson, { gaze = [0, 0], open = 1, says = 0, laughs = 0, brows = 0, isMerry = false, turned = 0 }: TinMood = {}) => {
    const [x, y] = [2.6 * gaze[0], 1.3 * gaze[1]];
    fill(g, steelDark, "M-3 -2H3V4H-3Z");
    line(g, steel, 0.8, "M-3 .6H3M-3 2.4H3");
    plate(g, skin, SKULL, 0.7);
    // Where others have their ears there is the screw the head turns on.
    for (const side of [-1, 1]) {
      oval(g, brassDark, side * 9.4 - x * 0.3, -8.4, 2, 2.6);
      oval(g, brass, side * 9.6 - x * 0.3, -8.7, 1.3, 1.8);
      line(g, brassDark, 0.6, `M${side * 9.6 - x * 0.3 - 0.8} -9.4l1.6 1.4`);
    }
    if (Math.cos(turned) > 0.05) {
      g.save();
      g.clip(new Path2D(SKULL));
      g.translate(9 * Math.sin(turned), 0);
      g.scale(Math.cos(turned), 1);
      for (const side of [-1, 1]) oval(g, blush, side * 5.4 + x * 0.5, y - 4.6, 2.2, 1.6);
      at(g, x, y, 0, 1, () => {
        const sights = [-3.6 + x * 0.12, 3.6 - x * 0.12] as const;
        if (isMerry) line(g, ink, 1.2, sights.map((eye) => `M${eye - 1.8} -7.4q1.8 -2.4 3.6 0`).join(""));
        else {
          // On dark skin one sees what is white in them.
          if (skin === kit.skins.dark.skin) for (const eye of sights) oval(g, "#f3ebe2", eye, -8, 2.1, 2.2 * open);
          eyes(g, sights.map((eye) => [eye, -8] as const), 1.5, open, ink);
          line(g, shade, 0.9, sights.map((eye) => `M${eye - 2.1} -9.6q2.1 -1.8 4.2 0`).join(""));
          if (lashes && open > 0.3) line(g, ink, 0.8, sights.map((eye, i) => `M${eye + (i ? 1.4 : -1.4)} -9l${i ? 1.4 : -1.4} -1`).join(""));
        }
        line(g, hair, 1, sights.map((eye, i) => `M${eye + (i ? 1.8 : -1.8)} ${-11.8 - brows}q${i ? -1.6 : 1.6} -1 ${i ? -3.2 : 3.2} -.2`).join(""));
        if (says > 0.05) oval(g, mouthInk, 0, -2.4, 1.4 + 0.4 * says, 0.7 + 1.4 * says);
        else if (laughs > 0.1) fill(g, mouthInk, `M-3 -3.6Q0 -3 3 -3.6Q2.6 ${-3.2 + 3 * laughs} 0 ${-3.2 + 3 * laughs}Q-2.6 ${-3.2 + 3 * laughs} -3 -3.6Z`);
        else line(g, mouthInk, 1, "M-2.4 -3.2q2.4 2.1 4.8 0");
        if (moustache) fill(g, moustache, "M0 -5.6C-1.6 -6.8 -3.4 -4.6 -5.8 -5.6C-4.8 -3 -1.8 -3 0 -4.4C1.8 -3 4.8 -3 5.8 -5.6C3.4 -4.6 1.6 -6.8 0 -5.6Z");
      });
      g.restore();
    } else fill(g, hair, "M-9.2 -4.6C-10 -20 10 -20 9.2 -4.6Q7.6 -2 0 -2Q-7.6 -2 -9.2 -4.6Z");
    hats[hat](g, ofHat, hair);
  };
  /** An arm or a leg of tin: two halves that turn round a rivet. */
  const limb = (g: Pen, colour: string, wide: number, [ax, ay]: Place, [bx, by]: Place, [cx, cy]: Place) => {
    const path = `M${ax} ${ay}L${bx} ${by}L${cx} ${cy}`;
    line(g, rim, wide + 1.2, path);
    line(g, colour, wide, path);
    oval(g, brassDark, bx, by, wide * 0.42);
    oval(g, brass, bx - 0.2, by - 0.3, wide * 0.28);
  };
  /** A hand of tin at 0, 0 that holds whatever is there, its fingers to `way`. */
  const mitten = (g: Pen, { skin, shade }: Skin, x: number, y: number, turn = 0, size = 1) => at(g, x, y, turn, size, () => {
    plate(g, skin, "M-3.4 -2.2Q-3.6 -4 -1 -4H2.4Q4.4 -3.8 4.4 -1.6V1.4Q4.2 3.4 2 3.4H-1.4Q-3.4 3.2 -3.4 1.4Z", 0.6);
    line(g, shade, 0.7, "M.6 -1.4H4M.6 .8H4");
  });
  /** Knobs down the front of a coat. */
  const buttons = (g: Pen, places: readonly Place[]) => places.forEach(([x, y]) => {
    oval(g, brassDark, x, y, 1.5);
    oval(g, brass, x - 0.2, y - 0.3, 1);
  });
  return { tinHead, limb, mitten, buttons, tinInk: ink };
}
