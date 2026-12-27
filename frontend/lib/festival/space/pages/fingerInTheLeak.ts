import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { outThere } from "./outThere";

/** The hole in the hull, the middle of it; the wall is seen a little from the side, from its near edge to where it is cut and to where it ends. */
const [HOLE, WALL] = [{ x: 154, y: -50 }, { near: 144, cut: 163, ends: 169 }];
/** Twenty seconds: once with the hand, once with the toes, once more with the hand. Then the finger is out, and it is in again when the next twenty have begun: with that a page opens. */
const [ROUND, SLIPS, BACK] = [20, -1.9, 1.3];
/** The notes that lie about in the air. Two of them are drawn to the wall beside the hole, and drift off it again; where each one is before that, and how it lies on the wall. */
const NOTES = [{ x: 44, y: -88, on: [143, -64, 0.5], turn: -0.3 }, { x: 118, y: -12, on: [143, -36, -0.4], turn: 0.35 }] as const;
/** Where the roll of tape goes. It is never where one can have it. */
const TAPE = waypoints([[0, 13, -70], [3.4, 21, -72], [6.4, 7, -58], [9.2, 11, -38], [11.4, 18, -34], [13.8, 9, -46], [15.6, 16, -66], [17.2, 26, -70], [20, 13, -70]]);
/** Shoulders and hips of the one who floats between the two. */
const [CHEST, HIPS]: readonly Place[] = [[114, -46], [94, -25]];
/** The window, and in it the head of the comet. */
const [GLASS, COMET] = ["M-202 -66H-82A15 15 0 0 1 -82 -36H-202A15 15 0 0 1 -202 -66Z", { x: -96, y: -49 }];

