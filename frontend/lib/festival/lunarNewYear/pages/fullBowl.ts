import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { elbow } from "../../joints";
import { blinks, momentOf } from "../../small";
import { mix, people, type Place } from "../../people";
import { quietCourt } from "./quietCourt";

/** The middle of the table, and how far to each side of the child the two old ones sit. */
const [TABLE, TOP, ASIDE] = [44, -31, 40];
/** Half an arm: the old ones would stand 66 high, the child 50. */
const HALF = { old: 14.2, child: 8.8 } as const;
/** The little pot stands here. */
const POT = 96;
/** What is on the top of the child's mountain lies here. */
const PEAK: Place = [TABLE, -57.8];
/** One of the two puts something into the child's bowl, ten seconds later the other; `EATEN` after that it is gone. A page opens when the first piece has just come down. */
const [ROUND, LANDS, EATEN] = [20, { hers: -0.1, his: 9.9 }, 3.6];
/** Where the shoulder is that is nearer to us, from the middle of whoever sits there: on the side away from the child. */
const SHOULDER: Place = [7, -57];
/** Where the tips of their chopsticks are, so many seconds before and after something lands: at rest, at the dish that comes by, over the bowl, and back. */
const WAY = [[-5.6, "rest"], [-4.4, "dish"], [-3.9, "dish"], [-2.1, "over"], [-0.7, "over"], [0, "peak"], [0.3, "peak"], [2, "rest"]] as const;
const DISHES = ["dumpling", "pork", "prawn", "roll", "greens", "fish"] as const;
type Bite = (typeof DISHES)[number];

/** The window of the room, and the blocks of flats behind it: where each begins, how wide it is, and how many floors and windows beside each other it has. */
const PANE = { left: -204, right: -52, top: -92, sill: -26 };
const BLOCKS = [[-204, 27, 6, 3], [-172, 20, 9, 2], [-147, 34, 5, 4], [-108, 20, 8, 2], [-84, 32, 6, 4]] as const;
const FLOOR = 6.2;

