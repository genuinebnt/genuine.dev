import type { Pen } from "../../look";
import type { Place } from "../../people";
import { at } from "../../pen";
import type { Holidays } from "./holidays";
import type { Neighbour } from "./neighbours";

/** Clothes, and how somebody is built: how long the legs, the trunk and one half of an arm are, how large the head is and half of how wide the shoulders are. */
export type Build = { who: Neighbour; shirt: string; low: string; shoe: string; isSkirt?: boolean; legs: number; trunk: number; arm: number; head: number; wide: number };
/** How somebody stands: where the hips are and how far the trunk leans over, how far each foot is to the side and how high it is lifted, and how far the knees go apart. */
export type Stand = { hips?: number; lean?: number; feet?: readonly [Place, Place]; apart?: number };

/** Those of the town whom one sees from the front, from the shoes to the neck. */
export function bodies({ inked, leg, pipe }: Holidays) {
  /** Draws somebody with both feet at 0, 0. `more` goes on on the trunk, whose hips are at 0, 0 then and whose shoulders are at `top`: the head, the arms, a towel. */
  const stands = (g: Pen, { who, shirt, low, shoe, isSkirt, legs, trunk, wide }: Build, { hips = -legs - 2.2, lean = 0, feet, apart = 0 }: Stand, more: (top: number) => void) => {
    for (const side of [-1, 1] as const) {
      const [aside, up] = feet?.[side < 0 ? 0 : 1] ?? [side * wide * (0.6 + 0.3 * apart), 0];
      const foot = leg(g, { from: [side * wide * 0.42, hips], to: [aside, -2.4 - up], half: legs / 2, bends: [side, -0.2] }, isSkirt ? who.skin.skin : low, isSkirt ? 3.6 : wide * 0.62);
      inked(g, shoe, `M${foot[0] - 3} ${foot[1] + 2.8}Q${foot[0] - 3.6} ${foot[1] - 1} ${foot[0]} ${foot[1] - 1.2}Q${foot[0] + 3.6} ${foot[1] - 1} ${foot[0] + 3} ${foot[1] + 2.8}Z`, 0.8);
    }
    at(g, 0, hips, lean, 1, () => {
      const [top, w] = [-trunk, wide];
      if (isSkirt) inked(g, low, `M${-w * 0.7} -5L${-w * 1.24} 4.6Q0 6.6 ${w * 1.24} 4.6L${w * 0.7} -5Z`);
      else inked(g, low, `M${-w * 0.84} -4H${w * 0.84}L${w * 0.9} 2.6H${-w * 0.9}Z`);
      inked(g, shirt, `M${-w * 0.86} -1.6L${-w * 0.8} ${top * 0.6}L${-w} ${top + 3}Q${-w * 0.6} ${top - 0.6} 0 ${top - 0.4}Q${w * 0.6} ${top - 0.6} ${w} ${top + 3}L${w * 0.8} ${top * 0.6}L${w * 0.86} -1.6Q0 .6 ${-w * 0.86} -1.6Z`);
      inked(g, who.skin.shade, `M-2.8 ${top - 2.6}H2.8V${top + 0.6}Q0 ${top + 2.6} -2.8 ${top + 0.6}Z`, 0);
      more(top);
    });
  };
  /** A small round hand at the end of an arm, with its fingers shut round something, or hanging down open. */
  const hand = (skin: string, isOpen = false) => (h: Pen) => {
    if (isOpen) pipe(h, skin, 1.9, "M1 -1.2L4.6 -1.4M1.2 .6L4.8 .8", 1.3);
    inked(h, skin, "M-1.4 -2.4Q3.6 -3.4 4 0Q3.6 3.4 -1.4 2.4Z", 0.7);
  };
  return { stands, hand };
}