/** Changelog: there was a small hole. Now there is a finger in it, or there was one until just now, and what would do the rest is floating in the room, one hand too far away. */
export const fingerInTheLeak: MakeOwnPage = (look) => {
  const { light, tone, pick, wash, rim, shell, shellDark, steel, steelDark, plate, deck, stars, starInk, pane, pale, near, hint, behind, skins, head, TAU, ...ink } = outThere(look);
  const own = skins.warm;
  const [jumper, jumperDark] = [wash(ink.blue, 0.78, 0.76), wash(ink.blue, 0.98, 0.58)];
  const [trousers, trousersDark] = [wash(ink.amber, 0.82, 0.8), wash(ink.amber, 1, 0.62)];
  const [tapeInk, paper] = [wash(ink.teal, 0.8, 0.76), pick("#fffdf6", "#e6e2da")];
  const hair = pick("#8d5a3b", "#a0714f");

  /** The wall between the room and what is outside. Two holes have been mended already, with tape, crosswise; and the third one is still open. */
  const hull = (g: Pen) => {
    const { near: edge, cut, ends } = WALL;
    // There is no floor out there.
    g.clearRect(ends - 2, -130, 300, 140);
    const out = g.createLinearGradient(ends, 0, 229, 0);
    for (const [share, much] of [[0, light ? 0.3 : 0.4], [0.5, light ? 0.2 : 0.26], [1, 0]] as const) out.addColorStop(share, `rgba(${light ? ink.blue : "74,92,190"},${much})`);
    fill(g, out, `M${ends - 2} -112H229V2H${ends - 2}Z`);
    stars(g, [ends + 5, -92], [224, -6], 22, 5);
    plate(g, shell, `M${edge} 0Q${edge + 3} -50 ${edge} -104H${cut}Q${cut + 3} -50 ${cut} 0Z`);
    plate(g, steelDark, `M${cut} 0Q${cut + 3} -50 ${cut} -104H${ends}Q${ends + 3} -50 ${ends} 0Z`);
    line(g, shellDark, 1.1, `M${edge + 1.4} -88H${cut + 0.6}M${edge + 1.4} -13H${cut + 0.6}`);
    for (const y of [-92, -84, -17, -9]) for (const x of [edge + 4, cut - 3]) oval(g, steel, x, y, 0.9, 1.1);
    for (const y of [-75, -26]) {
      line(g, tapeInk, 3.6, `M${edge + 5} ${y - 4.4}L${cut - 3} ${y + 4.4}`);
      line(g, tapeInk, 3.6, `M${cut - 3} ${y - 4.4}L${edge + 5} ${y + 4.4}`);
    }
    // Broken out like a pane of glass, with one crack that runs up to the tape: small, round and with more cracks it is a beetle.
    const { x, y } = HOLE;
    line(g, rim, 0.6, `M${x + 1} ${y - 9}l-1.8 -3l2.6 -2.4l-1.6 -3.4`);
    plate(g, light ? "#27408f" : "#16245c", `M${[[-1.4, -7], [1.4, -11], [3, -6.4], [8, -7.6], [5.8, -2.6], [8.4, 1], [5.2, 3], [6.2, 8.4], [1.6, 6.4], [-1.6, 10.6], [-3, 6], [-7.6, 6.6], [-5.6, 2], [-8, -1.6], [-5, -3.4], [-6, -8.4]].map(([dx, dy]) => `${x + dx} ${y + dy}`).join("L")}Z`, 0.8);
    fill(g, "#fff3c4", `M${x + 2.4} ${y - 6}Q${x + 2.8} ${y - 2.4} ${x + 6} ${y - 2}Q${x + 2.8} ${y - 1.6} ${x + 2.4} ${y + 2}Q${x + 2} ${y - 1.6} ${x - 1.2} ${y - 2}Q${x + 2} ${y - 2.4} ${x + 2.4} ${y - 6}Z`);
    oval(g, "#fff3c4", x + 1.4, y + 5, 0.6);
  };
  /** A note, written on. It flutters where it is held. */
  const note = (g: Pen, flutters: number) => {
    const sheet = `M-6.4 -5Q-1 ${-6 - flutters} 6.4 -4.6L6 ${4.6 + flutters}Q0 ${4 + 2 * flutters} -6 5Z`;
    plate(g, paper, sheet, 0.8);
    line(g, tone(0.5, ink.blue), 0.8, "M-4 -2H3.6M-4 0H4M-4 2H1");
  };
  /** A roll of tape, seen a little from the side, with an end that has come off and waves. */
  const tape = (g: Pen, waves: number) => {
    line(g, wash(ink.teal, 0.62, 0.66), 2.6, `M7 3Q${12 + waves} 8 ${18 + waves} 4.6T${28 + 2 * waves} ${5 + waves}`);
    oval(g, rim, 0, 0, 9.4, 9);
    oval(g, tapeInk, 0, 0, 8.7, 8.3);
    oval(g, wash(ink.teal, 1, 0.58), 0, 0, 6.4, 6);
    oval(g, rim, 0, 0, 5, 4.7);
    oval(g, light ? "#fbfbfd" : "#0b0d12", 0.6, 0, 4.2, 4);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          line(g, near, 5, GLASS);
          for (const x of [-196, -170, -142, -114, -88]) for (const y of [-66, -36]) oval(g, pale, x, y, 0.8);
        });
        deck(g);
        hull(g);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => pane(g, GLASS, () => {
          stars(g, [-198, -86], [-76, -14], 30, 31);
          // Its tail is of many threads, and they get thin and thick again, each in its own time.
          const { x, y } = COMET;
          for (let i = 0; i < 9; i++) {
            const k = (i - 4) / 4;
            g.globalAlpha = 0.46 + 0.28 * often(2, i * 1.3) + 0.12 * often(5, i * 2.1);
            const [ex, ey] = [x - 92 - 10 * Math.sin(i * 2.4), y - 3 - 11 * k];
            const thins = g.createLinearGradient(x, y, ex, ey);
            const colour = light ? ink.blue : [206, 222, 255];
            for (const [share, much] of [[0, light ? 0.5 : 0.7], [1, 0]] as const) thins.addColorStop(share, `rgba(${colour},${much})`);
            fill(g, thins, `M${x + 1} ${y - 3}Q${x - 44} ${y - 3 - 7 * k} ${ex} ${ey}Q${x - 40} ${y + 1 - 6 * k} ${x} ${y + 3}Z`);
          }
          g.globalAlpha = 1;
          oval(g, hint(ink.ice, light ? 0.5 : 0.4), x, y, 6.4);
          oval(g, starInk, x, y, 3.2);
        }));

        /** The same seconds, but so that a slip is in one piece: from ten before a round to ten after its beginning. */
        const q = s > ROUND / 2 ? s - ROUND : s;
        /** The finger is out: from 0 to 1. */
        const out = smooth((q - SLIPS) / 0.24) * (1 - smooth((q - BACK) / 0.3));
        const sucks = smooth((q - SLIPS - 0.05) / 0.6) * (1 - smooth((q - BACK - 0.15) / 0.7));
        const byHand = momentOf(s, [2.6], 2.6, 0.5) + momentOf(s, [14.6], 2.2, 0.5);
        const byToes = momentOf(s, [8.6], 3.6, 0.6);
        const [tx, ty] = TAPE(s);
        const body = 1.2 * often(7);
        const drawn = 5 * sucks;
        const [cx, cy] = [CHEST[0] + drawn - 5 * byHand * (1 - sucks) * 0.6, CHEST[1] + body];
        const [px, py] = [HIPS[0] + 0.6 * drawn, HIPS[1] + body - 3 * byToes];

        // One note after the other goes out for good. It comes in from the next room, and at the hole it is crumpled small.
        const leaves = smooth((q - SLIPS - 0.5) / 0.9) ** 2;
        if (q < 0.9) {
          const p = (q + ROUND / 2) / (ROUND / 2 + SLIPS + 0.5);
          const drifts: Place = [-262 + 352 * Math.min(1, p), -80 + 5 * Math.sin(q * 0.9)];
          const [nx, ny] = mix(drifts, [HOLE.x - 1, HOLE.y], leaves);
          g.globalAlpha = smooth((q + ROUND / 2) / 2);
          if (leaves < 1) at(g, nx, ny, 0.5 * Math.sin(q * 0.8) + 7 * leaves, 1 - 0.72 * leaves ** 3, () => note(g, 0.6 * often(40)));
          g.globalAlpha = 1;
        }
        const flown = (q - SLIPS - 1.4) / 1.7;
        if (flown > 0 && flown < 1) {
          g.globalAlpha = 1 - smooth((flown - 0.6) / 0.4);
          at(g, WALL.ends + 3 + 56 * flown, HOLE.y - 16 * flown, flown * 9, 0.3 + 0.7 * smooth(flown / 0.4), () => note(g, 1));
          g.globalAlpha = 1;
        }
        // The air goes out through the hole, and whatever is in its way goes with it.
        if (sucks > 0.02) {
          for (let i = 0; i < 15; i++) {
            const a = Math.PI + (i - 7) * 0.2;
            const p = (s * 2.2 + i * 0.37) % 1;
            const far = 7 + 58 * (1 - p) ** 1.3;
            const [ax, ay] = [HOLE.x - 2 + far * Math.cos(a), HOLE.y + far * Math.sin(a) * 0.9];
            const long = 5 + 9 * p;
            g.globalAlpha = 0.85 * sucks * Math.sin(Math.PI * Math.min(1, p + 0.12));
            line(g, light ? tone(0.8, ink.blue) : tone(0.72, ink.ice), 1.5, `M${ax} ${ay}l${-long * Math.cos(a) * 0.9} ${-long * Math.sin(a) * 0.8}`);
          }
          // Outside it is frost at once: a plume of it.
          for (let i = 0; i < 9; i++) {
            const p = (s * 1.6 + i / 9) % 1;
            g.globalAlpha = sucks * (1 - p) * (light ? 0.95 : 0.6);
            oval(g, light ? "#ffffff" : tone(0.7, ink.ice), WALL.ends + 2 + 46 * p, HOLE.y + ((i * 4) % 9 - 4) * 3.4 * p, 2 + 5.4 * p);
          }
          g.globalAlpha = 1;
        }
        for (const [i, { x: ownX, y: ownY, on: [onX, onY, lies], turn }] of NOTES.entries()) {
          const held = smooth((q - SLIPS - 0.15 - i * 0.2) / 0.5) * (1 - smooth((q - BACK - 0.5) / 5));
          const [nx, ny] = mix([ownX + 5 * often(3, i * 2), ownY + 2 * often(5, i)], [onX, onY], held);
          at(g, nx, ny, turn + 0.3 * often(4, i * 2) * (1 - held) + (lies - turn) * held + 0.07 * sucks * Math.sin(s * 37 + i), 1, () => note(g, 1.6 * sucks * Math.sin(s * 41 + i)));
        }

        // One leg is drawn up, and with the other one the toes try it too. She has nothing on her feet: up here nobody walks.
        const foot = (hip: Place, to: Place, bends: Place, isFar: boolean, wriggles: number) => {
          const knee = elbow(hip, to, 16, bends);
          line(g, isFar ? trousersDark : trousers, 8.6, `M${hip}L${knee}L${mix(to, knee, 0.24)}`);
          at(g, ...to, Math.atan2(to[1] - knee[1], to[0] - knee[0]), 1, () => {
            const colour = isFar ? own.shade : own.skin;
            line(g, colour, 5, "M-3 0L4.6 -1");
            for (const [i, reach] of [2.1, 1.6, 1.4].entries()) oval(g, colour, 8.2 + (i ? 0 : 0.6) + 0.6 * wriggles * (i % 2 ? 1 : -1), -3.6 + i * 2.6, reach);
          });
        };
        foot([px + 3, py + 1], [px + 5 + 1.4 * often(9), py + 14.6], [1, 0.2], true, 0);
        const tries = mix([px - 24, py + 8 + 1.6 * often(8, 1)], [Math.max(tx + 24, px - 31), ty + 4], byToes);
        foot([px - 1, py], tries, [-0.2, -1], false, byToes * Math.sin(s * 14));

        const arm = (shoulder: Place, hand: Place, bends: Place, colour: string, edge: string) => {
          const bent = elbow(shoulder, hand, 15.6, bends);
          for (const [ink0, wide] of [[edge, 6.6], [colour, 5.6]] as const) line(g, ink0, wide, `M${shoulder}L${bent}L${mix(hand, bent, 0.2)}`);
        };
        // The hand that reaches for the tape gets as far as it can, and the tape is one hand further.
        // Even at rest it is so far out that its elbow is seen beside her: behind her back, a hand would grow out of her waist.
        const reaching: Place = mix([cx - 26, cy - 13 + 1.2 * often(11)], [Math.max(tx + 24, cx - 30.6), Math.min(Math.max(ty + 5, cy - 18), cy - 1)], Math.min(1, byHand));
        const plug: Place = [HOLE.x - 6.6 - 13 * out, HOLE.y - 7 * out];
        arm([cx - 5, cy - 1], reaching, [0.2, 1], jumperDark, jumperDark);
        line(g, trousers, 12.6, `M${px} ${py}L${px + 3.4} ${py - 3.4}`);
        line(g, jumperDark, 17.6, `M${mix([px, py], [cx, cy], 0.32)}L${cx} ${cy}`);
        line(g, jumper, 16.4, `M${mix([px, py], [cx, cy], 0.32)}L${cx} ${cy}`);

        at(g, cx + 1.4, cy - 10.6, 0.14 + 0.1 * byHand - 0.16 * sucks, 1.12, () => {
          // The hair stands out all round, and in that blink all of it goes to the hole.
          for (let i = 0; i < 15; i++) {
            const k = (i / 14) * 2 - 1;
            const a = k * 2 + 0.09 * often(8, i * 1.7);
            const blown = 1.35 + 0.22 * k + 0.1 * Math.sin(s * 40 + i * 2);
            const b = a + (blown - a) * sucks;
            const long = 15 + 2 * Math.sin(i * 2.7) + 11 * sucks;
            line(g, hair, 5, `M${7 * Math.sin(a)} ${-9 - 7 * Math.cos(a)}Q${7 * Math.sin(a) + 0.4 * long * Math.sin((a + b) / 2)} ${-9 - 7 * Math.cos(a) - 0.4 * long * Math.cos((a + b) / 2)} ${7 * Math.sin(a) * (1 - sucks * 0.4) + (long - 5) * Math.sin(b)} ${-9 - 7 * Math.cos(a) * (1 - sucks * 0.4) - (long - 5) * Math.cos(b)}`);
          }
          const looksOut = momentOf(s, [6, 12.4], 1.6, 0.4);
          const gaze: Place = mix(mix([-1, 0.1 + 0.4 * byToes], [0.9, 0.2], looksOut), [1, -0.2], sucks);
          head(g, { skin: own, hair: "crop", ink: hair }, { gaze, open: blinks(t, 4), brows: 0.6 + 1.8 * sucks, says: Math.max(sucks, 0.25 * byHand), laughs: 0 });
        });
        arm([cx + 6, cy - 1], plug, [-0.2, 1], jumper, jumperDark);
        // One finger, and it fits exactly.
        oval(g, own.skin, ...plug, 3.2, 3);
        line(g, own.skin, 3.2, `M${plug}l6.8 ${3 * out}`);
        oval(g, own.shade, plug[0] - 0.6, plug[1] + 1.4, 1.8, 1);
        oval(g, own.skin, ...reaching, 3, 2.8);
        const stretched = Math.min(1, byHand);
        for (const [dy, long] of [[-1.8, 3.4], [0, 4.4], [1.8, 3.6]] as const) line(g, own.skin, 1.5, `M${reaching[0] - 1} ${reaching[1] + dy}l${-2 - long * (0.4 + 0.6 * stretched) - 0.8 * stretched * Math.sin(s * 9 + dy)} ${dy * 0.6}`);

        at(g, tx + 9 * sucks, ty + 2 * sucks, (t / 60) * TAU * 2 + 0.2 * often(5), 1, () => tape(g, 2 * often(12)));
      },
    },
  };
};
