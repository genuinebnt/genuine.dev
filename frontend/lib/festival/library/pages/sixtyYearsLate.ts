import type { MakeOwnPage } from "../../costume";
import { flowing } from "../../flowing";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { quietRoom } from "./quietRoom";
import { readers, type Reader } from "./readers";

/** The board of the desk, where he stands before it, where his stick is, and where she stands behind it. */
const [DESK, HE, STICK, SHE] = [-41, 80, 103, 190];
/** How far apart the folds of the slip are, and how high; where they begin, and where they are pulled flat; and how the far edge of the paper lies to its near one. */
const FOLDS = { from: -8, apart: 15, high: 7, flat: 34, deep: [1, -7.2] as Place };
/** Second by second of every twenty: how far she has drawn the slip towards her; her two hands; and how far volume two has come up from under the desk. */
const drawn = waypoints([[0, 0, 0], [1.6, 14, 0], [2, 14, 0], [3.6, 30, 0], [4, 30, 0], [5.6, 44, 0], [17.4, 44, 0], [18.8, 54, 0], [19, 54, 0], [20, 60, 0]]);
const second = waypoints([[8.6, 0, 0], [10, 1, 0], [15, 1, 0], [16.4, 0, 0]]);

/** Guestbook: he brings back a picture book. The slip in it has gone on counting since he was six. */
export const sixtyYearsLate: MakeOwnPage = (look) => {
  const room = quietRoom(look);
  const { ink, light, wash, rim, soft, inked, round, pipe, reach, inside, floor, shine, glass, white, paper, edge, dark, skins, pick, sign, dusk, pale, near, behind } = room;
  const { side, hand } = readers(room);
  const old: Reader = { skin: skins.fair, hair: "bald", ink: pick("#e4e0da", "#bfbab4"), brows: pick("#d6d0c9", "#b2aca6") };
  const young: Reader = { skin: skins.brown, hair: "curly", ink: pick("#4a3936", "#54423e"), glasses: "round" };
  const [coat, coatDark] = [wash([124, 118, 88]), wash([102, 98, 72])];
  const [blouse, blouseDark] = [wash([92, 138, 146]), wash([74, 116, 124])];
  const DOOR = "M-128 -8V-92H-62V-8Z";
  const [red, blue] = [wash([196, 78, 66], 0.9, 0.86), wash(ink.navy, 0.9, 0.9)];

  /** A picture book with its number on it, 26 across and 32 high, its foot at 0, 0. The first one has been read so often that its corners are gone. */
  const pictureBook = (g: Pen, number: string, cloth: string, isWorn = false) => {
    inked(g, cloth, isWorn ? "M-11 -32H11L13 -29V-2L11.4 0H-13V-30Z" : "M-13 -32H13V0H-13Z", 1);
    line(g, soft, 0.8, isWorn ? "M-10 -32V0M8 -31L12.6 -26" : "M-10 -32V0");
    round(g, paper, 1.6, -17, 9, 9, 0, 0.7);
    sign(g, number, 1.6, -16.6, 14, dark);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // The entrance: both leaves of the door, the steps, and the yard with a tree in it.
          fill(g, pale, "M-230 2V-122H26V2Z");
          fill(g, light ? "#fdfdfb" : "#141826", `${DOOR}M-128 -96Q-95 -122 -62 -96Z`);
          dusk(g, `${DOOR}M-128 -96Q-95 -122 -62 -96Z`, [-114, -8]);
          fill(g, pale, "M-128 -30Q-112 -34 -95 -30T-62 -31V-8H-128Z");
          fill(g, near, "M-79 -28Q-78 -40 -79 -50H-75Q-76 -38 -74 -28ZM-92 -56A14 13 0 1 1 -64 -56A14 13 0 1 1 -92 -56Z");
          line(g, near, 3, `${DOOR}M-128 -92Q-95 -122 -62 -92`);
          fill(g, near, "M-134 -8H-56V-3H-134ZM-142 -3H-48V2H-142Z");
          // A board with keys on it, and an umbrella stand.
          fill(g, near, "M-36 -78H-6V-56H-36ZM-34 -20H-20L-22 2H-32Z"); line(g, near, 1.6, "M-31 -20L-33 -42Q-34 -46 -38 -44M-26 -20L-22 -40");
          line(g, light ? "rgba(255,255,255,.7)" : "rgba(12,14,20,.5)", 1.1, "M-30 -72v7M-24 -72v9M-18 -72v6M-12 -72v8");
        }, [-250, 34]);
        floor(g, "stone");
        // An enamel lamp hangs down over the desk.
        shine(g, 152, -92, 58, DESK, { mouth: [-93, 12], wide: 44 });
        line(g, rim, 1.6, "M152 -140V-104"); oval(g, glass("#ffffff", "#fff0c4"), 152, -92.6, 4);
        inked(g, wash([84, 128, 138], 0.92, 0.8), "M147 -105H157L158 -102Q167 -100 168.6 -93H135.4Q137 -100 146 -102Z", 0.9);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          // The door swings a little, long after somebody has come in, and out in the yard a barrow goes by.
          const swings = 0.72 + 0.1 * often(6);
          for (const way of [-1, 1]) { const x = way < 0 ? -128 : -62; fill(g, near, `M${x} -92L${x + way * -20 * (1 - swings) * 1.6 + way * 9} -88V-4L${x} -8Z`); }
          const x = -150 + ((t + 12) % 60) * 2;
          if (x < -40) inside(g, DOOR, () => { fill(g, near, `M${x - 9} -20H${x + 9}L${x + 6} -13H${x - 6}ZM${x - 6} -20V-26H${x + 1}V-20ZM${x + 2} -20V-24H${x + 7}V-20ZM${x + 14} -10Q${x + 13} -24 ${x + 17} -26A3.4 3.4 0 1 1 ${x + 19} -26Q${x + 23} -22 ${x + 21} -10Z`); line(g, near, 1.4, `M${x + 9} -19L${x + 16} -20`); oval(g, near, x, -11.6, 3); });
        }, [-250, 34]);

        const [pulled] = drawn(s);
        const [up] = second(s);
        const shy = 1 - smooth((s - 6) / 0.8) + smooth((s - 16) / 0.8);
        const beams = smooth((s - 9.8) / 0.6) * (1 - smooth((s - 15.2) / 0.6));
        const pulls = smooth((s - 17) / 0.4) + 1 - smooth((s - 5.8) / 0.5);

        // ── She, behind the desk ──
        const bends = momentOf(s, [7.9, 15.8], 0.9, 0.5);
        at(g, SHE, 3.4 * bends, -0.05 - 0.05 * bends, 1, () => {
          inked(g, blouse, "M-15 -30L-14.6 -54Q-13 -63 -4 -65H5Q14 -62 15 -52L16 -30Z");
          inked(g, white, "M-9 -64.4L-1 -56L6 -65Q-2 -67.4 -9 -64.4Z", 0.8);
          line(g, wash([228, 190, 110], 1, 0.9), 2, "M-13 -46Q0 -41 15 -46M-13.6 -40Q0 -35 15.4 -40");
        });
        at(g, SHE - 5 - 2 * bends, -76.6 + 3.4 * bends + 0.4 * often(14), -0.05 - 0.12 * pulls + 0.05 * beams, 1.1, () => { g.scale(-1, 1); side(g, young, { gaze: [0.2, 0.9 * pulls], open: blinks(t, 7.2), brows: 0.6 + 1.6 * pulls + 0.8 * beams, smile: 1 + 0.6 * beams, isMerry: beams > 0.7 && s > 12 && s < 14.4 }); });

        // ── The desk ──
        const front = wash(ink.wood, 0.8, 0.62);
        inked(g, front, `M136 0V${DESK + 3}H220V0Z`, 1);
        for (const x of [142, 181]) inked(g, wash(ink.wood), `M${x} -6V${DESK + 9}H${x + 33}V-6Z`, 0.8);
        inked(g, wash([176, 130, 86], 0.94, 0.76), `M129 ${DESK}H226V${DESK + 4.6}H129Z`);

        // ── The slip ──
        const [leftHand, rightHand]: readonly Place[] = [[155 + 2.4 * Math.sin(s * TAU * 0.65) * pulls, DESK - 13 - 9 * pulls], [172 + 2.4 * Math.sin(s * TAU * 0.65 + 2) * pulls, DESK - 10 - 5 * pulls]];
        const slip: Place[] = [[180, DESK - 2], rightHand, leftHand, [150, DESK - 3], [138, DESK - 2.4], [126, DESK - 3], [122, DESK + 14], [124, -12], [120, -3.6], [112, -3.4], [106, -9], [98, -9], [97, -4], [104, -3], [98, -2.8], [80, -3.4], [62, -2.6], [50, -3.2], [44, -3]];
        const trace: Place[] = [];
        slip.slice(1, -1).forEach((over, i) => {
          const from = i ? mix(slip[i], over, 0.5) : slip[0];
          const to = i === slip.length - 3 ? slip[slip.length - 1] : mix(over, slip[i + 2], 0.5);
          for (let n = 0; n < 8; n++) { const k = n / 8; trace.push(mix(mix(from, over, k), mix(over, to, k), k)); }
        });
        const strip = (part: Place[], start: number) => {
          line(g, rim, 7.6, flowing(part)); line(g, paper, 6, flowing(part));
          // One date under the other, and between them now and then a red one, where somebody had written to him.
          let far = start;
          const marks: [string, string] = ["", ""];
          for (let i = 1; i < part.length; i++) {
            const [[ax, ay], [bx, by]] = [part[i - 1], part[i]];
            const long = Math.hypot(bx - ax, by - ay);
            for (let next = Math.ceil((far + pulled) / 4) * 4 - pulled; next < far + long; next += 4) {
              const k = (next - far) / (long || 1);
              const [x, y] = [ax + (bx - ax) * k, ay + (by - ay) * k];
              const [nx, ny] = [-(by - ay) / (long || 1), (bx - ax) / (long || 1)];
              const which = Math.round((next + pulled) / 4) % 5;
              const wide = [1.9, 1.3, 1.9, 1, 1.6][((which % 5) + 5) % 5];
              marks[which === 0 ? 1 : 0] += `M${(x - nx * wide).toFixed(1)} ${(y - ny * wide).toFixed(1)}L${(x + nx * 1.9).toFixed(1)} ${(y + ny * 1.9).toFixed(1)}`;
            }
            far += long;
          }
          line(g, blue, 1.1, marks[0]); line(g, red, 1.2, marks[1]);
          return far;
        };
        const [backOfStick, frontOfStick] = [trace.slice(0, 84), trace.slice(82)];
        // What is left of it lies there folded to and fro, and one fold after the other is pulled flat.
        const inFolds = () => {
          const goes = (pulled / 20) * FOLDS.apart;
          const before = 2 * Math.floor(goes / FOLDS.apart);
          const corners = Array.from({ length: 12 }, (_, i): Place => {
            const far = Math.max(0, (i - 2) * (FOLDS.apart / 2) + (goes % FOLDS.apart));
            const stands = smooth(far / 7) * (1 - smooth((far - FOLDS.flat) / 12));
            return [FOLDS.from + far, -0.6 - (i % 2 ? FOLDS.high * stands : 0)];
          }).filter(([x]) => x < 46);
          corners.push([46, -0.6]);
          const [dx, dy] = FOLDS.deep;
          corners.slice(1).forEach(([x, y], i) => {
            const [px, py] = corners[i];
            const isUp = y < py;
            inked(g, isUp ? paper : edge, `M${px} ${py}L${x} ${y}l${dx} ${dy}L${px + dx} ${py + dy}Z`, 0.8);
            for (const k of [0.3, 0.7]) { const [mx, my] = mix([px, py], [x, y], k); line(g, (i - before + (k > 0.5 ? 1 : 0)) % 6 ? blue : red, 1.1, `M${mx + dx * 0.28} ${my + dy * 0.28}l${dx * 0.44} ${dy * 0.44}`); }
          });
        };

        // ── He ──
        const lift = -1.6 * beams * Math.max(0, Math.sin(s * 7));
        const stoop = 0.05 + 0.03 * shy - 0.06 * beams;
        const legs = wash([112, 106, 112]);
        for (const [x, colour] of [[-5, wash([94, 90, 96])], [3, legs]] as const) {
          pipe(g, colour, 7.4, `M${HE + x * 0.6} -28L${HE + x + 1} -15L${HE + x} -4`);
          inked(g, wash([72, 56, 50], 0.95, 0.8), `M${HE + x - 5} .2V-4Q${HE + x} -6.6 ${HE + x + 5} -4.6Q${HE + x + 11} -3.6 ${HE + x + 11} .2Z`, 0.9);
          line(g, "rgba(255,255,255,.6)", 0.9, `M${HE + x + 5} -3q2.4 .2 3.6 1.4`);
        }
        const far = strip(backOfStick, 0);
        const hips: Place = [HE - 1, -28 + lift];
        const place = ([x, y]: Place): Place => [hips[0] + x * Math.cos(stoop) - y * Math.sin(stoop), hips[1] + x * Math.sin(stoop) + y * Math.cos(stoop)];
        // His stick, and the slip that has gone once round it.
        const grip: Place = [STICK, -33 + lift];
        const [farElbow] = reach({ from: place([2, -23]), to: grip, half: 14, bends: [-0.4, 1] });
        pipe(g, coatDark, 6.6, `M${place([2, -23])}L${farElbow}L${mix(farElbow, grip, 0.8)}`);
        line(g, rim, 3.8, `M${STICK} -1V${grip[1] - 3}Q${STICK} ${grip[1] - 9} ${STICK - 6} ${grip[1] - 8.6}`); line(g, wash(ink.leather, 0.95), 2.2, `M${STICK} -1V${grip[1] - 3}Q${STICK} ${grip[1] - 9} ${STICK - 6} ${grip[1] - 8.6}`);
        inFolds();
        strip(frontOfStick, far - 4);
        at(g, hips[0], hips[1], stoop, 1, () => {
          const body = "M-11 7Q-14 -10 -11 -22Q-8 -30 0 -31Q8 -30 9.4 -21Q11 -8 9.6 7Q0 9.4 -11 7Z";
          inked(g, coat, body);
          inside(g, body, () => fill(g, coatDark, "M-15 9V-34H-8Q-11 -14 -7.4 9Z"));
          line(g, soft, 0.9, "M4.4 -26Q7 -12 5.6 8"); for (const y of [-16, -8, 0]) oval(g, wash(ink.brass, 1, 0.9), 7.4, y, 1.1);
          inked(g, white, "M1 -32L7.4 -29L8 -25L2 -27Z", 0.7);
          inked(g, wash(ink.oxblood), "M6.6 -27.6L11.4 -31V-24.4ZM6.6 -27.6L3 -30.6L3.4 -24.8Z", 0.7);
        });
        const neck = place([3, -31]);
        const nods = stoop + 0.16 * shy - 0.12 * beams;
        at(g, neck[0] + 1.5 + 9 * Math.sin(nods), neck[1] - 9.4 * Math.cos(nods), nods, 1.1, () => side(g, old, { gaze: [0.4 - 0.9 * shy, 0.7 * shy - 0.2 * beams], open: blinks(t, 4.4) * (1 - 0.3 * shy), brows: 0.4 + 1.8 * shy + 2.2 * beams, smile: 0.9 + 0.7 * beams, laughs: 0.75 * beams, blush: 0.7 + 1.8 * shy }));
        round(g, old.skin.skin, grip[0] - 1, grip[1] - 1, 3.6, 3.4, 0, 0.8);
        // The other hand has his hat, turns it round and round before his waistcoat, and lifts it high when he sees what she has there.
        const shoulder = place([-2, -24]);
        /** From before his waistcoat out in front of him and up, or it would go past his face. */
        const [hatX, hatY] = mix([4, -11 + 1.2 * shy * Math.sin(s * TAU * 0.5)], [-8, -55 + 1.6 * Math.sin(s * 6)], beams);
        const [elbow, wrist] = reach({ from: shoulder, to: place([hatX + 15 * Math.sin(beams * Math.PI), hatY]), half: 15.6, bends: [-1, 0.7 - 0.7 * beams] });
        pipe(g, coat, 7.4, `M${shoulder}L${elbow}L${mix(elbow, wrist, 0.8)}`);
        at(g, wrist[0] + 5 + 6 * beams, wrist[1] + 1 - 2 * beams, (0.5 + 0.34 * shy * Math.sin(s * TAU * 0.5)) * (1 - beams) - 0.12 * beams, 1, () => {
          const felt = wash([112, 122, 138]);
          inked(g, felt, "M-7 0Q-8 -9.6 -2.6 -9.2Q0 -7.6 2.6 -9.2Q8 -9.6 7 0Z", 0.9); inked(g, wash(ink.oxblood), "M-7.2 -3.4H7.2L7 0H-7Z", 0.7);
          inked(g, felt, "M-12.4 -.6Q0 -2.4 12.4 -.6Q12.4 2 9 1.8Q0 .4 -9 1.8Q-12.4 2 -12.4 -.6Z", 0.9);
        });
        at(g, wrist[0], wrist[1], Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]), 1, () => hand(g, old.skin, 1));

        // ── On the desk: his book, her hands, and what she has had there for sixty years ──
        at(g, 140, DESK, 0, 0.86, () => pictureBook(g, "1", wash([212, 172, 92]), true));
        const arm = (from: Place, to: Place, colour: string) => {
          const [bend, end] = reach({ from, to, half: 15.6, bends: [0.4, 1] });
          pipe(g, colour, 7, `M${from}L${bend}L${mix(bend, end, 0.8)}`);
          return () => at(g, end[0], end[1], Math.atan2(end[1] - bend[1], end[0] - bend[0]), 1, () => { g.scale(1, -1); hand(g, young.skin, 1); });
        };
        const [from2, to2]: readonly Place[] = [[SHE - 12, -54 + 3 * bends], [SHE + 8, -54 + 3 * bends]];
        const holds = smooth((s - 7.8) / 0.7) * (1 - smooth((s - 16.4) / 0.6));
        const low = DESK - 4 + 40 * (1 - up);
        // What she does under the desk one does not see.
        g.save(); g.beginPath(); g.rect(100, -130, 130, 130 + DESK); g.clip();
        const grips = [arm(to2, mix(rightHand, [177, low - 3], holds), blouseDark), arm(from2, mix(leftHand, [155, low - 4], holds), blouse)];
        if (up > 0.01) at(g, 165, low, -0.05 + 0.04 * Math.sin(s * 5) * beams, 1, () => pictureBook(g, "2", wash([214, 124, 92])));
        for (const grip of grips) grip();
        g.restore();
      },
    },
  };
};
