import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { aloft } from "./aloft";

/** Every fifteen seconds the first one has seen enough. */
const ROUND = 15;
/** Seconds of a round: it draws back, turns round, walks past the others, and turns again at the end of the line; and from when to when those others move up. */
const [BACK, TURNS, WALKS, THERE, FACES] = [6.4, 7.4, 8.6, 12.4, 13.4];
/** The top of the plank, the place of the first one on it, and from one to the next. No two of these are the same. */
const [PLANK, PLACES] = [-33, [36, 64, 89, 118] as const];
/** The four of them: how large each is, and the down on its head. */
const YOUNG = [
  { size: 1, tuft: "M0 0Q-2 -4 -5 -4.6M0.6 0Q0 -4.6 -2 -6.4M1.4 0.2Q2 -4 1 -6.6" },
  { size: 0.86, tuft: "M0 0Q1 -4 4 -5" },
  { size: 1.08, tuft: "M-1 0Q-4 -2 -6 -1.4M0 -0.2Q-3 -4 -6 -4" },
  { size: 0.93, tuft: "M0 0Q-1 -5 0.4 -7M1 0Q3 -3.4 5 -3.6M-1 0.2Q-4 -3 -5 -5" },
];

/** What a young pelican does: `way` is where it faces, from -1 on the left to 1, with the front in the middle; `passed` is 1 while another one is before it, and `passes` while it is that other one. */
type Doing = { way: number; stoops: number; gulps: number; steps: number; open: number; shrinks: number; passed: number; passes: number };

