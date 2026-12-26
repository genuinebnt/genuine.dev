import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, eyes, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { diverOf } from "./diver";
import { seabed } from "./seabed";

/** Where the hole is, how wide, and how high the whirl over it. */
const [HOLE, WIDE, HIGH] = [80, 14, 82];
/** Seconds of every twenty: the plug goes back, somebody sits down on it, gets up again, and has to know. */
const [PUSHES, SITS, RISES, PULLS] = [2.4, 4.8, 10.4, 12.8];
/** Where the diver's hips are, and how far the trunk leans, in tenths. */
const HIPS = waypoints([[0, 26, -25], [1.8, 26, -25], [PUSHES + 1, 48, -20], [SITS - 0.5, 48, -20], [SITS + 0.7, HOLE, -14], [RISES, HOLE, -14], [RISES + 1.4, 42, -23], [PULLS, 41, -22], [PULLS + 1.6, 26, -25]]);
const LEANS = waypoints([[0, -1, 0], [1.8, -1, 0], [PUSHES + 1, 11.5, 0], [SITS - 0.5, 11, 0], [SITS + 0.7, 0, 0], [RISES, 0, 0], [RISES + 1.4, 7.6, 0], [PULLS, 8, 0], [PULLS + 1.6, -1, 0]]);
/** The hand that never lets go of the chain. */
const HAND = waypoints([[0, 39.6, -38], [1.8, 39.6, -38], [PUSHES + 0.2, 53, -33], [PUSHES + 1, 76, -14], [SITS - 0.5, 76, -13], [SITS + 0.6, 90.4, -22], [RISES, 90.4, -22], [RISES + 1.2, 59, -24], [PULLS - 0.6, 63, -20], [PULLS, 63, -20], [PULLS + 1.6, 39.6, -38]]);
const PLUG = waypoints([[0, 57, -13.4], [1.8, 57, -13.4], [PUSHES + 0.4, 74, -14], [PUSHES + 1, HOLE, -3], [PULLS + 0.7, HOLE, -3], [PULLS + 1.1, 74, -12], [PULLS + 1.9, 57, -13.4]]);
/** The two heels: he stands beside the hole, or sits over it with his feet before him. */
const HEEL = waypoints([[0, 17, -2], [1.9, 17, -2], [PUSHES + 0.8, 30, -2], [SITS - 0.7, 30, -2], [SITS, 60, -5], [SITS + 0.6, 95, -2], [RISES, 95, -2], [RISES + 0.6, 60, -6], [RISES + 1.2, 28, -2], [PULLS + 0.3, 28, -2], [PULLS + 1.1, 17, -2]]);
const FAR_HEEL = waypoints([[0, 38, -2], [SITS - 0.4, 38, -2], [SITS + 0.6, 101, -2.4], [RISES, 101, -2.4], [RISES + 1.3, 38, -2]]);
/** A fish that only wanted to go by: it gets away, and comes too near once more. */
const GOES_BY = waypoints([[0, 138, -50], [3, 118, -45], [4, 119, -46], [8.4, 262, -62], [12.6, 262, -62], [20, 138, -50]]);

