import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { quietRoom } from "./quietRoom";
import { readers } from "./readers";
import { volumes } from "./volumes";

/** How she lies or sits: her hips, and which way her back, her head, her thighs and her shins go, in degrees. Of her head it is how far it is turned from upright. */
type Pose = readonly [hipX: number, hipY: number, back: number, head: number, thigh: number, shin: number];
/** Head over the front edge and feet at the top; knees drawn up; on her knees with the back of the chair for a desk; over the back of it like a blanket. Each turns out of the one before it. */
const POSES: readonly Pose[] = [
  [118, -39, 3, 136, 224, 238],
  [120, -40, -84, 6, 226, 96],
  [119, -43, -118, -8, 158, 8],
  [91, -69, -214, -102, -4, -56],
];
/** Which of them it is, second by second of every twenty. */
const chapter = waypoints([[4.2, 0, 0], [5.4, 1, 0], [6.6, 2, 0], [10.2, 2, 0], [12, 3, 0], [15.4, 3, 0], [16.4, 2, 0], [17.1, 1, 0], [18.2, 0, 0]]);
const [BACK, THIGH, SHIN, HALF_ARM] = [27, 18.5, 18.5, 12.4];
/** So many plaits has her hair, one after the other. While her head hangs down the first of them lie on it: how far from its middle, to its back and to its crown. */
const BEADS = 8;
const OVER_HEAD: readonly Place[] = [[6.6, 0.6], [8.2, 4.2], [7.2, 8.2], [4.6, 11.4], [1.2, 13.4]];
const rad = (degrees: number) => (degrees * TAU) / 360;
const towards = ([x, y]: Place, degrees: number, far: number): Place => [x + far * Math.cos(rad(degrees)), y + far * Math.sin(rad(degrees))];
const wayFrom = ([ax, ay]: Place, [bx, by]: Place) => (Math.atan2(by - ay, bx - ax) * 360) / TAU;

