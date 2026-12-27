import type { MakeOwnPage } from "../../costume";
import { elbow, reachOf } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { ticking, townTime } from "../things";
import { woundUp } from "./woundUp";

/** The great dial, seen from behind. */
const GREAT = { x: 70, y: -48, r: 50 };
/** The table, the small pan on its flame, the cup for what is done, the basket for what is not. */
const TABLE = -25;
const [CUP, PAN, BASKET] = [147, 120, 207] as const;
const HIM = { x: 172, seat: -20, chin: -55 };
/** Both halves of an arm of his. */
const HALF = 17;
/** At second 0 the hand is at the top, and the egg is out. Then the next one goes in, and what is done is eaten, but the eyes stay where they are. */
const [IN_THE_CUP, FETCHES, OUT_OF_IT, ON_THE_SPOON, NEXT_IN, OPENS, EMPTY, CLEARED, TAKES_OUT] = [3, 4.8, 5.5, 6.9, 8.5, 11, 44, 48, 57.6];
/** Where the spoon is held so that the other hand can lay the next one on it. */
const OFFERED: Place = [134, -47];
/** The town on the other side of the glass, and the windows in it. */
const ROOFS = "M10 4V-32L22 -41L33 -32V-52L38 -71L43 -52V-30H47V-39H52V-31L61 -37L74 -27V-32L85 -41L97 -32V-40H102V-30L122 -20V4Z";
const WINDOWS = "M19.6 -31h5v6h-5ZM36.2 -50h3.8v6h-3.8ZM58.6 -30h5v6h-5ZM82.6 -33h5v6h-5Z";
/** Two of the bars in the dial are almost level, this far round from the top. */
const BAR = (2.5 / 12) * TAU;
/** How long the pigeon takes from one seat to the next. */
const FLIES = 1.6;
/** How much the spoon leans when it stands in the pan. */
const LEANS = 0.7;
/** Three times he makes the flame smaller. */
const BLOWS = [15, 35, 53] as const;

