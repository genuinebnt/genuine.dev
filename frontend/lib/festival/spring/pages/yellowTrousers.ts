import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks } from "../../small";
import { inJapan, type FarTree } from "./japan";
import { mossGarden } from "./mossGarden";

/** The peonies in the order in which the bee comes to them: where each stands, how high it is, and how large its flower. */
const PEONIES = [[2, 52, 12], [34, 70, 13], [62, 43, 12], [88, 62, 13]] as const;
/** Its own house, a hive on a post, and in it a hole that is just large enough for the bee: that is where it goes in. */
const HOME = { x: 144, y: -52, hole: 11.6 } as const;
/** One cell of the comb in its house, counted from the middle of the hole. */
const cell = (column: number, row: number) => {
  const [x, y] = [HOME.x + column * 6.6 + (row % 2 ? 3.3 : 0), HOME.y + row * 5.7];
  return `M${x} ${y - 3.8} l3.3 1.9 v3.8 l-3.3 1.9 l-3.3 -1.9 v-3.8 Z`;
};
const comb = [-2, -1, 0, 1, 2].flatMap((row) => [-2, -1, 0, 1, 2].map((column) => cell(column, row))).join("");
/** How far before the hole it stops in the air, how far it gets with its trousers on, and where nothing of it is to be seen any more. */
const [BEFORE, STICKS, INSIDE] = [-23, 5, 34];
/** Seconds of one round, and the second of it at which the picture opens: it sits on the last flower. */
const [ROUND, OPENS] = [30, 21.4];
/** When it comes out of its house and is before it, when it sits on each of the flowers, and how long it stays there. */
const [OUT, SETS_OFF, SITS, STAYS] = [0.3, 1.3, [4.4, 9.2, 14, 19], 2.8] as const;
/** When it leaves each of them. From the last one it tries three times before it is off. */
const LEAVES = SITS.map((when, i) => when + STAYS + (i === 3 ? 1.4 : 0));
/** When it is home and goes in, when it sticks, when the trousers give way, and when they are in as well. */
const [HOME_AGAIN, STUCK, GIVES, IN] = [26.2, 26.9, 28.2, 28.8];
/** The cherry tree over the hives. */
const TREES: readonly FarTree[] = [[-246, 1.06]];

