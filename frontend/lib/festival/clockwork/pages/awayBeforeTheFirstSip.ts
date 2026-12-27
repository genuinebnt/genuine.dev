import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { tinFolk, type TinMood, type TinPerson } from "./tinFolk";
import { woundUp } from "./woundUp";

/** Four cups in the minute. A page opens when one has just gone. */
const ROUND = 15;
const COUNTER = -27;
/** Where the four of the machine stand behind the counter, and where the cup stops before the guest. */
const [POURS, SUGARS, STIRS, CLEARS, STOPS] = [40, 72, 104, 137, 164];
/** What happens to a cup: it comes, is poured, gets its sugar, is stirred, stands before him, he puts out his hand, and it is taken from him. */
const [COMES, IS_POURED, IS_SWEET, IS_STIRRED, IS_THERE, HE_REACHES, TAKEN] = [0.4, 3.6, 6, 8.8, 10.4, 11.2, 12.7];
/** And then, in seconds after that: it is at the lips of the fourth, he has drunk it, it is back on its saucer, and it is cleared away. */
const [AT_HIS_LIPS, IS_DRUNK, IS_BACK, CLEARED, IS_GONE] = [0.7, 4, 4.7, 7.2, 8.4];
/** The pressure of the boiler, and the mouth of its chimney. */
const [GAUGE, CHIMNEY] = [{ x: 90, y: -92.6 }, { x: 11, y: -79 }];
const GUEST = { x: 197, seat: -22, chin: -55, half: 15.4 };