/** Graph: the reunion dinner. Whoever loves the child puts something into its bowl, it eats as fast as it can, and the mountain never gets smaller. */
export const fullBowl: MakeOwnPage = (look) => {
  const { light } = look;
  const { court, pick, dye, red, deep, gold, lamp, burns, shed } = quietCourt(look);
  const { skins, head, arm } = people(pick);
  const { pale, near, hint, window, dusk, behind } = farAway(look, { day: [112, 116, 146], night: [158, 164, 204] });
  const [cloth, clothDark, trim, jacket] = [dye(red), dye(deep), dye(gold), pick("#ecb24a", "#d9a551")];
  const [china, rim, bamboo] = [pick("#fffdf8", "#e8e2d8"), pick("#4a78a8", "#5d86ad"), pick("#a9744a", "#b98a5e")];

  const bites: Record<Bite, (g: Pen) => void> = {
    dumpling: (g) => {
      fill(g, pick("#f6e6c4", "#e9d8b8"), "M-4 1.6 C-4.6 -3.4 4.6 -3.4 4 1.6 Q0 2.8 -4 1.6 Z");
      line(g, pick("#d9bd8c", "#c0a478"), 0.6, "M-2.6 -.9 l.5 1.3 M-.4 -1.8 v1.5 M1.9 -1.4 l-.4 1.4");
    },
    pork: (g) => {
      fill(g, pick("#8f3d26", "#94482f"), "M-3.6 -2.4 h7 q.8 0 .7 .8 l-.3 3 q-.1 .7 -.9 .7 h-6 q-.8 0 -.8 -.7 l-.4 -3 q0 -.8 .7 -.8 Z");
      line(g, pick("#f0c3a4", "#d8ab8e"), 0.9, "M-3.2 -.3 h6.4");
    },
    prawn: (g) => {
      line(g, pick("#ee7a4c", "#e07a50"), 2.8, "M-2.8 1 C-3.4 -3.4 2.6 -3.6 2.8 .2");
      line(g, pick("#c94f30", "#bb5236"), 1.3, "M2.8 .8 l1.4 1.6 M2.8 .8 l-.6 1.9");
    },
    roll: (g) => {
      line(g, pick("#dd9b3d", "#d29a4a"), 3.7, "M-2.6 .3 L2.6 -.5");
      line(g, pick("#f3c474", "#e4b66e"), 0.8, "M-2.4 -.8 L1.8 -1.4");
    },
    greens: (g) => {
      line(g, pick("#e6efcf", "#cdd9b4"), 1.6, "M-3.6 1.4 L0 0");
      fill(g, pick("#4f9a52", "#4f9158"), "M-1 .6 C-.4 -3.6 4 -3.6 5 -.6 C4 2 .6 2.4 -1 .6 Z");
    },
    fish: (g) => {
      fill(g, china, "M-3.6 -1.4 Q0 -3.4 3.6 -1.6 L3.2 2 Q0 2.8 -3.4 1.8 Z");
      line(g, pick("#b98a5e", "#a47d5a"), 1.1, "M-3.5 -1.4 Q0 -3.4 3.5 -1.6");
      line(g, pick("#4f9a52", "#4f9158"), 0.8, "M-1.4 -.2 l2.2 .8 M.8 -.8 l1.4 1");
    },
  };
  const bowl = (g: Pen, size: number) => at(g, 0, 0, 0, size, () => {
    fill(g, china, "M-7.6 -7.4 H7.6 C7.2 -2.8 4.6 -1 3.4 -.6 V.4 H-3.4 V-.6 C-4.6 -1 -7.2 -2.8 -7.6 -7.4 Z");
    line(g, rim, 1.2, "M-7.4 -6.6 H7.4");
  });
  /** The child's bowl: the rice, and all that has come on top of it. */
  const mountain = (g: Pen) => {
    fill(g, china, "M-7.2 -7 C-7 -11 -4 -14 -.6 -14.6 C3.6 -14.6 7 -11 7.2 -7 Z");
    const heap: readonly [Bite, number, number, number][] = [["fish", -4.4, -9.4, -0.3], ["greens", 5, -8.8, 0.3], ["pork", 0.8, -9.4, 0.1], ["prawn", -3.6, -12.8, -0.2], ["roll", 3.4, -13.2, -0.5], ["dumpling", -0.2, -16.4, 0.06]];
    for (const [bite, x, y, turn] of heap) at(g, x, y, turn, 1, () => bites[bite](g));
    bowl(g, 1);
  };
  /** Every year there has to be one, whole, from the head to the tail. */
  const wholeFish = (g: Pen) => {
    fill(g, pick("#c98d5c", "#ab7a55"), "M-8.6 -1.4 C-6.4 -5 1 -5.2 5 -2 L9.2 -4.4 Q8.2 -1.6 9.4 1 L5 -.4 C1 2 -6 1.8 -8.6 -1.4 Z");
    line(g, pick("#94603a", "#80583d"), 0.8, "M-3 -3.6 q1 2 0 4 M0 -3.8 q1 2 0 4 M3 -3 q.8 1.4 0 3");
    oval(g, pick("#fffdf8", "#e8e2d8"), -6.2, -2, 0.9);
    line(g, pick("#4f9a52", "#4f9158"), 0.9, "M-3.8 -1.6 l3 -1.4 M-1 -.6 l3.4 -1.6");
  };
  const plate = (g: Pen, bite: Bite) => {
    oval(g, pick("rgba(90,40,30,.22)", "rgba(20,10,20,.3)"), 0, 1.6, 9.6, 2.6);
    oval(g, china, 0, 0, 9.4, 2.9);
    line(g, rim, 0.7, "M-9 .4 Q0 5 9 .4");
    if (bite === "fish") return wholeFish(g);
    for (const [x, y] of [[-3.6, -1.6], [3.6, -1.4], [0, -3.4]] as const) at(g, x, y, 0, 0.94, () => bites[bite](g));
  };
  /** A small pot over a flame, at her end of the table. It is the light of the picture. */
  const pot = (g: Pen, flicker: number) => {
    line(g, bamboo, 1.2, "M-6 0 L-5 -4.6 M6 0 L5 -4.6");
    if (burns) fill(g, pick("#f0a23c", "#ffc268"), `M-2.6 0 C-3 -2 -.8 -2.6 ${flicker * 0.5} ${-4.6 - flicker * 0.4} C1 -2.8 3 -2 2.6 0 Z`);
    fill(g, pick("#7d5546", "#6a4c46"), "M-8.4 -9.4 H8.4 C8.2 -5.6 5.4 -4.2 0 -4.2 C-5.4 -4.2 -8.2 -5.6 -8.4 -9.4 Z");
    line(g, pick("#7d5546", "#6a4c46"), 1.6, "M-8.4 -8.6 h-2.4 M8.4 -8.6 h2.4");
    oval(g, pick("#f4e3c2", "#e6d2ae"), 0, -9.4, 8, 1.9);
  };
  const his = { wool: pick("#4b5f92", "#566798"), seam: pick("#38497a", "#42527e"), sleeve: pick("#5a70a6", "#6476aa"), skin: skins.tan };
  const hers = { wool: pick("#3f8f8c", "#40807f"), seam: pick("#2f7371", "#336968"), sleeve: pick("#54a19d", "#4f9290"), skin: skins.warm };
  /** The old man at the left and the old woman at the right, each turned to the child; seen from the middle of their seat, the chin 68 high. */
  const old = (g: Pen, isHers: boolean, lean: number, breath: number, open: number, laughs: number) => {
    const { wool, seam } = isHers ? hers : his;
    const away = isHers ? 1 : -1;
    at(g, 0, -34, lean, 1, () => at(g, 0, 34, 0, 1, () => {
      // The hand of the other arm is in the lap.
      line(g, seam, 6, `M${away * -9} -56 Q${away * -14.4} -48 ${away * -12} -36`);
      const body = `M-13 -36 C${-14.6 - breath * 0.4} -50 -12.6 -62 -5 -65.6 Q0 -67.4 5 -65.6 C12.6 -62 ${14.6 + breath * 0.4} -50 13 -36 Z`;
      fill(g, wool, body);
      if (isHers) {
        g.save();
        g.clip(new Path2D(body));
        line(g, seam, 0.9, "M-16 -58 Q0 -55 16 -58 M-16 -51 Q0 -48 16 -51 M-16 -44 Q0 -41 16 -44");
        g.restore();
        line(g, trim, 1.8, "M-2.6 -60 h.1 M-3.2 -53 h.1 M-3.4 -46 h.1");
      } else {
        fill(g, pick("#fbeed8", "#d9cbb6"), "M-1 -66.8 L6.4 -65 L4 -52 Z");
        line(g, seam, 1, "M-1 -66.4 L4 -51 V-36 M6.8 -64.6 L4 -51");
      }
      at(g, isHers ? -2 : 2, -67, -lean * 0.4, 1, () => head(g, isHers
        ? { skin: skins.warm, hair: "perm", ink: pick("#5b5560", "#77707e") }
        : { skin: skins.tan, hair: "bald", ink: pick("#cfd0d8", "#c2c3cf"), whiskers: pick("#cfd0d8", "#d2d3dc") }, { gaze: [isHers ? -0.9 : 0.9, 0.5], open, laughs, isMerry: isHers }));
    }));
  };
  const child = (g: Pen, gaze: Place, open: number, mouthful: number, chews: number, breath: number) => {
    fill(g, jacket, `M-11 -36 C${-12.4 - breath * 0.4} -54 -8 -62.6 0 -63 C8 -62.6 ${12.4 + breath * 0.4} -54 11 -36 Z`);
    at(g, 0, -64 + mouthful * 2.4, 0, 1.04, () => head(g, { skin: skins.fair, hair: "bunches", ink: pick("#3a3038", "#4a4250") }, { gaze, open, says: mouthful, fullCheek: chews * 1.3, brows: Math.max(0, -gaze[1]) }));
  };
  const chopsticks = (g: Pen, [hx, hy]: Place, [tx, ty]: Place) => {
    const [dx, dy] = [(tx - hx) * 0.3, (ty - hy) * 0.3];
    line(g, bamboo, 1, `M${hx - dx} ${hy - dy - 0.6} L${tx} ${ty - 0.9} M${hx - dx} ${hy - dy + 1.8} L${tx} ${ty + 0.9}`);
  };
  /** Where the tips of the chopsticks and the hand are, `s` seconds after something has landed. `side` is -1 for the one at the left. */
  const holds = (s: number, side: number): readonly [tip: Place, hand: Place] => {
    const tips = { rest: [TABLE + side * 26, -41], dish: [TABLE + side * 31, -36], over: [PEAK[0] + side * 10, PEAK[1] + 0.6], peak: [PEAK[0] + side * 1.6, PEAK[1] - 0.6] } as const;
    // Down into a dish they go steeply, and over the bowl from the side.
    const grips = { rest: [side * 9.6, -5], dish: [side * 6.4, -9.6], over: [side * 12.6, 3.2], peak: [side * 12.6, 3.2] } as const;
    const next = WAY.findIndex(([when]) => when > s);
    const [[from, a], [to, b]] = next < 1 ? [WAY[0], WAY[0]] : [WAY[next - 1], WAY[next]];
    const k = next < 1 ? 0 : smooth((s - from) / (to - from));
    const [[x, y], [gx, gy]] = [mix(tips[a], tips[b], k), mix(grips[a], grips[b], k)];
    const tip: Place = [x, y - (a === b || b === "peak" ? 0 : 3 * Math.sin(k * Math.PI))];
    return [tip, [tip[0] + gx, tip[1] + gy]];
  };

  /** The window of the room. Out there are blocks of flats, and behind every light in them they are sitting round a table just now. */
  const town = (g: Pen) => {
    const { left, right, top, sill } = PANE;
    g.save();
    g.beginPath();
    g.rect(left, top, right - left, sill - top);
    g.clip();
    dusk(g, `M${left} ${top} H${right} V${sill} H${left} Z`, [top, sill]);
    const q = seeded(31);
    for (const [x, w, floors, across] of BLOCKS) {
      fill(g, pale, `M${x} ${sill} v${-floors * FLOOR - 3} h${w} v${floors * FLOOR + 3} Z`);
      const gap = w / across;
      for (let floor = 0; floor < floors; floor++) for (let i = 0; i < across; i++) {
        const isHome = q() < 0.72;
        fill(g, burns && isHome ? window(lamp, 0.34 + 0.16 * q()) : near, `M${x + gap * (i + 0.5) - 1.7} ${sill - floor * FLOOR - 5.4} h3.4 v3.4 h-3.4 Z`);
      }
    }
    g.restore();
    line(g, near, 2, `M${left} ${sill} V${top} H${right} V${sill} M${(left + right) / 2} ${top} V${sill}`);
    fill(g, near, `M${left - 6} ${sill} H${right + 6} v3.4 H${left - 6} Z`);
  };
  const q = seeded(12);
  const sparks = Array.from({ length: 26 }, (_, i) => ({ turn: ((i + q() * 0.7) / 26) * TAU, far: 0.5 + 0.5 * q(), isGold: q() < 0.6 }));
  /** Somebody over there cannot wait for midnight: a firework that opens without a sound, sinks and goes out, `k` of its way from the first spark to nothing. */
  const firework = (g: Pen, x: number, y: number, k: number) => {
    if (k <= 0 || k >= 1) return;
    const wide = 15 * (1 - (1 - k) ** 3);
    const place = (turn: number, share: number) => `${x + Math.cos(turn) * wide * share} ${y + Math.sin(turn) * wide * share * 0.92 + 13 * k * k * share}`;
    g.globalAlpha = smooth(k / 0.12) * (1 - smooth((k - 0.4) / 0.6));
    for (const isGold of [true, false]) line(g, hint(isGold ? gold : red, 0.5), 0.9, sparks.filter((spark) => spark.isGold === isGold).map(({ turn, far }) => `M${place(turn, far * (0.25 + 0.55 * k))} L${place(turn, far)}`).join(" "));
    g.globalAlpha = 1;
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => town(g));
        court(g, { end: "open" });
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        behind(g, () => {
          firework(g, -132, -74, ((t + 17) % 20) / 6);
          firework(g, -94, -76, ((t + 6) % 30) / 6);
        });
        const breath = Math.sin(beat * 15);
        const served = (lands: number) => ((((t - lands + ROUND / 2) % ROUND) + ROUND) % ROUND) - ROUND / 2;
        const [toHers, toHis] = [served(LANDS.hers), served(LANDS.his)];
        /** Which of the dishes comes by at the right and at the left when it is their turn. */
        const turns = Math.round((t - LANDS.hers - toHers) / ROUND);
        const [herBite, hisBite] = [DISHES[(((turns * 2) % 6) + 6) % 6], DISHES[(((Math.round((t - LANDS.his - toHis) / ROUND) * 2 + 4) % 6) + 6) % 6]];
        const eats = (s: number) => smooth((s - EATEN + 0.5) / 0.4) * (1 - smooth((s - EATEN - 0.15) / 0.3));
        const chews = (s: number) => smooth((s - EATEN - 0.2) / 0.3) * (1 - smooth((s - EATEN - 3) / 0.6));
        const comes = (s: number) => smooth((s + 3.4) / 1) * (1 - smooth((s - 0.8) / 0.8));
        const us = Math.max(momentOf(toHers, [EATEN + 0.6], 1.8), momentOf(toHis, [EATEN + 0.6], 1.8));
        const gaze: Place = [0.75 * (comes(toHers) * (1 - smooth((toHers + 1.6) / 1) * 0.7) - comes(toHis) * (1 - smooth((toHis + 1.6) / 1) * 0.7)), 0.5 - us * 0.5 - 1.3 * Math.max(comes(toHers), comes(toHis))];
        const chewing = Math.max(chews(toHers), chews(toHis));

        const leans = (s: number) => 0.03 + 0.19 * smooth((s + 3.6) / 1.4) * (1 - smooth((s - 0.4) / 1.4));
        shed(g, POT, TOP - 14, 46, 0.52 + 0.02 * breath);
        at(g, TABLE - ASIDE, 0, 0, 1, () => old(g, false, leans(toHis), breath, blinks(t, 6.4), momentOf(toHis, [0], 3.4)));
        at(g, TABLE + ASIDE, 0, 0, 1, () => old(g, true, -leans(toHers), -breath, 1, momentOf(toHers, [0], 3.4)));
        at(g, TABLE, 0, 0, 1, () => child(g, gaze, blinks(t, 9.4), Math.max(eats(toHers), eats(toHis)), chewing * (0.8 + 0.2 * Math.sin(beat * 120)), breath));

        // The table, and what stands still on it.
        fill(g, cloth, `M${TABLE - 62} ${TOP} C${TABLE - 60} -18 ${TABLE - 58} -10 ${TABLE - 60} -3 Q${TABLE} 6 ${TABLE + 60} -3 C${TABLE + 58} -10 ${TABLE + 60} -18 ${TABLE + 62} ${TOP} Z`);
        line(g, clothDark, 1.2, [-44, -22, 2, 25, 46].map((x) => `M${TABLE + x} ${-17 - Math.abs(x) * 0.07} q${x * 0.03} 7 ${x * 0.02} ${13 - Math.abs(x) * 0.05}`).join(" "));
        oval(g, clothDark, TABLE, TOP, 62, 14);
        line(g, trim, 1, `M${TABLE - 62} ${TOP} A62 14 0 0 0 ${TABLE + 62} ${TOP}`);
        at(g, TABLE - 50, TOP - 1, 0, 1, () => bowl(g, 0.8));
        const lands = Math.max(Math.exp(-Math.abs(toHers) * 2) * smooth(toHers * 9), Math.exp(-Math.abs(toHis) * 2) * smooth(toHis * 9));
        for (const side of [-1, 1]) {
          const [from, hand] = [[TABLE + side * 9, -54], [TABLE + side * 8, -42.8]] as const;
          arm(g, pick("#d99b34", "#c69243"), 5, skins.fair, from, elbow(from, hand, HALF.child, [side, 0]), hand);
        }
        at(g, TABLE, -38.8, 0.05 * lands * Math.sin(t * 16), 1.04, () => mountain(g));
        for (const [s, bite] of [[toHers, herBite], [toHis, hisBite]] as const) {
          const gone = smooth((s - EATEN + 0.1) / 0.3);
          if (s > 0 && gone < 1) at(g, PEAK[0], PEAK[1] - gone * 6, 0, 1 - gone * 0.7, () => bites[bite](g));
        }

        oval(g, pick("#c98d5c", "#a5755a"), TABLE, TOP + 1.4, 42, 9.2);
        oval(g, pick("#e2b483", "#c08d6b"), TABLE, TOP, 42, 9.2);
        const turn = ((t - LANDS.hers + 4.1) / 60) * TAU;
        const dishes = DISHES.map((bite, i) => ({ bite, angle: turn - (i / 6) * TAU }));
        const put = (isBehind: boolean) => dishes
          .filter(({ angle }) => Math.sin(angle) < 0 === isBehind)
          .sort((a, b) => Math.sin(a.angle) - Math.sin(b.angle))
          .forEach(({ bite, angle }) => at(g, TABLE + 31 * Math.cos(angle), TOP - 0.6 + 6.2 * Math.sin(angle), 0, 0.96 + 0.06 * Math.sin(angle), () => plate(g, bite)));
        put(true);
        put(false);
        for (const [s, side, bite, who] of [[toHis, -1, hisBite, his], [toHers, 1, herBite, hers]] as const) {
          const [tip, hand] = holds(s, side);
          const lean = leans(s);
          const shoulder: Place = [TABLE + side * (ASIDE + SHOULDER[0] * Math.cos(lean) + (SHOULDER[1] + 34) * Math.sin(lean)), -34 - SHOULDER[0] * Math.sin(lean) + (SHOULDER[1] + 34) * Math.cos(lean)];
          if (s > -4.1 && s <= 0) at(g, tip[0], tip[1] + 0.6, 0, smooth((s + 4.1) / 0.2), () => bites[bite](g));
          chopsticks(g, hand, tip);
          const joint = elbow(shoulder, hand, HALF.old, [side * 0.6, 1]);
          arm(g, who.seam, 8, who.skin, shoulder, joint, hand);
          arm(g, who.sleeve, 6.6, who.skin, shoulder, joint, hand);
        }
        // It stands nearer to us than her elbow.
        at(g, POT, TOP + 1, 0, 1, () => pot(g, Math.sin(beat * 40)));
        for (const [i, x] of [-3, 3.4].entries()) {
          const rises = (t * 0.2 + i * 0.5) % 1;
          line(g, `rgba(${light ? "150,140,150" : "255,240,220"},${0.3 * Math.sin(rises * Math.PI)})`, 1.3, `M${POT + x} ${TOP - 11 - rises * 9} q${2 + i} -2.6 0 -5 q-2 -2.4 0 -4.6`);
        }
      },
    },
  };
};
