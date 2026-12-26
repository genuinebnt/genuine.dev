import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { FAR_TREES, FLOOR, arm, cellPens, legs, neckOf, trunk, turning, type Build, type Figure, type Place, type Pose } from "./cells";

/** The gate between its two towers, how high its opening is, and the plate that holds it open. */
const GATE = { from: -14, to: 14, tall: 33 } as const;
const [PLATE, HIPPO] = [70, 70] as const;
/** Twice a minute the hippo wants to come too, and gets up; the gate comes down, and it sits down again. */
const RISES = [9, 29] as const;
const [UP_FOR, HALFWAY] = [2.6, 9] as const;
/** The third time the mouse comes and sits with it for a while. */
const MOUSE_AT = waypoints([[39, 2, 0], [44.4, 47, 0], [53.6, 47, 0], [58.6, 2, 0]]);

const HIPPO_HEAD = [
  "..dd...........dd...",
  ".dpph.........hppd..",
  ".dphhhhhhhhhhhhhpd..",
  "..hllhhhhhhhhhhhh...",
  "..hlhhhhhhhhhhhhh...",
  "..hhheihhhhheihhh...",
  "..hhheehhhhheehhh...",
  "..hhheehhhhheehhH...",
  ".lllllllllllllllllh.",
  "llllllllllllllllllhh",
  "lllnnllllllllnnlllhh",
  "lllnnllllllllnnllhhh",
  "llllllllllllllllhhhh",
  ".hhmhhhhhhhhhhmhhhH.",
  "..HHmmmmmmmmmmHHHH..",
  "....HHHHHHHHHHHH....",
];
const MOUSE_FRONT = [
  "..ggg.....ggg...",
  ".gpppg...gpppg..",
  ".gpppg...gpppg..",
  ".gpppgggggpppg..",
  "..ggglggggggg...",
  "...llgggggggg...",
  "..glgeigggeig...",
  "..gggeegggeegg..",
  "..gggeegpgeegg..",
  "..GggggpppgggG..",
  "...GGwwwwwwGG...",
  ".....wwwwww.....",
];
const HIPPO_SHUT = ["..hhhhhhhhhhhhhhh...", "..hhhhhhhhhhhhhhh...", "..hhheehhhhheehhH..."];
const MOUSE_HEAD = [
  "..ggg......ggg..",
  ".gpppg....gpppg.",
  ".gpppg....gpppg.",
  ".gpppggggggpppg.",
  "..gggllggggggg..",
  "...llggggggggg..",
  "...lgggeiggeig..",
  "..gggggeeggeeggp",
  "..gggggeeggeeppp",
  "..GgggggggggwwG.",
  "...GGgggggwwww..",
  ".....GGGGwww....",
];