/** Graph: from flower to flower, and at each of them its yellow trousers get a little larger. From the last one it hardly gets away. */
export const yellowTrousers: MakeOwnPage = (look) => {
  const { light } = look;
  const { garden, pick, warm } = mossGarden(look);
  const { shed, glass, burns } = lamplight(look, warm);
  const far = farAway(look, { day: [128, 134, 96], night: [176, 182, 146] });
  const { pale, near, hint, behind } = far;
  const { trunks, crowns, wood, woodDark, tiles } = inJapan(look, far);
  const dark = pick("#33282c", "#211a20");
  const [green, greenDark, greenLight] = [pick("#7fae62", "#6b9155"), pick("#5f8f4c", "#517a45"), pick("#a3c983", "#86a96d")];
  const [pollen, pollenDark] = [pick("#f4c23c", "#dcae42"), pick("#dda11f", "#bd912f")];
  const inks = [
    [pick("#ee8fae", "#d47c99"), pick("#f7b9cd", "#e2a2b7"), pick("#d96f93", "#b9607f")],
    [pick("#fdf3ee", "#e4dad6"), pick("#ffffff", "#f3ece8"), pick("#f2ccd4", "#c9a9b2")],
    [pick("#cf4a5e", "#b64a5b"), pick("#e36f7f", "#c9626f"), pick("#a93549", "#913b4a")],
    [pick("#f4a9c0", "#d993a9"), pick("#fbd0de", "#e9b8c8"), pick("#df83a1", "#be7390")],
  ] as const;

  /** A slope in flower, and on it the hives, each a pile of wooden boxes with a little roof. */
  const meadow = (g: Pen) => {
    trunks(g, TREES);
    fill(g, pale, "M-340 0 V-9 C-280 -20 -200 -17 -140 -10 C-90 -5 -60 -4 -30 0 Z");
    [[-196, 1, 4], [-160, 0.94, 3], [-122, 1, 4], [-84, 0.9, 3]].forEach(([x, size, boxes]) => at(g, x, -4, 0, size, () => {
      fill(g, near, `M-9 0 V${-9 * boxes} H9 V0 Z M-13 ${-9 * boxes + 1} L-11 ${-9 * boxes - 5} H11 L13 ${-9 * boxes + 1} Z M-7 4 V0 h3 v4 Z M4 4 V0 h3 v4 Z`);
      line(g, pale, 1, Array.from({ length: boxes - 1 }, (_, i) => `M-9 ${-9 * (i + 1)} H9`).join(" "));
    }));
  };
  const q = seeded(17);
  const stems = Array.from({ length: 44 }, (_, i) => [-318 + i * 7.6 + q() * 5, 9 + q() * 8, i % 3] as const);
  /** Rape in flower before the hives: the wind goes through it. */
  const grass = (g: Pen, beat: number) => {
    const tips = stems.map(([x, h, kind]) => [x, h, x + 2.6 * Math.sin(beat * 10 - x * 0.03), kind] as const);
    line(g, near, 1, tips.map(([x, h, tip]) => `M${x} 0 Q${x} ${-h * 0.6} ${tip} ${-h}`).join(" "));
    for (const [, h, tip, kind] of tips) if (kind) for (const [dx, dy] of [[0, 0], [-1.8, 1.8], [1.8, 1.6]]) oval(g, hint([236, 190, 66], light ? 0.42 : 0.3), tip + dx, -h + dy, 1.5);
  };

  const stem = (g: Pen, x: number, h: number, i: number, bends: number) => {
    line(g, greenDark, 2.2, `M${x + (i % 2 ? 3 : -3)} 1 Q${x + (i % 2 ? 4 : -4)} ${-h * 0.5} ${x + bends} ${-h}`);
    for (const [up, side] of [[0.24, -1], [0.38, 1], [0.6, i % 2 ? -1 : 1]] as const) at(g, x + (i % 2 ? 3 : -3) * (1 - up * up), -h * up, side * 0.3, 1, () => {
      g.scale(side, 1);
      fill(g, side > 0 ? green : greenLight, "M0 0 C4 -8 11 -10 17 -8 C14 -6 14 -4 18 -2 C13 -1 11 1 12 4 C7 4 3 3 0 0 Z");
    });
  };
  /** A peony, seen a little from above: petals in three rows, and in the middle what the bee has come for. */
  const peony = (g: Pen, r: number, [ink, inkLight, inkDark]: readonly [string, string, string]) => {
    for (let i = 0; i < 7; i++) {
      const turn = (i / 7) * TAU + 0.2;
      oval(g, i % 2 ? inkDark : ink, Math.cos(turn) * r * 0.62, Math.sin(turn) * r * 0.46, r * 0.5, r * 0.44, turn);
    }
    for (let i = 0; i < 6; i++) {
      const turn = (i / 6) * TAU + 0.5;
      oval(g, i % 2 ? ink : inkLight, Math.cos(turn) * r * 0.4, Math.sin(turn) * r * 0.28 - r * 0.06, r * 0.38, r * 0.32, turn);
    }
    oval(g, pollenDark, 0, -r * 0.1, r * 0.34, r * 0.24);
    for (let i = 0; i < 7; i++) oval(g, pollen, Math.cos((i / 7) * TAU) * r * 0.24, -r * 0.14 + Math.sin((i / 7) * TAU) * r * 0.15, r * 0.09);
  };
  /** Its house: two boxes on a post, a roof, and a hole with a light in it and a board before it. */
  const home = (g: Pen) => at(g, HOME.x, 0, 0, 1, () => {
    fill(g, woodDark, "M-4 1 V-30 H4 V1 Z");
    fill(g, wood, "M-22 -29 V-74 H22 V-29 Z");
    line(g, woodDark, 1.2, "M-22 -36 H22 M-22 -68 H22");
    fill(g, tiles, "M-29 -73 L-23 -83 H23 L29 -73 Z");
    fill(g, woodDark, `M-26 -31 H26 v2.8 H-26 Z M-13 ${HOME.y + HOME.hole + 0.6} H13 v2.4 H-13 Z`);
  });
  const hollow = new Path2D();
  hollow.ellipse(HOME.x, HOME.y, HOME.hole, HOME.hole, 0, 0, TAU);
  const hole = (g: Pen) => {
    oval(g, woodDark, HOME.x, HOME.y, HOME.hole + 1.6);
    oval(g, glass("#5c3d31", "#e9ae66"), HOME.x, HOME.y, HOME.hole);
    // One sees the comb in there, and it is not just a round light.
    g.save();
    g.clip(hollow);
    fill(g, burns ? "#c98c48" : "#4d3228", cell(-1, 1) + cell(1, 0) + cell(1, 2) + cell(0, -1));
    line(g, burns ? "#a5662f" : "#452c24", 1.1, comb);
    g.restore();
  };
  /** What is on its way through the hole is seen before the house and in the hole, but not behind the wall. */
  const throughHole = (g: Pen, draw: () => void) => {
    const seen = new Path2D();
    seen.rect(-400, -140, 400 + HOME.x, 180);
    seen.ellipse(HOME.x, HOME.y, HOME.hole, HOME.hole, 0, 0, TAU);
    g.save();
    g.clip(seen);
    draw();
    g.restore();
  };

  /** The bee, 24 wide, its middle at 0, 0, looking to the right. `load` is how large its trousers are, from 0 to 1; `flaps` from -1 to 1. */
  const bee = (g: Pen, { load, flaps, flies, digs, open, says }: { load: number; flaps: number; flies: number; digs: number; open: number; says: number }) => {
    const [fur, furLight, tail] = [pick("#40332f", "#4a3e3c"), pick("#f2b93c", "#d9a842"), pick("#fffaf0", "#e4ddd2")];
    // The wings of the other side, then the body.
    const wing = (turn: number, ink: string) => at(g, -1, -8, turn, 1, () => fill(g, ink, "M0 1 C-7 -3 -13 -10 -10 -14 C-5 -17 2 -9 3 0 Z"));
    wing(-0.1 + 0.6 * flaps * flies, pick("rgba(178,200,216,.6)", "rgba(150,170,190,.5)"));
    const body = "M-14 1 C-15 -8 -7 -12 1 -11.4 C9 -11 13 -5 12 1.4 C11 8 4 10 -3 9.6 C-9 9.4 -13.4 6 -14 1 Z";
    fill(g, fur, body);
    g.save();
    g.clip(new Path2D(body));
    line(g, furLight, 5.4, "M5.4 -14 Q9 0 5 13");
    line(g, furLight, 4.6, "M-5 -14 Q-1.6 0 -5.4 13");
    fill(g, tail, "M-17 -10 H-10.6 Q-8.4 0 -11.4 12 H-17 Z");
    g.restore();
    // Fur all round.
    line(g, fur, 0.8, "M-8 -9.6 l-1 -2 M-1 -11.2 l-.2 -2 M10.6 -6 l1.6 -1");
    line(g, furLight, 0.8, "M3.4 -11.2 l.4 -2 M6 -10.4 l1 -1.8 M-4 -11 l-.6 -2");
    // Its face, and the two feelers.
    at(g, 11 + 1.6 * digs, 0.6 + 3 * digs, 0.4 * digs, 1, () => {
      line(g, fur, 1, "M1.6 -6 Q3.4 -11 6.6 -11 M4 -5 Q7 -8.6 9.6 -7.6");
      oval(g, fur, 0, 0, 6.4, 6.6);
      oval(g, pick("rgba(236,130,110,.55)", "rgba(220,120,104,.5)"), 1.8, 2.8, 1.8, 1.2);
      oval(g, "#fffaf0", 2.6, -1, 2.2, 2.4 * open + 0.2);
      if (open > 0.3) oval(g, dark, 3.2, -0.9 + 0.5 * digs, 1.2, 1.4 * open);
      if (says > 0.1) oval(g, pick("#e6a08e", "#c98a7a"), 4.4, 3.4, 0.9 + 0.3 * says, 0.8 + 0.8 * says);
      else line(g, pick("#e6a08e", "#c98a7a"), 0.8, "M2.6 3.2 q1.4 1 2.6 -.4");
    });
    // The trousers, one behind and one before, and the feet that look out of them.
    const [long, wide] = [4.4 + 10.4 * load, 2.2 + 5.4 * load];
    const trousers = (x: number, ink: string, inkDark: string) => at(g, x, 7, 0.14 - 0.1 * flies, 1, () => {
      line(g, dark, 1.3, `M0 0 V${long + 2.4} h1.8`);
      if (load < 0.03) return;
      fill(g, ink, `M-2 -2 H2 C${wide} 0 ${wide * 1.1} ${long * 0.6} ${wide * 0.7} ${long} Q0 ${long + 2} ${-wide * 0.7} ${long} C${-wide * 1.1} ${long * 0.6} ${-wide} 0 -2 -2 Z`);
      if (load > 0.2) line(g, inkDark, 0.9, `M${-wide * 0.4} ${long * 0.44} h.1 M${wide * 0.3} ${long * 0.62} h.1 M${-wide * 0.1} ${long * 0.8} h.1 M${wide * 0.1} ${long * 0.24} h.1`);
    });
    trousers(-8 - 0.5 * wide, pollenDark, pollen);
    trousers(-3.4 + 0.3 * wide, pollen, pollenDark);
    line(g, dark, 1.3, "M5 8 l2 4 M8.4 6.6 l2.4 3.4");
    wing(0.24 - 0.7 * flaps * flies, pick("rgba(196,216,230,.86)", "rgba(172,192,210,.72)"));
  };

  /** The way from house to flower to flower and back again: when each part of it begins and ends, and where. */
  const threshold: Place = [HOME.x + BEFORE, HOME.y];
  const flowers = PEONIES.map(([x, h]): Place => [x - 5, -h - 13]);
  const WAY = [0, 1, 2, 3, 4].map((i) => ({ from: i ? LEAVES[i - 1] : SETS_OFF, to: i < 4 ? SITS[i] : HOME_AGAIN, a: i ? flowers[i - 1] : threshold, b: i < 4 ? flowers[i] : threshold }));
  /** Where it is, how much it has on, and which flower it sits on. The more it carries, the lower it hangs between them. */
  const goes = (s: number) => {
    const load = SITS.reduce((sum, when) => sum + 0.25 * smooth((s - when - 0.3) / (STAYS - 0.6)), 0) * (s < IN ? 1 : 0);
    const on = SITS.findIndex((when, i) => s >= when && s < LEAVES[i]);
    if (on >= 0) return { place: flowers[on], load, on, turn: 0 };
    if (s < SETS_OFF) return { place: [HOME.x + INSIDE + (BEFORE - INSIDE) * smooth((s - OUT) / (SETS_OFF - OUT)), HOME.y] as Place, load, on, turn: 0 };
    if (s > HOME_AGAIN) {
      // Head first, and then it sticks: the trousers are larger than the hole.
      const pulls = smooth((s - STUCK) / 0.2) * (1 - smooth((s - GIVES) / 0.2));
      const x = BEFORE + (STICKS - BEFORE) * smooth((s - HOME_AGAIN) / (STUCK - HOME_AGAIN)) + (INSIDE - STICKS) * smooth((s - GIVES) / (IN - GIVES));
      return { place: [HOME.x + x + 1.4 * pulls * Math.sin(s * 19), HOME.y] as Place, load, on, turn: 0.95 * smooth((s - HOME_AGAIN) / 0.6) + 0.12 * pulls * Math.sin(s * 23) };
    }
    const { from, to, a, b } = WAY.find((part) => s < part.to) ?? WAY[4];
    const k = smooth((s - from) / (to - from));
    const [x, y] = mix(a, b, k);
    const between = Math.sin(k * Math.PI);
    return { place: [x, y - between * (s < SITS[0] ? 22 : 13 - 24 * load - 1.6 * Math.sin(s * 5))] as Place, load, on, turn: s < SITS[0] ? 0 : 0.3 * load * between };
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => meadow(g));
        garden(g);
        home(g);
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        const s = (t + OPENS) % ROUND;
        behind(g, () => {
          crowns(g, beat, TREES);
          grass(g, beat);
        });
        const { place, load, on, turn } = goes(s);
        shed(g, HOME.x, HOME.y, 40, 0.5 + 0.02 * Math.sin(beat * 15));
        hole(g);

        // A flower goes down a little as soon as it has to carry something, and the last one goes down a good deal.
        const sinks = (i: number) => smooth((s - SITS[i] + 0.1) / 0.5) * (1 - smooth((s - LEAVES[i]) / 0.4)) * (2 + 7 * load);
        PEONIES.forEach(([x, h, r], i) => {
          const swings = 1.4 * Math.sin(beat * 13 - i);
          stem(g, x, h - sinks(i), i, swings);
          at(g, x + swings, -h + sinks(i), 0.03 * swings, 1, () => peony(g, r, inks[i]));
        });

        const tries = on === 3 && s > LEAVES[3] - 2.4 ? Math.abs(Math.sin((s - LEAVES[3] + 2.4) * 3.93)) : 0;
        const rests = on < 0 ? 0 : smooth((s - SITS[on]) / 0.4) * (1 - smooth((s - LEAVES[on] + 0.4) / 0.4));
        if (s > OUT && s < IN) throughHole(g, () => at(g, place[0], place[1] + SITS.reduce((sum, _, i) => sum + sinks(i), 0) - 5 * tries, turn - 0.16 * tries, 1, () => {
          // It comes from the right, and turns round on the first flower.
          const faces = smooth((s - SITS[0] - 0.3) / 0.6) * 2 - 1;
          g.scale(faces < 0 ? Math.min(-0.34, faces) : Math.max(0.34, faces), 1);
          bee(g, { load, flaps: Math.sin(s * 34), flies: Math.max(1 - rests, tries), digs: rests * (1 - smooth(tries * 3)) * (0.6 + 0.4 * Math.sin(s * 7)), open: blinks(t, 7.2) * (1 - 0.5 * tries), says: Math.max(tries, 0.8 * smooth((load - 0.8) * 5) * (1 - rests)) });
        }));
      },
    },
  };
};
