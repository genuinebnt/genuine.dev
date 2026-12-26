import type { MakeOwnPage } from "../../costume";
import { GROUND_ENDS, along } from "../../ground";
import { elbow } from "../../joints";
import { seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { momentOf } from "../../small";
import { RIGHT } from "../../vista";
import { outOfSight } from "./outOfSight";

/** Where he stays under water, how high that is, and where his reed comes out of it. */
const [HIM, WATER, REED] = [{ x: 38, y: -9 }, -45, { x: 63, y: -59 }];
/** The frog does not sit on it but beside it, on a leaf. It has only laid a hand on the end, and that is enough. */
const FROG = { x: 85, y: -46.4 };
/** Three times a minute he has had enough: when a page has been open for four seconds, his cheeks are as full as they get. */
const [ROUND, PUFFS] = [20, 4.4];
/** How long the frog is in the air, and how high it goes: by a hand. */
const [FLIES, HIGH] = [1.5, 12];
/** When he knocks on the reed: three times each. */
const KNOCKS = [0.5, 0.95, 1.4, 12.6, 13.05, 13.5] as const;
/** The fish has a small round of its own. */
const FISH = { x: -62, y: -20, wide: 46 };

/** TIL: one can stay under water for hours and breathe through a reed. Until a frog lays its hand on it. */
export const frogOnTheReed: MakeOwnPage = (look) => {
  const kit = outOfSight(look);
  const { ink, light, pick, wash, cloths, stone, stoneDark, hood, pale, near, behind, mist, skins, mouthInk, dark, white, TAU } = kit;
  const him = { ...cloths.indigo, skin: skins.warm };
  const [green, greenDark, greenLight] = [pick("#86b84e", "#76a552"), pick("#5f8f38", "#55803e"), pick("#d6e6a4", "#b4c98c")];
  const [reed, reedDark] = [pick("#a3b566", "#93a266"), pick("#74893f", "#69794a")];

  /** The frog, 36 wide and 26 high; it sits at 0, 0, and its one hand is on the reed. `flung` from 0 to 1 is how far its legs are from each other, and `content` how far its eyes are shut. */
  const frog = (g: Pen, flung: number, content: number, breath: number, gaze: Place) => {
    for (const side of [-1, 1]) {
      const [knee, foot]: readonly Place[] = [mix([side * 17, -9], [side * 19, -4], flung), mix([side * 14, 0], side < 0 ? [-18, 9] : [28, 7], flung)];
      line(g, greenDark, 5.4, `M${side * 9} -5L${knee}L${foot}`);
      for (const [dx, dy] of [[5, 1], [4.4, -1.6], [2.4, 2.6]]) line(g, greenDark, 1.7, `M${foot}l${side * dx} ${dy + 1.4 * flung}`);
    }
    fill(g, green, `M0 -23C-15 -23 -17 -11 ${-15 - breath} -5C-13 1 13 1 ${15 + breath} -5C17 -11 15 -23 0 -23Z`);
    fill(g, greenLight, "M-10.4 -9.4Q0 -4 10.4 -9.4C11.6 -3 8 -.4 0 -.4C-8 -.4 -11.6 -3 -10.4 -9.4Z");
    for (const side of [-1, 1]) {
      const onReed: Place = [REED.x - FROG.x, REED.y - FROG.y - 1];
      const hand = mix(side < 0 ? onReed : [5.4, 0.6], [side * 21, side < 0 ? -27 : -18], flung);
      line(g, green, 3.6, `M${side * 9} -8L${mix(side < 0 ? [-15, -8.4] : [9.6, -2], [side * 16, -12], flung)}L${hand}`);
      for (const [dx, dy] of [[2.6, 0.6], [0, 1.6], [-2.4, 0.8]]) line(g, green, 1.5, `M${hand}l${dx * (1 + flung * 0.4)} ${dy - 3.6 * flung}`);
      // Its eyes stand on top of it.
      oval(g, green, side * 7.4, -22.4, 5.4, 5.2);
      oval(g, pick("#fff6d2", "#e9e2c4"), side * 7.4, -23, 3.8, 3.8);
      oval(g, dark, side * 7.4 + gaze[0] * 1.2, -23 + gaze[1] * 1.1, 2.1, 1.7);
      g.save();
      g.beginPath();
      g.rect(-14, -30, 28, 30 - 23 - 4 + 8 * content);
      g.clip();
      oval(g, greenDark, side * 7.4, -23, 4, 4);
      g.restore();
    }
    if (flung > 0.3) oval(g, mouthInk, 0, -11.6, 4.4, 3.6 * flung);
    else line(g, greenDark, 1.3, "M-10 -14.4Q0 -7.6 10 -14.4");
    for (const side of [-1, 1]) oval(g, greenDark, side * 1.5, -16.4, 0.6);
  };
  /** The other bank, and what grows there. */
  const reeds = (g: Pen, colour: string, from: number, to: number, seed: number, high: number) => {
    const q = seeded(seed);
    for (let x = from; x < to; x += 4 + q() * 5) {
      const [h, lean] = [high * (0.6 + 0.5 * q()), 4 * q() - 1];
      line(g, colour, 1.3, `M${x} ${WATER + 1}Q${x} ${WATER - h * 0.6} ${x + lean} ${WATER - h}`);
      if (q() < 0.4) line(g, colour, 3, `M${x + lean} ${WATER - h}l.4 -6`);
    }
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, `M-330 ${WATER}C-290 -66 -250 -62 -214 -58C-170 -53 -140 -60 -112 ${WATER}Z`);
          fill(g, pale, `M104 ${WATER}C130 -58 176 -62 250 -60V${WATER}Z`);
          reeds(g, near, -306, -150, 3, 26);
          reeds(g, near, 118, 226, 8, 30);
          mist(g, 170, WATER - 2, 60, 6, 0.7);
          mist(g, -210, WATER - 2, 80, 6, 0.7);
        });
        // The water, seen from the side, and deeper and deeper.
        g.fillStyle = along(g, ink.water, light ? 0.4 : 0.26);
        g.fillRect(GROUND_ENDS, WATER, RIGHT - GROUND_ENDS, -WATER + 1);
        g.fillStyle = along(g, ink.water, light ? 0.24 : 0.2);
        g.fillRect(GROUND_ENDS, WATER + 24, RIGHT - GROUND_ENDS, -WATER - 23);
        fill(g, along(g, ink.cliff, light ? 0.7 : 0.6), `M${GROUND_ENDS} 1V-4C-320 -7 -240 -3 -160 -6C-90 -9 -30 -4 20 -6C80 -8 130 -4 ${RIGHT} -7V1Z`);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          // A heron on the far side takes a step, and after half a minute it takes it back.
          const goes = smooth((t - 12) / 3) * (1 - smooth((t - 42) / 3));
          const lifts = Math.sin(Math.PI * goes);
          const [x, y] = [-104 + 13 * goes, WATER + 2];
          line(g, near, 1.4, `M${x} ${y - 20}L${-104 + 13 * smooth(goes * 2)} ${y - 3 * Math.sin(Math.PI * Math.min(1, goes * 2))}M${x + 2} ${y - 20}L${x + 4 + 3 * lifts} ${y - 10 - 3 * lifts}L${-100 + 13 * smooth(goes * 2 - 1)} ${y - 4 * Math.sin(Math.PI * Math.max(0, goes * 2 - 1))}`);
          fill(g, near, `M${x - 13} ${y - 17}C${x - 6} ${y - 28} ${x + 6} ${y - 28} ${x + 9} ${y - 22}C${x + 6} ${y - 16} ${x - 4} ${y - 16} ${x - 13} ${y - 17}Z`);
          const nods = 1.4 * often(5) + 2 * lifts;
          line(g, near, 2.6, `M${x + 6} ${y - 22}C${x + 14} ${y - 28} ${x + 3} ${y - 34} ${x + 8 + nods} ${y - 41}`);
          fill(g, near, `M${x + 5 + nods} ${y - 43}Q${x + 9 + nods} ${y - 46} ${x + 12 + nods} ${y - 42.6}L${x + 23 + nods} ${y - 40}L${x + 11 + nods} ${y - 39.6}Q${x + 7 + nods} ${y - 39} ${x + 5 + nods} ${y - 43}Z`);
        });

        /** How many seconds ago he blew. */
        const since = (s - PUFFS + ROUND) % ROUND;
        /** How full his cheeks are: slowly fuller and fuller, and then all at once empty. */
        const fills = since < 1 ? 1 - smooth(since / 0.3) : smooth((since - 7) / 12.4);
        const relief = smooth((since - 0.2) / 0.3) * (1 - smooth((since - 2.8) / 0.8));
        const up = since < FLIES ? 4 * (since / FLIES) * (1 - since / FLIES) : 0;
        const flung = smooth(Math.min(since / 0.14, (FLIES - since) / 0.3));
        const lands = since > FLIES ? Math.exp(-3 * (since - FLIES)) * Math.sin((since - FLIES) * 13) : 0;

        // A fish that has seen this before.
        const [fx, dir] = [FISH.x + FISH.wide * Math.sin((t / 60) * TAU * 2), Math.cos((t / 60) * TAU * 2)];
        at(g, fx, FISH.y + 2 * often(5), 0, 1, () => {
          g.scale(Math.max(-1, Math.min(1, dir * 5)) || 0.01, 1);
          const wags = 2.2 * often(70);
          fill(g, wash(ink.red, 0.62, 0.66), `M11 0C6 -6.6 -4 -6 -9 0C-4 5.4 6 5.6 11 0ZM-7 0L${-15} ${-5 + wags}Q-12 ${wags * 0.6} ${-15} ${5 + wags}Z`);
          oval(g, dark, 6.6, -1.2, 0.9);
        });

        // His breath goes through the reed, and it bends a little on the way.
        const mouth: Place = [HIM.x + 6, HIM.y - 6.4];
        const trembles = 0.7 * fills ** 3 * often(420);
        const path = `M${mouth}C${REED.x - 8} ${mouth[1] + 2} ${REED.x} ${HIM.y - 6} ${REED.x} ${HIM.y - 17}L${REED.x + trembles} ${REED.y}`;
        at(g, HIM.x, HIM.y + 0.6 * often(6), 0, 1, () => {
          fill(g, him.cloth, "M-31 12C-31 0 -18 -7 0 -7C18 -7 31 0 31 12Z");
          line(g, him.shade, 1.6, "M-10 -4L8 8M10 -4L-4 5");
          at(g, 0, 0, 0, 1.62, () => {
            const looksUp: Place = [0.75, -0.95];
            hood(g, { ...him, band: undefined }, { gaze: mix(looksUp, [0, 0.1], relief), open: 1 - 0.9 * smooth((relief - 0.2) / 0.6), wide: (0.5 + 0.5 * fills) * (1 - relief), brows: 1.6 * (1 - relief) }, {
              cheeks: [fills, fills],
              mouth: (p) => oval(p, mouthInk, 1.8, -4, 1.6, 1.3 + 0.4 * relief),
            });
          });
        });
        line(g, reedDark, 4.8, path);
        line(g, reed, 3.4, path);
        for (const y of [-32, -48]) line(g, reedDark, 1, `M${REED.x - 2.4} ${y}h4.4`);

        // One knuckle, quite politely: is somebody up there?
        const knocks = momentOf(s, KNOCKS, 0.08, 0.13);
        const raised = momentOf(s > 15 ? s - ROUND : s, [-0.4, 11.8], 2.5, 0.7);
        const from: Place = [HIM.x + 27, HIM.y + 5];
        const hand: Place = mix([HIM.x + 41, HIM.y + 3], [REED.x + 10 - 4.4 * knocks, HIM.y - 13], raised);
        const bent = elbow(from, hand, 13.6, [1, 0.5]);
        for (const [colour, wide] of [[him.shade, 9.4], [him.cloth, 8]] as const) line(g, colour, wide, `M${from}L${bent}L${mix(hand, bent, 0.24)}`);
        oval(g, him.skin.skin, ...hand, 4.2, 3.8);
        line(g, him.skin.shade, 0.8, `M${hand[0] - 3.4} ${hand[1] - 1}h3M${hand[0] - 3.2} ${hand[1] + 1}h2.8`);

        // What stands on the bottom stands before him.
        for (const [x, r, high] of [[4, 11, 8], [96, 14, 9], [112, 8, 6]] as const) {
          fill(g, stone, `M${x - r} 1C${x - r} ${-high * 1.3} ${x + r * 0.8} ${-high * 1.5} ${x + r} 1Z`);
          line(g, stoneDark, 1, `M${x - r * 0.4} ${-high * 0.8}q${r * 0.4} -2 ${r * 0.8} -.4`);
        }
        const weed = pick("#6fa08a", "#4f8478");
        for (const [i, x] of [-22, -14, 9, 16, 60, 83, 124, 132, 168, 176, 184].entries()) {
          const [h, sways] = [14 + ((i * 7) % 11), 3 * often(7, i * 0.9)];
          line(g, weed, 3, `M${x} 0C${x - 3} ${-h * 0.4} ${x + 3 + sways * 0.4} ${-h * 0.6} ${x + sways} ${-h}`);
        }
        // Bubbles, when the cheeks hold no more of it.
        for (let i = 0; i < 5; i++) {
          const age = (since + 2.6 - i * 0.34 + ROUND) % ROUND;
          if (age > 2.2) continue;
          const [x, y] = [HIM.x - 22 + 2 * Math.sin(age * 5 + i), HIM.y - 16 - 12 * age];
          if (y > WATER + 2) line(g, white, 0.9, `M${x - 1.7} ${y}a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0`);
        }

        // Rings go out from the reed whenever it has shaken.
        for (let i = -2; i <= 2; i++) line(g, wash(ink.water, 0.9, 0.7), 0.9, `M${REED.x + i * 62 - 13 + 4 * often(5, i * 2)} ${WATER + 0.4 * often(9, i)}q13 -1.2 26 0`);
        const ring = since > FLIES ? since - FLIES : since;
        const [middle, wide] = since > FLIES ? [FROG.x, 18 + 16 * smooth(ring / 2.4)] : [REED.x, 5 + 18 * smooth(ring / 2.4)];
        g.save();
        g.globalAlpha = 1 - smooth(ring / 2.6);
        line(g, white, 1.1, `M${middle - wide} ${WATER}a${wide} 2 0 1 0 ${wide * 2} 0a${wide} 2 0 1 0 ${-wide * 2} 0`);
        g.restore();
        // And the breath itself, for as long as one sees it.
        if (since < 0.9) {
          g.save();
          g.globalAlpha = 0.9 * (1 - smooth(since / 0.9));
          for (const side of [-1, 1]) for (const [dx, dy, r] of [[7, -1, 3.4], [12, -3.4, 2.6], [15.6, -1.4, 1.8]] as const) oval(g, wash(ink.water, 0.5, 0.6), REED.x + side * (dx + 11 * since), REED.y + dy, r + 1.4 * since);
          g.restore();
        }

        const looksDown = Math.max(momentOf(s, [0.7, 12.8], 1.6, 0.3), 0);
        const content = (1 - looksDown) * (1 - flung) * (since < 3 ? smooth((since - FLIES - 0.4) / 1) : 1);
        const leafAt = FROG.y + 1.4 + 1.2 * lands + 0.4 * often(6);
        fill(g, wash(ink.moss, 1, 0.7), `M${FROG.x - 18} ${leafAt}Q${FROG.x} ${leafAt - 3.4} ${FROG.x + 29} ${leafAt}Q${FROG.x} ${leafAt + 4} ${FROG.x - 18} ${leafAt}Z`);
        at(g, FROG.x, FROG.y + 0.4 * often(6) - HIGH * up + 1.4 * lands - 0.6 * knocks * raised, 0.1 * flung * Math.sin(since * 9), 1, () => {
          g.scale(1 + 0.05 * lands, 1 - 0.07 * lands);
          frog(g, flung, 0.62 * content, 0.7 * often(14), [0.2 * often(2), looksDown]);
        });
      },
    },
  };
};
