import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { bodies, type Build } from "./bodies";
import { holidays } from "./holidays";
import { neighbours } from "./neighbours";

/** The roof from its side: where the eaves are, where the ridge is, and how many rows of tiles lie between them. */
const [EAVES, RIDGE, ROWS]: [Place, Place, number] = [[96, -56], [204, -84], 12];
const onRoof = (k: number): Place => [EAVES[0] + (RIDGE[0] - EAVES[0]) * k, EAVES[1] + (RIDGE[1] - EAVES[1]) * k];
/** So much of the tooth is under its middle. */
const HALF = 6;
/** Where the tooth comes down on the roof, from 0, the eaves, to 1. It lands there, lies there until it rolls, and is at the eaves and on the ground again. */
const [LANDS_AT, LANDS, ROLLS, DROPS, DOWN] = [0.62, 1.15, 3.2, 6.4, 7.05];
/** Where she stands: she waits, steps nearer to pick it up, walks back a good way, and runs. */
const girlAt = waypoints([[8.6, 50, 0], [9.6, 58, 0], [11.6, 58, 0], [14.6, -8, 0], [17.4, -8, 0], [19.7, 50, 0]]);

/** Changelog: what is new is a gap, right in front. The tooth goes on the roof, so that the next one grows towards it straight. */
export const toothOnTheRoof: MakeOwnPage = (look) => {
  const kit = holidays(look);
  const { ink, light, wash, rim, soft, inked, round, inside, arm, ground, shine, glass, white, skins, pick, pale, near, behind, bird } = kit;
  const { front } = neighbours(kit);
  const { stands, hand } = bodies(kit);
  const skin = skins.warm;
  const girl: Build = { who: { skin, hair: "tail", ink: pick("#3f3a48", "#5d5872") }, shirt: white, low: wash(ink.teal), shoe: wash(ink.red), legs: 16, trunk: 15, arm: 7.8, head: 1.14, wide: 7.4 };
  const [tile, tileDark] = [wash([104, 124, 152], 0.86, 0.72), wash([74, 92, 120], 0.9, 0.7)];
  const tooth = (g: Pen, x: number, y: number, turn: number) => at(g, x, y, turn, 1.22, () => {
    const shape = "M-5.6 -2.4C-6 -6 -3 -6.8 0 -5C3 -6.8 6 -6 5.6 -2.4C5.4 -.4 4.5 1 4.1 3C3.7 5.2 2.8 6.4 2 5.6C1.2 4.8 1.4 1.4 0 1.4C-1.4 1.4 -1.2 4.8 -2 5.6C-2.8 6.4 -3.7 5.2 -4.1 3C-4.5 1 -5.4 -.4 -5.6 -2.4Z";
    fill(g, pick("#ffffff", "#f4f1ea"), shape);
    inside(g, shape, () => fill(g, pick("#d6e2f0", "#c3c3d4"), "M7 -8V8H2Q5 .6 3.2 -7Z"));
    line(g, rim, 1, shape);
    line(g, pick("#c9d4e4", "#a9adc4"), 0.9, "M-3 -3.4Q-3 -1.6 -2.4 -.6");
  });

  /** The tooth, `u` seconds after it was thrown, as long as it is not in her hand. In the air it keeps its roots down, so that one sees what it is. */
  const flight = (u: number, from: Place): readonly [Place, number] => {
    const rest = onRoof(LANDS_AT);
    if (u < LANDS) {
      const k = u / LANDS;
      return [[from[0] + (rest[0] - from[0]) * k, from[1] + (rest[1] - HALF - from[1]) * k - 74 * k * (1 - k)], 0.3 - 0.55 * k + 0.2 * Math.sin(k * TAU)];
    }
    if (u < ROLLS) {
      const hop = u - LANDS;
      return [[rest[0] - 2 * smooth(hop / 0.5), rest[1] - HALF - 5 * Math.max(0, Math.sin(hop * 9)) * Math.max(0, 1 - hop / 0.7)], -0.25 - 0.3 * smooth(hop / 0.5)];
    }
    if (u < DROPS) {
      // From tile to tile: over each edge it falls a little, and there it waits for a moment.
      const k = ((u - ROLLS) / (DROPS - ROLLS)) ** 1.25;
      const rows = LANDS_AT * ROWS * k;
      const [row, part] = [Math.floor(rows), rows % 1];
      const [x, y] = onRoof(LANDS_AT - (row + smooth(part)) / ROWS);
      return [[x - 2 * (1 - k), y - HALF - 3.2 * Math.sin(part * Math.PI)], -0.55 - (row + smooth(part)) * 1.5];
    }
    const [x, y] = [EAVES[0], EAVES[1] - HALF];
    if (u < DOWN) { const k = (u - DROPS) / (DOWN - DROPS); return [[x - 14 * k, y + (-HALF - y) * k * k], -11.7 - 2.4 * k]; }
    const k = Math.min(1, (u - DOWN) / 1.1);
    return [[x - 14 - 14 * k, -HALF - 11 * Math.abs(Math.sin(k * Math.PI * 2)) * (1 - k)], -14.1 - 3.2 * smooth(k)];
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The backs of the houses, and between them the sea.
          fill(g, pale, "M-330 -24H20V0H-330Z");
          line(g, light ? "rgba(255,255,255,.7)" : "rgba(10,12,22,.6)", 1, "M-196 -17h16M-176 -10h20M-190 -5h12M-80 -16h12M-82 -8h14");
          for (const [x, w, h] of [[-300, 62, 40], [-150, 64, 46], [-62, 60, 38]] as const) {
            fill(g, pale, `M${x} 0V${-h}H${x + w}V0Z`);
            fill(g, near, `M${x - 5} ${-h}L${x + w * 0.26} ${-h - 17}H${x + w * 0.74}L${x + w + 5} ${-h}Z`);
            fill(g, near, `M${x + 9} ${-h + 9}H${x + 21}V${-h + 20}H${x + 9}ZM${x + w - 24} ${-h + 9}H${x + w - 12}V${-h + 20}H${x + w - 24}Z`);
          }
          line(g, near, 1.8, "M-228 0V-52M-164 0V-52");
        });
        ground(g, "street");
        // The house: a wall, a door, and the lamp over it.
        inked(g, wash(ink.wall, 0.9, 0.4), "M110 0V-50L232 -82V0Z", 0.9);
        fill(g, wash(ink.wood, 0.6, 0.5), "M110 -14H232V0H110Z");
        line(g, soft, 0.7, "M110 -14H232M122 -14V0M134 -14V0M184 -14V0M196 -14V0M208 -14V0M220 -14V0");
        shine(g, 112, -50, 60, -3, [-44.6, 6.6]);
        inked(g, wash(ink.wood, 0.86, 0.7), "M138 0V-49H180V0Z", 0.9);
        inked(g, glass(pick("#e6f2f6", "#e6f2f6"), "#ffdf9e"), "M142 -45H157.6V-14H142ZM160.4 -45H176V-14H160.4Z", 0.8);
        line(g, soft, 0.7, "M149.8 -45V-14M168.2 -45V-14M142 -34.6H157.6M142 -24.4H157.6M160.4 -34.6H176M160.4 -24.4H176");
        inked(g, wash(ink.roof, 0.8, 0.7), "M110 -53H118V-51H113V-49H110Z", 0.7);
        inked(g, glass("#fffbe8", "#ffe9b4"), "M108.6 -45Q109 -40.8 112 -40.8Q115 -40.8 115.4 -45Z", 0.7);
        inked(g, wash(ink.roof, 0.86, 0.7), "M104.6 -44.6Q106 -50.4 112 -50.4Q118 -50.4 119.4 -44.6Z", 0.8);
        // Rafters, boards, and the tiles, one row over the other.
        inked(g, wash(ink.wood, 0.8, 0.66), `M${EAVES[0] + 3} ${EAVES[1] + 5}L${RIDGE[0] + 26} ${RIDGE[1] - 1.7}V${RIDGE[1] + 5}L${EAVES[0] + 3} ${EAVES[1] + 9.4}Z`, 0.8);
        const rows = Array.from({ length: ROWS + 3 }, (_, i) => onRoof(i / ROWS));
        for (let i = ROWS + 1; i >= 0; i--) {
          const [[x, y], [x2, y2]] = [rows[i], rows[i + 1]];
          inked(g, i % 2 ? tile : wash([116, 136, 164], 0.86, 0.68), `M${x} ${y}L${x2 + 2} ${y2 + 1.4}V${y2 + 6}L${x} ${y + 5.4}Q${x - 1.6} ${y + 2.6} ${x} ${y}Z`, 0.7);
        }
        round(g, tileDark, EAVES[0] + 0.6, EAVES[1] + 2.8, 3.8, 3.8, 0, 0.9);
        round(g, tile, EAVES[0] + 0.6, EAVES[1] + 2.8, 1.7, 1.7, 0, 0.6);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const u = (t + 0.42) % 20;
        behind(g, () => {
          // A sheet on a line between two poles.
          line(g, near, 0.9, "M-228 -50Q-196 -45 -164 -50");
          const w = (k: number) => 3 * often(16, k) + 1.4 * often(25, k * 2);
          fill(g, light ? near : pale, `M-219 -48.4Q-196 -45.6 -174 -48.4Q${-172 + w(1)} -34 ${-175 + w(1.8)} -16Q${-186 + w(1)} ${-20 + w(2) * 0.6} ${-197 + w(0.4)} -16T${-219 + w(0)} -17Q${-217 + w(0.6)} -34 -219 -48.4Z`);
        });

        const [x] = girlAt(u);
        const runs = momentOf(u, [17.4], 1.9, 0.3);
        const walks = Math.max(momentOf(u, [8.7], 0.7, 0.2), momentOf(u, [11.7], 2.6, 0.3), runs);
        const stoops = smooth((u - 9.7) / 0.7) * (1 - smooth((u - 11) / 0.6));
        const has = u > 10.5;
        const throws = u > 19 ? smooth((u - 19) / 0.9) : 1 - smooth((u - 1.4) / 0.6);
        const winds = momentOf(u, [15.2], 3.4, 0.4);
        const pace = runs > 0 ? 9.5 : 5.6;
        const step = Math.sin(u * pace);
        const feet: [Place, Place] = [[-4.4 - 2.6 * step * walks, 4.4 * Math.max(0, step) * walks], [4.4 - 2.6 * step * walks, 4.4 * Math.max(0, -step) * walks]];
        const hop = 5 * runs * Math.abs(Math.cos(u * pace)) * 0.4 + 6 * momentOf(u, [0], 0.24, 0.16);
        const laughs = Math.max(1 - smooth((u - 1.6) / 0.4), momentOf(u, [7.6], 3, 0.4), 0.8 * smooth((u - 17) / 0.6), 0.45);
        // She looks after it: up to the roof, down with it, at her feet, and at the roof again.
        const looksDown = smooth((u - DROPS) / 0.6) * (1 - smooth((u - 11.2) / 0.6));
        const turn = 0.95 - 0.5 * looksDown - 0.7 * momentOf(u, [8.2], 1, 0.3) - 1.6 * momentOf(u, [11.8], 2.4, 0.3);

        const [px, py] = [x, -hop];
        let holds: Place = [0, 0];
        const lean = 0.07 * throws + 0.12 * runs + 0.5 * stoops - 0.1 * winds * (1 - runs);
        const hips = -girl.legs - 2.2 + 5 * stoops;
        at(g, px, py, 0, 1, () => stands(g, girl, { hips, lean, feet, apart: 0.8 * stoops }, (top) => {
          inside(g, `M-9 1V${top - 2}H9V1Z`, () => { for (const y of [3, 6.4, 9.8, 13.2]) line(g, wash(ink.red, 0.8, 0.7), 1.5, `M-${7.4 - 0.1 * y} ${top + y + 1}Q0 ${top + y + 2} ${7.4 - 0.1 * y} ${top + y + 1}`); });
          // One arm keeps the balance, and both hands are pressed together as long as it lies up there.
          const waits = smooth((u - 1.9) / 0.6) * (1 - smooth((u - 6.7) / 0.5));
          // On their way there they go up first, and then to the middle.
          const [up, toMiddle] = [smooth(waits * 1.6), smooth((waits - 0.4) / 0.6)];
          const w = girl.wide;
          const free: Place = [-(w - 1.6) - (5 + 5 * runs) * (1 - toMiddle) + 5 * toMiddle, top + 18 - 9 * throws * (1 - up) - 8.4 * up - 4 * runs];
          arm(g, { from: [-(w - 1.6), top + 4], to: free, half: girl.arm, bends: [-1, 0.2] }, skin.skin, { colour: girl.shirt, share: 0.6, wide: 5.4 }, hand(skin.skin, true), 3.8);
          at(g, 1.6 * lean, top - 11.4 * girl.head, -lean * 0.6 - 0.1 * throws + 0.06 * often(7), girl.head, () => front(g, girl.who, { turn, down: 1.4 * looksDown - 1.2 * (1 - looksDown), laughs, gap: true, open: blinks(t, 5.2), brows: 0.6 * (1 - looksDown) }));
          // The other one throws: far back, and up.
          const spin = winds * (u - 15.2) * TAU * 0.58;
          const points = throws * 2.5 + (1 - throws) * (0.44 + 0.3 * runs) + (winds > 0 && throws < 0.02 ? 0.9 * winds * Math.sin(spin * 1.4) : 0);
          const toward: Place = [w - 1.6 + Math.sin(points) * 15, top + 4 + Math.cos(points) * 15];
          const to: Place = waits > 0 ? [toward[0] + (0.6 - toward[0]) * toMiddle, toward[1] + (top + 9.6 - toward[1]) * up] : [toward[0] - 3 * stoops, toward[1] + 2 * stoops];
          const { end } = arm(g, { from: [w - 1.6, top + 4], to, half: girl.arm, bends: [1, 0.3] }, skin.skin, { colour: girl.shirt, share: 0.6, wide: 5.4 }, hand(skin.skin), 3.8);
          holds = end;
        }));
        // The hand in the room: the tooth is thrown from there.
        const inRoom = ([hx, hy]: Place): Place => [px + hx * Math.cos(lean) - hy * Math.sin(lean), py + hips + hx * Math.sin(lean) + hy * Math.cos(lean)];
        const LEFT_HER: Place = [66, -48];
        if (has) {
          // Out of the dust it comes up into her hand, and turns the right way up.
          const [lies, turned] = flight(10.5, LEFT_HER);
          const picked = smooth((u - 10.5) / 0.4);
          const [hx, hy] = inRoom(holds);
          tooth(g, ...mix(lies, [hx + 3.6, hy - 4], picked), turned + (0.3 - 3 * TAU - turned) * picked);
        }
        else {
          const [[fx, fy], a] = flight(u, LEFT_HER);
          if (u < LANDS) for (let i = 1; i < 6; i++) { const before = flight(Math.max(0, u - i * 0.055), LEFT_HER)[0]; g.globalAlpha = 0.5 - i * 0.08; oval(g, light ? rim : white, before[0], before[1], 1.1); g.globalAlpha = 1; }
          tooth(g, fx, fy, a);
          // Tock.
          for (const when of [LANDS, DOWN]) { const late = u - when; if (late >= 0 && late < 0.34) { g.globalAlpha = 1 - late / 0.34; line(g, rim, 1.1, `M${fx - 6 - 8 * late} ${fy + 1}l-3 -1.6M${fx + 6 + 8 * late} ${fy - 1}l3 -2`); g.globalAlpha = 1; } }
        }
        // The sparrow on the ridge has seen a good many teeth.
        const [bx, by] = onRoof(0.92);
        const starts = 5 * Math.max(0, Math.sin((u - LANDS) * 9)) * (u > LANDS && u < LANDS + 0.35 ? 1 : 0) + 2.4 * momentOf(u, [12.6, 13.2], 0.12, 0.1);
        bird(g, bx + 2, by + 0.6, 1.16, 0, starts);
      },
    },
  };
};