/** Discover: in the sand there is a ring, on it a chain, and on that a plug. Whoever finds it has to pull. Then it gurgles, and one had better sit down on it. */
export const betterNot: MakeOwnPage = (look) => {
  const kit = seabed(look);
  const { light, wash, rim, outlined, ball, sea, bed, pebbles, shine, blade, pale, near, behind, skins, ...ink } = kit;
  const { leg, trunk, arm, head, metal } = diverOf(kit, skins.tan, wash(ink.brass, 0.96, 0.82), [[132, 112, 182], [100, 82, 150]]);
  const [steel, steelDark, rubber, rubberDark, weed, weedDark] = [wash([206, 220, 230], 0.96, 0.9), wash([142, 162, 180], 0.94, 0.8), wash([112, 126, 146], 0.9, 0.8), wash([70, 82, 104], 0.94, 0.62), wash(ink.kelp, 0.66, 0.62), wash(ink.kelp, 0.9, 0.5)];

  /** Half as wide as the whirl is at a height, 0 at the hole and 1 at its top: like water in a basin it is a thin stalk below and a wide dish above. */
  const widthAt = (k: number) => 3.4 + 8 * k + 31 * k ** 3.4;
  const middleAt = (t: number, k: number) => HOLE + 4 * k * Math.sin((t / 60) * TAU * 14 + k * 4);
  const heightAt = (k: number) => -1 - HIGH * k;
  /** The water that runs down into the hole: `much` of it. Every ring sinks and gets narrower on its way, and is gone where it is black. */
  const whirl = (g: Pen, t: number, much: number) => {
    if (much < 0.02) return;
    g.save();
    g.globalAlpha = much;
    const walls = Array.from({ length: 21 }, (_, i) => i / 20);
    const side = (which: 1 | -1) => walls.map((k) => `${(middleAt(t, k) + which * widthAt(k)).toFixed(1)} ${heightAt(k).toFixed(1)}`);
    const down = g.createLinearGradient(0, heightAt(1), 0, 0);
    for (const [share, alpha] of [[0, 0], [0.24, 0.16], [1, 0.62]] as const) down.addColorStop(share, `rgba(${light ? "70,168,196" : "70,150,214"},${alpha * (light ? 1 : 0.7)})`);
    fill(g, down, `M${side(-1).join("L")}L${side(1).reverse().join("L")}Z`);
    g.lineCap = "round";
    const rings = 9;
    for (let i = 0; i < rings; i++) {
      const gone = ((t / 60) * 30 + i / rings) % 1;
      const k = (1 - gone) ** 1.15;
      const [r, spin] = [widthAt(k) * 0.96, (t / 60) * TAU * 60 + i * 2.4];
      g.strokeStyle = `rgba(${light ? "38,112,160" : "160,218,250"},${0.8 * Math.min(1, gone * 4) * (0.5 + 0.5 * gone)})`;
      g.lineWidth = 1 + 0.9 * gone;
      for (const half of [0, Math.PI]) {
        g.beginPath();
        g.ellipse(middleAt(t, k), heightAt(k), r, r * 0.24, 0, spin + half, spin + half + 2.1);
        g.stroke();
      }
    }
    g.restore();
  };
  /** What lay about here goes with it, round and round, smaller and smaller. */
  const drawnIn = (g: Pen, t: number, much: number) => {
    const things = [
      () => starfishOf(g),
      () => { outlined(g, wash(ink.violet, 0.8, 0.72), "M-5 3C-6 -3 -2 -6 2 -5C6 -3.6 6 2 3 3.4Z", 0.8); line(g, rim, 0.6, "M-2 2.6Q-2.6 -1.4 1 -1.6T1 1.6"); },
      () => { outlined(g, weed, "M-7 0Q0 -5.4 8 -1Q0 3.4 -7 0Z", 0.7); line(g, weedDark, 0.7, "M-5 0Q0 -1 6 -.8"); },
    ];
    things.forEach((draw, i) => {
      const gone = ((t / 60) * 15 + i / 3) % 1;
      const [k, a] = [(1 - gone) ** 1.1, -(gone * 3.4 + i * 0.3) * TAU];
      g.save();
      g.globalAlpha = much * smooth(gone / 0.14) * (1 - smooth((gone - 0.93) / 0.07));
      at(g, middleAt(t, k) + widthAt(k) * 0.86 * Math.cos(a), heightAt(k) + widthAt(k) * 0.2 * Math.sin(a), gone * 13 + i, 0.42 + 0.66 * k, draw);
      g.restore();
    });
  };
  const starfishOf = (g: Pen) => outlined(g, wash(ink.pink, 0.84, 0.78), `M${Array.from({ length: 10 }, (_, i) => { const [a, far] = [(i / 10) * TAU, i % 2 ? 2.8 : 6.4]; return `${(far * Math.sin(a)).toFixed(1)} ${(-far * Math.cos(a)).toFixed(1)}`; }).join("L")}Z`, 0.8);
  const plug = (g: Pen, [x, y]: Place, turn: number) => at(g, x, y, turn, 1, () => {
    // From the side: a thick lid, under it the part that fits, and on it the ring.
    outlined(g, rubberDark, "M-12 -2L-9.4 7Q0 9 9.4 7L12 -2Z");
    line(g, rubber, 1, "M-8.6 1.4Q0 3.4 8.6 1.4");
    outlined(g, rubber, "M-14.6 -4.4Q0 -8 14.6 -4.4Q16 -2.6 14.6 -.8Q0 2.6 -14.6 -.8Q-16 -2.6 -14.6 -4.4Z");
    line(g, rim, 3, "M-3.6 -6a3.6 4 0 1 1 7.2 0");
    line(g, steel, 1.7, "M-3.6 -6a3.6 4 0 1 1 7.2 0");
  });
  /** The chain from the plug to the hand, link by link, one flat and one on its edge. When the two are close together it hangs. */
  const chain = (g: Pen, from: Place, to: Place) => {
    const count = 6;
    const far = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const place = (i: number): Place => { const [x, y] = mix(from, to, i / count); return [x, Math.min(-1, y + Math.max(0, 15 - far) * 0.5 * Math.sin((i / count) * Math.PI))]; };
    for (let i = 0; i < count; i++) {
      const [a, b] = [place(i), place(i + 1)];
      const [x, y] = mix(a, b, 0.5);
      const flat = i % 2 === 0;
      ball(g, flat ? steel : steelDark, x, y, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.5 + 0.8, flat ? 1.7 : 0.8, Math.atan2(b[1] - a[1], b[0] - a[0]), 0.7);
    }
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          sea(g, [[-164, 28], [-20, 20], [140, 34]]);
          fill(g, pale, "M-345 0V-18C-300 -34 -250 -38 -204 -26C-170 -17 -150 -14 -120 -20C-80 -28 -40 -26 0 -14C50 -4 100 -8 150 -18C190 -26 230 -28 276 -20V0Z");
          fill(g, near, "M-345 0V-6C-280 -14 -220 -10 -170 -5C-110 0 -60 -10 0 -7C80 -2 160 -8 276 -6V0Z");
        });
        bed(g, 12);
        // The rim of the hole, of brass, let into the sand.
        ball(g, metal, HOLE, -0.6, WIDE + 5, 3.9);
        ball(g, light ? "#24506a" : "#050a12", HOLE, -0.7, WIDE, 2.7);
        pebbles(g, 172, 0.6, 50, 7);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        const pull = 1 - smooth((s - PUSHES - 0.2) / 1) + smooth((s - PULLS - 0.7) / 1.6);
        behind(g, () => {
          // Whatever grows on those hills leans this way too, for as long as it gurgles.
          for (const [x, y, high, late] of [[-226, -30, 24, 0], [-216, -28, 17, 1], [-150, -15, 26, 2], [-141, -16, 18, 2.6], [-96, -24, 24, 0.7], [-86, -26, 17, 1.6], [-22, -19, 22, 2.4], [-14, -16, 15, 3], [166, -20, 24, 0.4], [176, -22, 17, 1.2], [208, -26, 22, 2]] as const) {
            blade(g, near, x, y + 2, high * (1 - 0.24 * pull), Math.sign(HOLE - x) * high * 0.95 * pull + 2.4 * often(6, late) + pull * 1.4 * often(44, late), 4);
          }
        });
        const plugAt = PLUG(s);
        const [hx, seat] = HIPS(s);
        // It is not over down there: now and then there is a bump under him.
        const hy = seat - 2.4 * momentOf(s, [7.2, 9.4], 0.14, 0.16);
        const lean = LEANS(s)[0] / 10;
        const hand = HAND(s);
        const sits = smooth((s - SITS) / 0.6) * (1 - smooth((s - RISES) / 0.6));
        const innocent = momentOf(s, [6, 8.6], 1.6, 0.4);
        const looksLeft = momentOf(s, [6], 1.8, 0.4);
        const strains = 0.6 * often(150) * pull;

        for (const [x, high, late, colour] of [[-52, 26, 0, weed], [-46, 34, 0.7, weedDark], [-40, 22, 1.5, weed], [122, 24, 2, weedDark], [128, 33, 2.8, weed], [134, 21, 3.4, weed]] as const) {
          blade(g, colour, x, 0, high * (1 - 0.3 * pull), Math.sign(HOLE - x) * high * 0.9 * pull + 3 * often(7, late) + pull * 1.6 * often(50, late), 4);
        }
        const [shoulderX, shoulderY] = [hx + 23 * Math.sin(lean), hy - 23 * Math.cos(lean)];
        const [headX, headY] = [hx + 36.4 * Math.sin(lean) + 2, hy - 36.4 * Math.cos(lean) + 0.8];
        shine(g, headX + 10, headY - 8, 52);
        if (pull > 0.02) { whirl(g, t, pull); drawnIn(g, t, pull); }
        // Whoever is drawn past backwards.
        const [fx, fy] = GOES_BY(s);
        const struggles = s < 3.4 || s > 12.6 ? 1 : 0.3;
        at(g, fx, fy + 1.4 * often(9), 0.1 * often(30) * struggles, 1.25, () => {
          const wag = 3 * often(130) * struggles + 1.6 * often(60) * (1 - struggles);
          outlined(g, wash([52, 158, 164], 0.9, 0.7), `M-7 0L-13 ${-4.6 + wag}Q-11 ${wag * 0.6} -13 ${4.6 + wag}Z`, 0.7);
          outlined(g, wash([88, 184, 186], 0.8, 0.74), "M10 0C7 -5.6 -3 -6.6 -8 0C-3 6 7 5.6 10 0Z", 0.8);
          line(g, wash([52, 158, 164], 0.9, 0.7), 1.2, "M-1 -4.4Q-2.4 0 -1 4.2M2.4 1.4Q0 4 -1.6 2.4");
          ball(g, "#ffffff", 5, -1.2, 2.2, 2.2, 0, 0.6);
          eyes(g, [[4.4, -1.1]], 1.1, blinks(t, 6), kit.dark);
          if (struggles > 0.5) ball(g, kit.mouthInk, 9.2, 1, 1, 1.3, 0, 0.6);
        });

        plug(g, plugAt, -0.42 * pull);
        const ring: Place = [plugAt[0] - 9.4 * Math.sin(0.42 * pull), plugAt[1] - 9.4 * Math.cos(0.42 * pull)];
        chain(g, ring, [hand[0] + 0.6, hand[1] + 2]);

        leg(g, [hx - 2.4, hy], [HEEL(s)[0], HEEL(s)[1]], 0, -1, true);
        const far = smooth((s - PUSHES) / 0.5) * (1 - smooth((s - PULLS + 0.6) / 0.4));
        arm(g, [shoulderX + 5 * Math.cos(lean), shoulderY + 5 * Math.sin(lean)], [hand[0] + 6 * far + (1 - far) * 2.6, hand[1] - 1 + (1 - far) * 4.4 + strains], 1, true);
        at(g, hx, hy, lean, 1, () => trunk(g));
        leg(g, [hx + 2.4, hy], [FAR_HEEL(s)[0], FAR_HEEL(s)[1]], 0, -1);
        at(g, headX, headY + 0.4 * often(18), lean * 0.36 - 0.05 * innocent, 1, () => head(g, {
          turn: 1 - 1.9 * looksLeft * sits, down: (1 - sits) * (0.5 + 0.7 * pull) - 0.5 * innocent, open: blinks(t, 9.4) * (1 + 0.12 * pull), says: 0.9 * pull + 0.55 * innocent, brows: 1.5 * pull + 1.2 * innocent, smile: sits ? 0.7 : 0.2, gaze: 0.6 * sits * momentOf(s, [8.6], 1.6, 0.3),
        }, true));
        arm(g, [shoulderX - 4 * Math.cos(lean), shoulderY - 4 * Math.sin(lean)], [hand[0], hand[1] + strains], 1);
        // What comes out of the hood: it goes to the side, as long as the plug is out.
        for (let i = 0; i < 4; i++) {
          const up = ((t / 60) * 15 + i / 4) % 1;
          const shows = Math.min(1, up * 8) * Math.min(1, (1 - up) * 4);
          const straight: Place = [headX - 8 + 2 * Math.sin(up * 8 + i), headY - 12 - 34 * up];
          const drawn: Place = [headX - 6 + (HOLE - headX + 6) * up ** 0.8, headY - 12 - 26 * Math.sin(up * 2.6)];
          const [x, y] = mix(straight, drawn, pull);
          kit.bubble(g, x, y, 1.1 + 0.8 * up, shows);
        }
      },
    },
  };
};