/** The page of the graph: the gate is open only as long as somebody sits on the plate. The mouse could go through now, and looks back. */
export const somebodyMustStay: MakeOwnPage = (look) => {
  const pens = cellPens(look);
  const { ink, ramps, ramp, figure, cell, onSheet, behind, land, paint, turf, lampOf } = pens;
  const far = pens.far({ day: [122, 150, 128], night: [116, 146, 164] });
  const lamp = lampOf([120, 236, 224]);
  const hide = ramp("#a08bb0", "#8f7da6");
  const grey = ramp("#a9a4a0", "#a39da4");
  const pink = ramp("#efa39c", "#e09a96");
  const hippoBuild: Build = { trunk: [12, 10.4], leg: 6.1, arm: 6.4, legThick: 7, armThick: 6, coat: hide, sleeve: hide, trousers: hide, shoe: hide, hand: hide, shoulders: 10, hips: 7 };
  const mouseBuild: Build = { trunk: [4, 4.8], leg: 4.6, arm: 3.6, legThick: 2, armThick: 2, coat: ramps.red, sleeve: ramps.red, trousers: grey, shoe: pink, hand: pink, shoulders: 3, hips: 2 };

  const hippo = (f: Figure, up: number, waves: number, t: number) => {
    const hip: Place = [0, -8 - 4 * up];
    const y = hip[1];
    const wave = Math.sin(t * 8);
    const pose: Pose = { hip, feet: [[-8, -1], [8, -1]], hands: [[-13 - 3.6 * waves + 2 * waves * wave, y - 3 - 21 * waves], [11, y - 3]] };
    if (up > 0.15) legs(f, hippoBuild, pose, [1, -1]);
    trunk(f, hippoBuild, pose);
    f.bare(() => f.ball(0, y - 5, 7.6, 7, { ...hide, mid: hide.lit, dark: hide.mid }));
    // When it sits one sees the soles of its feet.
    for (const side of [-1, 1]) {
      const sole = 4.6 - 0.6 * up;
      f.ball(side * (12 - 3.6 * up), -sole + 0.4, sole + 0.6, sole, hide);
      if (up < 0.6) f.bare(() => f.ball(side * 12, -sole + 0.8, sole - 2, sole - 2, pink));
    }
    const [nx, ny] = neckOf(hippoBuild, pose);
    arm(f, hippoBuild, pose, 1, -1);
    arm(f, hippoBuild, pose, 0, 1);
    const face = blinks(t, 5) > 0.5 ? HIPPO_HEAD : HIPPO_HEAD.map((row, j) => HIPPO_SHUT[j - 5] ?? row);
    f.rows(nx - 10, ny - 12 + Math.round(0.5 + 0.5 * Math.sin((t / 60) * TAU * 11)), face, { h: hide.mid, H: hide.dark, l: hide.lit, d: hide.dark, p: pink.mid, e: ink.dark, i: ramps.white.lit, n: hide.line, m: hide.line });
  };
  const mouse = (f: Figure, step: number, sits: number, t: number, isFront: boolean) => {
    const hip: Place = [0, -7 + 4 * sits - (step ? Math.abs(Math.sin(step)) : 0)];
    const foot = (i: 0 | 1): Place => {
      const phase = step + (i ? Math.PI : 0);
      const stood: Place = step ? [4 * Math.cos(phase), -1 - 2 * Math.max(0, Math.sin(phase))] : [i ? 2 : -2, -1];
      return [stood[0] + ((i ? 6 : 3) - stood[0]) * sits, -1];
    };
    const y = hip[1];
    const pose: Pose = { hip, feet: [foot(0), foot(1)], hands: [[-4 - (step ? 2 * Math.cos(step) : 0), y - 3], [4 + (step ? 2 * Math.cos(step) : 0), y - 3]] };
    const tail = Math.round(1.6 * Math.sin((t / 60) * TAU * 16));
    f.limb([[-2, y], [-7, y + 2], [-10, y - 1], [-11, y - 5 + tail]], 1, pink);
    legs(f, mouseBuild, pose);
    trunk(f, mouseBuild, pose);
    for (const i of [0, 1] as const) arm(f, mouseBuild, pose, i);
    const [nx, ny] = neckOf(mouseBuild, pose);
    f.rows(nx - 8, ny - 10, (isFront ? MOUSE_FRONT : MOUSE_HEAD).map((row, j) => (blinks(t, 12.5) > 0.5 || j < 6 || j > 7 ? row : row.replaceAll("e", "g").replaceAll("i", "g"))), { g: grey.mid, G: grey.dark, l: grey.lit, p: pink.mid, w: ramps.white.mid, e: ink.dark, i: ramps.white.lit });
  };

  const stones = (f: Figure, x: number, y: number, w: number, h: number) => {
    f.box(x, y, w, h, ramps.stone);
    f.bare(() => {
      for (let j = 4; j < h - 1; j += 5) {
        f.dot(x + 1, y + j, ramps.stone.dark, w - 2);
        for (let i = 3 + ((j / 5) & 1) * 4; i < w - 1; i += 8) f.dot(x + i, y + j - 4, ramps.stone.dark, 1, 4);
      }
    });
  };
  const towers = (f: Figure) => {
    const { from, to, tall } = GATE;
    for (const x of [from - 11, to]) {
      stones(f, x, -tall - 8, 11, tall + 8);
      for (const dx of [0, 4, 8]) f.box(x + dx, -tall - 12, 3, 4, ramps.stone);
    }
    stones(f, from, -tall - 7, to - from, 7);
  };
  const bars = (f: Figure, down: number) => {
    const { from, to, tall } = GATE;
    const foot = -tall + 3 + down;
    for (let x = from + 2; x < to - 1; x += 5) {
      f.box(x, -tall, 2, foot + tall, ramps.iron);
      f.dot(x, foot, ramps.iron.dark, 1, 1);
    }
    for (let y = foot - 3; y > -tall; y -= 6) f.box(from + 1, y, to - from - 2, 1, ramps.iron);
  };
  const plate = (f: Figure, pressed: number) => {
    const sunk = Math.round(2 * (1 - pressed));
    f.box(-17, -2 - sunk, 34, 2 + sunk, ramps.gold);
    f.dot(-16, -1, lamp.burns ? ramps.gem.lit : ramps.gem.dark, 32, 1);
  };

  const tower = () => {
    cell(-66, -38, far.near, 12, 36);
    for (const dx of [-1, 4, 9]) cell(-66 + dx, -41, far.near, 4, 4);
    cell(-62, -30, far.window([255, 206, 130], 0.42), 3, 5);
    cell(-61, -48, far.near, 1, 8);
  };

  return {
    beside: {
      view(g) {
        onSheet(g, (pen) => {
          behind(pen, () => {
            for (const [x, y, tree] of [[-126, -9, "round"], [-104, -9, "tall"], [-92, -10, "round"], [-50, -10, "tall"], [-40, -9, "round"], [34, -10, "round"], [92, -10, "tall"], [101, -8, "round"]] as const) paint(x, y, FAR_TREES[tree], far.pale);
            tower();
            // The wall goes on at both sides, or one could walk round it.
            land(-165, 116, (x) => (((x % 8) + 8) % 8 < 5 ? -13 : -11), far.near);
          });
          turf();
        });
      },
      moves(g, t) {
        onSheet(g, (pen: Pen) => {
          for (let i = 0; i < 9; i++) cell(-60 + i, -48 + Math.round(0.8 * Math.sin((t / 60) * TAU * 30 - i * 0.8) * Math.min(1, i / 3)), far.near, 1, 4);
          const up = Math.max(...RISES.map((when) => smooth((t - when) / 0.8) * (1 - smooth((t - when - UP_FOR) / 0.5))));
          const down = Math.round(Math.max(...RISES.map((when) => (HALFWAY - 0.5) * smooth((t - when - 0.4) / 2.2) * (1 - smooth((t - when - UP_FOR - 0.3) / 1.6)))));
          const [at] = MOUSE_AT(t);
          const isWalking = (t > 39 && t < 44.4) || (t > 53.6 && t < 58.6);
          // The bars come down to its ears, and it makes itself small.
          const ducks = momentOf(t, RISES.map((when) => when + 0.9), UP_FOR - 0.2, 0.5);
          const sits = Math.max(smooth((t - 44.6) / 0.6) * (1 - smooth((t - 53) / 0.5)), ducks);
          lamp.halo(pen, PLATE, -2, 30, 0.34, 1 - 0.8 * up, true);

          // What is on the plate goes to the gate as light, one cell after the other.
          const [from, to] = [GATE.to + 9, PLATE - 20];
          const runs = to - ((t * 14) % (to - from + 14));
          for (let x = to; x > from; x -= 4) {
            const isNear = Math.abs(x - runs) < 5 && up < 0.5;
            const on = 1 - up > 0.5;
            cell(x, -6, ink.edge, 4, 4);
            cell(x + 1, -5, on ? (isNear ? ramps.white.lit : ramps.gem.mid) : ramps.iron.dark, 2, 2);
          }
          figure(0, FLOOR, (f) => bars(f, down));
          figure(0, FLOOR, towers);
          const looks = t < 56 ? turning(t, 53.1, 0.6) : -turning(t, 58.6, 0.6);
          const drawMouse = () => figure(at, FLOOR, (f) => mouse(f, isWalking ? (t - 39) * 7 : 0, sits, t, Math.abs(looks) < 0.6), looks < 0);
          figure(PLATE, FLOOR, (f) => plate(f, 1 - up));
          figure(HIPPO, FLOOR - 2 - Math.round(2 * up), (f) => hippo(f, up, Math.max(momentOf(t, [1.4, 21.6], 3.4, 0.5), 0.99 * momentOf(t, [55], 2.4, 0.5)), t));
          drawMouse();
        });
      },
    },
  };
};
