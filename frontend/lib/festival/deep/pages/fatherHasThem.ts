import type { MakeOwnPage } from "../../costume";
import { tapered } from "../../flowing";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, eyes, momentOf } from "../../small";
import { seabed } from "./seabed";

/** Where the father holds on, and how large he is drawn. */
const [FATHER, LARGE] = [74, 1.1];
/** The seconds of every twenty at which one of them pops out, never when he expects it, and on which blade and how high it holds on after that. */
const CHILDREN = [
  { born: 0, on: 5, at: 20 }, { born: 2.4, on: 2, at: 36 }, { born: 4.2, on: 0, at: 28 }, { born: 6, on: 4, at: 46 }, { born: 6.8, on: 3, at: 13 },
  { born: 9.6, on: 1, at: 44 }, { born: 12, on: 4, at: 24 }, { born: 12.7, on: 2, at: 15 }, { born: 15.4, on: 1, at: 21 }, { born: 18, on: 3, at: 30 },
] as const;
const BLADES = [{ x: -98, high: 42 }, { x: -74, high: 58 }, { x: -48, high: 50 }, { x: -22, high: 44 }, { x: 2, high: 60 }, { x: 25, high: 36 }] as const;
/** So long one looks over the hem before it dares, so quickly it is out, and so long it turns head over heels to its blade. */
const [PEEPS, POPS, FLIES] = [1.1, 0.16, 1.9];
/** A page opens when the first of them has just come out. */
const OPENS = 0.5;
/** So long a child stays on its blade before the water takes it along. */
const STAYS = 10.4;
/** The hem of the pocket, in the father's own drawing, and all that is not hidden behind it. */
const HEM = "Q-4 -33.4 -14.6 -40.6";
const OVER_THE_HEM = `M-300 -300H300V-39H4.6${HEM}H-300Z`;

