import type { MakeOwnPage } from "../../costume";
import { TAU, haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { outThere } from "./outThere";
import { suitOf } from "./suit";

/** Twice in a minute, and a page opens when she has just looked round. */
const ROUND = 30;
/** Where she is, and how many of her long steps she has made: two, and two, and one, and there something bumps into her. Then she goes back with it. */
const HER = waypoints([[0.8, 60, 0], [3.1, 16, 2], [5.4, 16, 2], [7.7, -28, 4], [9.8, -28, 4], [10.9, -44, 5], [11.75, -44, 5], [12.1, -49, 5], [18.4, -49, 5], [27.4, 60, 10]]);
/** The way of the small moon after her: when it sets out, when it stops, and from where to where. The third time that is her back. */
const COMES = [[1.4, 3.5, 118, 72], [6, 8.1, 72, 22], [10.2, 11.75, 22, -17]] as const;
const [FIRST, LAST] = [COMES[0][2], COMES[2][3]];
/** She looks round when it has just stopped: from when, and how long. And from when on she no longer looks away. */
const [LOOKS, GIVES_IN] = [[[3.3, 1.9], [7.9, 1.7]], 12.1] as const;
/** When she lays her hand on it, how long that is there, and when the two of them go home. */
const [TOUCHES, FOR, HOME] = [13.2, 4.6, [18.7, 28]] as const;
/** How high it hangs: at her knee. */
const HANGS = -22;
/** It comes in small jumps, like a puppy. It stops at once, like somebody who has not moved at all, and only swings a little; and off her back it comes back a hand's breadth. */
const moonAt = (s: number): Place => {
  let [x, up]: Place = [FIRST, 0];
  for (const [from, to, begins, ends] of COMES) {
    if (s < from) break;
    const since = Math.max(0, s - to);
    const swings = 4 * Math.exp(-2.6 * since) * Math.sin(9 * since) * (1 - smooth((since - 1.7) / 0.4));
    const p = Math.min(1, (s - from) / (to - from));
    up = 6 * Math.abs(Math.sin(p * TAU));
    x = begins + (ends - begins) * p ** 1.7 + (ends === LAST ? swings : -swings);
  }
  const home = Math.min(1, Math.max(0, (s - HOME[0]) / (HOME[1] - HOME[0])));
  return [x + (FIRST - LAST) * smooth(home), HANGS - up - 5 * Math.abs(Math.sin(2.5 * TAU * home))];
};
/** The planet far away, and round it the places of its moons: which of them is empty. */
const [PLANET, PLACES, EMPTY] = [{ x: -132, y: -50, R: 21 }, 9, 6];

/** Follow: a small moon has taken a liking to her. She has turned round, and it hangs there as if it had always hung there. */
export const smallMoonFollows: MakeOwnPage = (look) => {
  const kit = outThere(look);
  const { light, tone, pick, wash, rim, dust, stars, dayStars, pale, near, behind, brightEdge, shed, skins, ...ink } = kit;
  const { body, leg, sleeve, glove, helmet } = suitOf(kit, wash(ink.violet, 0.9, 0.8), wash(ink.amber, 0.52, 0.66));

  const smallMoon = (g: Pen, turn: number) => {
    const R = 13.6;
    oval(g, rim, 0, 0, R + 0.7);
    oval(g, light ? tone(0.36, ink.sand) : tone(0.86, [216, 206, 190]), 0, 0, R);
    g.save();
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.clip();
    at(g, 0, 0, turn, 1, () => {
      for (const [x, y, r] of [[-4.6, -3.5, 3.4], [4.8, 2.1, 2.7], [-1.9, 6.4, 2], [4, -7.2, 1.7], [-9.1, 4.6, 1.9]] as const) oval(g, light ? tone(0.62, ink.sand) : tone(0.62, [206, 194, 176]), x, y, r, r * 0.9);
    });
    g.fillStyle = light ? "rgba(92,80,120,.16)" : "rgba(8,10,28,.36)";
    g.beginPath();
    g.rect(-14, -14, 28, 28);
    g.arc(-3, -2.6, R * 1.02, 0, TAU);
    g.fill("evenodd");
    g.restore();
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        if (!light) stars(g, [-250, -96], [224, -10], 56, 41);
        dayStars(g, [[-88, -86, 2.6], [-40, -78, 1.8], [62, -84, 3], [98, -58, 2], [134, -80, 2.4], [170, -52, 3.2], [204, -78, 2]]);
        dust(g, [[-70, 8], [118, 7], [156, 4], [-168, 5]]);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          const { x, y, R } = PLANET;
          // One after the other in their places, and all of them move on by a finger.
          const moons = Array.from({ length: PLACES }, (_, i) => ({ i, a: (i / PLACES) * TAU + 0.62 + 0.13 * often(1) }));
          const put = (isNear: boolean) => moons.filter(({ a }) => Math.sin(a) > 0 === isNear).forEach(({ i, a }) => {
            const [mx, my] = [x + 66 * Math.cos(a) - 6 * Math.sin(a), y + 17 * Math.sin(a) + 7 * Math.cos(a)];
            if (i !== EMPTY) return oval(g, near, mx, my, 5.4);
            // The empty place.
            g.setLineDash([2.2, 2.6]);
            line(g, near, 1.1, `M${mx - 5.4} ${my}a5.4 5.4 0 1 0 10.8 0a5.4 5.4 0 1 0 -10.8 0`);
            g.setLineDash([]);
          });
          put(false);
          oval(g, pale, x, y, R);
          g.save();
          g.beginPath();
          g.arc(x, y, R, 0, TAU);
          g.clip();
          line(g, near, 4, `M${x - 30} ${y - 6}Q${x} ${y} ${x + 30} ${y - 9}`);
          line(g, near, 2.4, `M${x - 30} ${y + 6}Q${x} ${y + 13} ${x + 30} ${y + 4}`);
          g.restore();
          brightEdge(g, x, y, R, -1.3, 0.6);
          put(true);
        });

        const s = t % ROUND;
        const back = Math.max(1 - smooth((s - 0.3) / 0.5), smooth((s - GIVES_IN) / 0.35), ...LOOKS.map(([when, long]) => smooth((s - when) / 0.35) * (1 - smooth((s - when - long) / 0.5))));
        const [x, steps] = HER(s);
        const [mx, my] = moonAt(s);
        const touches = momentOf(s, [TOUCHES], FOR, 0.8);
        // Under her hand it hums.
        const hangs = 0.8 * often(12) + 0.7 * touches * Math.sin(s * 11);
        haze(g, mx, -0.8, 9, 1.4, 0, light ? "rgb(120,100,110)" : "rgb(4,6,14)", light ? 0.36 : 0.7);
        haze(g, x, -0.8, 15, 1.6, 0, light ? "rgb(120,100,110)" : "rgb(4,6,14)", light ? 0.3 : 0.6);

        // Whoever has little weight goes in long, slow steps.
        const step = Math.sin(steps * Math.PI);
        const hops = 7 * Math.abs(step);
        const leans = (s < GIVES_IN ? -0.11 : 0.09) * Math.abs(step);
        const wonders = momentOf(s, [3.5, 8.1, 12.2], 1.4, 0.25);
        // By night it falls on what is before her; at dusk on a light page only the lamp itself burns, for a round spot of light would look like a sun.
        if (!light) shed(g, x + 44, -44, 48, 0.4);
        // Her hand is laid on it, so it is behind her.
        at(g, mx, my + hangs, 0, 1, () => smallMoon(g, (mx - FIRST) * 0.07));
        at(g, x, -hops, leans + 0.05 * touches, 1, () => {
          for (const side of [-1, 1]) leg(g, side, side * 0.05 + 0.5 * step * side, 0);
          body(g);
          // What cannot be makes both arms go up a little.
          const [swings, starts] = [0.5 * step, 6 * wonders];
          const left: Place = [-15 - 4 * swings - 0.5 * starts, -21 + 2 * swings - 1.4 * starts];
          const rests: Place = [15 - 4 * swings + 0.5 * starts, -21 - 2 * swings - 1.4 * starts];
          // Laid over it, not only on its near side: so near to her, her elbow would go up to her helmet.
          const onIt: Place = [mx - x + 4, my - 12.6 + hangs + hops];
          const right = mix(rests, onIt, touches * (1 - smooth((mx - x - 34) / 6)));
          sleeve(g, [-11, -38], left, [-1, 0.1]);
          sleeve(g, [11, -38], right, [1, -0.2]);
          for (const hand of [left, right]) glove(g, hand);
          helmet(g, { skin: skins.tan, hair: "bun", ink: pick("#33303f", "#4a4659") }, { gaze: mix([-1, 0.1], [1, 0.95], back), open: blinks(t, 5.2), brows: 1.8 * wonders, says: 0.6 * wonders, laughs: 0.8 * touches }, 1);
        });
      },
    },
  };
};
