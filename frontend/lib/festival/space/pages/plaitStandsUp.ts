import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks } from "../../small";
import { waypoints } from "../../waypoints";
import { outThere } from "./outThere";

/** Where she sits in the air, and where her mirror is, with the lamp round it. */
const [GIRL, MIRROR] = [{ x: 66, y: -6.6 }, { x: 122, y: -47 }];
/** One plait in twenty seconds, and a page opens when she has just let go of it. The band slips off, the hair comes undone, she gathers it, plaits it, fetches the band and lets go. */
const [ROUND, SLIPS, OPEN, GATHERS, BEGINS, DONE, HAS_BAND, BANDED] = [20, 6.6, 9.2, 9.8, 11.2, 16.6, 17.6, 18.6];
/** How long the plait is, and how many times it is crossed; both seen from her chin. */
const [LONG, CROSSED, CROWN] = [24, 7, -18];
/** How broad it is at each crossing, from her head to the band. It is slim and as good as even all the way: broad in the middle and with a tail it was a goldfish. */
const BROAD = [1, 1, 1, 0.97, 0.92, 0.86, 0.78];
/** Where the band goes while nobody has it. */
const BAND = waypoints([[SLIPS, 0, 0], [9.6, 25, 9], [13, 31, 22], [HAS_BAND - 0.4, 26, 32]]);

/** How far the plait leans over at its root, and how much further it bends on its way to the tip, when she has pulled it down to her. She bends her head to that side as well. That way it ends beside her chin, and her hands get to it with their elbows down. */
const [LEANS, BENDS, TILTS] = [1.55, 1.5, 0.2];

