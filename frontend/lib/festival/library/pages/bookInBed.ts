import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { quietRoom } from "./quietRoom";
import { readers, type Reader } from "./readers";

/** How high the mattress is, where the patient leans on its pillow, and where the doctor sits, on the far side of the bed. */
const [BED, PATIENT, DOCTOR] = [-22, 82, 147];
/** Where the plaster belongs, and where the cough throws it, seen from the foot of the patient. */
const [SORE, THROWN]: readonly Place[] = [[13, -36], [44, 1]];
/** Second by second of every twenty: her two hands. The one at our left feels the pulse, picks up the plaster and puts it on; the other one has the watch. */
const pulse = waypoints([[3.8, 122, -33], [5, 132, -30], [8.6, 132, -30], [9.6, 126, -25], [10, 126, -25], [11, 99, -57], [11.6, 104, -57], [12.2, 97, -57], [12.8, 104, -57], [14, 126, -27], [15, 112, -26], [16, 128, -28], [17, 122, -33]]);
const watch = waypoints([[3.6, 177, -56], [5, 176, -30], [15.6, 176, -30], [16.8, 177, -56]]);

/** Changelog: the book doctor on her round. An old book lies in a small bed, and she feels its pulse, at the ribbon. */
export const bookInBed: MakeOwnPage = (look) => {
  const room = quietRoom(look);
  const { ink, light, wash, rim, soft, inked, round, pipe, reach, inside, floor, shine, glass, white, paper, edge, dark, skins, pick, dusk, pale, near, behind } = room;
  const { front, hand } = readers(room);
  const who: Reader = { skin: skins.tan, hair: "bun", ink: pick("#4a3a38", "#544442"), glasses: "half" };
  const [coat, coatDark] = [pick("#fbfaf6", "#cfcbc6"), pick("#e6e6e4", "#aeabab")];
  const [cloth, clothDark, brass] = [wash(ink.oxblood), wash([118, 60, 54]), wash(ink.brass, 0.95, 0.82)];
  const ribbon = wash([206, 160, 70], 0.95, 0.84);
  const skin = pick("#edc9a4", "#bf9f80");
  const wood = wash(ink.wood);
  const [wool, stripe] = [wash([116, 146, 164], 0.8, 0.62), pick("#f4ecdc", "#bdb4a4")];
  const PANE = "M-134 -46V-108H-86V-46Z";
  const dust = Array.from({ length: 9 }, (_, i) => { const q = seeded(60 + i); return [q(), q(), q()] as const; });

  const plaster = (g: Pen, x: number, y: number, turn: number) => at(g, x, y, turn, 1, () => {
    inked(g, skin, "M-7.4 -2.8H7.4Q9.6 0 7.4 2.8H-7.4Q-9.6 0 -7.4 -2.8Z", 0.8);
    fill(g, pick("#dcae84", "#a5876a"), "M-2.8 -2.4H2.8V2.4H-2.8Z");
  });

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // The ward: one bed after the other, somebody bound in cloth in each of them, and the window that is open for the air.
          fill(g, pale, "M-240 -24V-122H40V-24Z");
          fill(g, light ? "#fdfdfb" : "#141826", PANE);
          dusk(g, PANE, [-108, -46]);
          line(g, near, 2.4, `${PANE}M-110 -108V-46M-134 -78H-86`);
          for (const [x, high] of [[-222, 20], [-168, 17], [-66, 21], [-12, 18]] as const) {
            fill(g, near, `M${x} 2V-32H${x + 3}V-14H${x + 40}V-22H${x + 43}V2H${x + 40}V-4H${x + 3}V2Z`);
            fill(g, near, `M${x + 5} -14L${x + 7} ${-14 - high}H${x + 20}L${x + 21} -14Z`);
            line(g, light ? "rgba(255,255,255,.7)" : "rgba(12,14,20,.5)", 1.2, `M${x + 6.4} ${-19 - high * 0.3}H${x + 20.4}`);
          }
        }, [-260, 46]);
        floor(g, "tiles");
        // The bedside table, the lamp on it, and a pot of glue, to be taken three times a day.
        inked(g, wood, "M14 -20H18V.2H14ZM40 -20H44V.2H40Z"); inked(g, wash(ink.wood, 0.8, 0.62), "M14 -20H44V-11H14Z", 0.8); round(g, brass, 29, -15.6, 1.4, 1.4, 0, 0.6);
        inked(g, wash([176, 130, 86], 0.94, 0.76), "M11 -23.6H47V-20H11Z");
        shine(g, 22, -44, 48, -23, { mouth: [-36.6, 10] });
        inked(g, wash([112, 140, 150]), "M17 -23.6Q13 -31 20 -34H24Q31 -31 27 -23.6Z", 0.8);
        oval(g, glass("#ffffff", "#fff0c4"), 22, -37, 2.6);
        inked(g, wash([226, 202, 158], 0.8, 0.78), "M16.6 -50H27.4L33 -36.6H11Z");
        inked(g, glass("#f2f4f2", "#cfc8b4"), "M34 -23.6V-31H42V-23.6Z", 0.8); inked(g, dark, "M35 -31V-34H41V-31Z", 0.6);
        pipe(g, wash(ink.wood, 0.95), 1.2, "M39 -34L42 -40", 1.2);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          // The curtain, in and out, as if the house were breathing too.
          const blows = 5 + 5 * often(5) + 1.5 * often(11);
          fill(g, near, `M-138 -112H-116Q-118 -84 ${-122 + blows} -48Q${-130 + blows * 0.6} -44 -138 -46ZM-82 -112H-104Q-102 -84 ${-98 + blows * 0.8} -48Q${-90 + blows * 0.4} -44 -82 -46Z`);
        }, [-260, 46]);

        const breath = 0.5 + 0.5 * often(15);
        const coughs = momentOf(s, [7.1, 7.9], 0.24, 0.12);
        const [L, R] = [pulse(s), watch(s)];
        const counts = smooth((3.6 - s) / 0.4) + smooth((s - 17) / 0.4);
        const startled = momentOf(s, [7.2], 1.3, 0.15);

        // ── The doctor ──
        const lean = -3 * momentOf(s, [10.4], 2.4, 0.6);
        at(g, DOCTOR + lean, 0, 0, 1, () => {
          const torso = "M-19 -14L-18 -48Q-17 -58 -6 -60.6H6Q17 -58 18 -48L19 -14Z";
          inked(g, coat, torso);
          inked(g, wash([110, 150, 150]), "M-6 -61L0 -46L6 -61Q0 -58 -6 -61Z", 0.8);
          line(g, rim, 0.9, "M-7 -60.6L-9 -50L-2 -40V-14M7 -60.6L9 -50L2 -40");
          // What one listens with, though what is in there cannot be heard.
          line(g, rim, 2.6, "M-7.6 -58Q-10 -44 -3 -38Q4 -40 8 -46T7.6 -58"); line(g, wash([92, 118, 128], 0.9, 0.9), 1.3, "M-7.6 -58Q-10 -44 -3 -38Q4 -40 8 -46T7.6 -58");
          round(g, brass, -3, -36, 3.2, 3.2, 0, 0.8);
        });
        const [turn, down] = waypoints([[0, 0.7, 0.7], [3.6, 0.7, 0.7], [4.4, -0.7, 0.4], [9, -0.7, 0.5], [9.8, -0.6, 1], [14, -0.7, 0.5], [15.8, -0.7, 0.5], [16.8, 0.7, 0.7], [20, 0.7, 0.7]])(s);
        at(g, DOCTOR + 1.6 * turn + 2 * lean + 3 * startled, -73.4 + 0.4 * often(12) - 1.6 * startled + 0.8 * counts * Math.max(0, Math.sin(s * TAU * 1)), 0.05 * turn + 0.06 * startled, 1.1, () => front(g, who, {
          turn, gaze: [0.7 * turn, down], open: startled > 0.5 ? 0.1 : blinks(t, 14.7), brows: 0.6 + 1.6 * startled, smile: startled > 0.4 ? -0.4 : 1.2, says: 0.5 * counts * Math.max(0, Math.sin(s * TAU)), blush: 0.6,
        }));
        const arm = (from: Place, to: Place, side: 1 | -1, colour: string) => {
          const [elbow, wrist] = reach({ from, to, half: 17.6, bends: [side * 0.6, 1] });
          pipe(g, colour, 8.4, `M${from}L${elbow}L${mix(elbow, wrist, 0.8)}`);
          return [wrist, Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0])] as const;
        };
        const [holding, bend] = arm([DOCTOR + 16 + lean, -52], R, 1, coatDark);
        // The watch, and its second hand.
        const seen = Math.max(0, Math.min(1, (-34 - R[1]) / 12));
        line(g, brass, 1, `M${DOCTOR + 9} -34Q${DOCTOR + 12} -24 ${holding[0] - 4} ${holding[1] - 2}`);
        at(g, holding[0], holding[1], bend, 1.06, () => hand(g, who.skin, 1));
        at(g, holding[0] - 6, holding[1] - 5.6, -0.2, 0.5 + 0.5 * seen, () => {
          round(g, brass, 0, 0, 7.6, 7.6, 0, 0.9); round(g, white, 0, 0, 5.6, 5.6, 0, 0.6);
          line(g, dark, 0.8, "M0 0V-3.6M0 0L2.2 1.4"); const a = (Math.floor(t) / 60) * TAU * 5; line(g, wash([200, 74, 64]), 0.7, `M0 0L${4.6 * Math.sin(a)} ${-4.6 * Math.cos(a)}`);
          round(g, brass, 0, -8.8, 1.5, 1.5, 0, 0.6);
        });

        // ── The bed ──
        inked(g, wood, "M52 .2V-56Q52 -60 56 -60Q60 -60 60 -56V.2ZM206 .2V-36Q206 -40 210 -40Q214 -40 214 -36V.2Z");
        inked(g, wash(ink.wood, 0.8, 0.62), "M60 -50Q63 -53 63 -48V-14H60Z", 0.8);
        inked(g, wash(ink.wood, 0.8, 0.62), "M58 -10H208V-4H58Z", 0.8);
        inked(g, white, `M60 ${BED}H206V-9H60Z`);
        // The pillow.
        at(g, 72, BED - 14, -1.24, 1, () => inked(g, white, "M-17 -7Q-21 -9 -19 -4Q-17.6 0 -19 4Q-21 9 -17 7Q0 10 17 7Q21 9 19 4Q17.6 0 19 -4Q21 -9 17 -7Q0 -10 -17 -7Z"));

        // ── The patient ──
        const heaves = 1 + 0.028 * breath + 0.05 * coughs;
        at(g, PATIENT, BED + 4, -0.13 - 0.05 * coughs, 1, () => {
          const opens = 1.5 + 1.2 * breath + 9 * coughs;
          // Its pages, between the two boards, and those that flutter when it has to cough.
          inked(g, clothDark, "M-15 0V-56H20V0Z");
          inked(g, edge, `M-13 -1L-12 -54H${20 + opens * 0.6}L${21 + opens * 0.6} -1Z`, 0.8);
          line(g, soft, 0.5, `M19 -52V-2M${20 + opens * 0.3} -52V-2`);
          if (coughs > 0.05) for (const [i, k] of [0.4, 0.75, 1].entries()) inked(g, paper, `M16 -52Q${22 + 8 * k * coughs} ${-56 - i * 2} ${22 + 16 * k * coughs} ${-52 + i * 2 * coughs + Math.sin(s * 40 + i) * 2}L${21 + 14 * k * coughs} -8Q20 -4 16 -3Z`, 0.6);
          g.save();
          g.transform(heaves, -0.004 * opens * 6, 0, 1, 0, 0);
          const board = "M-17 1V-57Q-17 -59 -15 -59H19Q21 -59 21 -57V1Z";
          inked(g, cloth, board, 1);
          inside(g, board, () => { fill(g, clothDark, "M-18 2V-60H-11V2Z"); });
          line(g, wash(ink.brass, 0.95, 0.86), 1.2, "M-7.6 -54.6H16.6V-5H-7.6Z");
          line(g, rim, 0.7, "M-11 -58.6V0");
          inked(g, paper, "M-4 -30H13V-20H-4Z", 0.7); line(g, soft, 1.1, "M-1 -27H10M1 -23.4H8");
          // A bandage round its forehead.
          at(g, 0, -47, -0.06, 1, () => { inked(g, white, "M-17.6 -5H21.4V4H-17.6Z", 0.9); line(g, soft, 0.6, "M-17 -2Q2 -4 21 -1.6M-17 1.4Q2 0 21 1.8"); inked(g, white, "M-15 -4L-23 -9.4L-22 -3.4L-24.6 1L-15.4 1Z", 0.8); });
          g.restore();
        });
        const [cos, sin] = [Math.cos(-0.13), Math.sin(-0.13)];
        const onBook = ([x, y]: Place): Place => [PATIENT + x * cos - y * sin, BED + 4 + x * sin + y * cos];

        // ── The blanket, up to where its chest would be ──
        const top = BED - 8 - 1.4 * breath;
        const cover = `M60 ${top + 6}Q68 ${top - 1} 84 ${top - 2}Q104 ${top - 3} 116 ${top + 2}Q150 ${BED - 5} 205 ${BED - 4}L207 -8Q190 -3 172 -6T140 -5T108 -6T76 -4L59 -8Z`;
        inked(g, wool, cover);
        inside(g, cover, () => {
          // One broad stripe and a thin one to each side of it, over whatever lies there.
          for (let x = 80; x < 210; x += 34) {
            const over = (far: number) => `M${x + far} -42Q${x + far - 6} ${-20 - breath} ${x + far + 3} 2`;
            line(g, stripe, 8, over(0)); line(g, stripe, 1.8, over(-8) + over(8));
          }
        });
        line(g, rim, 0.9, cover);
        inked(g, white, `M60 ${top + 6}Q68 ${top - 1} 84 ${top - 2}Q104 ${top - 3} 116 ${top + 2}L114.6 ${top + 7}Q100 ${top + 2.6} 84 ${top + 3.4}Q70 ${top + 4.4} 60.6 ${top + 11}Z`, 0.8);
        // Its chart hangs at the foot of the bed: it was worse in the night.
        at(g, -8, 0, 0, 1, () => {
        inked(g, white, "M190 -29H221V-7H190Z", 0.9); inked(g, brass, "M200 -31.6H211V-28H200Z", 0.6);
        line(g, wash([200, 74, 64]), 1.3, "M193 -14L198 -17L202 -13L206 -25L210 -20L214 -15L218 -14"); line(g, soft, 0.5, "M193 -10.4H218");
        });

        // ── The pulse ──
        const holdsRibbon = 1 - smooth((s - 4) / 0.4) + smooth((s - 16.6) / 0.4);
        const hangs: Place = [116, BED - 1];
        const end = mix(hangs, [L[0] - 6, L[1] + 5], Math.min(1, holdsRibbon));
        const from = onBook([20, -9]);
        const beats = 0.7 * counts * Math.max(0, Math.sin(s * TAU));
        const band = `M${from}Q${(from[0] + end[0]) / 2} ${(from[1] + end[1]) / 2 + 5 - 4 * Math.min(1, holdsRibbon) - beats} ${end}`;
        line(g, rim, 4.8, band); line(g, ribbon, 3.2, band);
        inked(g, ribbon, `M${end[0] - 1.6} ${end[1] - 1.8}L${end[0] + 6} ${end[1] + 6}L${end[0] + 1.6} ${end[1] + 5.4}L${end[0] + 0.6} ${end[1] + 9.4}L${end[0] - 3} ${end[1] + 1.6}Z`, 0.7);

        // ── The plaster: the cough throws it off, and a thumb puts it on again ──
        const sore = onBook(SORE);
        const lands = onBook(THROWN);
        const flies = (s - 7.2) / 0.7;
        const [feeling, wristTurn] = arm([DOCTOR - 16 + lean, -52], L, -1, coat);
        const inHand: Place = [L[0] - 7, L[1] + 3];
        if (s < 7.2 || s > 12.9) plaster(g, sore[0], sore[1], -0.5);
        else if (flies < 1) plaster(g, sore[0] + (lands[0] - sore[0]) * flies, sore[1] + (lands[1] - sore[1]) * flies - 26 * flies * (1 - flies), -0.5 + 6 * flies);
        else if (s < 9.8) plaster(g, lands[0], lands[1], 5.5);
        else { const k = smooth((s - 10.9) / 0.3); const [x, y] = mix(inHand, sore, k); plaster(g, x, y, 5.5 + (TAU - 0.5 - 5.5) * smooth((s - 9.8) / 1.1)); }
        at(g, feeling[0], feeling[1], wristTurn, 1.06, () => { g.scale(1, -1); hand(g, who.skin); });
        // Dust, out of the pages it comes from.
        const puff = (s - 7.1) / 1.9;
        if (puff > 0 && puff < 1) for (const [a, b, c] of dust) oval(g, pick(`rgba(196,176,144,${0.55 * (1 - puff)})`, `rgba(190,176,152,${0.4 * (1 - puff)})`), 106 + (14 + 34 * a) * Math.sqrt(puff), -60 - 16 * b * puff + 14 * c, 2 + 4 * c * puff);
      },
    },
  };
};
