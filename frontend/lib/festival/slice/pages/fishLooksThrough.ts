import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { hands } from "./hands";
import { holidays } from "./holidays";
import { neighbours } from "./neighbours";

/** The ring of a scoop, and the rags at the edge of the hole in its paper. */
const [RING, RAGS] = [17.4, [1, 0.8, 1.06, 0.9, 1.12, 0.78, 0.96, 1.1, 0.84, 1.04, 0.88, 1.08]];
/** From a hole of this size on nothing is left of the paper but what hangs on the rim. */
const GONE = 1.54;
/** The left shoulder of the child who holds it, half an arm, and how large its head is and its hand. */
const [SHOULDER, UPPER, HEAD, HAND]: [Place, number, number, number] = [[170, -54], 15.2, 2, 0.54];
/** Where the hand gropes for the ring that is gone, how high the water stands, and how much of the upper arm the sleeve still covers. */
const [GROPES, SURFACE, ROLLED]: [Place, number, number] = [[151, -25], -37.4, 0.6];
/** The scoop, second by second of every twenty: how far to the side and how far down it is. Between two of them it is behind the rim. */
const scoopAt = waypoints([[4.6, 0, 0], [5.4, -3, 19], [6.2, -3, 19], [7.2, 0, -6], [10.6, 0, -4], [11.7, 22, 43], [12.3, 22, 43], [13.6, 0, -2], [14, 2, 0], [14.6, -2, 18], [15, -2, 18], [15.6, 0, -2], [16, 0, -1], [16.6, -3, 18], [17, -3, 18], [17.7, 0, 0]]);