/** One series: chapter one was read sitting up. By now the feet are where the head belongs. She will be finished in a moment. */
export const oneMoreChapter: MakeOwnPage = (look) => {
  const room = quietRoom(look);
  const { ink, light, wash, rim, soft, inked, pipe, reach, inside, floor, shine, glass, warm, paper, skins, pick, dusk, pale, near, behind } = room;
  const { side, hand } = readers(room);
  const { lying } = volumes(room);
  const skin = skins.fair;
  const girl = { skin, hair: "plait", ink: pick("#c26a3a", "#a65c39"), freckles: true, isYoung: true } as const;
  const [jumper, jumperDark] = [wash([92, 148, 120]), wash([74, 124, 100])];
  const [trousers, trousersDark] = [wash(ink.denim), wash([66, 82, 112])];
  const [seat, seatDark] = [wash([176, 142, 150], 0.86, 0.66), wash([150, 114, 126], 0.86, 0.66)];
  /** She and her chair, larger than the rest. */
  const large = (g: Pen, draw: () => void) => at(g, -11, 0, 0, 1.13, draw);
  const PANE = "M-150 -8V-88Q-150 -116 -118 -116Q-86 -116 -86 -88V-8Z";

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // A window that begins at the floor, and a curtain at each side of it.
          dusk(g, PANE, [-116, -8]);
          fill(g, pale, "M-172 0Q-160 -60 -166 -122H-150Q-152 -60 -158 0ZM-64 0Q-76 -60 -70 -122H-86Q-84 -60 -78 0Z");
          line(g, near, 3, PANE);
          line(g, near, 1.3, "M-118 -116V-8M-150 -88H-86M-150 -62H-86M-150 -35H-86");
          fill(g, near, "M-154 -8H-82V-4H-154Z");
        });
        floor(g, "boards");
        // The lamp that bends down to whoever reads here.
        pipe(g, wash(ink.brass, 0.95, 0.8), 2, "M212 -2V-84Q212 -97 200 -97Q193 -97 193 -92", 1.6);
        inked(g, wash(ink.brass, 0.95, 0.8), "M202 .4Q203 -3.4 212 -3.6Q221 -3.4 222 .4Z", 0.8);
        shine(g, 193, -76, 56, -2, { mouth: [-77, 13] });
        oval(g, glass("#ffffff", "#fff0c4"), 193, -77, 3.4);
        inked(g, wash([222, 196, 150], 0.8, 0.76), "M187 -92H199L207 -77H179Z");
        line(g, soft, 0.7, "M190.6 -91.4L186 -77.6M195.4 -91.4L200 -77.6");
        // What she has read since breakfast.
        lying(g, 178, -1, 25, 5.4, ink.navy); lying(g, 181, -6.4, 22, 4.6, ink.ochre); lying(g, 177, -11, 24, 5, ink.moss);
        // The chair, without arms, so there is room for legs.
        large(g, () => {
        for (const x of [84, 140]) inked(g, wash(ink.wood, 0.9), `M${x} -12H${x + 6}L${x + 4.4} .2H${x + 1.6}Z`, 0.8);
        inked(g, seatDark, "M78 -11Q74 -40 76 -60Q78 -69 86 -68Q94 -67 94 -58L95 -28H146Q152 -28 151.4 -20L150 -11Z");
        inked(g, seat, "M92 -29Q90 -34 96 -35H145Q152 -34.6 151.6 -28Q151 -22.6 145 -22.6H97Q92 -23 92 -29Z");
        line(g, soft, 0.8, "M80 -18H149M84 -58Q82 -40 85 -24");
        });
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          // What the window lets in lies on the wall beside it, and wanders over that in the course of a chapter.
          const [x, y] = [-40 + 20 * often(1), -26 + 5 * often(1, 0.6)];
          const [wide, high] = [21, 21];
          fill(g, warm ? `rgba(255,176,120,${0.34 * warm})` : light ? "rgba(255,218,140,.36)" : "rgba(160,184,232,.13)", [0, 1].flatMap((i) => [0, 1].map((j) => `M${x + i * (wide + 2)} ${y - j * (high + 2) + i * 5}l${wide} 4.6v${-high}l${-wide} -4.6Z`)).join(""));
        });

        const [which] = chapter(s);
        const from = Math.min(2, Math.floor(which));
        const k = which - from;
        const [hipX, hipY, back, headTurn, thigh, shin] = POSES[from].map((v, i) => v + (POSES[from + 1][i] - v) * k);
        /** So much she is in one of the three ways, and in no hurry. */
        const upsideDown = Math.max(0, 1 - which * 1.6);
        const draped = Math.max(0, which - 2);
        const hips: Place = [hipX, hipY + 0.5 * often(15)];
        const neck = towards(hips, back, BACK);
        const nods = headTurn + 2.4 * often(6) * upsideDown;
        const head = towards(neck, 270 + nods, 9.4);
        /** Her book is always as far from her nose as it was in chapter one. */
        const faces = 180 + nods;
        const book = towards(towards(head, faces, 21), 90 + nods, 1.6);
        const shoulder = towards(neck, back + 180, 5);
        const bends: Place = [Math.cos(rad(90 + nods)), Math.sin(rad(90 + nods))];

        const leg = (late: number, colour: string, isNear: boolean) => {
          const swings = 9 * often(18, late) * upsideDown + 16 * often(27, late) * draped;
          const knee = towards(hips, thigh + (isNear ? 0 : 9) + 0.3 * swings, THIGH);
          const foot = towards(knee, shin + (isNear ? 0 : -12 * upsideDown - 14 * draped) + swings, SHIN);
          pipe(g, colour, 7.4, `M${hips}L${knee}L${mix(knee, foot, 0.5)}`);
          // Striped socks, and no shoes.
          const sock = `M${mix(knee, foot, 0.55)}L${foot}`;
          line(g, rim, 7, sock); line(g, wash([206, 96, 84]), 5.4, sock);
          const toes = towards(foot, shin + swings + 82, 6.4);
          line(g, rim, 6.4, `M${foot}L${toes}`); line(g, wash([206, 96, 84]), 4.8, `M${foot}L${toes}`);
          for (const q of [0.66, 0.82]) { const [x, y] = mix(knee, foot, q); const a = rad(shin + swings + 90); line(g, pick("#fbf1e2", "#d9cdbd"), 1.5, `M${x - 2.6 * Math.cos(a)} ${y - 2.6 * Math.sin(a)}L${x + 2.6 * Math.cos(a)} ${y + 2.6 * Math.sin(a)}`); }
        };
        const arm = (shade: string, by: number) => {
          const grip = towards(towards(book, 90 + nods, 6 + by), faces + 180, 3);
          const [elbow, wrist] = reach({ from: shoulder, to: grip, half: HALF_ARM, bends });
          pipe(g, shade, 5.8, `M${shoulder}L${elbow}L${mix(elbow, wrist, 0.72)}`);
          at(g, wrist[0], wrist[1], Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]), 0.86, () => hand(g, skin, 1));
        };

        large(g, () => {
        leg(1.3, trousersDark, false);
        arm(jumperDark, -2);
        // Her plait does what the floor wants, whatever the rest of her does.
        const nape = towards(towards(head, faces + 180, 6.6), 90 + nods, 3);
        const places: Place[] = [nape];
        for (let i = 0; i < BEADS; i++) {
          const out = towards([0, 0], faces + 180, 1);
          const heavy = Math.min(1, 0.45 + i * 0.3);
          const [dx, dy] = [out[0] * (1 - heavy) + 0.1 * often(9, i * 0.4), heavy + out[1] * (1 - heavy)];
          const far = Math.hypot(dx, dy) || 1;
          const [x, y] = places[i];
          const falls: Place = [x + (4 * dx) / far, y + (4 * dy) / far];
          places.push(falls[1] > -4 ? [x + 3.8, -4] : falls);
        }
        // With her head down it lies along the back of it, over the crown, and hangs from there. On its way it flies over her head, and not across her face.
        const over = smooth((draped - 0.25) / 0.65);
        const onHead = OVER_HEAD.map(([toBack, toCrown]) => towards(towards(head, faces + 180, toBack), 270 + nods, toCrown));
        const beads = [mix(nape, onHead[0], over)];
        for (let i = 1; i <= BEADS; i++) {
          const falls = wayFrom(places[i - 1], places[i]);
          const lies = i < onHead.length ? wayFrom(onHead[i - 1], onHead[i]) : 90 + 2 * often(9, i * 0.4);
          const turned = smooth(1.4 * over - 0.05 * i);
          beads.push(towards(beads[i - 1], falls + ((lies > -30 ? lies - 360 : lies) - falls) * turned, 4));
        }
        const plait = () => { beads.slice(1).forEach(([x, y], i) => room.round(g, girl.ink, x, y, 3.2 - i * 0.16, 2.8 - i * 0.14, 0, 0.8)); const [x, y] = beads[BEADS - 1]; line(g, wash([92, 148, 120]), 2.2, `M${x - 1.8} ${y + 1}h3.6`); };
        // Her back.
        at(g, hips[0], hips[1], rad(back - 270), 1, () => {
          inked(g, jumper, `M-7.2 3Q-8.2 -8 -7 -${BACK - 5}Q-6 -${BACK} 0 -${BACK + 1}Q6 -${BACK} 6.6 -${BACK - 5}Q8.4 -9 7 3Q0 6 -7.2 3Z`);
          line(g, soft, 0.8, "M-6.6 -1.4Q0 1 6.4 -1.4");
          inked(g, skin.shade, `M-2.6 -${BACK - 1}V-${BACK + 4}H2.6V-${BACK - 1}Z`, 0);
        });
        leg(0, trousers, true);
        const turns = momentOf(s, [2.6, 8.6, 13.8], 0.5, 0.35);
        at(g, head[0], head[1], rad(nods), 0.94, () => { g.scale(-1, 1); side(g, girl, { gaze: [0.4 + 0.5 * Math.sin(s * TAU * 0.4), 0.2], open: blinks(t, 9.6), brows: 1 + 0.8 * momentOf(s, [3.2, 9.2, 14.4], 1.2), smile: 1.2, blush: 0.6 + 0.8 * upsideDown }); });
        plait();
        // The book: its boards from the side, its pages, and the one that she turns.
        at(g, book[0], book[1], rad(nods), 1, () => {
          inked(g, paper, "M5.4 -11.4L-2 -9.6V9.6L5.4 11.4Z", 0.7);
          if (turns > 0.02) inked(g, paper, `M-1 -9.4Q${4 + 4 * turns} ${-10 - 3 * turns} ${5.6 + 3 * Math.sin(turns * 3.1)} ${-11 + 2 * turns}V${9 + turns}Q3 9.4 -1 9.4Z`, 0.6);
          inked(g, wash(ink.oxblood), "M4.4 -12.4L-3.6 -10.6V10.6L4.4 12.4Z", 0.9);
          line(g, wash(ink.brass, 0.95, 0.86), 1, "M-1.6 -10V10");
          inside(g, "M4.4 -12.4L-3.6 -10.6V10.6L4.4 12.4Z", () => fill(g, paper, "M-.2 -5L3.4 -5.6V-1L-.2 -.6Z"));
        });
        arm(jumper, 1);
        });
      },
    },
  };
};