/** Series: the day of the first flight. The first in the line has looked down, and lets somebody else go before. */
export const backToTheEndOfTheLine: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, plate, bank, keel, floor, lantern, pale, near, behind } = aloft(look);
  const [back, front] = [bank(5, 13, false), bank(21, 8, true)];
  /** What they wear; whoever has another one before it is in its shade. */
  const plumage = (k: number) => [tone(light ? 0.46 + 0.32 * k : 0.74 - 0.28 * k, [156, 132, 120]), tone(light ? 0.72 + 0.28 * k : 0.5 - 0.18 * k, [146, 122, 112]), light ? tone(1, [245 - 44 * k, 233 - 48 * k, 223 - 50 * k]) : tone(0.76 - 0.28 * k, [226, 216, 210])] as const;
  const [beak, pouch, foot] = [wash(ink.gold, 0.92, 0.78), wash(ink.coral, 0.62, 0.66), wash(ink.gold, 1, 0.66)];
  const dark = "#2b2430";

  /** A young pelican on its feet at 0, 0, about 30 high. The beak is half of it, and it does not know yet where to put that. */
  const pelican = (g: Pen, tuft: string, { way, stoops, gulps, steps, open, shrinks, passed, passes }: Doing) => {
    const [down, downDark, breast] = plumage(passed);
    const side = Math.abs(way);
    const turned = (draws: () => void) => at(g, 0, -5, 0.06 * Math.sin(steps) + 0.12 * way * stoops, 1, draws);
    const low = 1 - 0.1 * shrinks;
    const tail = `M${-way * 7} ${-8 * low}L${-way * 13.4 - 0.4} -5.4L${-way * 12} -1.8L${-way * 5} -1.4Z`;
    // The neck goes up in a bow and brings the head forward.
    const [hx, hy] = [way * (6 + 8.6 * stoops), -21.4 * low + 8 * stoops + 1.6 * shrinks];
    const neck = `M${way * 1.6} ${-10 * low}C${way * 7} ${-14 * low + 2 * stoops} ${-way * 1.4 + hx * 0.2} ${hy + 3.4} ${hx} ${hy}`;
    // A beak from the side, and from the front the same one, only shorter and in the middle.
    const drops = 0.56 + 0.9 * stoops;
    const long = 15.4;
    const [bx, by] = [hx + way * long * Math.cos(drops), hy + 1 + long * Math.sin(drops) * (0.86 + 0.14 * side)];
    const [ux, uy] = [hx + way * 3.2, hy - 0.6];
    const wide = 2.1 + 1.2 * (1 - side);
    const under = `M${ux - way * 2.4 - (1 - side) * 2.4} ${uy + 2}Q${(ux + bx) / 2 - way * (3.4 + 2 * gulps)} ${(uy + by) / 2 + 4.6 + gulps} ${bx} ${by}L${ux + way * 1.6 + (1 - side) * 2.4} ${uy + 0.6}Z`;
    const over = `M${ux - wide * (1 - side) - way * 0.4} ${uy + 1.4}L${ux + wide * (1 - side) + way * 1.2} ${uy - 1.4 + (1 - side)}L${bx + way * 0.8 + 0.7} ${by - 0.4}L${bx - 0.7} ${by + 0.8}Z`;
    // While it goes past the others they are cut out all round it, so that one sees where it ends, whatever colour the sky has.
    if (passes > 0.02) turned(() => {
      const free = 1.5 * passes;
      g.globalCompositeOperation = "destination-out";
      line(g, look.ground, 2 * free, `${tail}${under}${over}`);
      line(g, look.ground, 5.4 + 2 * free, neck);
      oval(g, look.ground, -way * 1.2, -7.2 * low, 9 - 0.6 * (1 - side) + free, 8 * low + free);
      oval(g, look.ground, way * 3.6, -6.2 * low, 5 + 1.2 * (1 - side) + free, 6 * low + free);
      oval(g, look.ground, hx, hy - 0.4, 4.1 + free, 3.8 + free);
      g.globalCompositeOperation = "source-over";
    });
    // It walks as pelicans walk: with all of itself.
    const lift = (k: number) => Math.max(0, Math.sin(steps + k)) * 2.6;
    for (const [i, x] of [-2.6, 2.8].entries()) {
      const up = lift(i * Math.PI);
      line(g, foot, 1.5, `M${x} -6V${-up}`);
      fill(g, foot, `M${x - 1.6 + way * 1.4} ${-up}h${3.2}l${way * 2.6 + 0.6} 1h-${4.4}Z`);
    }
    turned(() => {
      // Tail, body and the pale breast on the side it faces.
      fill(g, downDark, tail);
      oval(g, down, -way * 1.2, -7.2 * low, 9 - 0.6 * (1 - side), 8 * low);
      oval(g, breast, way * 3.6, -6.2 * low, 5 + 1.2 * (1 - side), 6 * low);
      line(g, down, 5.4, neck);
      // What it swallows goes down the whole of it.
      if (gulps > 0) oval(g, down, way * (3.8 - 1.4 * gulps), hy + 3 + 10 * gulps, 3.7, 2.6);
      fill(g, pouch, under);
      fill(g, beak, over);
      line(g, rim, 0.5, `M${ux + way * 0.6} ${uy + 0.8}L${bx} ${by}`);
      oval(g, down, hx, hy - 0.4, 4.1, 3.8);
      at(g, hx - way * 1.4, hy - 3.8, 0, 0.9, () => line(g, downDark, 0.9, tuft));
      // Seen from the front it has two eyes.
      const eye = (x: number, much: number) => {
        if (much <= 0.05) return;
        g.globalAlpha = Math.min(1, much);
        oval(g, "#ffffff", x, hy - 1, 1.8, 1.8 * (0.3 + 0.7 * open));
        oval(g, dark, x + way * 0.5, hy - 1 + 0.6 * stoops, 1.05, 1.15 * open + 0.1);
        g.globalAlpha = 1;
      };
      const apart = 2.3 * Math.sqrt(1 - side * side);
      eye(hx + way * 0.8 + apart, way >= 0 ? 1 : 2.4 + way * 4);
      eye(hx + way * 0.8 - apart, way <= 0 ? 1 : 2.4 - way * 4);
      // The small wing on this side, and from the front one on each.
      for (const k of [-1, 1]) if (k * way < 0.7) {
        g.globalAlpha = k * way < 0 ? 1 : 1 - side;
        const out = 0.5 + 0.5 * side;
        line(g, downDark, 1, `M${k * (8 - 7 * side)} ${-10.4 * low}Q${k * (8.6 - side)} ${-6 * low} ${k * (6.8 + 1.6 * side)} ${(-3.6 + out) * low}`);
      }
      g.globalAlpha = 1;
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, "M-206 4L-174 -40Q-168 -50 -162 -52Q-158 -53 -154 -46L-146 -34L-138 -30L-112 4Z");
          fill(g, near, "M-174 -40Q-168 -50 -162 -52Q-158 -53 -154 -46L-146 -34L-151 -37L-156 -32L-162 -39L-168 -33Z");
        });
        back(g);
        keel(g, `M131 ${PLANK + 5}Q141 -15 171 -13Q200 -10 236 -10V${PLANK + 5}Z`, PLANK + 9.4, 147, 236);
        floor(g, 126, 236, PLANK + 2);
        // The plank, and the two blocks between which it is held.
        plate(g, wash(ink.gold, 0.5, 0.5), `M25 ${PLANK}H159V${PLANK + 2.6}H25Z`);
        line(g, wash(ink.gold, 0.9, 0.36), 0.5, `M31 ${PLANK + 1.3}H65M73 ${PLANK + 1.5}H123`);
        for (const x of [137, 150]) plate(g, wash(ink.coral, 0.8, 0.66), `M${x} ${PLANK - 2}H${x + 5}V${PLANK + 4}H${x}Z`);
        line(g, rim, 1.6, `M182 ${PLANK + 2}V-76Q182 -81 177 -81H172`);
        lantern(g, 172, -81);
      },
      moves: (g, t) => {
        const s = t % ROUND;
        const turn = Math.floor((t % 60) / ROUND);
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);

        // An old one, far away, for whom it is nothing at all. It is small when it is behind the mountain.
        const round = (t / 60) * TAU * 2;
        const [ox, oy, k] = [-160 + 44 * Math.cos(round), -48 + 5 * Math.sin(round), 1 + 0.3 * Math.sin(round)];
        if (Math.sin(round) > -0.2 || Math.abs(ox + 160) > 17) at(g, ox, oy, 0, k, () => {
          const flies = -Math.sin(round) || 0.01;
          fill(g, near, `M-14 -3Q-7 -5.4 0 -1Q7 -5.4 14 -3Q7 -3 1.4 1.4L${6 * flies} 1.8L${flies} 2.8Q-7 -3 -14 -3Z`);
        });

        /** Everybody's place in the line at this moment, and the one who was the first a moment ago comes last. */
        const young = YOUNG.map((one, i) => ({ one, i, place: (i - turn + 4) % 4 }));
        const along = smooth((s - WALKS) / (THERE - WALKS));
        const passes = smooth((s - TURNS) / 1) * (1 - smooth((s - THERE) / 1));
        const passing = PLACES[0] + 4 * smooth((s - BACK) / 0.8) + (PLACES[3] - PLACES[0] - 4) * along;
        const draw = ({ one, i, place }: (typeof young)[number]) => {
          const isFirst = place === 0;
          const movesUp = isFirst ? 0 : smooth((s - (8.7 + place * 0.7)) / 1.3);
          const x = isFirst ? passing : PLACES[place] + (PLACES[place - 1] - PLACES[place]) * movesUp;
          const walks = isFirst ? s > WALKS && s < THERE : movesUp > 0 && movesUp < 1;
          const way = isFirst ? -1 + 2 * smooth((s - TURNS) / 1) - 2 * smooth((s - THERE) / 1) : -1;
          const newest = place === 1 ? smooth((s - 12.6) / 1.4) : 0;
          // It looks down, and then once more, for it may have been a mistake.
          const looks = isFirst ? 0.8 * (1 - smooth((s - 2.2) / 0.5)) + 0.98 * momentOf(s, [3.6], 1.6, 0.5) : 0.8 * newest + 0.3 * momentOf(s, [2.4 + place * 1.3], 0.9, 0.4) * (place === 1 ? 1 : 0);
          const gulp = isFirst ? (s > 5.6 && s < 6.5 ? (s - 5.6) / 0.9 : 0) : 0;
          const nudged = isFirst ? 0 : 0.6 * momentOf(s, [WALKS + 0.4 + place * 0.7], 0.5, 0.3);
          at(g, x, PLANK + (isFirst && s > WALKS - 0.6 && s < FACES ? 0.9 * smooth((s - WALKS + 0.6) / 0.6) * (1 - smooth((s - THERE) / 0.8)) : 0), 0, one.size * 1.04, () =>
            pelican(g, one.tuft, { way: Math.abs(way) < 0.02 ? 0.02 : way, stoops: looks, gulps: gulp, steps: walks ? x * 0.62 : 0, open: blinks(t + i * 5.3, 9) * (1 - 0.3 * nudged), shrinks: (isFirst ? smooth((s - 5) / 0.6) * (1 - smooth((s - 7.4) / 0.6)) : 0) + nudged + 0.12 * often(24, i * 2), passed: isFirst ? 0 : passes * (1 - smooth((Math.abs(x - passing) - 20) / 12)), passes: isFirst ? passes : 0 }));
        };
        // It goes past them on the side where we are.
        for (const one of young) if (one.place) draw(one);
        for (const one of young) if (!one.place) draw(one);

        front(g, 5 * often(1));
      },
    },
  };
};
