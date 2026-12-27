import type { MakeOwnPage } from "../../costume";
import { elbow, reachOf } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks } from "../../small";
import { tinFolk, type TinPerson } from "./tinFolk";
import { woundUp } from "./woundUp";

/** Three times a minute they wind each other up, let go, make their bow, and run down again. A page opens in the middle of the winding. */
const ROUND = 20;
const [WOUND, APART, BOWS, UPRIGHT, TREMBLES, TURNS, IS_ROUND, SAGS, REACHES, HOLDS] = [5.6, 6.8, 7, 9, 9.2, 10, 12.4, 12.6, 13.8, 15.2];
/** Where the two stand while they wind, and how far each steps back for the bow. */
const [HIS, HERS, STEPS_BACK] = [106, 131, 19];
/** How high the hips are, and the chin. */
const [HIPS, CHIN] = [-25, -60];
const KEY_AT = -45;
/** Both halves of an arm. It just goes round the other one, for they stand close and with their sides to us. */
const HALF = 18.2;

/** Guestbook: the key is on one's back, and nobody can reach his own. So in the morning they stand in the street and wind up each other. */
export const eachTheOthersKey: MakeOwnPage = (look) => {
  const kit = woundUp(look);
  const { ink, pick, tone, light, wash, cloths, plate, street, shade, key, faintly, pale, near, hint, behind, veil, steel, skins } = kit;
  const { tinHead, limb, mitten, buttons, tinInk } = tinFolk(kit);
  const him: TinPerson = { skin: skins.warm, hair: pick("#6b4434", "#5a3d32"), lacquer: cloths.blue, hat: "bowler", moustache: pick("#6b4434", "#5a3d32") };
  const her: TinPerson = { skin: skins.brown, hair: pick("#46322e", "#2e2324"), lacquer: cloths.ochre, hat: "bonnet", ofHat: cloths.ruby, lashes: true };
  const stripe = wash(ink.RUBY, 0.9, 0.8);

  /** What one of them does at this moment: `up` is how much spring is left, `close` how far they have turned to the other one, `turned` how far somebody who was wound too far has gone round. */
  type Stance = { x: number; up: number; close: number; leans: number; turned: number; steps: number };
  /** The key on somebody's back; `to` is the side the other one stands on. */
  const winds = (g: Pen, to: 1 | -1, { x, up, close, leans, turned }: Stance, wound: number) => at(g, x, HIPS + 4 * (1 - up), leans, 1, () => {
    g.translate(0, KEY_AT - HIPS);
    g.scale(Math.cos(turned), 1);
    key(g, -to * (13 - 3 * close), 0, (-to * Math.PI) / 2, 1.16, wound);
  });
  /** Somebody of tin from the feet to the neck. */
  const trunk = (g: Pen, who: TinPerson, to: 1 | -1, { x, up, close, leans, turned, steps }: Stance) => at(g, x, 0, 0, 1, () => {
    const isHe = who === him;
    for (const side of [-1, 1]) {
      const lift = Math.max(0, side * steps) * 3;
      const foot = side * 5.6;
      plate(g, steel, `M${foot - 2.6} ${-3 - lift}V${HIPS + 2}H${foot + 2.6}V${-3 - lift}Z`, 0.7);
      plate(g, tinInk, `M${foot - 4 + to} ${-lift}Q${foot - 4 + to} ${-5 - lift} ${foot + to * 0.6} ${-5 - lift}Q${foot + 5 + to} ${-5 - lift} ${foot + 5 + to} ${-lift}Z`, 0.5);
    }
    at(g, 0, HIPS + 4 * (1 - up), leans, 1, () => {
      g.scale(1 - 0.22 * close, 1);
      const [colour, dark] = [who.lacquer.cloth, who.lacquer.shade];
      if (isHe) plate(g, colour, "M-13 6C-14.4 -14 -14 -28 -9 -33H9C14 -28 14.4 -14 13 6Q0 9 -13 6Z", 0.9);
      else plate(g, colour, "M-18 13C-15 -2 -10 -8 -9.4 -14C-13 -22 -12 -30 -8 -33H8C12 -30 13 -22 9.4 -14C10 -8 15 -2 18 13Q0 17 -18 13Z", 0.9);
      line(g, dark, 1.1, isHe ? "M-13.4 -8Q0 -5.6 13.4 -8M-12.6 2.6Q0 5 12.6 2.6" : "M-9.4 -14Q0 -12 9.4 -14M-16.4 8.6Q0 12.6 16.4 8.6");
      if (!isHe) line(g, stripe, 1.4, "M-15.6 4.8Q0 8.6 15.6 4.8");
      const front = to * (0.5 + 0.4 * close) + turned;
      if (Math.cos(front) > 0) buttons(g, [-26, -20, -14, ...(isHe ? [-2] : [])].map((y): Place => [11 * Math.sin(front), y]));
      line(g, pick("rgba(255,255,255,.5)", "rgba(255,255,255,.22)"), 1.8, isHe ? "M-9.6 -26Q-11.4 -18 -11 -10" : "M-8.6 -29Q-10 -24 -8.6 -19");
    });
  });
  /** Both, and what is `between` them: a hand that winds. When somebody goes round the key comes before the body, too. */
  const body = (g: Pen, who: TinPerson, to: 1 | -1, stance: Stance, wound: number, between = () => {}) => {
    const isBehind = Math.sin(stance.turned) * to <= 0.02;
    if (isBehind) winds(g, to, stance, wound);
    between();
    trunk(g, who, to, stance);
    if (!isBehind) winds(g, to, stance, wound);
  };
  /** Where a place on somebody's upper body is, after it has leant and sunk. */
  const placeOn = ({ x, up, leans }: Stance, dx: number, dy: number): Place => {
    const y = dy - HIPS;
    return [x + dx * Math.cos(leans) - y * Math.sin(leans), HIPS + 4 * (1 - up) + dx * Math.sin(leans) + y * Math.cos(leans)];
  };
  /** One house of the lane, its door `opens` from 0 to 1. They stand on a hill, each a little lower than the one before. */
  const farHouse = (g: Pen, x: number, foot: number, wide: number, high: number) => {
    fill(g, pale, `M${x} ${foot + 40}V${foot - high}L${x + wide / 2} ${foot - high - wide * 0.42}L${x + wide} ${foot - high}V${foot + 40}ZM${x + wide * 0.68} ${foot - high - 6}v-${wide * 0.4}h5v${wide * 0.4}Z`);
    fill(g, near, `M${x + wide * 0.16} ${foot}v-17q5 -4 10 0v17Z`);
    for (const dy of [0.34, 0.68]) fill(g, near, `M${x + wide * 0.58} ${foot - high * dy - 8}h8v9h-8Z`);
  };
  const LANE: readonly (readonly [x: number, foot: number, wide: number, high: number])[] = [[-318, 0, 44, 42], [-262, -5, 48, 44], [-203, -12, 46, 40], [-146, -20, 48, 44], [-88, -29, 44, 38]];

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const house of LANE) farHouse(g, ...house);
          fill(g, near, "M-330 1V-1C-260 -4 -180 -14 -90 -29C-60 -33 -40 -36 -20 -36C20 -36 60 -20 110 1Z");
          farHouse(g, 176, -4, 50, 50);
        });
        veil(g, 60, -4, 90, 10, 0.7);
        street(g);
        shade(g, 118, -0.6, 46);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          // Down there somebody else comes to the door, and looks whether there is anybody with a free hand.
          const opens = smooth((s - 3) / 1.2) * (1 - smooth((s - 14) / 1.2));
          const [x, foot] = [LANE[2][0] + LANE[2][2] * 0.16, LANE[2][1]];
          faintly(g, opens, () => fill(g, hint(light ? ink.OCHRE : ink.LAMP, 0.42), `M${x} ${foot}v-17q5 -4 10 0v17Z`));
          fill(g, near, `M${x} ${foot}v-17q${2.4 * (1 - opens)} -2 ${10 - 7 * opens} ${-1.4 + 2.4 * opens}v${17.4 - 1 * opens}Z`);
          if (opens > 0.5) faintly(g, smooth((opens - 0.5) * 2), () => fill(g, near, `M${x + 5} ${foot}v-8q0 -2.4 1.6 -2.4a2 2 0 1 1 1.6 0q1.4 .4 1.4 2.4v8Z`));
        });

        /** Whether they hold each other's key, and how much spring there is. */
        const holds = s < WOUND ? 1 : s < APART ? 1 - smooth((s - WOUND) / (APART - WOUND)) : smooth((s - REACHES) / (HOLDS - REACHES));
        const winding = (s + ROUND - HOLDS) % ROUND;
        const up = winding < WOUND + ROUND - HOLDS ? 0.15 + 0.85 * (winding / (WOUND + ROUND - HOLDS)) : 1 - 0.85 * smooth((s - SAGS) / (HOLDS - SAGS));
        const back = smooth((s - WOUND) / 1.4) * (1 - smooth((s - REACHES + 0.3) / 1.3));
        const bow = smooth((s - BOWS) / 0.7) * (1 - smooth((s - UPRIGHT + 0.7) / 0.8));
        // In turns the one or the other has been given one turn too many.
        const tooFar = Math.floor(t / ROUND) % 2 === 0 ? him : her;
        const turnedNow = TAU * smooth((s - TURNS) / (IS_ROUND - TURNS));
        const walks = s > TURNS && s < IS_ROUND ? Math.sin((s - TURNS) * 15) : 0;
        const trembles = Math.min(1, smooth((s - TREMBLES) / 0.4) * (1 - smooth((s - IS_ROUND) / 0.5)));
        const moving = s > WOUND && s < APART + 0.3 ? Math.sin((s - WOUND) * 10) : s > REACHES - 0.3 && s < REACHES + 1 ? Math.sin((s - REACHES + 0.3) * 10) : 0;
        // A click for every half turn: it goes quickly, and rests.
        const clicks = winding * 0.95;
        const wound = holds > 0.99 ? Math.PI * (Math.floor(clicks) + smooth((clicks % 1) * 1.7)) : 0;
        const pulls = holds > 0.99 ? Math.sin(Math.PI * smooth((clicks % 1) * 1.7)) : 0;

        const stance = (who: TinPerson, to: 1 | -1, x: number): Stance => {
          const isIt = who === tooFar;
          return {
            x: x - to * STEPS_BACK * back + (isIt ? 0.7 * trembles * Math.sin(s * 50) : 0),
            up,
            close: holds,
            leans: to * (0.02 * holds + 0.34 * bow + 0.06 * (1 - up)) + 0.012 * often(20, to) + (isIt ? 0.03 * trembles * Math.sin(s * 43) : 0),
            turned: isIt ? to * turnedNow : 0,
            steps: moving + (isIt ? walks : 0),
          };
        };
        const [his, hersNow] = [stance(him, 1, HIS), stance(her, -1, HERS)];

        /** An arm that goes round the other one to the key, or hangs down, or is held up in surprise. */
        const arm = (who: TinPerson, own: Stance, to: 1 | -1, other: Stance) => {
          const shoulder = placeOn(own, to * 8.4, -50);
          const handle = placeOn(other, to * 17.6, KEY_AT + 2.6 * pulls * to);
          const hangs = placeOn(own, to * (15 - 3 * bow), -26);
          const wonders = who === tooFar ? 0 : trembles;
          const hand = reachOf(shoulder, mix(mix(hangs, placeOn(own, to * 17, -47), wonders), handle, holds), 2 * HALF);
          return { shoulder, hand, bend: elbow(shoulder, hand, HALF, mix([-0.9 * to, 0.3], [0.16 * to, 1], holds)), colour: who.lacquer.shade, skin: who.skin };
        };
        const [hisArm, herArm] = [arm(him, his, 1, hersNow), arm(her, hersNow, -1, his)];
        const reach = (h: typeof hisArm) => {
          limb(g, h.colour, 5.4, h.shoulder, h.bend, h.hand);
          mitten(g, h.skin, ...h.hand, Math.atan2(h.hand[1] - h.bend[1], h.hand[0] - h.bend[0]), 1.1);
        };
        const face = (who: TinPerson, own: Stance, to: 1 | -1, asks: number) => {
          // As long as they hold each other their eyes are shut, and with the last turn they are wide awake.
          const isAway = (s < WOUND ? 1 : smooth((s - SAGS - 0.5) / 0.3)) * (1 - smooth((s - WOUND + 0.9) / 0.3) * (s < SAGS ? 1 : 0));
          const eyes = Math.min(1 - isAway, blinks(t + (to > 0 ? 0 : 7), 8));
          at(g, ...placeOn(own, 0, CHIN + 2), own.leans + to * 0.09 * (1 - up), 1.3, () =>
            tinHead(g, who, { gaze: [to * 0.95, 0.75 * (1 - up) + 0.4 * bow], open: eyes, isMerry: isAway > 0.9, laughs: Math.max(asks, 0.5 * holds), says: 0.5 * trembles, brows: 1.3 * trembles + 0.5 * holds, turned: own.turned }));
        };
        // Good morning. And how is the spring?
        const says = (from: number) => (s > from && s < from + 1.5 ? Math.abs(Math.sin((s - from) * 6.3)) : 0);

        /** The other arm, on the far side of the body: it is behind the other one, or hangs. */
        const farArm = (who: TinPerson, own: Stance, to: 1 | -1) => {
          const shoulder = placeOn(own, -to * 8, -52);
          const hand = mix(placeOn(own, -to * (18 - 4 * bow), -30 - 8 * (who === tooFar ? 0 : trembles)), placeOn(own, to * 4, -40), holds);
          limb(g, who.lacquer.shade, 5.4, shoulder, elbow(shoulder, hand, 13, [-to, 0.3]), hand);
          mitten(g, who.skin, ...hand, Math.PI / 2, 1);
        };

        // Her arm goes round behind him, and his round her in front.
        const herHolds = holds > 0.22;
        if (herHolds) limb(g, herArm.colour, 5.4, herArm.shoulder, herArm.bend, herArm.hand);
        farArm(him, his, 1);
        body(g, him, 1, his, wound, () => {
          if (herHolds) mitten(g, her.skin, ...herArm.hand, Math.PI + 0.1, 1.1);
        });
        face(him, his, 1, says(1.4));
        farArm(her, hersNow, -1);
        body(g, her, -1, hersNow, wound);
        face(her, hersNow, -1, says(3.4));
        if (!herHolds) reach(herArm);
        reach(hisArm);

        // It whirrs when they bow, and rattles when it was too much.
        const [x, y] = placeOn(tooFar === him ? his : hersNow, 0, CHIN - 34);
        faintly(g, trembles, () => {
          for (const side of [-1, 1]) line(g, tone(light ? 0.7 : 0.8, ink.RUBY), 1.4, `M${x + side * 21} ${y + 12}l${side * 3.6} -2.6l${side * -0.6} -4l${side * 4} -2.4`);
        });
      },
    },
  };
};
