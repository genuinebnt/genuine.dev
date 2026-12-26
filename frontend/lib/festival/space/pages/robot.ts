import { elbow } from "../../joints";
import type { Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import type { OutThere } from "./outThere";

/** How high its rail is over the floor. */
const RAIL = -5;
/** Where its one arm begins, seen from the middle of the box on the floor. */
const SHOULDER: Place = [2, -43];

/** The robot of the station: a box on a rail with two round eyes and one arm. It means well. */
export function robotOf({ light, glass, tone, wash, rim, shell, steel, steelDark, plate, mint, teal, trace, hull, line: lineInk }: OutThere) {
  const [box, boxDark] = [wash(mint, 0.86, 0.66), wash(teal, 0.74, 0.5)];
  const [visor, eyeInk] = [light ? tone(0.84, lineInk) : tone(0.1, hull), light ? tone(0.5, trace) : wash(trace, 1, 1)];
  /** The rail along the wall, on which it can go wherever it is needed. */
  const rail = (g: Pen, from = -200, to = 230) => {
    line(g, rim, 0.7, Array.from({ length: Math.ceil((to - from) / 43) }, (_, i) => `M${from + 20 + i * 43} -2.4V${RAIL}`).join(""));
    line(g, steel, 2, `M${from} ${RAIL}H${to}`);
  };
  /** Its hand: two fingers and a thumb, half shut. */
  const hand = (g: Pen, [x, y]: Place, turn: number, shuts: number) => at(g, x, y, turn, 1, () => {
    oval(g, steelDark, 0, 0, 2.6);
    for (const side of [-1, 1]) line(g, rim, 2, `M0 0Q${side * (5 - 1.4 * shuts)} -2 ${side * (3.4 - 2.2 * shuts)} -7`);
  });
  /** Or a mitten over it, for when somebody is asleep: seen from the side, its thumb where it is told. */
  const softHand = (g: Pen, [x, y]: Place, turn: number, thumb: number, [wool, cuff]: readonly [string, string]) => at(g, x, y, turn, 1, () => {
    for (const [colour, more] of [[rim, 0.8], [wool, 0]] as const) {
      line(g, colour, 4 + 2 * more, `M${thumb * 2.4} -3Q${thumb * 6} -4 ${thumb * 6.4} -7.4`);
      fill(g, colour, `M${-5.2 - more} ${1 + more}C${-6.6 - more} -5 ${-5.4 - more} ${-13 - more} 0 ${-13 - more}S${6.6 + more} -5 ${5.2 + more} ${1 + more}Z`);
    }
    line(g, cuff, 0.8, "M-2.4 -10.6Q-3.6 -7 -3.4 -3M.6 -11Q0 -7 .2 -3");
    plate(g, cuff, "M-6 .4Q0 -1.4 6 .4V4.4Q0 2.6 -6 4.4Z", 0.7);
  });
  /** All of it, its middle at `x`: where its hand is, how long half of its arm is and `bendsTo` which side that bends, and where it looks. `mitten` is what it wears on that hand: the wool, the cuff, and the side of the thumb. `lit` is how far the lamp on its top is on, from 0 to 1. `shows` paints what is on the small screen in its front, 16 by 9. */
  const robot = (g: Pen, x: number, { to, gaze, open, lids = 0, shuts = 1, bendsTo = [1, 0.3], half = 19, lit = 0, mitten, shows }: { to: Place; gaze: Place; open: number; lids?: number; shuts?: number; bendsTo?: Place; half?: number; lit?: number; mitten?: { wool: string; cuff: string; thumb: number }; shows?: () => void }) => at(g, x, 0, 0, 1, () => {
    const place: Place = [to[0] - x, to[1]];
    const far = Math.hypot(place[0] - SHOULDER[0], place[1] - SHOULDER[1]);
    const reached = far > 2 * half ? mix(SHOULDER, place, (2 * half) / far) : place;
    const bent = elbow(SHOULDER, reached, half, bendsTo);
    for (const dx of [-10, 10]) { oval(g, steelDark, dx, RAIL - 3.4, 3.4); oval(g, shell, dx, RAIL - 3.4, 1.1); }
    plate(g, box, "M-17 -10V-35Q-17 -41 -11 -41H11Q17 -41 17 -35V-10Z");
    // The lamp on its top, for when others sleep.
    fill(g, boxDark, "M-14 -41V-42.8H-5V-41Z");
    fill(g, light ? tone(0.2, hull) : tone(0.3, hull), "M-13 -42.6C-13 -49.4 -6 -49.4 -6 -42.6Z");
    if (lit > 0) {
      g.globalAlpha = lit;
      fill(g, glass(tone(0.2, hull), "#ffe3ad"), "M-13 -42.6C-13 -49.4 -6 -49.4 -6 -42.6Z");
      g.globalAlpha = 1;
    }
    line(g, rim, 0.7, "M-13 -42.6C-13 -49.4 -6 -49.4 -6 -42.6Z");
    fill(g, boxDark, "M-16.6 -14.6H16.6V-10.4H-16.6Z");
    fill(g, visor, "M-13.4 -28V-34Q-13.4 -37.6 -9.8 -37.6H9.8Q13.4 -37.6 13.4 -34V-28Q13.4 -24.4 9.8 -24.4H-9.8Q-13.4 -24.4 -13.4 -28Z");
    for (const side of [-1, 1]) at(g, side * 5 + 2.6 * gaze[0], -31 + 1.8 * gaze[1], 0, 1, () => {
      if (open < 0.2) return line(g, eyeInk, 1.2, "M-2.4 0H2.4");
      g.scale(1, open);
      oval(g, eyeInk, 0, 0, 2.7);
      oval(g, visor, 0.7 * gaze[0], 0.7 * gaze[1], 1.1);
      if (lids) { g.fillStyle = visor; g.fillRect(-3.4, -3.4, 6.8, 3.4 * lids); }
    });
    if (shows) {
      plate(g, visor, "M-8.6 -21.6H8.6V-12H-8.6Z", 0.6);
      at(g, 0, -16.8, 0, 1, shows);
    }
    // The arm: two tubes, and a joint at each end of them.
    line(g, rim, 5.2, `M${SHOULDER}L${bent}L${reached}`);
    line(g, shell, 3.6, `M${SHOULDER}L${bent}L${reached}`);
    for (const [place0, r] of [[SHOULDER, 4], [bent, 3.2]] as const) { oval(g, rim, ...place0, r + 0.7); oval(g, boxDark, ...place0, r); }
    const turn = Math.atan2(reached[1] - bent[1], reached[0] - bent[0]) + Math.PI / 2;
    if (mitten) softHand(g, reached, turn, mitten.thumb, [mitten.wool, mitten.cuff]);
    else hand(g, reached, turn, shuts);
  });
  return { rail, robot };
}