/** Status: the keeper of the great clock sits up there behind the dial and boils his egg by the largest clock in the world. */
export const eggByTheGreatClock: MakeOwnPage = (look) => {
  const kit = woundUp(look);
  const { ink, light, tone, pick, cloths, plate, disc, floor, shade, shine, wheel, faintly, pale, near, dusk, behind, wood, woodDark, brass, brassLight, steel, steelDark, white, skins, head, arm, shoe, dark, rim } = kit;
  const keeper: Head = { skin: skins.fair, hair: "bald", ink: pick("#c9c2c0", "#a9a3a6"), whiskers: pick("#d9d2ce", "#b8b2b2") };
  const shell = pick("#f3dcc0", "#dcc3a5");
  const copper = pick("#c98058", "#b06f50");
  const round = `M${GREAT.x - GREAT.r} ${GREAT.y}a${GREAT.r} ${GREAT.r} 0 1 0 ${2 * GREAT.r} 0a${GREAT.r} ${GREAT.r} 0 1 0 ${-2 * GREAT.r} 0Z`;

  /** Where a pigeon sits outside at this time: how far it has turned from the top, and how far it is from the middle. On the hour hand, else on the minute hand, and when both are too steep or hang down on an iron bar; and never where the other hand comes down on its head. */
  const seatAt = (hour: number, minute: number) => {
    const fromTheTop = (turn: number) => Math.atan2(Math.sin(turn), Math.cos(turn));
    const [slow, quick] = [fromTheTop(-hour), fromTheTop(-minute)];
    const seats = [[slow, 0.4], [quick, 0.42], [-BAR, 0.5], [BAR, 0.5]] as const;
    return seats.find(([turn]) => Math.abs(Math.sin(turn)) > 0.62 && Math.abs(turn) < 1.65 && [slow, quick].every((other) => {
      const above = Math.abs(turn) - Math.abs(other);
      return turn * other < 0 || above <= 0 || above > 0.95;
    })) ?? seats[3];
  };
  /** Whoever sits there. It flies over when its seat gets too steep, and when the thin hand comes by it lets it pass. */
  const pigeon = (g: Pen, hour: number, minute: number, t: number) => {
    const placeOf = ([turn, share]: readonly [number, number]): Place => [GREAT.x + GREAT.r * share * Math.sin(turn), GREAT.y - GREAT.r * share * Math.cos(turn) - 1.9];
    const ago = (seconds: number) => seatAt(hour - (seconds / 43200) * TAU, minute - (seconds / 3600) * TAU);
    const isSame = (a: readonly [number, number], b: readonly [number, number]) => a[1] === b[1] && a[0] * b[0] > 0;
    const seat = ago(0);
    let since = FLIES;
    if (!isSame(ago(FLIES), seat)) for (let step = FLIES / 2; step > 0.01; step /= 2) since += isSame(ago(since), seat) ? step : -step;
    const lands = smooth(since / FLIES);
    const [x, y] = mix(placeOf(ago(FLIES)), placeOf(seat), lands);
    const up = Math.max(smooth((Math.cos((-t / 60) * TAU - seat[0]) - 0.9) / 0.08), Math.sin(Math.PI * lands));
    const looks = Math.max(-1, Math.min(1, -14 * (Math.sin((t / 60) * TAU * 4) + 0.2)));
    const nods = Math.max(0, Math.sin((t / 60) * TAU * 24)) ** 6;
    const [coat, breast, foot] = light ? [tone(0.8, ink.SLATE), tone(0.42, ink.SLATE), "#c98a7c"] : [tone(0.9, [92, 104, 146]), tone(0.9, [140, 152, 192]), "#9c706a"];
    at(g, x, y - 9 * up, 0, 1.1, () => {
      g.scale(looks, 1);
      if (up < 0.5) line(g, foot, 0.9, "M-1 0V-2M1.4 0V-2");
      fill(g, coat, "M-4 -5.6L-13 -2.6L-12 -5.4L-3 -8.6Z");
      oval(g, breast, 0.4, -5.6, 6, 4.2, -0.24);
      fill(g, coat, "M3 -8.6C-1 -10.6 -7 -7.4 -9 -3.4C-4 -1.8 2 -3 3 -8.6Z");
      if (up > 0.02) at(g, -1, -8, -0.5 * Math.sin(t * 22) * up, 1, () => fill(g, coat, `M-3 1C-6 ${-5 * up} -7 ${-10 * up} -5 ${-13 * up}C1 ${-10 * up} 4 ${-4 * up} 3 1Z`));
      at(g, 5 + 1.6 * nods, -10.4 + 0.5 * nods, 0, 1, () => {
        fill(g, breast, "M-4 5C-4.4 1 -3 -1 -2 -1H2.4Q2.6 2.4 1 5Z");
        oval(g, coat, 0.4, -0.8, 2.9, 2.7);
        fill(g, foot, "M2.8 -1.4L6 -.2L2.8 .4Z");
        oval(g, "#ffffff", 1.1, -1.4, 0.7);
      });
    });
  };
  /** One of his arms, with a line round it: at times one of them is before the other, or before his coat. */
  const sleeve = (g: Pen, from: Place, to: Place, bends: Place) => {
    const joint = elbow(from, to, HALF, bends);
    line(g, rim, 8.4, `M${from}L${joint}L${mix(to, joint, 4 / HALF)}`);
    arm(g, cloths.blue.shade, 7, skins.fair, from, joint, to);
  };
  /** An egg, 10 high, its foot at 0, 0. What is done has its hat off, `eaten` from 0 to 1. */
  const egg = (g: Pen, eaten = 0) => {
    const whole = "M-4.2 -4.4C-4.2 -8.2 -2 -11 0 -11C2 -11 4.2 -8.2 4.2 -4.4C4.2 -1.6 2.4 0 0 0C-2.4 0 -4.2 -1.6 -4.2 -4.4Z";
    if (eaten <= 0) return plate(g, shell, whole, 0.6);
    g.save();
    g.clip(new Path2D("M-6 -7.6L-3 -6.6L-1 -7.8L1.4 -6.6L3 -7.8L6 -6.8V2H-6Z"));
    plate(g, shell, whole, 0.6);
    g.restore();
    oval(g, white, 0, -7, 3.5, 1.1);
    oval(g, pick("#f2b63e", "#d8a243"), 0, -7 + 0.4 * eaten, 2.2 * (1 - eaten * 0.7), 0.8);
  };
  const eggCup = (g: Pen) => plate(g, cloths.blue.cloth, "M-4.8 -5.4H4.8Q4.6 -1 1.4 -.4L1.2 2.6L3.8 4H-3.8L-1.2 2.6L-1.4 -.4Q-4.6 -1 -4.8 -5.4Z", 0.6);
  const spoon = (g: Pen, x: number, y: number, turn: number) => at(g, x, y, turn, 1, () => {
    line(g, steelDark, 1.7, "M0 0L-15 0");
    oval(g, steelDark, -18.4, 0, 4.6, 2.9);
    oval(g, steel, -18.4, -0.4, 3.6, 2);
  });

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // Milk glass between iron bars; the light of the street comes through it.
          fill(g, light ? tone(0.07, ink.SLATE) : tone(0.26, [150, 164, 214]), round);
          dusk(g, round, [GREAT.y - GREAT.r, 0]);
          // Out there are the roofs over which it goes, and one sees them from behind it.
          g.save();
          g.clip(new Path2D(round));
          fill(g, light ? tone(0.36, ink.SLATE) : tone(0.7, [24, 28, 48]), ROOFS);
          fill(g, light ? "#f7f9fd" : tone(0.66, [244, 200, 120]), WINDOWS);
          g.restore();
          line(g, near, 5, round);
          line(g, pale, 1.2, [0.42, 0.72].map((share) => `M${GREAT.x - GREAT.r * share} ${GREAT.y}a${GREAT.r * share} ${GREAT.r * share} 0 1 0 ${2 * GREAT.r * share} 0a${GREAT.r * share} ${GREAT.r * share} 0 1 0 ${-2 * GREAT.r * share} 0`).join(""));
          g.fillStyle = light ? tone(0.46, ink.SLATE) : tone(0.7, [156, 168, 214]);
          g.font = "600 13px Georgia, serif";
          g.textAlign = "center";
          g.textBaseline = "middle";
          for (let i = 1; i <= 12; i++) {
            const a = -(i / 12) * TAU;
            const place: Place = [GREAT.x + GREAT.r * 0.85 * Math.sin(a), GREAT.y - GREAT.r * 0.85 * Math.cos(a)];
            // Whoever lives behind it reads it the other way round.
            g.save();
            g.translate(...place);
            g.scale(-1, 1);
            g.fillText(`${i}`, 0, 0.6);
            g.restore();
            const b = ((i + 0.5) / 12) * TAU;
            line(g, pale, 1.6, `M${GREAT.x + GREAT.r * 0.24 * Math.sin(b)} ${GREAT.y - GREAT.r * 0.24 * Math.cos(b)}L${GREAT.x + GREAT.r * 0.72 * Math.sin(b)} ${GREAT.y - GREAT.r * 0.72 * Math.cos(b)}`);
          }
        }, [-330, 300]);
        floor(g);
        shade(g, 142, -0.6, 84);
        shine(g, PAN, TABLE - 5, 56);
        plate(g, wood, `M88 0L90 ${TABLE + 4}H96L93 0ZM150 0L147 ${TABLE + 4}H153L155 0Z`, 0.8);
        plate(g, wood, `M80 ${TABLE + 4}V${TABLE}H160V${TABLE + 4}Z`, 0.9);
        line(g, woodDark, 0.8, `M84 ${TABLE + 2.2}H112M120 ${TABLE + 2.2}H154`);
        // The burner, and the ring the pan stands on.
        plate(g, brass, `M${PAN - 5} ${TABLE}V${TABLE - 3}H${PAN + 5}V${TABLE}Z`, 0.7);
        line(g, steelDark, 1.4, `M${PAN - 9} ${TABLE}L${PAN - 7} ${TABLE - 10}H${PAN + 7}L${PAN + 9} ${TABLE}`);
        // His stool, and beside it the basket.
        plate(g, wood, `M${HIM.x - 6} 0L${HIM.x - 4} ${HIM.seat}H${HIM.x + 14}L${HIM.x + 16} 0H${HIM.x + 12}L${HIM.x + 10} ${HIM.seat + 4}H${HIM.x}L${HIM.x - 2} 0Z`, 0.8);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // What one sees of the hands is their shadow on the glass, and they go the other way.
          const { hour, minute } = townTime(look);
          const shadow = tone(light ? 0.34 : 0.62, light ? ink.SLATE : [22, 26, 44]);
          pigeon(g, hour, minute, t);
          for (const [turn, long, wide] of [[-hour, 0.5, 5], [-minute, 0.74, 3.4], [(-ticking(t) / 60) * TAU, 0.8, 1.5]] as const) at(g, GREAT.x, GREAT.y, turn, 1, () => line(g, shadow, wide, `M0 ${wide > 3 ? 6 : 12}V${-GREAT.r * long}`));
          oval(g, shadow, GREAT.x, GREAT.y, 5);
          // The works that drive it: large slow wheels, somewhere in the dark.
          for (const [x, y, teeth, turn] of [[-66, -34, 40, 2], [-116.6, -60, 20, -4], [-116, -14, 16, -5]] as const) wheel(g, x, y, { teeth, m: 1.9, arms: teeth > 20 ? 5 : 4, turn: (t / 60) * TAU * turn, colour: teeth > 30 ? pale : near, width: 0.01 });
        }, [-330, 300]);

        const blows = momentOf(t, BLOWS, 1.5, 0.35);
        const breathesIn = momentOf(t, BLOWS.map((when) => when - 1), 0.7, 0.4);
        // Right after he has blown it is small, and until the next time it has grown again.
        const last = Math.min(...BLOWS.map((when) => (t - when + 60) % 60));
        const burnsHigh = 0.7 + 0.5 * smooth((last - 2) / 14);
        const flame = burnsHigh * (1 - 0.45 * blows) + 0.06 * often(80);
        at(g, PAN, TABLE - 3, 0, 1, () => {
          g.transform(1, 0, -0.5 * blows, 1, 0, 0);
          fill(g, pick("#f3a03c", "#ffb14e"), `M-3 0C-5 -3 -1.4 -4 0 ${-7.4 * flame}C1.4 -4 5 -3 3 0Z`);
          fill(g, pick("#ffe08a", "#fff0b4"), `M-1.5 0C-2.4 -1.6 -.8 -2.4 0 ${-4 * flame}C.8 -2.4 2.4 -1.6 1.5 0Z`);
        });

        // ── The egg in the pan, the one on the spoon, and the one in the cup ──
        const isBoiling = t > NEXT_IN && t < TAKES_OUT;
        const knocks = Math.abs(Math.sin((t / 60) * TAU * 38)) * smooth((t - NEXT_IN - 1) / 4);
        if (isBoiling) at(g, PAN + 1.6 * often(38), TABLE - 13.4 - 1.6 * knocks, 0.16 * often(19), 1, () => egg(g));

        const outOf = waypoints([[TAKES_OUT, PAN, TABLE - 13], [58.8, PAN + 2, -56], [60, PAN + 2, -58]]);
        const intoCup = waypoints([[0, PAN + 2, -58], [0.9, PAN + 2, -58], [IN_THE_CUP - 0.4, CUP, TABLE - 9], [IN_THE_CUP, CUP, TABLE - 7.4]]);
        const fresh = waypoints([[FETCHES, BASKET - 6.6, -9.6], [OUT_OF_IT, BASKET - 13, -27], [ON_THE_SPOON, ...OFFERED], [ON_THE_SPOON + 0.3, ...OFFERED], [NEXT_IN - 0.6, PAN + 3, -53], [NEXT_IN, PAN, TABLE - 13.4]]);
        const onSpoon = t >= TAKES_OUT ? outOf(t) : t < IN_THE_CUP ? intoCup(t) : null;
        // It takes the next one, lets it down into the pan and comes out again without it.
        const bowl = waypoints([[OUT_OF_IT, ...OFFERED], [ON_THE_SPOON + 0.3, ...OFFERED], [NEXT_IN - 0.6, PAN + 3, -53], [NEXT_IN, PAN, TABLE - 13], [NEXT_IN + 0.2, PAN, TABLE - 13], [NEXT_IN + 0.9, PAN + 4, -56]]);
        const serves = momentOf(t, [OUT_OF_IT - 0.8], NEXT_IN - OUT_OF_IT + 1.5, 0.8);

        const bends = momentOf(t, [ON_THE_SPOON - 1], NEXT_IN - ON_THE_SPOON + 1.1, 0.9);
        const [x, chin] = [HIM.x - 3 * blows - 7 * bends, HIM.chin + 0.3 * often(14) + 2 * blows];
        const works = momentOf(t, [FETCHES - 0.8], ON_THE_SPOON - FETCHES + 1, 0.7);
        // The spoon hand: in the air, at the egg, and between the two at his mouth.
        const bite = eatsAt(t);
        // Before the first bite it takes the hat off.
        const dips = momentOf(t, [OPENS - 0.5, ...BITES.map((when) => when - 1.5)], 0.7, 0.4);
        const waits: Place = [147, -53 + often(12)];
        // All of its ways lie to the left of the shoulder, so that the elbow always hangs down.
        let spoonHand = mix(mix(waits, [CUP + 12, TABLE - 21], dips), [x - 13.5, chin + 9.4], bite);
        let turn = 0.5 - 1.1 * dips + 1.7 * bite;
        if (onSpoon) {
          const comes = t >= TAKES_OUT - 0.01 ? 1 : 1 - smooth((t - IN_THE_CUP + 0.5) / 0.5);
          // In the pan it stands on its bowl, for the handle goes over the rim.
          const leans = t >= TAKES_OUT - 0.01 ? LEANS * (1 - smooth((t - TAKES_OUT - 0.5) / 0.7)) : 0;
          spoonHand = [onSpoon[0] + 18.4 * Math.cos(leans), onSpoon[1] + 2 - 18.4 * Math.sin(leans)];
          turn = -leans + 0.1 * (1 - comes);
        } else if (t > TAKES_OUT - 1) {
          const k = smooth((t - TAKES_OUT + 1) / 1);
          spoonHand = mix(mix(spoonHand, [PAN + 21, TABLE - 46], smooth(2 * k)), [PAN + 18.4 * Math.cos(LEANS), TABLE - 11 - 18.4 * Math.sin(LEANS)], smooth(2 * k - 1));
          turn = turn * (1 - k) - LEANS * k;
        } else if (t < IN_THE_CUP + 0.9) {
          const k = smooth((t - IN_THE_CUP) / 0.9);
          spoonHand = mix([CUP + 18, TABLE - 5.4], spoonHand, k);
          turn *= k;
        } else if (serves > 0) {
          const leans = LEANS * momentOf(t, [NEXT_IN - 0.6], 0.8, 0.6);
          spoonHand = mix(spoonHand, [bowl(t)[0] + 18.4 * Math.cos(leans), bowl(t)[1] + 2 - 18.4 * Math.sin(leans)], serves);
          turn = turn * (1 - serves) - leans * serves;
        }
        // Spoon and egg go down into the pan behind its rim, and come up again there.
        const isInPan = (t >= TAKES_OUT - 0.5 && t < 58.8) || (t >= NEXT_IN - 0.4 && t < NEXT_IN + 0.8);
        const takes = () => {
          spoon(g, spoonHand[0], spoonHand[1], turn);
          if (onSpoon) at(g, onSpoon[0], onSpoon[1], 0.05 * often(20), 1, () => egg(g));
          if (t >= ON_THE_SPOON && t <= NEXT_IN) at(g, ...fresh(t), 0, 1, () => egg(g));
        };
        if (isInPan) {
          // The bowl is not seen below the pan.
          g.save();
          g.clip(new Path2D(`M0 -120H300V${TABLE - 11}H0Z`));
          takes();
          g.restore();
        }

        // The pan is of copper, and the handle is for him.
        const lid = `M${PAN - 12} ${TABLE - 19}H${PAN + 12}Q${PAN + 11.4} ${TABLE - 11} ${PAN + 8.6} ${TABLE - 10}H${PAN - 8.6}Q${PAN - 11.4} ${TABLE - 11} ${PAN - 12} ${TABLE - 19}Z`;
        line(g, dark, 2.4, `M${PAN - 12} ${TABLE - 17}L${PAN - 24} ${TABLE - 19.6}`);
        plate(g, copper, lid, 0.8);
        line(g, brassLight, 1.2, `M${PAN - 9} ${TABLE - 16.6}Q${PAN - 8.8} ${TABLE - 13} ${PAN - 7} ${TABLE - 12}`);
        for (const i of [0, 1, 2]) {
          const u = (t / 5 + i / 3) % 1;
          faintly(g, 0.75 * Math.sin(Math.PI * u), () => line(g, tone(light ? 0.26 : 0.5, ink.SLATE), 1.7, `M${PAN - 6 + i * 6 - 8 * blows * u} ${TABLE - 23 - 17 * u}q3 -3.4 0 -6.4t0 -6.4`));
        }
        const eaten = t < OPENS || t > CLEARED ? 0 : 0.05 + 0.95 * smooth((t - OPENS) / (EMPTY - OPENS));
        const cleared = smooth((t - CLEARED + 1.6) / 1.4);
        if (t >= IN_THE_CUP && t < CLEARED) at(g, CUP, TABLE - 7.4 + 3 * cleared, 0, 1 - 0.9 * cleared, () => egg(g, eaten));
        // Its hat comes off, and lies beside the cup.
        const off = smooth((t - OPENS) / 0.5);
        const hat = mix([CUP, TABLE - 14.4], [CUP - 11, TABLE], off);
        if (t >= OPENS) faintly(g, 1 - cleared, () => at(g, hat[0], hat[1] - 5 * Math.sin(Math.PI * off), -0.5 * Math.sin(Math.PI * off), 1, () => plate(g, shell, "M-3.6 0C-3 -4.6 3 -4.6 3.6 0Z", 0.6)));

        // ── He himself ──
        // The next one comes up from among the others.
        if (t > FETCHES && t < OUT_OF_IT) at(g, ...fresh(t), 0, 1, () => egg(g));
        plate(g, pick("#d8b27e", "#a98a62"), `M${BASKET - 13} -14H${BASKET + 13}L${BASKET + 10} 0H${BASKET - 10}Z`, 0.8);
        line(g, pick("#b98f5c", "#86694a"), 1, `M${BASKET - 12} -9.6H${BASKET + 12}M${BASKET - 11} -5H${BASKET + 11}`);
        for (const [dx, dy] of [[-6.6, -11], [1, -12.4], [7.6, -10.6]]) at(g, BASKET + dx, dy + 1.4, 0.04 * dx, 0.92, () => egg(g));
        fill(g, cloths.linen.cloth, `M${BASKET - 13} -14Q${BASKET - 4} -9.4 ${BASKET + 4} -12.6T${BASKET + 13} -14V-10Q${BASKET + 4} -6.6 ${BASKET - 13} -10Z`);
        const coat = cloths.blue;
        for (const dx of [6, 0]) {
          line(g, cloths.iron.cloth, 7, `M${HIM.x + 5} ${HIM.seat - 3}L${HIM.x - 13 + dx} ${HIM.seat - 2.4}L${HIM.x - 13 + dx} -5`);
          shoe(g, dark, HIM.x - 12 + dx, 0, -1, dx ? 0 : 0.14 * Math.max(0, often(30)));
        }
        fill(g, coat.cloth, `M${HIM.x - 8} ${HIM.seat}C${HIM.x - 14} -34 ${x - 14} -47 ${x - 7} ${chin + 1}H${x + 9}C${x + 17} -48 ${HIM.x + 18} -34 ${HIM.x + 13} ${HIM.seat}Z`);
        // The napkin has been tied on for a long time.
        plate(g, white, `M${x - 5.6} ${chin + 2.8}Q${x + 1} ${chin + 6} ${x + 8} ${chin + 2.6}L${x + 5} ${chin + 21}Q${x - 1} ${chin + 23} ${x - 7} ${chin + 20.4}Z`, 0.6);
        for (const y of [0, 7]) oval(g, brass, HIM.x + 8, -30 - y, 1.3);

        const upThere: Place = [-0.95, -0.85];
        const atWork = Math.max(momentOf(t, [FETCHES - 0.4], NEXT_IN - FETCHES + 0.4, 0.4), blows, breathesIn);
        const gaze = mix(upThere, [-0.95, 0.8], atWork);
        at(g, x - 1, chin, -0.06 - 0.08 * blows + 0.05 * breathesIn, 1.24, () => {
          head(g, keeper, { gaze, open: blinks(t, 4.6), says: Math.max(0.55 * blows, eatsAt(t) * 0.8), brows: 1.4 * (1 - atWork), fullCheek: 1.2 * breathesIn + 0.01 });
          plate(g, coat.cloth, "M-9.4 -15C-12 -21 -9 -25 0 -25C9 -25 12 -21 9.4 -15Q0 -17.6 -9.4 -15Z", 0.8);
          fill(g, dark, "M-10.6 -14.6Q-4 -17 6 -15.8Q-1 -12.4 -10.6 -14.6Z");
          disc(g, brass, -1.4, -19.6, 2, 0.5);
        });

        const shoulder: Place = [x - 11, chin + 9];
        if (!isInPan) takes();
        at(g, CUP, TABLE - 4, 0, 1, () => eggCup(g));
        sleeve(g, shoulder, spoonHand, [0.1, 1]);

        // The other hand lies on his knee, but for the one time it is needed.
        const lies: Place = [HIM.x - 6, HIM.seat - 6];
        const far: Place = [x + 12, chin + 10];
        const comesWith = fresh(Math.min(t, ON_THE_SPOON));
        const otherHand = reachOf(far, mix(lies, [comesWith[0] + 4, comesWith[1] - 7], works), 2 * HALF);
        if (t >= OUT_OF_IT && t < ON_THE_SPOON) at(g, ...fresh(t), 0, 1, () => egg(g));
        sleeve(g, far, otherHand, [1, 0.6]);
      },
    },
  };
};

/** When he puts the spoon into his mouth, and how far it is there. */
const BITES = [19, 23.6, 28.4, 40, 43.6] as const;
const eatsAt = (t: number) => momentOf(t, BITES, 0.8, 0.45);