/** TIL: with the seahorses it is the father who has the children, forty of them or four hundred. He himself is the most surprised of all. */
export const fatherHasThem: MakeOwnPage = (look) => {
  const { light, wash, rim, outlined, within, sea, bed, pebbles, blade, bubble, starfish, pale, near, behind, dark, mouthInk, ...ink } = seabed(look);
  const [own, shade, pouch, inPocket] = [wash([240, 172, 72], 0.92, 0.8), wash([200, 126, 48], 0.92, 0.62), wash([226, 146, 58], 0.96, 0.8), light ? "#ad5a22" : "#5a3014"];
  const [young, crown] = [wash([254, 218, 104], 0.96, 0.88), wash([222, 156, 60], 0.94, 0.72)];
  const [grass, grassDark] = [wash(ink.kelp, 0.64, 0.6), wash(ink.kelp, 0.9, 0.5)];

  /** The father, 80 high, his tail at 0, 0 and his nose to the left. `nods` is how far down he looks, `heaves` how much his belly works, `gives` how much he has given up, `starts` how much he has just had a fright. */
  const father = (g: Pen, { nods, heaves, open, fin, gives, breath, starts }: Record<"nods" | "heaves" | "open" | "fin" | "gives" | "breath" | "starts", number>) => {
    // The tail holds on to something, always.
    const tail: Place[] = [[5, -24], [8, -14], [5, -5], [-3, -2.4], [-9, -6.4], [-7.6, -12.4], [-2.4, -12.6], [-1.4, -9]];
    outlined(g, own, tapered(tail, (k) => 5.8 * (1 - k) ** 0.8 + 1), 1);
    line(g, shade, 0.9, "M3 -19.6L10 -18M4 -13.6L10.6 -12M3 -7.6L8 -3.6M-1.6 -5L-.6 -.4M-6.6 -5.6L-9.4 -2.4");
    // The fin on his back never stops.
    outlined(g, shade, `M14 -50Q${23 + fin} -46 ${22 + fin} -38Q${20 - fin} -32 12 -32Z`, 0.8);
    line(g, rim, 0.5, `M15 -46L${20.6 + fin} -42.6M15.4 -41L${21 + fin * 0.6} -38.4M14.4 -36L${18 - fin} -34.4`);
    const trunk = `M8 -66C16 -58 17.6 -48 16.6 -38C15.6 -29 12 -22 9 -18C4 -17 0 -18.6 -1 -21C-9 -23 ${-16.6 - 1.6 * heaves - breath} -29 ${-15.6 - 1.6 * heaves - breath} -37C-15 -44 -9 -48 -7 -52C-6 -56 -4 -58 -3 -62Z`;
    outlined(g, own, trunk, 1);
    within(g, trunk, () => {
      line(g, shade, 1, "M-9 -51Q4 -46 19 -51M-14 -45Q4 -39.6 19 -45M-6 -38Q8 -34 19 -38.6M-2 -31Q8 -28 18 -32M0 -25Q8 -22.4 16 -26M-6 -57Q4 -52.6 16 -57.6");
    });
    line(g, rim, 1, trunk);
    // The pocket. It is sewn on like one on a coat, and it stands open.
    fill(g, inPocket, "M4.6 -39Q-5 -47 -14.6 -40.6Q-4 -33.4 4.6 -39Z");
    line(g, rim, 0.8, "M4.6 -39Q-5 -47 -14.6 -40.6");
    outlined(g, pouch, `M4.6 -39${HEM}C${-20 - 2 * heaves - breath} -36 -17 -25 -7 -21.6C0 -21.6 4.6 -27 4.6 -39Z`, 0.9);
    line(g, own, 2, "M3.4 -35.8Q-4 -30.4 -14.4 -36.8");
    line(g, shade, 0.9, "M3.2 -33.4l-2 1M-.6 -31.6l-2 .4M-4.6 -31.2l-2.2 -.4M-8.8 -32.2l-2 -.8M-12.4 -33.6l-1.8 -1");
    at(g, 1, -62, -0.3 * nods + 0.05 * gives, 1, () => {
      // The little crown, and the head with its long nose.
      outlined(g, shade, "M1 -11L-1 -17.4L3 -15L6 -19L7.6 -14.6L11.6 -15L9.4 -9Z", 0.8);
      outlined(g, own, "M10 2C13 -5 9.6 -12.4 2 -13C-4.6 -13.4 -9 -9.4 -10.4 -5.4C-15 -4.4 -20 -3.8 -23.4 -3.6Q-25.4 -.6 -23.4 2C-19 1.8 -14 2 -10 2.8C-6 6.6 5 9 10 2Z", 1);
      if (starts > 0.1) oval(g, mouthInk, -23.6, -0.8, 1.3 * starts, 2 * starts);
      if (starts < 0.9) { g.globalAlpha = 1 - starts; line(g, rim, 1.2, "M-23.6 -.4Q-15 2.6 -10.8 -2.2M-12.2 -2.8L-9.8 -1.8"); g.globalAlpha = 1; }
      line(g, shade, 0.9, "M-9.6 -4Q-11 -1 -9.4 1.6M6.6 -8Q9.4 -3.4 7 1.6");
      oval(g, light ? "rgba(226,92,80,.4)" : "rgba(226,92,80,.3)", -5.4, 1.6, 2.8, 1.7);
      oval(g, rim, -2.4, -4.8, 4.3 + 0.7 * starts);
      oval(g, "#ffffff", -2.4, -4.8, 3.6 + 0.7 * starts);
      eyes(g, [[-3 - 0.5 * nods + 0.7 * gives, -4.6 + 1.3 * nods]], 2, open, dark);
      line(g, rim, 1.1, `M-6 ${-10.4 - 1.4 * gives - 2 * starts}Q-2.6 ${-12 - 1.2 * nods - 2.4 * starts} 1 ${-10.4 + 0.6 * gives - 2 * starts}`);
      // The fin with which he would like to count.
      at(g, 6.4, 0, 0.3 + 0.14 * fin, 1, () => { outlined(g, crown, "M0 -2.6Q5 -6.4 8 -3.4Q9 0 6.6 3Q3 4 0 1.8Z", 0.7); line(g, rim, 0.4, "M2 -1.6L6.6 -2.4M2 .4L6 1.4"); });
    });
  };
  /** One of the children, 17 high, its middle at 0, 0 and its nose to the left. */
  const child = (g: Pen, wag: number, open: number) => {
    const tail: Place[] = [[1.4, 1], [2 + wag * 0.3, 5], [0.4 + wag * 0.4, 8.2], [-2.4 + wag * 0.3, 8], [-2.4, 5.8]];
    outlined(g, young, tapered(tail, (k) => 2 * (1 - k) + 0.6), 0.7);
    outlined(g, young, "M2.4 -5C4.4 -2 4 1.6 2.4 3C-.6 3.4 -3.6 1.6 -3 -1.4C-2.8 -3 -1.6 -3.6 -1.4 -5Z", 0.7);
    outlined(g, young, "M3.4 -4.6C5 -7.6 3.4 -10.4 .4 -10.4C-2.4 -10.4 -4 -8.8 -4.4 -7.2L-8.4 -6.6V-4.8L-4.4 -4.8C-3 -3 2 -2.4 3.4 -4.6Z", 0.7);
    line(g, shade, 1, "M0 -10.4L1 -12.6L2.4 -10");
    line(g, rim, 0.6, "M-8.2 -5.4Q-6 -4.6 -4.6 -5.6");
    oval(g, "#ffffff", -1.1, -7, 1.7);
    eyes(g, [[-1.4, -6.9]], 1.1, open, dark);
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          sea(g, [[-84, 30], [70, 18], [176, 26]]);
          fill(g, pale, "M-345 0V-12Q-200 -18 -40 -12T276 -14V0Z");
        });
        bed(g, 5);
        pebbles(g, 134, 0.6, 52, 9);
        starfish(g, 112, -1.8, 3.6, ink.pink, 0.4);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = (t + OPENS) % 20;
        behind(g, () => {
          // The meadow, and the wave that goes through it.
          for (let i = 0; i < 46; i++) {
            const x = -300 + i * 12 + 5 * Math.sin(i * 2.7);
            const wave = Math.max(0, often(3, x * 0.018)) ** 2;
            blade(g, i % 3 ? pale : near, x, i % 3 ? -8 : 0, 26 + 12 * Math.abs(Math.sin(i * 1.7)), -4 - 15 * wave, 3.6);
          }
        });
        const current = (late: number) => 2.4 * often(6, late) - 3;
        BLADES.forEach(({ x, high }, i) => {
          const sway = current(i * 1.4) * 2.4;
          for (const [dx, k, late] of [[7, 0.62, 0.4], [-6, 0.5, 1]] as const) blade(g, grassDark, x + dx, 0, high * k, sway * 0.8 + 2 * often(7, late), 4);
          blade(g, grass, x, 0, high, sway, 5);
        });

        // How long ago the last one came and when the next one is due. He does not know.
        const ages = CHILDREN.map(({ born }) => (s - born + 20) % 20);
        const [gone, due] = [Math.min(...ages), Math.min(...ages.map((age) => 20 - age))];
        const starts = smooth(gone / 0.14) * (1 - smooth((gone - 0.75) / 0.5));
        const heaves = 1 - smooth(gone / 0.2) + smooth((gone - 0.6) / 0.6) * (0.4 + 0.6 * smooth((0.5 - due) / 0.4));
        const gives = momentOf(s, [14.1], 0.9, 0.3);
        const looksDown = smooth((gone - 1) / 0.5);
        const [atX, atY, lean] = [FATHER + 2.4 * starts, 0.4 * often(9), 0.012 * often(8) + 0.07 * starts];
        /** A place in the father's own drawing, on the picture. */
        const outside = ([x, y]: Place): Place => [atX + LARGE * (x * Math.cos(lean) - y * Math.sin(lean)), atY + LARGE * (x * Math.sin(lean) + y * Math.cos(lean))];
        line(g, grassDark, 4.4, `M${FATHER - 6} .6Q${FATHER - 5} -6 ${FATHER - 6} -11`);
        at(g, atX, atY, lean, LARGE, () => {
          father(g, { nods: looksDown * (1 - gives), heaves, open: Math.max(starts, blinks(t, 4.1) * blinks(t, 16.6)), fin: 1.8 * often(170), gives, breath: 0.4 * often(14), starts });
          within(g, OVER_THE_HEM, () => {
            // There is always another one.
            at(g, 1.4, -34.6 + 8 * starts, 0.05 * often(11), 0.56, () => child(g, 0, blinks(t, 9)));
            ages.forEach((age, i) => {
              const from = age > 10 ? age - 20 : age;
              if (from > -PEEPS && from < POPS) at(g, -6, -27 - 8 * smooth((from + PEEPS) / 0.4) - 12 * Math.max(0, from / POPS), 0.05 * often(30, i), 0.72, () => child(g, 0, 1));
            });
          });
          // Pop.
          if (gone < 0.6) { g.globalAlpha = 1 - gone / 0.6; line(g, rim, 1.1, `M-15 ${-45 - 6 * gone}l${-3 - 5 * gone} ${-2.6 - 4 * gone}M-17.6 ${-40.6 - 2 * gone}l${-4 - 5 * gone} -.4M-9.4 ${-48 - 7 * gone}l${-1 - 2 * gone} ${-4 - 5 * gone}`); g.globalAlpha = 1; }
        });

        // Everybody's first journey: head over heels, on to a blade, and later away with the water.
        CHILDREN.forEach(({ on, at: held }, i) => {
          const age = ages[i];
          if (age < POPS || age > 18.6) return;
          const { x: root, high } = BLADES[on];
          const [hx, hy] = [root + current(on * 1.4) * 2.4 * (held / high) ** 2, -held];
          const [px, py] = outside([-6, -47]);
          const u = Math.min(1, (age - POPS) / FLIES);
          const p = 1 - (1 - u) ** 1.8;
          const leaves = Math.max(0, age - STAYS);
          /** First out from under his nose, then up, and down on the blade from above. */
          const over = (k: number): Place => {
            const between = (a: number, b: number, c: number, d: number) => a * (1 - k) ** 3 + 3 * b * k * (1 - k) ** 2 + 3 * c * k * k * (1 - k) + d * k ** 3;
            return [between(px, px - 36, hx + 6, hx - 0.4), between(py, py + 3, Math.min(hy, -38) - 40, hy - 7)];
          };
          const [ox, oy] = over(p);
          // Its way, in small bubbles.
          if (u < 1) for (let n = 1; n < 5; n++) { const [bx, by] = over(Math.max(0, p - 0.13 * n)); if (p > 0.13 * n) bubble(g, bx + 4, by - 3 - 5 * u, 1.5 - 0.2 * n, (1 - u) * (1 - n / 6)); }
          g.globalAlpha = 1 - smooth((age - 16.8) / 1.7);
          at(g, ox - 1.5 * leaves ** 2 - 3 * leaves, oy - 1.6 * leaves ** 1.6 + 2 * Math.sin(leaves * 1.4), -TAU * smooth(u / 0.96) + 0.1 * Math.sin(leaves * 2) + 0.03 * often(12, i), LARGE * (0.72 + 0.28 * smooth(u * 2)), () => child(g, 1.4 * often(20, i), blinks(t, 2 + i * 3.1)));
          g.globalAlpha = 1;
        });
      },
    },
  };
};
