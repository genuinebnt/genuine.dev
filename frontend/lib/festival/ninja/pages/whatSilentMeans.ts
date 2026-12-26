import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place, type Skin } from "../../people";
import { blinks } from "../../small";
import { outOfSight, type Cloth } from "./outOfSight";

/** How long it takes him from one bite to the next, and when it is so far. A page opens just after it. */
const [ROUND, BITES] = [20, 17.2];
/** When the whole house has gone to sleep again. */
const ASLEEP = 9;
/** Three of them, and the one with the biscuit: where each is behind the hedge, and how high he comes out of it. */
const THREE = [{ x: -48, y: -43, size: 1.46, turns: 0.35 }, { x: 3, y: -50, size: 1.4, turns: 0.12 }, { x: 53, y: -39, size: 1.52, turns: 0 }] as const;
const HIM = { x: 118, y: -45, size: 1.5 };
/** The house on its hill, and in which order its windows go on. */
const [HOUSE, WINDOWS] = [{ x: 192, y: -55 }, [[4, -8], [-13, -8], [-4.6, -8]]] as const;
/** The far layer goes on here to the very edge, for the house is a part of the story. */
const FAR = [-330, 300] as const;
/** The top of the hedge at x: it has been cut by somebody who was listening at the same time. */
const top = (x: number) => -25 + 1.6 * Math.sin(x * 0.11) + 1.1 * Math.sin(x * 0.27 + 2);