/** Topics: the automatic café. One pours, one puts in the sugar, one stirs, and the fourth one tastes it, to the last drop. He gives back the cup. The guest has his mouth open and one hand in the air. */
export const awayBeforeTheFirstSip: MakeOwnPage = (look) => {
  const kit = woundUp(look);
  const { ink, light, tone, pick, cloths, plate, disc, street, shade, shine, falls, glass, burns, rivets, pale, near, window: farLamp, behind, veil, faintly, wood, woodDark, brass, brassDark, steelDark, white, skins, head, arm, shoe, dark } = kit;
  const { tinHead, limb, mitten, buttons } = tinFolk(kit);
  const guest: Head = { skin: skins.tan, hair: "short", ink: pick("#4a3630", "#372a28") };
  /** `low` is how much smaller than the fourth each of them is, and `half` is half of an arm: he is the one who reaches over the counter. */
  const waiters: readonly (TinPerson & { low: number; half: number })[] = [
    { skin: skins.fair, hair: pick("#b7673f", "#a2603f"), lacquer: cloths.blue, hat: "paper", moustache: pick("#b7673f", "#a2603f"), low: 0, half: 9.6 },
    { skin: skins.brown, hair: pick("#46322e", "#2e2324"), lacquer: cloths.rose, hat: "bonnet", ofHat: cloths.linen, lashes: true, low: 5, half: 9.6 },
    { skin: skins.dark, hair: pick("#3a2c30", "#211a20"), lacquer: cloths.green, hat: "paper", low: 2, half: 9.6 },
    { skin: skins.warm, hair: pick("#4a3630", "#372a28"), lacquer: cloths.ruby, hat: "painted", moustache: pick("#4a3630", "#372a28"), low: -2, half: 12.6 },
  ];
  const [coffee, copper, copperDark] = [pick("#7b4b34", "#5a392b"), pick("#d08a5e", "#a5694a"), pick("#a9663f", "#7d4c37")];

  const saucer = (g: Pen) => plate(g, white, "M-8.4 -1.4H8.4L5.6 .4H-5.6Z", 0.6);
  const cup = (g: Pen, full: number) => {
    line(g, white, 1.7, "M5 -7.6q4.4 -.6 3.6 2.4q-.8 2.4 -4.4 2");
    plate(g, white, "M-6 -9.6H6Q5.8 -2.4 2.6 -1.2H-2.6Q-5.8 -2.4 -6 -9.6Z", 0.7);
    if (full > 0) fill(g, coffee, `M-5 -9.4H5L${4.9 - 0.4 * full} ${-9.4 + 1.9 * full}H${-4.9 + 0.4 * full}Z`);
    line(g, cloths.blue.cloth, 0.9, "M-5.4 -6H5.4");
  };
  /** Steam over the cup. */
  const steam = (g: Pen, t: number, much: number) => {
    for (const i of [0, 1]) {
      const u = (t / 3.75 + i * 0.5) % 1;
      faintly(g, much * 0.7 * Math.sin(Math.PI * u), () => line(g, tone(light ? 0.3 : 0.5, ink.SLATE), 1.5, `M${-2 + i * 4} ${-11 - 9 * u}q2.6 -2.6 0 -5t0 -5`));
    }
  };
  /** An arm of one of the four, from its shoulder to where it has work. */
  const reach = (g: Pen, who: (typeof waiters)[number], x: number, side: 1 | -1, hand: Place, bends: Place = [side * 0.5, 1], turn = side < 0 ? Math.PI : 0) => {
    const shoulder: Place = [x + side * 8.6, who.low - 47];
    limb(g, who.lacquer.shade, 4.4, shoulder, elbow(shoulder, hand, who.half, bends), hand);
    mitten(g, who.skin, ...hand, turn, 0.95);
  };
  /** One of the four, from the counter up, with the arm that has nothing to do. */
  const waiter = (g: Pen, x: number, who: (typeof waiters)[number], turn: number, mood: TinMood) => {
    const { cloth, shade: dim } = who.lacquer;
    reach(g, who, x, -1, [x - 9.6, COUNTER - 2.6]);
    g.save();
    g.translate(0, who.low);
    plate(g, white, `M${x - 10.4} ${COUNTER + 4}C${x - 11.6} -40 ${x - 10.6} -49 ${x - 6.4} -52H${x + 6.4}C${x + 10.6} -49 ${x + 11.6} -40 ${x + 10.4} ${COUNTER + 4}Z`, 0.8);
    plate(g, cloth, `M${x - 10.4} ${COUNTER + 4}C${x - 11.4} -40 ${x - 10.4} -48 ${x - 6.8} -51L${x} -39L${x + 6.8} -51C${x + 10.4} -48 ${x + 11.4} -40 ${x + 10.4} ${COUNTER + 4}Z`, 0.7);
    buttons(g, [[x, -35], [x, -30]]);
    at(g, x + turn, -54, 0.04 * turn, 1.12, () => {
      tinHead(g, who, { gaze: [turn, 0.35], ...mood });
      fill(g, dim, "M0 3.4L-5 .8V6.2ZM0 3.4L5 .8V6.2Z");
      oval(g, cloth, 0, 3.5, 1.4);
    });
    g.restore();
  };
  /** One arch of the arcade over there, with its lantern. */
  const farArch = (g: Pen, x: number) => {
    fill(g, pale, `M${x - 33} 0V-94H${x + 33}V0H${x + 25}V-50A25 25 0 0 0 ${x - 25} -50V0Z`);
    fill(g, near, `M${x - 35} -88H${x + 35}V-84H${x - 35}ZM${x - 35} -44h10v2.6h-10ZM${x + 25} -44h10v2.6h-10Z`);
    line(g, near, 0.9, `M${x} -75V-62`);
    fill(g, near, `M${x - 4.6} -61.4L${x} -65L${x + 4.6} -61.4Z`);
    fill(g, burns ? farLamp(ink.LAMP, 0.42) : near, `M${x - 3.6} -61.4H${x + 3.6}L${x + 2.4} -53H${x - 2.4}Z`);
  };
  const DOOR = -98;

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const x of [-296, -230, -164, -98, -32]) farArch(g, x);
          fill(g, near, `M${DOOR - 21} 0V-46H${DOOR + 21}V0H${DOOR + 17}V-42H${DOOR - 17}V0Z`);
        });
        veil(g, -120, -1, 190, 6, 0.7);
        street(g);
        shade(g, 116, -0.6, 104);
        // The back of the machine is of painted wood, and over the four lies the boiler that drives them.
        plate(g, pick("#e3ded0", "#33343f"), `M20 ${COUNTER}V-84H157V${COUNTER}Z`, 0.9);
        line(g, pick("#cfc7b4", "#454652"), 1, `M56 ${COUNTER}V-80M88 ${COUNTER}V-80M120.6 ${COUNTER}V-80`);
        // Its pipe goes to the chimney beside it.
        const { x: at0, y: mouth } = CHIMNEY;
        for (const [colour, wide] of [[brassDark, 6.4], [brass, 4.8]] as const) line(g, colour, wide, `M34 -92.6H${at0 + 9}Q${at0} -92.6`.replace(/Q.*$/, `Q${at0 + 12.4} -92.6 ${at0 + 12.4} -86V-62Q${at0 + 12.4} -56 ${at0 + 4} -56`));
        plate(g, copper, `M${at0 - 4.6} ${COUNTER}V${mouth}H${at0 + 4.6}V${COUNTER}Z`, 0.8);
        fill(g, copperDark, `M${at0 + 1.4} ${COUNTER}V${mouth}H${at0 + 4.2}V${COUNTER}Z`);
        for (const y of [-40, -62]) plate(g, brass, `M${at0 - 5.6} ${y}h11.2v3.4h-11.2Z`, 0.6);
        plate(g, brass, `M${at0 - 4.6} ${mouth + 3}L${at0 - 7.4} ${mouth - 3.4}H${at0 + 7.4}L${at0 + 4.6} ${mouth + 3}Z`, 0.8);
        const boiler = "M34 -100.6H153V-84.6H34Z";
        plate(g, copper, boiler, 0.9);
        fill(g, copperDark, "M34.4 -89.6H152.6V-85H34.4Z");
        line(g, light ? "rgba(255,255,255,.5)" : "rgba(255,255,255,.2)", 1.6, "M38 -97.2H150");
        for (const x of [33, 62, 118, 152]) {
          plate(g, brass, `M${x - 2.6} -101.6H${x + 2.6}V-83.8H${x - 2.6}Z`, 0.7);
          rivets(g, brassDark, 0.8, [[x, -99], [x, -92.6], [x, -86.4]]);
        }
        disc(g, brass, GAUGE.x, GAUGE.y, 8.2);
        disc(g, white, GAUGE.x, GAUGE.y, 6.3, 0.6);
        line(g, dark, 0.7, [-2.2, -1.1, 0, 1.1, 2.2].map((a) => `M${GAUGE.x + 4.4 * Math.sin(a)} ${GAUGE.y - 4.4 * Math.cos(a)}L${GAUGE.x + 5.6 * Math.sin(a)} ${GAUGE.y - 5.6 * Math.cos(a)}`).join(""));
        // The lamp over the place of the guest.
        line(g, brassDark, 1.3, `M${STOPS + 8} -140V-97`);
        shine(g, STOPS + 8, -90, 74);
        falls(g, STOPS + 8, [-89, 9.6], 0);
        disc(g, glass(pick("#f4f1ea", "#ccc"), "#ffeab8"), STOPS + 8, -89.6, 5, 0.8);
        plate(g, cloths.green.cloth, `M${STOPS - 2} -89Q${STOPS - 0.6} -98.6 ${STOPS + 8} -99Q${STOPS + 16.6} -98.6 ${STOPS + 18} -89Z`, 0.7);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          // The door over there goes round, one wing after the other.
          g.save();
          g.clip(new Path2D(`M${DOOR - 17} 0V-42H${DOOR + 17}V0Z`));
          for (let i = 0; i < 4; i++) {
            const a = (t / 60) * TAU * 3 + (i / 4) * TAU;
            const x = DOOR + 17 * Math.cos(a);
            fill(g, near, `M${DOOR} -42L${x} ${-42 - 2 * Math.sin(a)}V${2 * Math.sin(a)}L${DOOR} 0ZM${DOOR + (x - DOOR) * 0.18} -7V-36L${DOOR + (x - DOOR) * 0.82} -37V-6Z`);
          }
          line(g, near, 1.6, `M${DOOR} 0V-42`);
          g.restore();
        });

        // Every cup costs it a little pressure, and one sees where that goes.
        const costs = Math.max(momentOf(s, [2], 1.6, 0.5), momentOf(s, [7.2], 1.4, 0.5));
        for (let i = 0; i < 6; i++) {
          const u = (t / 5 + i / 6) % 1;
          faintly(g, (0.62 + 0.38 * costs) * smooth(u / 0.12) * (1 - smooth((u - 0.45) / 0.55)), () => oval(g, light ? tone(0.36, [150, 160, 180]) : tone(0.42, [196, 204, 220]), CHIMNEY.x - 7 * u * u + 1.4 * Math.sin(u * 7 + i * 2.1), CHIMNEY.y - 5 - 24 * u, 2.6 + 5 * u, 2.2 + 3.8 * u));
        }
        at(g, GAUGE.x, GAUGE.y, 0.9 - 1.1 * costs + 0.06 * often(53), 1, () => line(g, cloths.ruby.cloth, 1.1, "M0 1.6V-4.6"));
        disc(g, brass, GAUGE.x, GAUGE.y, 1.2, 0.5);

        const x = waypoints([[0, 25, 0], [COMES + 0.2, 25, 0], [1.6, POURS + 11, 0], [IS_POURED, POURS + 11, 0], [4.6, SUGARS + 10, 0], [IS_SWEET, SUGARS + 10, 0], [7, STIRS + 8, 0], [IS_STIRRED, STIRS + 8, 0], [IS_THERE, STOPS, 0], [ROUND, STOPS, 0]])(s)[0];
        const [pours, sweetens, stirs] = [momentOf(s, [1.9], 1.3, 0.3), momentOf(s, [4.8], 0.9, 0.3), momentOf(s, [7], 1.6, 0.3)];
        const full = smooth((s - 2) / 1.3);

        /** The cup that has been taken from him: up to the lips of the fourth, back, and down behind the counter. */
        const away = s < 8 ? s + ROUND - TAKEN : s - TAKEN;
        const LIPS: Place = [CLEARS + 13, -53];
        const held: Place = waypoints([[0, STOPS, COUNTER], [AT_HIS_LIPS, ...LIPS], [IS_DRUNK, ...LIPS], [IS_BACK, STOPS, COUNTER], [CLEARED, STOPS, COUNTER], [CLEARED + 0.4, STOPS - 6, COUNTER - 8], [IS_GONE, CLEARS + 10, COUNTER + 16]])(Math.max(0, away));
        const drinks = smooth((away - 0.4) / 0.4) * (1 - smooth((away - IS_DRUNK) / 0.4));
        const tilt = drinks * (-0.5 - 0.5 * smooth((away - AT_HIS_LIPS) / (IS_DRUNK - AT_HIS_LIPS)));
        const dabs = momentOf(away, [IS_BACK + 0.4], 1.5, 0.35);

        const eye = (own: number) => Math.max(-1, Math.min(1, (x - own) / 22));
        /** Their eyes are on the last cup, and then on the next one. */
        const turnsTo = (own: number) => 1 + (eye(own) - 1) * (s < 5 ? smooth((s - COMES) / 0.6) : 1);
        for (const [i, [own, turn]] of ([[POURS, turnsTo(POURS)], [SUGARS, turnsTo(SUGARS)], [STIRS, turnsTo(STIRS)], [CLEARS, waypoints([[0, 0.7, 0], [6, 0.7, 0], [6.6, -0.7, 0], [8.8, -0.7, 0], [9.6, 0.9, 0], [TAKEN, 0.9, 0], [TAKEN + 0.6, 0.7, 0], [ROUND, 0.7, 0]])(s)[0]]] as const).entries()) waiter(g, own, waiters[i], turn, i === 3 && (drinks > 0.5 || dabs > 0.5) ? { isMerry: true, brows: 0.8 } : { open: blinks(t, 4 + 3 * i) });

        // What the first three have in their hands lies before all of them.
        const pot: Place = [POURS + 14 - 3 * pours, -42 - 5 * pours];
        at(g, ...pot, 0.75 * pours, 1, () => {
          line(g, dark, 1.6, "M-3.6 -2Q-8 0 -4.4 5.4");
          plate(g, brass, "M4.6 3L10 -3.4L10.6 -2L6 5.4Z", 0.6);
          plate(g, brass, "M-3.6 -4C-5.4 2 -4.6 7 -3.8 8H4.4C5.6 6 5.6 0 3.6 -4Z", 0.7);
          plate(g, brass, "M-3.6 -4Q0 -8 3.6 -4Z", 0.6);
        });
        if (pours > 0.7 && s > 2) line(g, coffee, 1.7, `M${pot[0] + 7.6} ${pot[1] + 8}V${COUNTER - 7}`);
        reach(g, waiters[0], POURS, 1, [pot[0] - 5, pot[1] + 1]);
        const tongs: Place = [SUGARS + 13 - 3 * sweetens, -41 + 2.6 * sweetens];
        const falls = smooth((s - 5.15) / 0.3);
        faintly(g, momentOf(s, [4], 1.35, 0.15), () => plate(g, white, `M${tongs[0] - 1.8} ${tongs[1] + 6 + 4.6 * falls}h3.8v3.8h-3.8Z`, 0.5));
        line(g, steelDark, 1.2, `M${tongs[0] + 1} ${tongs[1]}L${tongs[0] - 1.8} ${tongs[1] + 7}M${tongs[0] + 1} ${tongs[1]}L${tongs[0] + 2.4} ${tongs[1] + 7}`);
        reach(g, waiters[1], SUGARS, 1, tongs, [0, 1]);
        const spoon: Place = [STIRS + 12 - 4 * stirs + 2.4 * stirs * Math.cos(s * 9), -42 + 1.6 * stirs + 0.7 * stirs * Math.sin(s * 9)];
        line(g, steelDark, 1.4, `M${spoon[0]} ${spoon[1]}L${STIRS + 8 + (spoon[0] - STIRS - 8) * 0.3 + 3 * (1 - stirs)} ${spoon[1] + 9}`);
        reach(g, waiters[2], STIRS, 1, spoon);

        // The guest on his stool: he looks at the cup that comes, takes it, and has nothing in his hand.
        const gapes = s < 8 ? 1 - smooth((s - 2.2) / 0.4) : smooth((s - TAKEN - 0.1) / 0.4);
        const leans = smooth((s - HE_REACHES) / 1.2) * (1 - smooth((s - TAKEN - 0.1) / 0.5));
        // Then he looks into the cup he got back.
        const slumps = smooth((s - 2.4) / 0.6) * (1 - smooth((s - 6.4) / 0.8));
        plate(g, brass, `M${GUEST.x - 1.6} 0V${GUEST.seat}H${GUEST.x + 5}V0Z`, 0.7);
        plate(g, brassDark, `M${GUEST.x - 11} 0V-2.4H${GUEST.x + 14}V0Z`, 0.7);
        line(g, brassDark, 1.7, `M${GUEST.x - 12} -7.4H${GUEST.x + 9}`);
        const suit = cloths.ochre;
        for (const [dx, up] of [[4, 0], [0, 1.4 * Math.max(0, often(30)) * (1 - gapes)]] as const) {
          line(g, cloths.iron.cloth, 6, `M${GUEST.x + 5} ${GUEST.seat - 2}L${GUEST.x - 9 + dx} ${GUEST.seat - 1}L${GUEST.x - 9 + dx} -12`);
          shoe(g, dark, GUEST.x - 8 + dx, -7.6 - up, -1);
        }
        plate(g, cloths.green.shade, `M${GUEST.x - 9} ${GUEST.seat + 3}V${GUEST.seat}H${GUEST.x + 13}V${GUEST.seat + 3}Z`, 0.7);
        const sits: Place = [GUEST.x - 7 - 2 * leans, GUEST.chin + 2.4 * slumps + 0.3 * often(13)];
        // The arm on the far side lies on the counter.
        const [farFrom, farHand]: Place[] = [[sits[0] - 5, sits[1] + 10], [STOPS + 13.4, COUNTER - 2.6]];
        arm(g, suit.shade, 5.6, skins.tan, farFrom, elbow(farFrom, farHand, GUEST.half, [1, 0.6]), farHand);
        line(g, skins.tan.skin, 3.4, `M${farHand}l-4 .6`);
        fill(g, suit.cloth, `M${GUEST.x - 8} ${GUEST.seat + 0.4}C${GUEST.x - 13} -36 ${sits[0] - 12} -46 ${sits[0] - 6} ${sits[1] + 1}H${sits[0] + 8}C${GUEST.x + 15} -47 ${GUEST.x + 15} -34 ${GUEST.x + 12} ${GUEST.seat + 0.4}Z`);
        fill(g, white, `M${sits[0] - 8} ${sits[1] + 2}H${sits[0] + 4}L${sits[0] - 2} ${sits[1] + 19}Q${sits[0] - 8} ${sits[1] + 14} ${sits[0] - 8} ${sits[1] + 2}Z`);
        const follows = waypoints([[0, -1, -0.2], [1.8, -1, -0.2], [2.6, -0.8, 0.95], [5, -0.8, 0.95], [6, -0.9, 0.3], [9, -0.9, 0.1], [IS_THERE, -0.9, 0.7], [TAKEN + 0.1, -0.9, 0.7], [TAKEN + 0.6, -1, -0.2], [ROUND, -1, -0.2]])(s);
        at(g, sits[0] - 1, sits[1], -0.09 * leans + 0.07 * slumps, 1.2, () => head(g, guest, { gaze: follows, open: blinks(t, 9.3), says: Math.max(1.15 * gapes, 0.3 * slumps), laughs: 0.55 * smooth((s - 9.4) / 0.5) * (1 - gapes), brows: 1.8 * gapes - 1.2 * slumps }));

        // His hand is where the cup was, or lies on the counter with the other one.
        const lies: Place = [STOPS + 18, COUNTER - 3];
        const inHand = mix(lies, [STOPS + 8, COUNTER - 6], smooth((s - HE_REACHES) / 1.1));
        const empty: Place = [STOPS + 10.6, -43];
        const hand = s < 5 ? mix(empty, lies, smooth((s - 2.2) / 0.8)) : mix(inHand, empty, smooth((s - TAKEN - 0.05) / 0.4));
        const from: Place = [sits[0] + 6.6, sits[1] + 11];

        // From the counter he takes it over its rim, and when he drinks he has it in his hand.
        const round: Place = [2.2 * Math.cos(tilt) + 1.4 * Math.sin(tilt), 2.2 * Math.sin(tilt) - 1.4 * Math.cos(tilt)];
        const clearHand = mix([held[0] - 7, Math.min(held[1] - 5, COUNTER - 1)], [held[0] + round[0], held[1] + round[1]], drinks);
        const grabs = s < 8 ? Math.max(1 - smooth((away - IS_BACK) / 0.4), momentOf(away, [CLEARED - 0.5], 1.4, 0.4)) : smooth((s - TAKEN + 0.6) / 0.5);
        const rightHand = mix(mix([CLEARS + 12, COUNTER - 1], [CLEARS + 2 + 1.6 * Math.sin(s * 9) * dabs, -52], dabs), clearHand, grabs);

        // The counter, and the rail on it.
        plate(g, wood, `M20 0V${COUNTER + 4}H180V0Z`, 0.9);
        for (let i = 0; i < 5; i++) line(g, woodDark, 1.1, `M${27 + i * 30} -4V-19H${50 + i * 30}V-4Z`);
        plate(g, pick("#f4efe6", "#8f8a86"), `M15 ${COUNTER + 4.4}V${COUNTER + 0.4}H187V${COUNTER + 4.4}Z`, 0.8);
        line(g, brass, 1.2, `M16 ${COUNTER + 0.2}H${STOPS + 11}`);
        disc(g, brass, STOPS, COUNTER + 2.4, 1.3, 0.4);

        // The next cup is put on the counter from below, and what is empty goes down there again.
        const above = new Path2D(`M0 -140H240V${COUNTER}H0Z`);
        if (s > COMES - 0.3 && s < TAKEN) {
          g.save();
          g.clip(above);
          at(g, x, COUNTER + 16 * (1 - smooth((s - COMES + 0.3) / 0.5)), 0, 1, () => (saucer(g), cup(g, full), steam(g, t, full)));
          g.restore();
        }
        arm(g, suit.shade, 6, skins.tan, from, elbow(from, hand, GUEST.half, [0.3, 1]), hand);
        for (const dx of [-3, -1, 1]) line(g, skins.tan.skin, 1.7, `M${hand[0]} ${hand[1]}l${dx - 1.6 * (1 - gapes)} ${-4.4 * gapes - 0.6}`);

        // The fourth reaches over the counter, and only the saucer stays.
        if (away > 0 && away < IS_GONE) {
          g.save();
          g.clip(above);
          at(g, ...(away < CLEARED ? ([STOPS, COUNTER] as Place) : held), 0, 1, () => saucer(g));
          at(g, ...held, tilt, 1, () => (cup(g, away < IS_DRUNK ? 1 : 0), steam(g, t, 1 - smooth((away - 0.3) / 1.5))));
          g.restore();
        }
        // The napkin is in his hand on its way to his moustache and back.
        faintly(g, Math.min(1, dabs * 2.4), () => at(g, ...rightHand, 0, 1, () => plate(g, white, "M-3 -10Q2 -12 7 -9L6.6 -1Q3 3 3.6 9L-1.6 6L-4 1.6Z", 0.6)));
        g.save();
        g.clip(above);
        reach(g, waiters[3], CLEARS, 1, rightHand, [0.2 - 0.4 * dabs, 1], -2.5 * drinks - 0.9 * dabs);
        g.restore();
      },
    },
  };
};
