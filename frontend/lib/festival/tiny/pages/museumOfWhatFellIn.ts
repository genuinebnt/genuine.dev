import type { MakeOwnPage } from "../../costume";
import { haze, seeded, smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { FLOOR, onBoard, walk, type Who } from "./onBoard";

/** Every twenty seconds she cannot help it. The minute begins half a second after she has pressed it. */
const [ROUND, BEGINS] = [20, 5];
/** In a round: when her hand goes out, when she looks round, when she presses, when she lets go, when it is dark again, and when she goes back a step. */
const [REACHES, LOOKS, PRESSES, LETS_GO, OUT, GOES] = [1.5, 2.3, 4.5, 6.8, 12.8, 13.9];
const SIZE = 0.92;
/** Where the most beautiful of them all lies, on a low stone, and how high that one and the others are. */
const [KEY, LOW, STONE] = [122, 12, 24];
const TOP = FLOOR - STONE;
/** Where she stands to press it, and where to be moved by it; and where the attendant has his chair. */
const [NEAR, AWAY, CHAIR] = [92, 79, 191];
/** The other two stones, with a staple and with a drawing pin. */
const [STAPLE, PIN] = [-118, -52];
/** The key: how high its cap is, over what it stands on, and how far it goes down. */
const [CAP, STEM, DOWN] = [21, 5.4, 3.6];
/** The window at the end of the hall is a piece of a screen: its left end, its lower end, and how large one of its panes is. */
const PANES = { x: 8, y: -12, wide: 11.2, columns: 5 };
const LETTER = "..#...#.#.#...##...#######...##...#";
/** Pins with round heads bear the roof of this hall: where each stands, how high it is, and whether it is one of the nearer row. */
const PINS = [[-300, 74, 0], [-268, 92, 1], [-226, 74, 0], [-196, 92, 1], [-164, 74, 0], [-85, 92, 1], [-14, 74, 0], [84, 74, 0], [102, 92, 1], [160, 74, 0], [174, 92, 1], [212, 74, 0]] as const;

/** Topics: the museum of what has fallen in. Somebody has pressed the lost key, only once, and at the end of the hall there is a letter as high as the house. The attendant sleeps. */
export const museumOfWhatFellIn: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, plate, rod, board, rays, shine, glass, burns, printed, person, faces, often, pale, near, hint, behind, skins, pick, white } = onBoard(look);
  const visitor: Who = { size: SIZE, head: faces.bob, coat: ink.red, legs: ink.slate };
  const attendant: Who = { size: SIZE, head: { ...faces.grey, hair: "short", ink: pick("#a9a29f", "#a7a09e"), skin: skins.tan }, coat: ink.blue, legs: ink.slate };
  const [stone, stoneDark, brass, rope] = [wash(ink.cream, light ? 1 : 0.8, 0.72), wash(ink.slate, 0.34, 0.6), wash(ink.gold, 0.92, 0.74), wash(ink.red, 0.96, 0.8)];
  /** What a screen like this one writes in. */
  const letters: Rgb = light ? [74, 184, 130] : [124, 232, 172];
  const STEPS = waypoints([[0, AWAY, 0], [1.3, NEAR, 0], [GOES, NEAR, 0], [GOES + 1.3, AWAY, 0]]);
  const q = seeded(12);
  const motes = Array.from({ length: 7 }, () => ({ x: KEY - 22 + 44 * q(), late: q(), sways: 2 + 3 * q() }));

  const plinth = (g: Pen, x: number, wide: number, high: number) => {
    const top = FLOOR - high;
    plate(g, stone, `M${x - wide} ${FLOOR}V${top + 3}H${x + wide}V${FLOOR}Z`, 0.8);
    fill(g, stoneDark, `M${x + wide * 0.62} ${FLOOR - 0.4}V${top + 3}H${x + wide - 0.4}V${FLOOR - 0.4}Z`);
    plate(g, stone, `M${x - wide - 2.4} ${top + 3.4}V${top}H${x + wide + 2.4}V${top + 3.4}Z`, 0.8);
  };
  const label = (g: Pen, x: number) => {
    plate(g, brass, `M${x - 6} ${TOP + 9}h9v6.4h-9Z`, 0.5);
    line(g, rim, 0.6, `M${x - 4.6} ${TOP + 11.2}h6M${x - 4.6} ${TOP + 13.2}h4`);
  };
  const post = (g: Pen, x: number) => {
    oval(g, brass, x, FLOOR + 1.4, 4.4, 1.4);
    rod(g, brass, 1.6, `M${x} ${FLOOR + 1}V${FLOOR - 19}`);
    oval(g, rim, x, FLOOR - 20.4, 2.7);
    oval(g, brass, x, FLOOR - 20.4, 2);
  };
  const panes = (g: Pen, colour: string, isWanted: (sign: string) => boolean) => {
    for (const [i, sign] of [...LETTER].entries()) {
      if (!isWanted(sign)) continue;
      const [column, row] = [i % PANES.columns, 6 - Math.floor(i / PANES.columns)];
      g.fillStyle = colour;
      g.fillRect(PANES.x + PANES.wide * column + 0.7, PANES.y - PANES.wide * (row + 1) + 0.7, PANES.wide - 1.4, PANES.wide - 1.4);
    }
  };
  /** A drawing pin with a grip, on its side, as they always lie: on the rims of both its plates, and the point a little down. */
  const drawingPin = (g: Pen, x: number) => at(g, x, TOP - 11, Math.PI / 2 + 0.19, 1, () => {
    const colour = wash(ink.dimm, 0.9, 0.84);
    plate(g, wash(ink.tin, 0.8, 0.95), "M-1.3 -20L0 -39L1.3 -20Z", 0.6);
    plate(g, colour, "M-11 0Q-12.4 -2.4 -11 -4.6H11Q12.4 -2.4 11 0Z", 0.8);
    plate(g, colour, "M-6 -4.6Q-3.4 -10 -5 -16.4H5Q3.4 -10 6 -4.6Z", 0.8);
    plate(g, colour, "M-8 -16.4Q-8.6 -20.4 -4 -20.6H4Q8.6 -20.4 8 -16.4Z", 0.8);
    line(g, light ? "rgba(255,255,255,.8)" : "rgba(255,255,255,.4)", 1.3, "M-3.4 -7Q-2.4 -10 -3 -14M-8.6 -2.4H-4.6");
  });
  /** The key, its foot on the stone, and `down` so far. */
  const key = (g: Pen, down: number) => {
    const y = FLOOR - LOW;
    plate(g, wash([70, 78, 92], 0.96, 0.62), `M${KEY - 9.6} ${y}V${y - 6}H${KEY + 9.6}V${y}Z`, 0.7);
    at(g, KEY, y - STEM + DOWN * down, 0, 1, () => {
      plate(g, wash(ink.slate, 0.62, 0.86), `M-13 0Q-13.6 -3.4 -10.6 ${2.6 - CAP}Q-10 ${-CAP} -7.4 ${-CAP}H7.4Q10 ${-CAP} 10.6 ${2.6 - CAP}Q13.6 -3.4 13 0Z`, 0.9);
      fill(g, wash(ink.slate, 0.42, 0.62), `M-8.6 -5L-7.6 ${3 - CAP}Q0 ${1.6 - CAP} 7.6 ${3 - CAP}L8.6 -5Q0 -2.6 -8.6 -5Z`);
      printed(g, "A", 0, -10.4, 12.4, white);
    });
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const isNear of [0, 1]) for (const [x, high, row] of PINS) if (row === isNear) {
            const colour = isNear ? near : pale;
            line(g, colour, isNear ? 4.4 : 3.2, `M${x} -4V${-high}`);
            oval(g, isNear ? hint([ink.red, ink.dimm, ink.gold][Math.abs(x) % 3], light ? 0.4 : 0.26) : colour, x, -high, isNear ? 6.4 : 4.8);
          }
          panes(g, pale, () => true);
          rays(g, [[-176, 16], [-60, 20], [160, 16]]);
        });
        board(g, 71);

        // A drawing pin, and a staple that somebody has pulled out.
        for (const x of [STAPLE, PIN]) {
          plinth(g, x, 19, STONE);
          label(g, x);
        }
        drawingPin(g, PIN - 14);
        rod(g, wash(ink.tin, 1, 0.9), 2.6, `M${STAPLE - 15} ${TOP - 1.6}v-19.4q0 -2.4 2.4 -2.4h25.2q2.4 0 2.4 2.4v9q-.4 6 -6 8`);

        // The lamp over the key, on its long arm.
        rod(g, wash(ink.slate, 0.9, 0.8), 1.5, `M${KEY + 29} ${FLOOR}V-70Q${KEY + 29} -86 ${KEY + 13} -86Q${KEY + 2} -86 ${KEY} -81`);
        plate(g, wash(ink.slate, 0.9, 0.8), `M${KEY + 23} ${FLOOR + 1.6}h12v-2h-12Z`, 0.6);
        plinth(g, KEY, 15, LOW);
        if (burns) {
          const falls = g.createLinearGradient(0, -74, 0, FLOOR - LOW + 2);
          falls.addColorStop(0, `rgba(${ink.lamp},${light ? 0.6 : 0.42})`);
          falls.addColorStop(1, `rgba(${ink.lamp},${light ? 0.14 : 0.12})`);
          fill(g, falls, `M${KEY - 5} -75H${KEY + 5}L${KEY + 18} ${FLOOR - LOW}H${KEY - 18}Z`);
        }
        shine(g, KEY, -72, 30);
        plate(g, glass(tone(0.24, ink.yellow), `rgb(${ink.lamp})`), `M${KEY - 4} -75.4Q${KEY} -70 ${KEY + 4} -75.4Z`, 0.6);
        plate(g, wash(ink.slate, 0.9, 0.8), `M${KEY - 6.6} -75Q${KEY - 5} -82.6 ${KEY} -82.6Q${KEY + 5} -82.6 ${KEY + 6.6} -75Z`, 0.7);

        // The attendant's chair.
        rod(g, wash([150, 108, 78], 0.95, 0.72), 1.7, `M${CHAIR - 9} ${FLOOR}v-14h20v14M${CHAIR + 11} ${FLOOR - 12}v-21M${CHAIR + 9} ${FLOOR - 32}q2 -2 4 0`);
      },
      moves: (g, t) => {
        const u = (t + BEGINS) % ROUND;
        const down = smooth((u - PRESSES + 0.1) / 0.2) * (1 - smooth((u - LETS_GO) / 0.3));
        /** How bright it is over there. A screen goes on at once, nearly, and is in no hurry to forget. */
        const lit = smooth((u - PRESSES - 0.05) / 0.35) * (1 - smooth((u - OUT) / 1));
        if (lit > 0.01) behind(g, () => {
          const colour = `rgb(${letters})`;
          haze(g, PANES.x + 2.5 * PANES.wide, -50, 44, 52, 0, colour, (light ? 0.2 : 0.24) * lit);
          haze(g, PANES.x + 2.5 * PANES.wide, FLOOR, 46, 4, 0, colour, 0.3 * lit);
          g.globalAlpha = lit;
          panes(g, tone(light ? 0.86 : 0.88, letters), (sign) => sign === "#");
          g.globalAlpha = 1;
        });
        for (const { x, late, sways } of motes) {
          const k = (t / 30 + late) % 1;
          g.globalAlpha = (burns ? 0.75 : 0.45) * Math.sin(Math.PI * k);
          oval(g, burns ? `rgb(${ink.lamp})` : wash(ink.dust, 0.7, 0.7), x + sways * often(t, 4, late * 9), -70 + 34 * k, 0.8);
        }
        g.globalAlpha = 1;
        key(g, down);

        // First her hand hangs over it, and she looks whether anybody is looking.
        const wants = smooth((u - REACHES) / 1.2) * (1 - smooth((u - LETS_GO - 0.2) / 0.7));
        const presses = smooth((u - PRESSES + 0.3) / 0.35);
        const startled = momentOf(u, [PRESSES + 0.1], 2.5, 0.3);
        const hushes = momentOf(u, [LETS_GO + 0.4], 1.9, 0.5);
        const glad = momentOf(u, [LETS_GO + 2.6], 3.4, 0.4);
        const moved = momentOf(u, [GOES + 1.6], 3.9, 0.7);
        const [x] = STEPS(u);
        const onKey: Place = [(KEY - 5 - x) / SIZE, (4.4 * (presses - 1) - LOW - STEM - CAP + DOWN * down - 1) / SIZE];
        const toMouth = Math.max(hushes, glad * 0.8);
        const toGuard = Math.max(momentOf(u, [LOOKS], 1.5, 0.3), hushes);
        const toLetter = Math.max(startled, glad);
        const { feet, hips, way } = walk((s) => STEPS(s)[0], u, SIZE);
        person(g, x, FLOOR, visitor, {
          feet, way, hips: mix(hips, [2, -15.6], wants),
          lean: 0.36 * wants + 0.05 * moved, tilt: -0.26 * wants + 0.24 * moved,
          hands: [mix(mix([-9, -14], [-2, -21.6], moved), [-3.4, -31], toMouth), mix(mix(mix([9.4, -14], [3, -22.4], moved), [4.6, -31], toMouth), onKey, wants)],
          elbows: [[-1, 0.5], [0.6, 1]],
          mood: {
            gaze: mix(mix([0.7, 0.3], [1, -0.1], toGuard), [-0.9, -0.8], toLetter), open: blinks(t, 14) * (1 - 0.3 * moved),
            laughs: 0.12 + 0.8 * glad, brows: 0.9 * moved + 1.5 * startled + hushes, says: 0.9 * startled + 0.35 * hushes, isMerry: glad > 0.9 && u > LETS_GO + 4.4,
          },
        });
        const click = momentOf(u, [PRESSES], 0.4, 0.15);
        if (click > 0.02) {
          g.globalAlpha = click;
          line(g, wash(ink.orange, 1, 0.9), 1.2, `M${KEY + 12} ${FLOOR - LOW - CAP - 2}l4 -3M${KEY + 14.6} ${FLOOR - LOW - CAP + 4}h5M${KEY + 7} ${FLOOR - LOW - CAP - 6}l1.6 -4.4`);
          g.globalAlpha = 1;
        }
        // The rope stands in front of it all.
        for (const x of [KEY - 19, KEY + 19]) post(g, x);
        rod(g, rope, 1.9, `M${KEY - 19} ${FLOOR - 18.6}Q${KEY} ${FLOOR - 1 + 0.7 * often(t, 12)} ${KEY + 19} ${FLOOR - 18.6}`);

        // Something was there. He smacks his lips, and it has gone.
        const stirs = momentOf(u, [LETS_GO + 0.5], 1.5, 0.4);
        const nods = 0.5 + 0.5 * often(t, 12);
        const [lean, tilt] = [-0.05 - 0.04 * nods + 0.08 * stirs, -(1 - 0.7 * stirs) * (0.24 + 0.18 * nods)];
        person(g, CHAIR, FLOOR, attendant, {
          hips: [0, -16], feet: [[-9, 0], [-4, 0]], knees: [-1, -0.4], way: -1, lean, tilt,
          hands: [[-6.4, -19], [-2.6, -18.6]], elbows: [[-0.6, 1], [1, 0.4]],
          mood: { gaze: [-0.5, 0.3 - 0.3 * stirs], open: 0, says: 0.2 + 0.35 * nods * (1 - stirs) + 0.6 * stirs * Math.abs(often(t, 80)), brows: 0.2 },
        });
        // His cap has slipped, and it stays there.
        at(g, CHAIR + SIZE * 18.2 * Math.sin(lean), FLOOR - SIZE * (16 + 18.2 * Math.cos(lean)), lean + tilt - 0.1, SIZE, () => {
          plate(g, wash(ink.plum, 1, 0.8), "M-9.8 -12.8Q-12.4 -19.4 -5.4 -21Q0 -22.4 4.6 -21Q11.6 -19.4 9 -12.8Q0 -15.8 -9.8 -12.8Z", 0.7);
          fill(g, wash(ink.slate, 1, 0.9), "M-10 -12.8Q-2 -15.8 5.8 -12.8Q4.4 -9.6 -2 -10Q-8.4 -9.6 -10 -12.8Z");
          oval(g, brass, -1.6, -17, 1.7);
        });
      },
    },
  };
};