/** One series: doing one's hair where nothing has weight, strand over strand; and as soon as she lets go of it, the plait stands up from her head like a candle. */
export const plaitStandsUp: MakeOwnPage = (look) => {
  const { light, tone, pick, wash, rim, shell, steel, steelDark, plate, deck, pale, near, behind, shine, glass, skins, head, TAU, ...ink } = outThere(look);
  const [hair, hairDark] = [pick("#7d4c38", "#8a5b44"), pick("#4f2b22", "#4c2c22")];
  const [jumper, jumperDark] = [wash(ink.teal, 0.82, 0.74), wash(ink.teal, 1, 0.58)];
  // Her arms go by before her chest, and are seen there because it is a little darker than they are.
  const chest = wash(ink.teal, 0.93, 0.65);
  const [trousers, trousersDark] = [wash(ink.violet, 0.62, 0.66), wash(ink.violet, 0.86, 0.5)];
  const [band, bandDark] = [wash(ink.amber, 0.96, 0.92), pick("#a35f14", "#8d5c22")];

  /** Which way the plait goes `u` of the way to its tip: 0 is up, and `pulled` goes from 0 to 1 while she pulls it down to her. */
  const wayOf = (u: number, pulled: number) => pulled * (LEANS + BENDS * u);
  /** A point of the plait, `u` of the way to its tip. It is a little wavy, as hair is, and it leans over like weed, and its tip the most. */
  const along = (u: number, lean: number, pulled: number): Place => {
    const [from, to] = [wayOf(0, pulled), wayOf(u, pulled) + 0.001 * u + 1e-6];
    const round = (u * LONG) / (to - from);
    return [
      round * (Math.cos(from) - Math.cos(to)) + (1 - pulled) * (lean * 9 * u ** 1.6 + 2 * u * Math.sin(u * TAU)),
      CROWN - round * (Math.sin(to) - Math.sin(from)) + (1 - pulled) * Math.abs(lean) * 1.6 * u,
    ];
  };
  /** All of her hair but what lies on her head: `plaited` is how much of it is done, `loose` how far the rest of it stands out all round. */
  const hairOf = (g: Pen, plaited: number, loose: number, lean: number, pulled: number, waves: (i: number) => number) => {
    const [endX, endY] = along(plaited, lean, pulled);
    const way = wayOf(plaited, pulled) * (1 - loose);
    const bows = 0.5 * pulled * BENDS * (1 - plaited) * (1 - loose);
    const strands = (colour: string, wide: number, every: number) => {
      for (let i = -7; i <= 7; i += every) {
        const a = (i / 7) * (0.36 - 0.16 * plaited + 1.79 * loose) + 0.07 * waves(i) * (0.4 + loose);
        const [x, y] = [endX * (1 - loose) + 8.4 * Math.sin(a) * loose, endY * (1 - loose) + (-9.4 - 8.4 * Math.cos(a)) * loose];
        const far = (loose > 0 ? 14 + 3 * Math.sin(i * 2.3) : 14) * (1 - 0.5 * plaited) + 6 * (1 - loose) * (1 - plaited);
        const bends = way + bows + a + (0.34 + 0.2 * waves(i + 3)) * loose * (i % 2 ? 1 : -1);
        line(g, colour, wide, `M${x} ${y}Q${x + far * 0.6 * Math.sin(way + a)} ${y - far * 0.6 * Math.cos(way + a)} ${x + far * Math.sin(bends)} ${y - far * Math.cos(bends)}`);
      }
    };
    if (loose) oval(g, hair, 0, -10.6, 8 + 8.6 * loose, 8 + 8 * loose);
    strands(hair, 5.6 + 2 * loose - 4 * plaited * (1 - loose), 1);
    strands(hairDark, 0.7, 2);
    // Strand over strand, from below: two of them make a V each time, and one side goes over the other in turn.
    for (let i = 0; i < CROSSED; i++) {
      const done = smooth(plaited * CROSSED - i);
      if (!done) continue;
      const [x, y] = along((i + 0.5) / CROSSED, lean, pulled);
      const side = i % 2 ? 1 : -1;
      const wide = 4.9 * BROAD[i] * (0.6 + 0.4 * done);
      at(g, x, y, lean * 0.5 * ((i + 1) / CROSSED) + wayOf((i + 0.5) / CROSSED, pulled), 1, () => {
        for (const over of [-side, side]) {
          const strand = `M${-over * 0.7} 3.4Q${over * wide * 0.2} -1.4 ${over * wide * 0.72} -3.2Q${over * wide * 1.16} -2.6 ${over * wide * 0.94} .2Q${over * wide * 0.6} 3.6 ${-over * 0.7} 3.4Z`;
          fill(g, hair, strand);
          line(g, hairDark, 0.7, strand);
        }
      });
    }
  };
  /** She sits in the air with her legs crossed, 60 high. */
  const girl = (g: Pen, breath: number) => {
    fill(g, trousersDark, "M-9 -13H9V-5H-9Z");
    for (const side of [1, -1]) {
      fill(g, side < 0 ? trousers : trousersDark, `M${-side * 3} -13.6C${side * 9} -16 ${side * 19} -12 ${side * 18} -6.6C${side * 17} -2.6 ${side * 4} -1 ${-side * 8} -1.6L${-side * 8} -6.6Q${side * 4} -7 ${side * 7} -8Z`);
      fill(g, pick("#f5e7d2", "#cfc4b6"), `M${-side * 7} -7Q${-side * 15} -7.6 ${-side * 15.6} -3.6Q${-side * 15} -.4 ${-side * 7} -1.4Z`);
    }
    fill(g, chest, `M-8 -9.6C${-9.8 - breath * 0.3} -19 -9 -27 -5 -30.4H5C9 -27 ${9.8 + breath * 0.3} -19 8 -9.6Q0 -7.4 -8 -9.6Z`);
    line(g, jumperDark, 1, "M-7.4 -11.6Q0 -9.4 7.4 -11.6");
  };
  const mirror = (g: Pen) => {
    line(g, rim, 3, `M${MIRROR.x + 22} -1V-24Q${MIRROR.x + 22} -40 ${MIRROR.x + 4} -44`);
    line(g, steel, 1.8, `M${MIRROR.x + 22} -1V-24Q${MIRROR.x + 22} -40 ${MIRROR.x + 4} -44`);
    plate(g, steelDark, `M${MIRROR.x + 14} -.6V-3.6H${MIRROR.x + 30}V-.6Z`);
    at(g, MIRROR.x, MIRROR.y, -0.12, 1, () => {
      oval(g, rim, 1.4, 0, 7.6, 15.8);
      oval(g, glass(tone(0.12, ink.hull), "#ffe3ad"), 0, 0, 7, 15);
      oval(g, light ? tone(0.2, ink.blue) : tone(0.3, ink.blue), -0.4, 0, 4.8, 12);
      line(g, light ? "#ffffff" : tone(0.55, ink.blue), 1, "M-2.6 -5L.6 -8.6M-2.4 0L1.8 -4.6");
    });
  };
  const comb = (g: Pen) => {
    fill(g, wash(ink.coral, 0.9, 0.8), "M-9 -3.4H9Q10 -3.4 10 -2.4V-.6H-10V-2.4Q-10 -3.4 -9 -3.4Z");
    line(g, wash(ink.coral, 0.9, 0.8), 1, Array.from({ length: 9 }, (_, i) => `M${-8.6 + i * 2.15} -1V3.4`).join(""));
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // Hatch behind hatch, down the whole length of the station.
          for (const [i, k] of [1, 0.74, 0.55, 0.4, 0.28, 0.18].entries()) {
            const [x, y, w, h] = [-104 + 9 * (1 - k), -46 + 5 * (1 - k), 47 * k, 45 * k];
            const cut = 15 * k;
            const hatch = (a: number, b: number) => `M${x - a + cut} ${y - b}H${x + a - cut}L${x + a} ${y - b + cut}V${y + b - cut}L${x + a - cut} ${y + b}H${x - a + cut}L${x - a} ${y + b - cut}V${y - b + cut}Z`;
            line(g, i % 2 ? pale : near, 6 * k + 0.6, hatch(w, h));
          }
          line(g, pale, 1.4, "M-150 -20L-96 -39M-58 -20L-88 -39M-150 -72L-96 -44M-58 -72L-88 -44");
        });
        deck(g);
        shine(g, MIRROR.x - 6, MIRROR.y, 50);
        mirror(g);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          // Somebody's slipper goes by.
          const u = t / 60;
          at(g, -146 + 92 * u, -58 + 22 * u + 3 * often(2), u * TAU, Math.min(1, 8 * Math.min(u, 1 - u)), () => fill(g, near, "M-9 2C-10 -2 -6 -3 -2 -2.4C2 -6 9 -4 9.4 1Q9.4 3 7 3H-7Q-9 3 -9 2Z"));
        });
        at(g, 18, -30 + 2 * often(4), 0.5 + 0.5 * often(2), 1, () => comb(g));

        const plaited = s < OPEN ? 1 - smooth((s - SLIPS - 0.3) / (OPEN - SLIPS - 0.6)) : Math.min(1, Math.max(0, (s - BEGINS) / (DONE - BEGINS)));
        const loose = smooth((s - SLIPS - 1.4) / 1.5) * (1 - smooth((s - GATHERS - 0.2) / 1.3));
        // Every movement goes up through it a little later than she makes it.
        const nods = 0.055 * often(9);
        const lets = Math.exp(-0.45 * s) * Math.sin(s * 2.1);
        const lean = plaited * (0.5 * lets + 0.34 * often(9, -0.9) + 0.12 * often(21));
        /** She bends it down to herself to plait it, and when the band is on it she lets go. */
        const pulled = smooth((s - GATHERS - 0.1) / 1.4) * (1 - smooth((s - BANDED - 0.1) / 0.8));
        // Nearer to her head than the tip will be, her arms would be before her face.
        const tip = along(1, 0, 1);
        const top: Place = [tip[0], tip[1] - 0.6];
        const works = smooth((s - GATHERS + 0.6) / 0.9) * (1 - smooth((s - BANDED - 0.1) / 1.1));
        const crosses = Math.sin((s - BEGINS) * 6.8) * smooth((s - BEGINS) / 0.4) * (1 - smooth((s - DONE + 0.4) / 0.4));
        const drifting: Place = [BAND(s)[0], CROWN - LONG + BAND(s)[1]];
        const fetches = smooth((s - DONE - 0.1) / (HAS_BAND - DONE - 0.4)) * (1 - smooth((s - HAS_BAND) / (BANDED - HAS_BAND - 0.2)));

        at(g, GIRL.x, GIRL.y + 1.5 * often(8), 0.03 * often(5), 1.1, () => {
          girl(g, often(15));
          const headAt: Place = [0, -31];
          const tilts = (much: number) => ([px, py]: Place): Place => [px * Math.cos(much) - py * Math.sin(much), headAt[1] + px * Math.sin(much) + py * Math.cos(much)];
          const hands = [-1, 1].map((side) => {
            const plaits: Place = [top[0] + side * (3.4 + 1.6 * crosses * side), top[1] + 1.6 * crosses * side + 1];
            const busy = side > 0 ? mix(plaits, drifting, fetches) : plaits;
            return mix([side * 10.6, -12.4], tilts(TILTS)(busy), works);
          });
          at(g, ...headAt, nods + TILTS * pulled, 1, () => {
            hairOf(g, plaited, loose, lean, pulled, (i) => often(6, i * 1.7));
            const up = 1 - smooth((s - SLIPS) / 0.4) + smooth((s - BANDED - 0.2) / 0.6);
            head(g, { skin: skins.warm, hair: "crop", ink: hair }, { gaze: [0.5 * lean + 0.9 * works, 0.5 - 2.3 * Math.min(1, up) - 0.4 * loose], open: blinks(t, 4.4), brows: 1.6 * Math.min(1, up), laughs: 0.4 * loose, says: 0 });
            // What is on her head is combed up to it from all sides.
            fill(g, hair, "M-9.8 -7.4C-11 -17 -5 -20.4 0 -20.4S11 -17 9.8 -7.4Q8.8 -13 4.6 -14.8Q0 -16 -4.6 -14.8Q-8.8 -13 -9.8 -7.4Z");
            line(g, hairDark, 0.7, "M-8.6 -12.4Q-6 -16 -1.6 -18.6M8.6 -12.4Q6 -16 1.6 -18.6M-4 -15Q-2.6 -17 -.8 -18.4M4 -15Q2.6 -17 .8 -18.4");
            const [bandAt, turn]: [Place, number] = s < SLIPS || s > BANDED - 0.3 ? [along(0.97, lean, pulled), lean * 0.5 + wayOf(1, pulled)] : s > HAS_BAND - 0.4 ? [mix(drifting, along(0.97, lean, pulled), 1 - fetches), wayOf(1, pulled) * (1 - fetches)] : [drifting, Math.sin((s - SLIPS) * 0.8)];
            at(g, bandAt[0], bandAt[1], turn, 1, () => {
              // A bow, or nobody would know what goes by there.
              for (const side of [-1, 1]) fill(g, band, `M0 0C${side * 1.6} -4.6 ${side * 7.4} -5.4 ${side * 7} -.6C${side * 7.4} 4 ${side * 2} 4 0 0Z`);
              for (const side of [-1, 1]) line(g, bandDark, 0.9, `M${side * 1.6} -.4L${side * 4.6} -1.2`);
              oval(g, bandDark, 0, 0, 1.9, 1.7);
            });
          });
          // The far one of her arms goes by before her chest and before the other one, and both have their elbows down.
          for (const [i, side] of [[1, 1], [0, -1]] as const) {
            const shoulder: Place = [side * 6.4, -27];
            const bent = elbow(shoulder, hands[i], 13.4, mix([side, 0.2], [0.3, 1], works));
            for (const [colour, wide] of [[jumperDark, 5.8], [jumper, 4.8]] as const) line(g, colour, wide, `M${shoulder}L${bent}L${mix(hands[i], bent, 0.2)}`);
          }
          for (const hand of hands) oval(g, skins.warm.skin, ...hand, 2.6);
        });
      },
    },
  };
};