/** One series: catching goldfish at the fair. A child kneels at the basin. The scoop is made of paper, there is a hole in it by now, and a goldfish looks through the hole. */
export const fishLooksThrough: MakeOwnPage = (look) => {
  const kit = holidays(look);
  const { ink, light, tone, wash, rim, soft, inked, round, pipe, inside, arm, ground, shine, glass, white, skins, pick, dark, mouthInk, pale, near, hint, behind } = kit;
  const { holds } = hands(kit);
  const { front } = neighbours(kit);
  const skin = skins.warm;
  const child = { skin, hair: "bunches", ink: pick("#3f3a48", "#5d5872") } as const;
  const [cotton, cottonDark] = [wash([92, 128, 176]), wash([66, 98, 148])];
  const [gold, goldDark, finRed] = [wash([240, 126, 62], 0.92, 0.8), wash([214, 92, 48], 0.92, 0.72), wash([246, 158, 96], 0.9, 0.7)];
  const black = pick("#454254", "#4d4a62");
  const tub = wash([118, 186, 222], 0.8, 0.62);
  const water = pick("#cfeaf4", "#33466e");
  const [wetSkin, wetRim] = [pick("#e3cfc0", "#6b6680"), pick("#8fa9bd", "#5b6a90")];
  const wet = light ? "rgba(255,255,255,.86)" : "rgba(214,214,232,.82)";

  /** A goldfish as one sees it from the edge of the basin, 26 long. */
  const fish = (g: Pen, x: number, y: number, turn: number, size: number, colour: string, wag: number, spot?: string) => at(g, x, y, turn, size, () => {
    inked(g, colour, `M-8 0Q-13 ${-7 + wag * 3} -21 ${-6 + wag * 5}Q-17.6 ${wag * 3} -20 ${6 + wag * 5}Q-13 ${6 + wag * 3} -8 0Z`, 0.7);
    inked(g, colour, "M-1 -5.4Q-5 -11 -10 -8.4L-7 -3Z", 0.6);
    const body = "M11 .4Q9 -6.6 0 -6.8Q-8 -6 -11 0Q-8 6 0 6.6Q9 6 11 .4Z";
    inked(g, colour, body, 0.8);
    if (spot) inside(g, body, () => { oval(g, spot, -3, -4, 6, 4); oval(g, spot, 8, -3, 4, 4); });
    inked(g, colour, `M1 3Q-3 ${8 + wag * 2} -7 ${7.4 + wag * 2}Q-5 4 -3 2.4Z`, 0.6);
    oval(g, white, 6.6, -1.8, 2.1); oval(g, dark, 7, -1.8, 1.3);
  });
  /** The same one, looking straight at us. */
  const face = (g: Pen, y: number, open: number, mouth: number, sway: number, gaze = 0) => at(g, 104 + sway, y, sway * 0.02, 1, () => {
    for (const side of [-1, 1]) inked(g, finRed, `M${side * 9} 4Q${side * 17} ${5 + sway} ${side * 17} 12Q${side * 11} 12 ${side * 7} 9Z`, 0.7);
    inked(g, finRed, "M-3 -10Q-1 -18 3.4 -16.4Q4 -12 3 -10Z", 0.7);
    round(g, gold, 0, 0, 11.6, 11.4);
    oval(g, finRed, 0, 5, 7.6, 5.4);
    for (const side of [-1, 1]) {
      round(g, white, side * 7.4, -2.6, 4.3, 4.4, 0, 0.8);
      if (open > 0.3) { oval(g, dark, side * 6.8 + 1.5 * gaze, -3, 2.7, 2.8 * open); oval(g, "#ffffff", side * 6.8 + 0.8 + 1.5 * gaze, -4.2, 0.9); }
      else line(g, dark, 1, `M${side * 7.4 - 2.6} -2q2.6 1.8 5.2 0`);
    }
    round(g, goldDark, 0, 4.6, 3.1, 1.5 + 1.4 * mouth, 0, 0.7);
    oval(g, mouthInk, 0, 4.7, 1.9, 0.4 + 1.2 * mouth);
  });
  /** The scoop round the middle of its ring. `wide` is how much of its face it shows, `hole` how much of the paper is gone. */
  const scoop = (g: Pen, hole: number, wide: number, half?: "back" | "front") => {
    const rx = RING * wide;
    if (hole < GONE) {
      const holeAt = (i: number) => `${((1 + Math.cos((i / RAGS.length) * TAU) * RAGS[i % RAGS.length] * hole * 14.8) * wide).toFixed(2)} ${(Math.sin((i / RAGS.length) * TAU) * RAGS[(i + 3) % RAGS.length] * hole * 14.8).toFixed(2)}`;
      const torn = hole > 0.02 ? `M${holeAt(0)}${RAGS.map((_, i) => `L${holeAt(i + 1)}`).join("")}Z` : "";
      const all = `M${-rx} 0A${rx} ${RING} 0 1 0 ${rx} 0A${rx} ${RING} 0 1 0 ${-rx} 0Z`;
      inside(g, all, () => {
        g.fillStyle = wet;
        g.fill(new Path2D(all + torn), "evenodd");
        if (torn) line(g, soft, 0.7, torn);
      });
    }
    if (hole > 1 && !half) {
      const before = g.globalAlpha;
      g.globalAlpha = before * smooth((hole - 1) / 0.4);
      for (const a of [0.5, 1.9, 2.6, 4.2, 5.5]) fill(g, wet, `M${Math.cos(a) * rx} ${Math.sin(a) * RING}L${Math.cos(a + 0.2) * rx * 0.8} ${Math.sin(a + 0.2) * RING * 0.78}L${Math.cos(a + 0.4) * rx} ${Math.sin(a + 0.4) * RING}Z`);
      g.globalAlpha = before;
    }
    const [from, to] = half === "back" ? [Math.PI / 2, Math.PI * 1.5] : half === "front" ? [-Math.PI / 2, Math.PI / 2] : [0, TAU];
    for (const [colour, w] of [[rim, 4.4], [wash(ink.pink, 0.94, 0.8), 2.7]] as const) { g.strokeStyle = colour; g.lineWidth = w; g.beginPath(); g.ellipse(0, 0, Math.max(rx, 1), RING, 0, from, to); g.stroke(); }
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // Stalls with striped roofs, and the tower with the drum.
          fill(g, pale, "M-330 0V-20Q-220 -30 -100 -24T120 -26T230 -22V0Z");
          for (const [x, w, h] of [[-300, 52, 34], [-238, 56, 38], [-92, 54, 38], [-28, 50, 34]] as const) {
            fill(g, near, `M${x} 0V${-h + 6}H${x + 3}V-15H${x + w - 3}V${-h + 6}H${x + w}V0Z`);
            fill(g, near, `M${x + 4} ${-h - 8}H${x + w - 4}L${x + w + 4} ${-h + 6}q-3.6 4 -7.2 0t-7.2 0t-7.2 0t-7.2 0t-7.2 0t-7.2 0t-7.2 0H${x - 4}Z`);
            oval(g, hint(ink.lamp, light ? 0.5 : 0.55), x + w * 0.3, -h + 12, 3, 3.6);
            oval(g, hint(ink.red, 0.4), x + w * 0.7, -h + 12, 3, 3.6);
          }
          fill(g, near, "M-162 0L-156 -49H-152L-155 0ZM-119 0L-125 -49H-129L-126 0ZM-154 -30H-127V-26H-154ZM-166 -54H-115V-49H-166ZM-158 -54V-80H-155V-54ZM-126 -54V-80H-123V-54ZM-170 -80Q-150 -84 -140.5 -96Q-131 -84 -111 -80Z");
          oval(g, near, -140.5, -66, 9, 8);
        });
        ground(g, "street");
        // The pole of the stall, and the lamp that hangs from its beam.
        inked(g, wash(ink.wood, 0.7, 0.6), "M50 0V-93H54.6V0Z", 0.8);
        inked(g, wash(ink.wood, 0.7, 0.6), "M46 -90H96V-86.6H46Z", 0.8);
        shine(g, 88, -72, 58, -34, [-75.4, 9]);
        line(g, rim, 0.8, "M88 -86.6V-82");
        round(g, glass("#fffbe8", "#ffe9b4"), 88, -73.6, 3.4, 3.8, 0, 0.8);
        inked(g, wash(ink.teal, 0.8, 0.7), "M78.4 -75.4Q80 -82 88 -82.4Q96 -82 97.6 -75.4Z");
        // The basin: a long blue tub.
        fill(g, water, "M40 -42H232V-28H36Z");
        line(g, rim, 0.9, "M42 -42.4H232");
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          for (const [from, to, sag, late] of [[-248, -166, 9, 0], [-115, -40, 9, 1.4]] as const) {
            const [y1, y2] = from < -200 ? [-44, -80] : [-80, -44];
            const place = (k: number) => [from + (to - from) * k, y1 + (y2 - y1) * k + sag * 4 * k * (1 - k)] as const;
            line(g, near, 0.8, `M${place(0)}${[0.2, 0.4, 0.6, 0.8, 1].map((k) => `L${place(k)}`).join("")}`);
            for (let i = 0; i < 6; i++) { const [x, y] = place((i + 0.5) / 6); const w = 2.4 * often(14, late + i * 0.8); fill(g, i % 2 ? near : hint(ink.red, 0.34), `M${x - 3.6} ${y}H${x + 3.6}L${x + w} ${y + 9}Z`); }
          }
        });

        // How much of the paper is gone: a small hole, a larger one, and at last nothing but the ring.
        const hole = s < 5.4 ? 0.74 : s < 12 ? 0.74 + (GONE - 0.74) * smooth((s - 5.4) / 0.5) : 0.34 * smooth((s - 14.7) / 0.3) + 0.4 * smooth((s - 16.7) / 0.3);
        const [dx, dy] = scoopAt(s);
        const [x, y] = [104 + dx + 0.5 * often(18), -54 + dy + 0.5 * often(12)];
        // It turns its edge to us for the one who jumps through it.
        const edge = smooth((s - 7.4) / 0.6) * (1 - smooth((s - 10.2) / 0.6));
        const wide = 1 - 0.68 * edge;
        const under = smooth((dy - 20) / 18);
        const looks = s < 5 ? 1 - smooth((s - 4.2) / 0.6) : smooth((s - 17.7) / 0.6);
        const jump = (s - 8.12) / 1.7;

        // Whoever holds the scoop kneels on the far side, and leans over when it goes down.
        const leans = Math.max(smooth(dy / 19), 0.9 * edge);
        const looksUp = momentOf(s, [7.8], 2.1, 0.35);
        const isSorry = momentOf(s, [10], 3.4, 0.4);
        inside(g, "M120 -130H260V-42.6H120Z", () => at(g, SHOULDER[0] + 14 - 4 * leans, SHOULDER[1] + 12 + 3 * leans, 0, 1, () => {
          pipe(g, cotton, 9, "M13 -9L20 4");
          inked(g, skin.shade, "M-4.4 -20H4.4V-12H-4.4Z", 0);
          inked(g, cotton, "M-14 6L-15.4 -7Q-15 -14.6 -5.6 -15.6H5.6Q15 -14.6 15.4 -7L14 6Z");
          line(g, cottonDark, 2.6, "M-5 -15L1.6 -3.4M5 -15L-1.6 -3.4");
          at(g, -1.6 * leans, -36, -0.05 - 0.05 * leans + 0.02 * often(12), HEAD, () => front(g, child, {
            turn: -0.9, down: 1.2 - 2.6 * looksUp, open: blinks(t, 5.6) * blinks(t, 15.4), brows: 0.4 + 1.2 * looksUp,
            says: 0.9 * momentOf(s, [8], 2, 0.2), smile: 1 - 1.4 * isSorry, laughs: 0.7 * looks,
          }));
        }));
        round(g, skin.skin, 206 - 4 * leans, -43.4, 4, 2.8);

        // Those that are still in the basin.
        inside(g, "M30 -41.6H232V-28H30Z", () => {
          for (const [i, [from, to, deep, colour, spot]] of ([[60, 214, -35.4, wash(ink.red, 0.8), undefined], [208, 66, -33, black, undefined], [90, 200, -37.4, white, gold]] as const).entries()) {
            const way = (t / 60) * TAU * (3 - i) + [-0.3, 1, 4][i];
            const go = 0.5 - 0.5 * Math.cos(way);
            const heads = Math.sin(way) * Math.sign(to - from);
            g.globalAlpha = 0.8 * smooth(Math.abs(heads) / 0.24);
            at(g, from + (to - from) * go, deep, 0, 1, () => { g.scale(heads < 0 ? -0.62 : 0.62, 0.5); fish(g, 0, 0, 0, 1, colour, often(40 + i * 7, i), spot); });
            g.globalAlpha = 1;
          }
          for (const [wx, wy, late] of [[70, -39, 0], [140, -36, 2], [186, -39, 4], [112, -31, 1]] as const) line(g, light ? "rgba(255,255,255,.9)" : tone(0.34, [150, 176, 226]), 1, `M${wx + 4 * often(6, late)} ${wy}q6 -1.6 12 0t12 0`);
        });

        if (looks > 0) inside(g, "M60 -120H160V-33H60Z", () => face(g, -53.4 + 26 * (1 - looks) + 0.7 * often(15), blinks(t, 2.6) * blinks(t, 19.2), 0.5 + 0.5 * often(30), 1.4 * often(9)));
        // The scoop is gone. Where to?
        const wonders = smooth((s - 11.2) / 0.5) * (1 - smooth((s - 13.2) / 0.5));
        if (wonders > 0) inside(g, "M60 -120H160V-30H60Z", () => face(g, -40 + 24 * (1 - wonders) + 0.5 * often(15), blinks(t, 12), 0.2, 0.6, 0.9 * smooth((s - 11.8) / 0.4)));
        const leaps = () => {
          // It begins and ends so low that all of it is behind the front of the tub.
          const [jx, jy] = [104 - 56 + 112 * jump, -8 - 190 * jump * (1 - jump)];
          fish(g, jx, jy, Math.atan2(-190 * (1 - 2 * jump), 112), 0.9, gold, Math.sin(jump * 22));
        };
        // A ring of water goes out where something went in or came out.
        for (const [when, wx] of [[4.7, 104], [5.1, 102], [7, 102], [8.4, 67], [9.5, 141], [14.4, 102], [16.4, 101], [17.9, 104]] as const) {
          const late = s - when;
          if (late < 0 || late > 1.6) continue;
          g.globalAlpha = 1 - late / 1.6;
          g.strokeStyle = light ? "rgba(120,176,206,1)" : tone(0.6, ink.sea);
          g.lineWidth = 1.1;
          g.beginPath(); g.ellipse(wx, -35, 8 + 16 * late, 1.6 + 2.6 * late, 0, 0, TAU); g.stroke();
          g.globalAlpha = 1;
        }

        // The scoop, and the hand and the arm that hold it.
        const [inAir, isOver] = [jump > 0 && jump < 1, dy > 21];
        inside(g, "M0 -130H260V-30H0Z", () => {
          at(g, x, y, 0, 1, () => {
            if (inAir) scoop(g, GONE, wide, "back"); else scoop(g, isOver && s < 12.1 ? GONE : hole, wide);
          });
        });
        if (inAir) { inside(g, "M0 -130H260V-28H0Z", leaps); at(g, x, y, 0, 1, () => scoop(g, GONE, wide, "front")); }
        const from: Place = [SHOULDER[0] - 4 * leans, SHOULDER[1] + 3 * leans];
        const { joint, end: wrist } = arm(g, { from, to: mix([x + 40 - 6 * edge, y + 3.4 - 0.3 * Math.max(0, dy)], GROPES, under), half: UPPER, bends: [0.2 - 1.2 * under, 1 - 1.6 * under] }, skin.skin, { colour: cotton, share: ROLLED, wide: 9 }, undefined, 6);
        // The sleeve is rolled up.
        const [cuff, along] = [mix(from, joint, ROLLED + 0.14), Math.atan2(joint[1] - from[1], joint[0] - from[0])];
        at(g, cuff[0], cuff[1], along, 1, () => inked(g, cottonDark, "M-1.7 -5.6Q0 -6.6 1.7 -5.4V5.4Q0 6.6 -1.7 5.6Z", 0.8));
        at(g, wrist[0], wrist[1], Math.atan2(y - wrist[1], x + RING * wide - wrist[0]), HAND, () => {
          g.scale(1, -1);
          const long = (Math.hypot(wrist[0] - x - RING * wide, wrist[1] - y)) / HAND;
          holds(g, skin, () => pipe(g, wash(ink.pink, 0.94, 0.8), 4.4, `M4 0H${long}`, 2.4));
        });
        if (under > 0 && wrist[1] > SURFACE) {
          // What of the arm is in the water is paler, and there is a ring round it where it goes in.
          inside(g, `M100 ${SURFACE}H200V-28H100Z`, () => { for (const [colour, w] of [[wetRim, 7.7], [wetSkin, 6]] as const) line(g, colour, w, `M${joint}L${wrist}`); });
          const [enters] = mix(joint, wrist, (SURFACE - joint[1]) / (wrist[1] - joint[1]));
          g.strokeStyle = light ? "rgba(255,255,255,.95)" : tone(0.6, [150, 176, 226]);
          g.lineWidth = 1;
          for (const wide of [5.6, 9 + 1.4 * often(20)]) { g.beginPath(); g.ellipse(enters, SURFACE + 0.4, wide, wide * 0.2, 0, -0.2, Math.PI + 0.2); g.stroke(); }
        }
        // Water runs off the paper, and through the hole.
        for (const [when, n] of [[7, 7], [15.4, 5], [17.4, 6], [0.4, 3]] as const) for (let i = 0; i < n; i++) {
          const late = s - when - i * 0.16;
          const fall = 60 * late * late;
          if (late > 0 && y + RING + fall < -36) oval(g, light ? "rgba(110,176,214,.95)" : tone(0.8, ink.sea), x - 9 + ((i * 7) % 19), y + 12 + fall, 1.1, 1.8);
        }
        // The front of the tub, and one that was caught and hangs from the pole in its bag.
        inked(g, tub, "M36 -30H234V-26.4H233L230 0H44L38 -26.4H36Z");
        if (wonders > 0) for (const side of [-1, 1]) at(g, 104 + side * 12, -30, 0, 1, () => { g.scale(1, wonders); inked(g, finRed, "M-3.6 -2Q0 -5 3.6 -2L4.4 5.4Q2 4 1.4 6Q0 4.4 -1.4 6Q-2 4 -4.4 5.4Z", 0.7); });
        line(g, soft, 0.7, "M39 -25.6H232M42 -8H232");
        line(g, light ? "rgba(255,255,255,.75)" : "rgba(255,255,255,.18)", 1.6, "M46 -20L49 -5M53 -20L54 -14");
        at(g, 61, -86.6, 0.05 * often(11), 1, () => {
          line(g, wash(ink.red), 1, "M0 0L-1.4 14M0 0L1.4 14");
          inked(g, light ? "rgba(214,238,246,.9)" : "rgba(92,122,172,.6)", "M-1.6 13.4H1.6Q8 20 8 27Q7 34.6 0 34.6Q-7 34.6 -8 27Q-8 20 -1.6 13.4Z", 0.8);
          line(g, soft, 0.7, "M-6.8 22Q0 23.4 6.8 22");
          fish(g, 0.8 * often(7), 28 + 0.6 * often(13), 0, 0.36, wash(ink.red), often(44));
        });
      },
    },
  };
};