/** Glossary: what "silent" means. Four lie in wait behind a hedge, and one of them has just bitten into a rice biscuit. */
export const whatSilentMeans: MakeOwnPage = (look) => {
  const kit = outOfSight(look);
  const { ink, light, tone, pick, wash, cloths, red, hood, ends, earth, shade, pale, near, window: farLamp, burns, behind, mist, skins, arm, mouthInk, TAU } = kit;
  const others: readonly (Cloth & { skin: Skin; band?: string })[] = [{ ...cloths.indigo, skin: skins.tan, band: red }, { ...cloths.pine, skin: skins.fair }, { ...cloths.slate, skin: skins.brown, band: wash(ink.gold, 0.8, 0.76) }];
  const eats = { ...cloths.plum, skin: skins.warm };
  const [leaf, leafDark, leafLight] = [pick("#8db592", "#2b4b45"), pick("#5d8a6b", "#1d3632"), pick("#bcd49a", "#4b6f55")];

  const hedge = (g: Pen) => {
    const xs = Array.from({ length: 60 }, (_, i) => -96 + i * 5);
    fill(g, leaf, `M-104 0C-108 -11 -106 -19 -96 ${top(-96)}${xs.map((x) => `Q${x + 2.5} ${top(x + 2.5) - 3.4} ${x + 5} ${top(x + 5)}`).join("")}C212 -18 214 -10 208 0Z`);
    const q = seeded(12);
    // It is made of round bushes, each with the shade of the next one on it.
    for (let x = -84; x < 200; x += 27 + q() * 9) line(g, leafDark, 1.5, `M${x} -1Q${x - 6} -9 ${x - 2} ${top(x) + 7}`);
    for (const [colour, count] of [[leafDark, 60], [leafLight, 54]] as const) for (let i = 0; i < count; i++) {
      const x = -98 + 300 * ((i + q()) / count);
      line(g, colour, 1.3, `M${x} ${top(x) + 4 + q() * 19}q${1.6} -2.4 ${3.6 - q() * 1.4} -${1 + q() * 1.4}`);
    }
  };
  /** What of somebody is over the hedge under the head: the shoulders, and the jacket that crosses before them. */
  const shoulders = (g: Pen, { cloth, shade: folds }: Cloth) => {
    fill(g, cloth, "M-18 20C-18 5 -10 -2 0 -2C10 -2 18 5 18 20Z");
    line(g, folds, 1.3, "M-7 2.4L5 13M7 2.4L-2 10.4");
  };
  /** Fingers that lie on the hedge. */
  const fingers = (g: Pen, x: number, colour: string) => {
    for (let i = 0; i < 4; i++) oval(g, colour, x + i * 2.9, top(x + i * 2.9) - 0.6, 1.6, 2.8);
  };
  /** A round rice biscuit, brown from the grill and with some sesame on it, and one bite gone, as wide as a mouth. */
  const biscuit = (g: Pen) => {
    g.save();
    for (const [dx, dy, r] of [[-15, -0.6, 5.4], [-10.4, -7.6, 5.8], [-4, -13.6, 5.2]] as const) {
      g.beginPath();
      g.rect(-16, -16, 32, 32);
      g.arc(dx, dy, r, 0, TAU);
      g.clip("evenodd");
    }
    oval(g, wash(ink.wood, 0.82, 0.62), 0, 0, 14.4, 14);
    oval(g, wash(ink.gold, 0.96, 0.84), 0, -0.2, 12.8, 12.4);
    for (const [x, y, rx, ry, turn] of [[4, -5.6, 4.6, 2.2, 0.5], [-4, 4.6, 4.2, 2, -0.3], [7, 4, 2.6, 1.6, 1]] as const) oval(g, wash(ink.wood, 0.5, 0.5), x, y, rx, ry, turn);
    for (const [x, y, turn] of [[-1, -3, 0.4], [8.6, -1.4, 1.2], [1.6, 2.6, -0.6], [-8.4, 1.6, 0.9], [2, 9, 0.2], [2.6, -10, 1.4]] as const) oval(g, pick("#fff6dc", "#ece0c4"), x, y, 1.4, 0.8, turn);
    g.restore();
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, "M60 0C100 -10 128 -52 190 -55C224 -55 240 -48 260 -40V0Z");
          fill(g, pale, "M-330 0C-280 -46 -236 -62 -200 -52C-160 -40 -140 -68 -106 -64C-70 -58 -40 -24 10 0Z");
          at(g, HOUSE.x, HOUSE.y, 0, 1, () => {
            fill(g, near, "M-19 1V-13H16V1ZM-26 -12C-18 -14 -15 -20 -13 -25H10C12 -20 15 -14 23 -12Z");
            line(g, near, 1.8, "M-14.6 -25.4H11.6");
          });
          mist(g, 120, -12, 60, 9, 0.8);
          mist(g, -110, -22, 90, 10, 0.8);
        }, FAR);
        earth(g);
        shade(g, 52, -0.8, 160);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        /** How many seconds ago he bit into it. */
        const since = (s - BITES + ROUND) % ROUND;
        behind(g, () => {
          // Who has been woken goes to sleep again in the end.
          const night = t < ASLEEP + 2 ? t + 60 : t;
          for (const [i, [dx, dy]] of WINDOWS.entries()) {
            const glass = `M${HOUSE.x + dx} ${HOUSE.y + dy}h6v6h-6Z`;
            fill(g, pale, glass);
            g.save();
            g.globalAlpha = smooth((night - BITES - i * ROUND - 0.9) / 0.5) * (1 - smooth((night - 60 - ASLEEP) / 1.4));
            fill(g, burns ? farLamp(ink.lamp, 0.62) : tone(0.62, ink.pine), glass);
            g.restore();
          }
        }, FAR);

        const caught = smooth((since - 0.25) / 0.35) * (1 - smooth((since - 13.6) / 0.9));
        const crunch = Math.max(0, 1 - since / 0.35) + smooth((s - BITES + 0.5) / 0.45) * (s < BITES ? 1 : 0);
        for (const [i, { x, y, size, turns }] of THREE.entries()) {
          // They come round one after the other, the nearest first.
          const seen = smooth((since - 0.3 - 0.14 * (2 - i)) / 0.35) * (1 - smooth((since - 12.4 - i * 0.7) / 0.9));
          at(g, x, y + 0.5 * often(12, i * 2), 0.05 * seen, size, () => {
            const { band } = others[i];
            shoulders(g, others[i]);
            if (band) ends(g, band, -1, often(14, i));
            const waits: Place = [-0.8 + 0.4 * often(3, i * 2), -0.2];
            hood(g, others[i], { gaze: mix(waits, [1, 0.1 - turns * 0.4], seen), open: Math.min(blinks(t + i * 6.4, 7), 1 - 0.28 * seen), brows: -1.5 * seen });
          });
        }

        at(g, HIM.x, HIM.y + 0.4 * often(9), 0, HIM.size, () => {
          shoulders(g, eats);
          // What had been before his mouth lies round his neck now.
          fill(g, eats.shade, "M-10 -1.4Q0 4.6 10 -1.4L9 5Q0 8.4 -9 5Z");
          const sucks = smooth((since - 5) / 1) * (1 - smooth((since - 12.6) / 0.8)) * (0.5 + 0.5 * Math.sin((t / 60) * TAU * 45));
          const guilty = caught * (1 - 0.5 * smooth((since - 5) / 1.4));
          hood(g, eats, { gaze: mix([0.75, 0.55], [-0.95, -0.05], caught), open: since > ROUND - 1.6 ? 1 - 0.9 * smooth((since - ROUND + 1.6) / 0.5) : Math.min(blinks(t, 12), 0.1 + 0.9 * smooth(since / 0.2)), wide: guilty, brows: 1.7 * guilty }, {
            // Full, but still within the hood.
            cheeks: [0.1 * sucks, 0.18 - 0.1 * sucks],
            mouth: (p) => (crunch > 0.05 ? oval(p, mouthInk, 1.4, -3.4, 1.8, 0.4 + 1.4 * Math.min(1, crunch)) : line(p, mouthInk, 1.1, `M${-1.6 + 0.6 * sucks} -3.3q${2 - 0.4 * sucks} ${-0.8} ${4 - 1.2 * sucks} 0`)),
          });
        });
        // The biscuit has stopped halfway down.
        const lifts = smooth((s - BITES + 2.4) / 1.6) * (1 - smooth((s - BITES - 0.5) / 1.1));
        const hand: Place = mix([HIM.x + 33, HIM.y - 1 + 0.4 * often(8)], [HIM.x + 23.5, HIM.y - 5], lifts);
        const from: Place = [HIM.x + 17, HIM.y + 11];
        arm(g, eats.shade, 8, skins.warm, from, elbow(from, hand, 13, [1, 0.6]), [hand[0] + 1.5, hand[1] + 9]);
        at(g, ...hand, -0.12 + 0.1 * lifts, 1, () => biscuit(g));
        for (const [dx, dy] of [[-2.4, 8.4], [1, 9.4], [4.4, 8.8]]) oval(g, skins.warm.skin, hand[0] + dx, hand[1] + dy, 1.9, 3.2);

        // What fell off hangs there, for nobody dares to breathe.
        const q = seeded(5);
        for (let i = 0; i < 13; i++) {
          const [a, far, r] = [-2.2 + 1.5 * q(), 11 + 19 * q(), 0.8 + 0.9 * q()];
          const out = smooth(since / 0.6);
          const falls = Math.max(0, since - 5.6 - 2 * q());
          const [x, y] = [HIM.x + 20 + far * Math.cos(a) * out, HIM.y - 6 + (far * Math.sin(a) + 3) * out + 0.9 * falls ** 2 + 0.5 * often(20, i)];
          if (y > top(x) + 3) continue;
          g.save();
          g.globalAlpha = smooth(since / 0.1);
          oval(g, wash(ink.gold, 1, 0.9), x, y, r, r * 0.8, i);
          g.restore();
        }
        hedge(g);
        for (const { i, x } of [{ i: 0, x: -76 }, { i: 0, x: -34 }, { i: 1, x: 12 }, { i: 2, x: 27 }, { i: 2, x: 66 }]) fingers(g, x, others[i].skin.skin);

        // One bird has heard enough.
        const flies = since - 0.5;
        if (flies > 0 && flies < 3.4) {
          const [x, y] = [86 + 2 * flies - 5 * flies ** 2, top(84) + 5 - 21 * flies - 3 * flies ** 2];
          const flaps = Math.sin(flies * 21);
          g.save();
          g.globalAlpha = 1 - smooth((-y - 84) / 12);
          at(g, x, y, 1.1 - 0.5 * smooth(flies / 2), 1.15, () => {
            const [bird, wing] = [tone(light ? 0.8 : 0.7, ink.wood), tone(light ? 0.96 : 0.5, ink.wood)];
            fill(g, bird, "M-9 -1Q-6 -5 -1 -4Q5 -3.6 11 -5L7 -.4Q2 4 -4 2.4Q-7 1.6 -9 -1Z");
            fill(g, wing, `M-3 -2.4Q1 ${-3 - 9 * flaps} 7 ${-3 - 11 * flaps}Q6 -1 2 -.6Z`);
            fill(g, wash(ink.gold, 1, 0.8), "M-8.6 -1.8L-12 -.4L-8.4 .2Z");
          });
          g.restore();
        }
      },
    },
  };
};
