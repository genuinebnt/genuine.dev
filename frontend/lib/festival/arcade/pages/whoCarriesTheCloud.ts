import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth } from "../../look";
import { blinks } from "../../small";
import { waypoints } from "../../waypoints";
import { mixed } from "../pixels";
import { FLOOR, arm, between, cellPens, legs, neckOf, shoulderOf, trunk, turning, type Build, type Figure, type Place, type Pose, type Ramp } from "./cells";

/** The way of the first one: from here to the right, and back. */
const [LEFT, RIGHT] = [40, 70] as const;
/** Three times a minute: over, turn, back, the cloud is put down, the forehead is wiped, and up it goes again. */
const TURN = 20;
const [OVER, RETURNS, HOME, DOWN, STANDS, UP, READY] = [5.2, 6.2, 11.4, 12.4, 13.8, 17.6, 19] as const;
const WAY = waypoints([[0, LEFT, 0], [OVER, RIGHT, 0], [RETURNS, RIGHT, 0], [HOME, LEFT, 0]]);
/** The ways of the two behind it, how often a minute they go to and fro, and how long they need to turn round. */
const [SECOND, THIRD] = [{ from: -24, to: -5, every: 20, late: 3 }, { from: -68, to: -53, every: 30, late: 9 }] as const;
const TURNS = 1.2;
/** Where a pole is held, and how far up on it the cloud is: every one of them has a sky of its own. */
const HAND: Place = [7, -5.6];
const [LONG, SHORT, SMALL] = [34, 26, 14] as const;

/** Heads of eleven cells, from the side and from the front: a scarf tied up with a knot, and a straw hat over a white beard. */
const SCARF = {
  side: ["......rr....", ".....rrrr...", "...rrrrrrr..", "..rRRrrrrrr.", ".rrRrrrrrrrr", ".hhsssssssss", ".hhlssesses.", ".hslssEssEs.", "..ssssssss..", "..ddsssmm...", "....dsss...."],
  front: ["......rr....", ".....rrrr...", "...rrrrrrr..", "..rRRrrrrrr.", ".rrRrrrrrrrr", ".hsssssssssh", ".hssesssessh", ".hssEsssEssh", "..sssssssss.", "...ssmmmss..", ".....sss...."],
};
const HAT = {
  side: ["............", "...gggggg...", "...gggggg...", "...GGGGGG...", "gggggggggggg", ".wwsssssss..", ".wwlssesses.", ".wslssEssEs.", ".wwwssswwww.", ".wwwwwwwwww.", "...wwwwwww.."],
  front: ["............", "...gggggg...", "...gggggg...", "...GGGGGG...", "gggggggggggg", ".wsssssssss.", ".wssessessw.", ".wssEssEssw.", ".wwwwsswwww.", ".wwwwwwwwww.", "...wwwwww..."],
};
/** The one further back: a few cells, two pictures of its walk. */
const LITTLE = ["..gggg...", ".gggggg..", ".hsssss..", ".hsesse..", "..ssss...", ".ooooo...", ".ooooosss", ".ooooo...", ".ooooo..."];
const LITTLE_LEGS = [[".oo.oo...", ".oo.oo...", ".bb.bb..."], ["..ooo....", "..ooo....", "..bbb...."]];

/** Discover: how the clouds in a game are moved. Each one is on a pole, and under it walks somebody in overalls. */
export const whoCarriesTheCloud: MakeOwnPage = (look) => {
  const pens = cellPens(look);
  const { ink, ramps, ramp, figure, cell, onSheet, behind, land, paint, turf } = pens;
  const far = pens.far({ day: [116, 152, 140], night: [112, 140, 176] });
  // Not white: a white sleeve before a white beard is a part of it.
  const shirt = ramp("#8fb0d8", "#7f9dc8");
  const boot = ramp("#7a4a3c", "#73505a");
  const fluff: Ramp = { lit: "#ffffff", mid: look.light ? "#e6eef8" : "#c3cbe4", dark: look.light ? "#b9cbe2" : "#8f99c0", line: ink.edge };
  const wears = (overalls: Ramp): Build => ({ trunk: [3.7, 3.9], leg: 3.8, arm: 4.7, legThick: 2, armThick: 2, coat: shirt, sleeve: shirt, trousers: overalls, shoe: boot, hand: ramps.tan, shoulders: 2.4, hips: 1.6 });
  const [inYellow, inGreen] = [wears(ramp("#e0a02e", "#d6a24c", "#a8501c")), wears(ramps.leaf)];

  /** Flat below, and round above: `size` is half as wide as it is. */
  const cloud = (f: Figure, size: number, of = fluff) => {
    const k = size / 17;
    const lumps = () => {
      f.box(-size, Math.round(-k), size * 2, Math.round(6 * k), of, true);
      f.ball(-8 * k, -k, 7.6 * k, 5.4 * k, of);
      f.ball(2 * k, -3 * k, 8.6 * k, 6 * k, of);
      f.ball(11 * k, 0, 5.4 * k, 4 * k, of);
    };
    if (of === fluff) f.joined(of, lumps);
    else f.bare(lumps);
  };

  type Load = { long: number; angle: number; spread: number };
  const pole = ({ long, angle, spread }: Load, k: number): Place => [HAND[0] * spread + long * Math.cos(angle) * k, HAND[1] - long * Math.sin(angle) * k];

  const carrier = (f: Figure, build: Build, face: typeof SCARF, step: number, load: Load, wipes: number, t: number, open: number) => {
    const hip: Place = [0, -5 - (step ? Math.round(Math.abs(Math.sin(step))) : 0)];
    const y = hip[1];
    const foot = (i: 0 | 1): Place => {
      const phase = step + (i ? Math.PI : 0);
      return step ? [3.4 * Math.cos(phase), -1 - 2 * Math.max(0, Math.sin(phase))] : [i ? 2 : -2, -1];
    };
    // Both hands are on the pole, 4 cells apart: the further one is higher up, and when the pole lies down it is behind the other. It stays there while that one wipes the forehead.
    const upright = Math.max(0, Math.sin(load.angle));
    const [further, nearer] = [pole(load, (4 * upright) / load.long), pole(load, (4 * (1 - upright)) / load.long)];
    const brow: Place = [5 + 1.6 * Math.sin(t * 5), y - 13];
    const pose: Pose = { hip, feet: [foot(0), foot(1)], hands: [further, between(nearer, brow, wipes)], lean: Math.round(2 * (1 - upright)) };
    arm(f, build, pose, 0, 1);
    legs(f, build, pose);
    trunk(f, build, pose);
    f.joined(build.trousers, () => {
      f.box(-3, y - 3, 7, 4, build.trousers, true);
      f.box(-2, y - 5, 5, 3, build.trousers);
    });
    for (const x of [-2, 2]) f.dot(x, y - 7, build.trousers.dark, 1, 2);
    f.limb([pole(load, -2 / load.long), pole(load, 1)], 2, ramps.wood);
    const [nx, ny] = neckOf(build, pose);
    const isOpen = open * (1 - wipes) > 0.5;
    f.rows(nx - 6, ny - 10, load.spread < 0.6 ? face.front : face.side, { r: ramps.scarf.mid, R: ramps.scarf.lit, g: ramps.gold.mid, G: ramps.gold.dark, w: ramps.white.lit, h: "#3b2a34", s: ramps.tan.mid, l: ramps.tan.lit, d: ramps.tan.dark, m: ramps.red.dark, e: isOpen ? ink.dark : ramps.tan.mid, E: ink.dark });
    // It begins under the chin, not in the beard.
    const [[shoulderX, shoulderY], hand] = [shoulderOf(build, pose, 1), pose.hands[1]];
    const from: Place = [shoulderX, shoulderY + 2];
    f.limb([from, elbow(from, hand, build.arm, [0.3, 1]), hand], build.armThick, build.sleeve);
    f.ball(Math.round(hand[0]) + 0.5, Math.round(hand[1]) + 0.5, 1.6, 1.6, build.hand);
  };

  /** To and fro without a rest: where somebody is, where they look, and how far their feet have come. */
  const strolls = (t: number, { from, to, every, late }: typeof SECOND | typeof THIRD) => {
    const half = every / 2;
    const w = (t + late) % every;
    const isBack = w >= half;
    const u = isBack ? w - half : w;
    const k = Math.min(1, u / (half - TURNS));
    return { x: Math.round(isBack ? to + (from - to) * k : from + (to - from) * k), looks: turning(u, half - TURNS, TURNS) * (isBack ? -1 : 1), step: k < 1 ? u * 4.2 + 0.01 : 0 };
  };

  const hazy = (colour: string) => mixed(colour, look.light ? "#dde6f0" : "#27305a", 0.36);
  const haze: Ramp = look.light ? { lit: "#e3ebf5", mid: "#d0dcec", dark: "#b6c6dc", line: "" } : { lit: "#8d98c2", mid: "#7682ae", dark: "#5e6a97", line: "" };
  const little = { g: hazy(ramps.plum.mid), h: hazy("#3b2a34"), s: hazy(ramps.skin.mid), e: hazy(ink.dark), o: hazy(ramps.rose.mid), b: hazy(boot.mid) };

  const carriers = look.light ? far.near : far.hint([150, 170, 214], 0.42);
  /** One of the others, far away: a person of a few cells, a pole, and what is on it. */
  const other = (x: number, foot: number, step: number) => {
    paint(x - 6, foot - 14 + (step % 2), [".....xxxx....", "...xxxxxxxx..", ".xxxxxxxxxxxx", "xxxxxxxxxxxxx"], carriers);
    cell(x, foot - 14, carriers, 1, 9);
    paint(x - 1, foot, step % 2 ? [".x.", "xxx", ".x.", "x.x"] : [".x.", "xxx", ".x.", ".x."], carriers);
  };

  const hills = (x: number) => -8 - 4 * Math.floor(1.6 + 1.6 * Math.sin(x * 0.036 + 0.6) + 0.9 * Math.sin(x * 0.083));

  return {
    beside: {
      view(g) {
        onSheet(g, (pen) => {
          behind(pen, () => land(-165, 116, hills, far.pale));
          turf();
        });
      },
      moves(g, t) {
        onSheet(g, () => {
          const u = t % TURN;
          const w = t % 30;
          const farX = Math.round(-104 + 18 * (w < 15 ? w / 15 : 2 - w / 15));
          other(farX, hills(farX), Math.floor(t * 2));

          const third = strolls(t, THIRD);
          figure(third.x, FLOOR - 1, (f) => {
            const at = Math.round(5 * Math.abs(third.looks)) + 1;
            const nods = Math.round(0.5 + 0.5 * Math.sin(third.step * 2));
            f.bare(() => {
              f.dot(at, -9 - SMALL, hazy(ramps.wood.mid), 1, SMALL + 4);
              f.rows(-3, -12 + nods, LITTLE, little);
              f.rows(-3, -3, LITTLE_LEGS[Math.floor(third.step) % 2], little);
            });
          }, third.looks < 0);
          figure(third.x + (third.looks < 0 ? -1 : 1) * (Math.round(5 * Math.abs(third.looks)) + 1), FLOOR - 12 - SMALL, (f) => cloud(f, 8, haze));

          const second = strolls(t, SECOND);
          const held: Load = { long: SHORT, angle: Math.PI / 2, spread: Math.abs(second.looks) };
          const side = second.looks < 0 ? -1 : 1;
          figure(second.x, FLOOR, (f) => carrier(f, inGreen, HAT, second.step, held, 0, t, blinks(t, 4.9)), second.looks < 0);
          figure(second.x + side * pole(held, 1)[0], FLOOR + pole(held, 1)[1] - Math.round(0.5 + 0.5 * Math.sin(second.step * 2)), (f) => cloud(f, 11));

          const [x] = WAY(u);
          // It turns round with the pole before it, over the middle.
          const looks = u < HOME ? turning(u, OVER, RETURNS - OVER) : -turning(u, HOME, DOWN - HOME);
          const step = u < OVER ? u * 5.4 + 0.01 : u > RETURNS && u < HOME ? (u - RETURNS) * 5.4 : 0;
          const lies = smooth((u - DOWN) / (STANDS - DOWN)) * (1 - smooth((u - UP) / (READY - UP)));
          const load: Load = { long: LONG, angle: Math.PI / 2 - lies * 1.55, spread: Math.abs(looks) };
          const wipes = smooth((u - STANDS - 0.3) / 0.6) * (1 - smooth((u - UP + 0.9) / 0.6));
          const nods = step ? Math.round(0.6 + 0.6 * Math.sin(step * 2)) : 0;
          const isTurned = looks < 0;
          const [cx, cy] = pole(load, 1);
          figure(x, FLOOR, (f) => carrier(f, inYellow, SCARF, step, load, wipes, t, blinks(u, 3.7)), isTurned);
          figure(x + (isTurned ? -1 : 1) * cx, FLOOR + cy + nods, (f) => cloud(f, 17));
        });
      },
    },
  };
};
