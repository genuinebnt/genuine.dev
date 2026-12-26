import type { MakeOwnPage } from "../../costume";
import { handOf } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { FARTHEST, mix } from "../../paint";
import { PICTURE_LOOP } from "../../stage";
import { RIGHT } from "../../vista";
import { midnight } from "./brush";

/** The house everybody looks at goes down like stairs: over its last three balconies there is only the sky. */
const COLUMN = 57.6;
const HOUSE = { x: -62, storey: 30, street: 20, door: 23 };
/** Its three parts: from where to where, and how many floors. */
const PARTS = [{ x: HOUSE.x, w: COLUMN * 2, floors: 3 }, { x: HOUSE.x + COLUMN * 2, w: COLUMN, floors: 2 }, { x: HOUSE.x + COLUMN * 3, w: COLUMN * 2, floors: 1 }] as const;
/** Where the balconies are, ten to one: which column, which floor. */
const BALCONIES = [[0, 2], [1, 2], [0, 1], [1, 1], [2, 1], [0, 0], [1, 0], [2, 0], [3, 0], [4, 0]] as const;
const topOf = (floors: number) => -HOUSE.street - floors * HOUSE.storey;
const TERRACE = topOf(1) - 1.6;
/** Seconds: number after number lights, then it is midnight, and later they go to bed in the same order. Whoever comes to the page comes for the last three. */
const COUNT = { from: 4, every: 3, midnight: 34, off: 51, offEvery: 0.7 };
const BEFORE = 24;
/** The bottles on the roof: where each stands, and where its rocket opens. */
const BOTTLES = [{ x: 146, to: [152, -84], r: 26 }, { x: 160, to: [194, -80], r: 21 }, { x: 174, to: [140, -79], r: 19 }, { x: 188, to: [202, -86], r: 22 }, { x: 202, to: [170, -83], r: 29 }] as const;
const ROCKET = { first: 32.95, every: 2.3, lasts: 3.9 };
/** Somebody walks through the whole street with a broom, and sweeps before this house. */
const SWEEPER = { from: 8, speed: 22.2 };

/** Series: a house counts down from ten to one, balcony after balcony. Number one is late. */
export const balconies: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, mist, somebody, pool, window, guests, PAPER, flags, balloon, confetti, streamer, rocket, sparkler, lampPost, words, front } = midnight(look);
  const { form, draw, disc, plate, at, inside } = pens;
  const iron = (k = 1) => c(ink.iron, 0.94 * k, 0.8 * k);
  // By night every wall is blue: yellow is only where there is light.
  const wall: Rgb = pick(mix(mix(ink.stone, ink.cream, 0.4), ink.plum, 0.1), [92, 84, 156]);
  const trim: Rgb = pick(ink.cream, [146, 142, 206]);
  const byNight = (tint: Rgb): Rgb => pick(tint, mix(tint, [62, 62, 136], 0.6));

  const midOf = (i: number) => HOUSE.x + COLUMN * (BALCONIES[i][0] + 0.5);
  const floorOf = (i: number) => -HOUSE.street - BALCONIES[i][1] * HOUSE.storey;
  const calledAt = (i: number) => COUNT.from + i * COUNT.every;
  const sleepsAt = (i: number) => COUNT.off + i * COUNT.offEvery;
  /** How much the lamp of a balcony is on: the first is ten, the last is one. */
  const litAt = (t: number, i: number) => smooth((t - calledAt(i)) / 0.5) * (1 - smooth((t - sleepsAt(i)) / 0.7));

  /** The glass door of a balcony. While its lamp is off the room is as blue as the night. */
  const glassDoor = (g: Pen, i: number, on: number) => {
    const [x, y, h] = [midOf(i), floorOf(i), HOUSE.door];
    const G = g.createLinearGradient(0, y - h, 0, y);
    const [dark, warm]: Rgb[] = [pick([168, 198, 224], [30, 36, 80]), pick([252, 236, 198], i % 3 === 1 ? [240, 178, 128] : [240, 194, 126])];
    G.addColorStop(0, `rgb(${mix(dark, warm, on).map(Math.round)})`);
    G.addColorStop(1, `rgb(${mix(dark, mix(warm, [214, 132, 92], light ? 0.12 : 0.42), on).map(Math.round)})`);
    box(g, x - 13, y - h, 26, h, G);
    // What can be seen of the room: a lamp, a picture, a plant.
    const inRoom = shine(mix(ink.lamp, [90, 50, 40], 0.6), (light ? 0.4 : 0.6) * (0.25 + 0.75 * on));
    if (i % 3 === 0) draw(g, `M${x + 7} ${y - h}l0 4m-3.4 3.6l1.6-3.6l3.6 0l1.6 3.6Z`, 0.9, inRoom);
    if (i % 3 === 1) draw(g, `M${x - 10} ${y - 19}l7 0l0 6l-7 0Z`, 0.9, inRoom);
    for (const v of [-13, 0, 13]) draw(g, `M${x + v} ${y}L${x + v} ${y - h}`, 1.2, c(trim, 0.96, 0.7));
    draw(g, `M${x - 14.6} ${y - h - 0.6}L${x + 14.6} ${y - h - 0.6}`, 2, c(trim, 0.96, 0.66));
  };
  const shutters = (g: Pen, i: number) => {
    const [x, y, h] = [midOf(i), floorOf(i), HOUSE.door];
    for (const v of [-20.4, 14.6]) {
      plate(g, x + v, y - h, 5.8, h - 2, 0.4, c(byNight([ink.blue, ink.mint, ink.blue][BALCONIES[i][1]]), 0.86, 0.62), 0.4);
      for (let k = 1; k < 6; k++) draw(g, `M${x + v + 0.8} ${y - h + k * 3.5}l4.2 0`, 0.4);
    }
  };
  const railing = (g: Pen, i: number, on: number) => {
    const [x, y] = [midOf(i), floorOf(i)];
    plate(g, x - 25, y - 0.4, 50, 2.8, 0.5, c(trim, 0.98, 0.62), 0.5);
    // The light from the room lies on the floor.
    if (!light && on > 0.01) pool(g, x, y + 0.5, 25, [255, 222, 156], 0.95 * on, 2);
    draw(g, `M${x - 24} ${y - 9}L${x + 24} ${y - 9}`, 1.1, iron());
    draw(g, Array.from({ length: 13 }, (_, k) => `M${x - 24 + k * 4} ${y}l0-9`).join(""), 0.6, iron());
  };
  /** The number of a balcony on a paper lantern that hangs before its rail, low enough that everybody can be seen over it. */
  const lantern = (g: Pen, i: number, on: number, t: number) => {
    const [x, y] = [midOf(i), floorOf(i) - 3.5];
    const tint = PAPER[i % 4];
    const since = t - calledAt(i);
    const jump = 1 + 0.2 * Math.sin(Math.PI * Math.min(1, Math.max(0, since / 0.8)));
    const flares = on * (0.55 + 0.45 * smooth(since * 8) * (1 - smooth((since - 0.4) / 1.4)));
    if (!light) glow(g, x, y, 17, mix(tint, ink.lamp, 0.4), flares);
    at(g, x, y, jump, () => {
      disc(g, 0, 0, 5.9, light ? c(mix(ink.cream, tint, on * 0.9), 0.97) : shine(mix(mix(tint, [28, 30, 72], 0.72), mix(tint, [255, 236, 190], 0.45), on), 1), 0.5, 5.3);
      for (const v of [-5.3, 5.3]) draw(g, `M-2 ${v}L2 ${v}`, 1, iron());
      words(g, String(BALCONIES.length - i), 0, 0.2, 7, light ? (on > 0.5 ? "#fffdf6" : c(ink.line, 0.86)) : on > 0.5 ? "rgb(70,34,50)" : shine(ink.cream, 0.6));
    });
  };

  /** Who is out on each balcony, and how they pass the time. `up` is how much they cheer. */
  const party = (g: Pen, i: number, t: number, up: number, on: number) => {
    const [x, y] = [midOf(i), floorOf(i)];
    const beat = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
    const s = 17;
    const cheers = (k: number) => k + (1.8 - k) * up + up * beat(60, i) * 0.12;
    if (i === 0) {
      // Two who dance: they turn about each other.
      const turn = Math.cos((t / 60) * TAU * 12);
      for (const k of turn > 0 ? [-1, 1] : [1, -1]) somebody(g, x - 13 + k * turn * 4, y, (k * turn >= 0 ? -1 : 1) * s, guests[k > 0 ? 0 : 1], { near: cheers(1.1), far: 0.9, step: 0.25 * Math.abs(beat(24)) });
    } else if (i === 1) {
      // One looks for the first rocket.
      somebody(g, x - 15, y, s, guests[7], { near: cheers(1.2), far: 1.1, lean: 0.02 });
      at(g, x - 5, y - 13.6, 1, () => {
        draw(g, "M0 1L-3 13M0 1L3 13M0 1L.4 13", 0.8, iron());
        plate(g, -5.6, -1.7, 12, 3.4, 0.8, c(ink.gold, 0.95, 0.84), 0.4);
        plate(g, 5, -2.2, 3.6, 4.4, 0.6, c(ink.gold, 0.95, 0.84), 0.4);
      }, -0.3 + beat(2) * 0.12);
    } else if (i === 2) {
      // Grandmother in a rocking chair, and her cat on the rail.
      at(g, x - 12, y, 1, () => {
        draw(g, "M-7 0Q0 2.4 8-.4M-4 .6L-5.4-14M4 .4L4-7M-5-7L5-7", 1, c(ink.wood, 0.95, 0.8));
        somebody(g, 0, -1, 15, { ...guests[6], hair: [206, 208, 216], hat: "bun" }, { sits: true, near: 0.8 + up, far: 0.5 });
      }, beat(18) * 0.05);
      at(g, x + 16, y - 9.4, 0.42, () => form(g, "M-6 0C-7-7-3-10-1-11L-1.6-17L1-15L4-15L6.4-17L6-11C7-8 7-3 6 0Z", c(ink.black, 0.95, 0.9), 0.6));
      draw(g, `M${x + 13.6} ${y - 9.6}q-3 3 ${-1 + beat(15) * 1.6} 7`, 0.9, c(ink.black, 0.95, 0.9));
    } else if (i === 3) {
      // This one keeps it with friends who are far away: they stand on a small table, and wave back.
      draw(g, `M${x - 6} ${y}l0-8.4M${x - 1} ${y}l0-8.4`, 0.8, iron());
      plate(g, x - 8, y - 9.4, 9, 1.1, 0.3, c(ink.wood, 0.95, 0.8), 0.3);
      if (!light) glow(g, x - 3, y - 14, 13, [150, 200, 255], 0.46);
      at(g, x - 3, y - 8.8, 1, () => {
        plate(g, -6, -9.4, 12, 9, 1, c(ink.slate, 0.95, 0.95), 0.4);
        const screen = "M-5-8.4L5-8.4L5-1.4L-5-1.4Z";
        form(g, screen, light ? "rgb(214,230,246)" : "rgb(176,206,248)", 0);
        inside(g, screen, () => {
          for (const [dx, tint, late] of [[-2.3, ink.rose, 0], [2.3, ink.mint, 2]] as const) {
            draw(g, `M${dx + 1.2}-2.4l1.5 ${-2.6 - beat(70, late) * 0.7}`, 0.9, c(tint, 0.95, 0.95));
            form(g, `M${dx - 1.9}-1Q${dx - 1.8}-3.6 ${dx}-3.6Q${dx + 1.8}-3.6 ${dx + 1.9}-1Z`, c(tint, 0.95, 0.95), 0);
            disc(g, dx, -5, 1.5, c([214, 160, 128], 0.95, 0.95), 0);
            draw(g, `M${dx - 1.2}-5.8q1.2-1.2 2.4 0`, 0.9, "rgb(70,48,44)");
          }
        });
      });
      somebody(g, x - 17, y, s, guests[3], { near: cheers(1.45 + 0.12 * beat(60)), far: 0.8 });
    } else if (i === 4) {
      // Children with pots, who drive the old year out.
      for (const [dx, who, late, way] of [[-18, 3, 0, 1], [18, 5, 1.4, -1]] as const) {
        const hit = Math.max(0, beat(60, late));
        const small = 15 * way;
        // Pots and spoons are over the rail, where everybody can see who makes the noise.
        const [near, far] = [cheers(1.4 + hit * 0.3), 1.32 + up * 0.3];
        const [hx, hy] = handOf(small, near);
        const [px, py] = handOf(small, far);
        somebody(g, x + dx, y, small, guests[who], { near, far });
        form(g, `M${x + dx + px - 3.2 + way * 2.8} ${y + py - 1.4}l6.4 0l-.7 4.2l-5 0Z`, c(pick(ink.slate, [150, 156, 190]), 0.95, 0.96), 0.4);
        draw(g, `M${x + dx + px - 4.2 + way * 2.8} ${y + py - 1.4}l8.4 0`, 0.9, c(pick(ink.slate, [150, 156, 190]), 0.95, 0.96));
        draw(g, `M${x + dx + hx} ${y + hy}l${way * 5} ${-2.4 + hit * 3}`, 1, c(ink.wood, 0.96, 0.95));
      }
    } else if (i === 5) {
      // A tray of doughnuts goes round.
      const near = 1 + up * 0.5;
      const [hx, hy] = handOf(s, near);
      const [px, py] = [x - 15 + hx + 4, y + hy - 0.8];
      somebody(g, x + 15, y, -s, guests[2], { near: cheers(0.8), far: 0.2 });
      for (let k = 0; k < 4; k++) disc(g, px - 3.4 + k * 2.4, py - 1.6 - (k % 2) * 0.6, 1.5, c(ink.brick, 0.96, 0.9), 0.35, 1.2);
      plate(g, px - 6, py - 0.7, 12, 1.3, 0.5, c(ink.stone, 0.98, 0.96), 0.4);
      somebody(g, x - 15, y, s, { ...guests[6], hat: "chef" }, { near, far: 0.9 });
    } else if (i === 6) {
      // More balloons than one person should hold.
      const near = 1.3 + up * 0.4;
      const [hx, hy] = handOf(s, near);
      for (const [dx, long, tint] of [[-2.4, 7, 1], [1.4, 10, 0], [4.6, 6, 3]] as const) balloon(g, x - 15 + hx, y + hy, PAPER[tint], { long, r: 3.6, turn: dx * 0.09 + beat(6, dx) * 0.05 });
      somebody(g, x - 15, y, s, guests[5], { near, far: 0.3 + up });
    } else if (i === 7) {
      // A trumpet, held high, and somebody who has heard enough of it.
      const [near, lean] = [1.3 + up * 0.2, -0.02 + beat(30) * 0.008];
      const [hx, hy] = handOf(s, near, { lean });
      somebody(g, x + 17, y, -s, { ...guests[0], coat: ink.blue }, { near: 2 + beat(30) * 0.04, far: 2, lean: 0.03 });
      somebody(g, x - 17, y, s, guests[4], { near, far: 1.2, lean });
      at(g, x - 17 + hx, y + hy, 1.25, () => {
        const brass = c(ink.gold, 0.98, 0.98);
        draw(g, "M-3 0L7 0", 1.2, brass);
        draw(g, "M-1 0q0 2.6 2 2.6t2-2.6", 0.8, brass);
        form(g, "M6-.6L10.6-3.2L10.6 3.2L6 .6Z", brass, 0.4);
      }, -0.34 + beat(30) * 0.05);
      // In the dark they only practise.
      if (on > 0.1) for (let k = 0; k < 2; k++) {
        const u = ((t / 60) * 20 + k / 2) % 1;
        g.globalAlpha = on * smooth(u * 6) * smooth((1 - u) * 3);
        draw(g, `M${x + 6 + u * 9} ${y - 20 - u * 5}l0-5l3-.8`, 0.8, c(ink.gold, 0.95, 0.95));
        disc(g, x + 5 + u * 9, y - 20 - u * 5, 1.2, c(ink.gold, 0.95, 0.95), 0, 0.9);
        g.globalAlpha = 1;
      }
    } else if (i === 8) {
      // And this one waters the plants, as every evening.
      for (const [dx, h] of [[13, 8], [18.6, 10], [23, 7]] as const) {
        form(g, `M${x + dx - 2} ${y - 9}l4 0l-.6-3.4l-2.8 0Z`, c(ink.brick, 0.95, 0.84), 0.4);
        draw(g, `M${x + dx} ${y - 12}q-3-${h * 0.6}-3-${h}M${x + dx} ${y - 12}q0-${h * 0.7} .6-${h + 1.6}M${x + dx} ${y - 12}q3-${h * 0.5} 3.4-${h * 0.8}`, 1.1, c(ink.mint, 0.95, 0.88));
      }
      const pours = 1 - up;
      const near = 1.05 + up * 0.7;
      const [hx, hy] = handOf(s, near);
      somebody(g, x - 9, y, s, { ...guests[7], hat: undefined }, { near, far: 0.2 + up });
      at(g, x - 9 + hx + 3.4, y + hy + 0.6, 0.66, () => {
        plate(g, -5, -4, 9, 8, 1, c(ink.blue, 0.95, 0.94), 0.6);
        draw(g, "M4 1L11-4M-5-3q-5 2 0 6", 1.4, c(ink.blue, 0.95, 0.94));
      }, 0.3 * pours);
      if (pours > 0.6) for (let k = 0; k < 4; k++) disc(g, x + 10.6 + k * 0.7, y - 11.6 + (((t / 60) * 90 + k / 4) % 1) * 4, 0.45, shine([170, 214, 250], 0.9), 0);
    } else {
      // Number one was still looking for the hat, and comes running when the number is called.
      const comes = smooth((t - calledAt(9) + 0.3) / 1.3);
      const goes = smooth((t - 55.4) / 1.7);
      if (comes === 0 || goes === 1) return;
      const runs = comes < 1 || goes > 0;
      // Whoever is still inside is behind the door frame.
      inside(g, `M${x - 30} ${y - 34}L${x + 12.4} ${y - 34}L${x + 12.4} ${y + 1}L${x - 30} ${y + 1}Z`, () => somebody(g, x + 20 - 34 * comes * (1 - goes), y, goes > 0 ? s : -s, guests[1], { near: cheers(runs ? 1 : 0.7), far: 0.5 + up, step: runs ? 0.9 * Math.sin(t * 2.4 * TAU) : 0.1, lean: runs ? 0.03 : 0 }));
    }
  };

  const house = (g: Pen) => {
    // The lower parts first, so that the higher one stands on its own.
    for (const { x, w, floors } of [...PARTS].reverse()) {
      const top = topOf(floors);
      if (floors === 2) {
        form(g, `M${x - 1} ${top}L${x + 7} ${top - 13}L${x + w - 7} ${top - 13}L${x + w + 3} ${top}Z`, c(byNight(ink.slate), 0.9, 0.62), 0.5);
        plate(g, x + w - 20, top - 20, 8, 11, 0.4, c(byNight(ink.brick), 0.9, 0.6), 0.5);
        form(g, `M${x + 18} ${top - 0.6}l0-8l5-3.6l5 3.6l0 8Z`, c(trim, 0.95, 0.56), 0.4);
        window(g, x + 20, top - 8, 6, 6.4, 0.7);
      }
      if (floors === 3) form(g, `M${x - 4} ${top}L${x + 5} ${top - 14}L${x + w - 5} ${top - 14}L${x + w + 4} ${top}Z`, c(byNight(ink.slate), 0.9, 0.62), 0.5);
      plate(g, x, top, w, -top, 0.4, c(wall, 0.86, 0.44 - floors * 0.02), 0.6);
      box(g, x + 0.4, -HOUSE.street, w - 0.8, HOUSE.street, c(mix(wall, ink.night, 0.3), 0.4, 0.3));
      for (let k = 0; k <= floors; k++) box(g, x - (k === floors ? 2 : 0), topOf(k) - 1, w + (k === floors ? 4 : 0), 2, c(trim, 0.98, 0.5));
    }
    for (const i of BALCONIES.keys()) (glassDoor(g, i, 0), shutters(g, i));
    // Down in the street: a cafe, a door, and a shop for paper hats. They have nobody tonight, and only a small light.
    for (const [a, wide, name, tint] of [[-54, 74, "CAFE MIDNIGHT", ink.rose], [66, 62, "HATS & HORNS", ink.plum], [146, 70, "CLOCKS", ink.blue]] as const) {
      window(g, a, -11.4, wide, 9.4, light ? 0.8 : 0.4, light ? ink.lamp : [206, 146, 176]);
      for (let v = a; v <= a + wide; v += wide / 4) draw(g, `M${v} -11.4L${v} -2`, 0.9, c(byNight(ink.wood), 0.95, 0.7));
      plate(g, a - 2, -16.4, wide + 4, 5.2, 0.6, c(byNight(tint), 0.95, 0.8), 0.4);
      words(g, name, a + wide / 2, -13.6, 4, light ? "#fffaf0" : "rgb(214,204,226)");
      if (!light) pool(g, a + wide / 2, 1, wide * 0.6, ink.lamp, 0.22, 4);
    }
    for (let i = 0; i < 9; i++) form(g, `M${70 + i * 6.4} -3l1.8-6.6l1.8 6.6Z`, c(PAPER[i % 6], 0.95, 0.7), 0.3);
    for (let i = 0; i < 5; i++) (disc(g, 153 + i * 14, -7.2, 3.6, c(ink.cream, 0.98, 0.7), 0.6), draw(g, `M${153 + i * 14}-7.2l0-2.6M${153 + i * 14}-7.2l-.7-1.8`, 0.5, "rgb(50,46,70)"));
    plate(g, 32, -14, 16, 14, 0.6, c(byNight(ink.wood), 0.95, 0.8), 0.5);
    disc(g, 45, -7, 0.8, c(ink.gold, 0.98, 0.95), 0.2);
  };

  /** Those who came too late for a balcony stand in the street and count along. */
  const inTheStreet = (g: Pen, t: number, cheer: number) => {
    const counts = t > COUNT.from && t < COUNT.midnight ? 0.16 * Math.sin((t / 60) * TAU * 60) : 0;
    for (const [x, s, who, holds] of [[24, 17, 2, true], [14, 12, 5, false], [-48, 17, 7, false], [136, -17, 0, true], [127, 12, 3, false], [214, -17, 6, false]] as const) {
      const near = 1.3 + counts + cheer * 0.4;
      somebody(g, x, 1, s, guests[who], { near, far: 0.5 + cheer * 1.1, lean: -0.02 });
      if (!holds || cheer < 0.03) continue;
      const [hx, hy] = handOf(s, near, { lean: -0.02 });
      draw(g, `M${x + hx} ${1 + hy}l${s * 0.05}-4`, 0.5, iron());
      sparkler(g, x + hx + s * 0.05, hy - 3.4, 3.6, t, cheer);
    }
  };

  // ── The one on the roof ──
  const startsAt = (k: number) => ROCKET.first + k * ROCKET.every;
  /** Midnight is over, and they put new ones into the bottles, from right to left. */
  const refilledAt = (k: number) => 56.4 - k * 1.7;
  const bottles = (g: Pen, t: number) => BOTTLES.forEach(({ x }, k) => {
    if (t < startsAt(k) || t > refilledAt(k)) at(g, x, TERRACE - 4, 1, () => {
      draw(g, "M0 0L0-9", 0.7, c(ink.wood, 0.95, 0.9));
      plate(g, -1.5, -12, 3, 6.6, 0.3, c(PAPER[k % 4], 0.96, 0.86), 0.4);
      form(g, "M-2.2-12L0-16L2.2-12Z", c(mix(PAPER[k % 4], [60, 40, 90], 0.3), 0.96, 0.9), 0.4);
    });
    form(g, `M${x - 1.8} ${TERRACE}l0-4.6l1-1.6l0-2l1.6 0l0 2l1 1.6l0 4.6Z`, c(ink.mint, 0.9, 0.7), 0.4);
  });
  const lighter = (g: Pen, t: number, cheer: number) => {
    const waits = BOTTLES[0].x - 12;
    const last = BOTTLES[BOTTLES.length - 1].x;
    let [x, way, walks, near] = [waits, 1, false, 0.5];
    const walk = (from: number, to: number, a: number, b: number) => {
      if (t < a) return;
      const u = Math.min(1, (t - a) / (b - a));
      x = from + (to - from) * smooth(u);
      walks = u < 1;
      way = u < 1 || to > from ? Math.sign(to - from) : way;
    };
    for (let k = 1; k < BOTTLES.length; k++) walk(BOTTLES[k - 1].x - 12, BOTTLES[k].x - 12, startsAt(k - 1) + 0.6, startsAt(k) - 0.5);
    walk(last - 12, last + 9, 46.6, 48.4);
    walk(last + 9, BOTTLES[0].x + 9, 48.8, 57);
    walk(BOTTLES[0].x + 9, waits, 57.4, 59.6);
    const next = BOTTLES.findIndex((_, k) => t < startsAt(k) + 0.4);
    const holdsFire = next >= 0 && t > 20;
    if (holdsFire) near = 0.5 + 0.55 * Math.max(0, ...BOTTLES.map((_, k) => smooth((t - startsAt(k) + 0.9) / 0.4) * (1 - smooth((t - startsAt(k) - 0.1) / 0.4))));
    const refills = t > 48.4 && t < 57.2;
    if (refills) near = 1.05;
    const looksUp = next < 0 && !refills && t < 48;
    const s = 17 * way;
    const [hx, hy] = handOf(s, near);
    somebody(g, x, TERRACE, s, { ...guests[7], coat: ink.gold, scarf: ink.blue }, { near: looksUp ? 1.7 : near, far: looksUp ? 1.6 + cheer * 0.2 : refills ? 0.8 : 0.1, step: walks ? 0.6 * Math.sin((t / 60) * TAU * 70) : 0.1, lean: looksUp ? -0.03 : 0 });
    if (holdsFire) {
      const [ex, ey] = [x + hx + 4.6, TERRACE + hy + 1.4];
      draw(g, `M${x + hx} ${TERRACE + hy}L${ex} ${ey}`, 0.7, c(ink.wood, 0.95, 0.9));
      if (light) disc(g, ex, ey, 0.7, c(ink.brick, 0.95), 0);
      else (glow(g, ex, ey, 9, ink.lamp, 0.8), disc(g, ex, ey, 0.9, "rgb(255,232,180)", 0));
    }
    // A bundle of new ones under the arm.
    if (refills) for (const k of [0, 1, 2]) draw(g, `M${x + way * (1 + k)} ${TERRACE - 6.6 - k * 0.5}l${way * -9} ${-2 + k * 0.7}`, 1.3, c(PAPER[k], 0.95, 0.85));
  };
  /** The lowest roof is a terrace, with a railing before those who are on it. */
  const parapet = (g: Pen) => {
    const { x, w } = PARTS[2];
    for (let v = x + 3; v < x + w; v += 7.2) box(g, v, TERRACE - 5, 1.8, 5.4, c(trim, 0.96, 0.62));
    plate(g, x, TERRACE - 6.6, w + 1, 2, 0.4, c(trim, 0.98, 0.74), 0.4);
  };
  /** How bright a rocket that opened just now lies on everything, and its colour. */
  const flash = (t: number) => {
    for (const [k, { to }] of BOTTLES.entries()) {
      const since = t - startsAt(k) - ROCKET.lasts * 0.3;
      if (since > 0 && since < 1.5) return { x: to[0], y: to[1], tint: PAPER[k % 4], k: smooth(since * 3.4) * (1 - smooth((since - 0.2) / 1.3)) };
    }
    return null;
  };

  // ── What lies in the street, and who sweeps it ──
  const LANDED = (() => {
    const q = seeded(23);
    return Array.from({ length: 74 }, () => ({ x: -60 + q() * 288, y: q() * 2.2, at: COUNT.midnight + 4 + q() * 7.5, tint: Math.floor(q() * 6), turn: q() * 0.6 - 0.3 }));
  })();
  const sweeper = (g: Pen, t: number, from: number) => {
    const x = FARTHEST + (t - SWEEPER.from) * SWEEPER.speed;
    const broom = x + 11;
    for (const { x: px, y, at: when, tint, turn } of LANDED) if (t > when && px > broom) disc(g, px, y, 1.05, c(PAPER[tint], 0.94, 0.8), 0, 0.45, turn);
    if (t < SWEEPER.from || x < from - 20) return;
    const sweeps = x > HOUSE.x - 14;
    const step = 0.7 * Math.sin((t / 60) * TAU * 76);
    if (sweeps) {
      // The heap before the broom grows.
      const heap = LANDED.filter(({ x: px }) => px <= broom).length;
      const q = seeded(5);
      for (let i = 0; i < heap; i++) {
        const [u, v] = [q(), q()];
        const high = 0.6 + heap * 0.05;
        disc(g, broom + 1 + u * (3 + heap * 0.09), 2 - v * high * (1 - Math.abs(u - 0.4)), 1, c(PAPER[Math.floor(q() * 6)], 0.95, 0.84), 0, 0.5, q() * 2);
      }
    }
    const near = sweeps ? 0.7 + 0.16 * Math.sin((t / 60) * TAU * 76) : 1.5;
    const [hx, hy] = handOf(17, near);
    somebody(g, x, 1.6, 17, { coat: ink.slate, legs: ink.black, hair: [176, 178, 188], hat: "cap", hatInk: ink.mint, stripe: ink.gold }, { near, far: sweeps ? 0.9 : 0.2 - step * 0.5, step, lean: sweeps ? 0.03 : 0 });
    const [top, foot] = sweeps ? [[x + hx - 4, hy - 4], [broom, 0.6]] as const : [[x + hx + 3, hy + 3.4], [x + hx - 11, hy - 9]] as const;
    draw(g, `M${top[0]} ${top[1]}L${foot[0]} ${foot[1]}`, 0.9, c(ink.wood, 0.95, 0.9));
    at(g, foot[0], foot[1], 1, () => form(g, "M-1.2-3L1.2-3L2.6 1.4L-2.6 1.4Z", c(ink.gold, 0.9, 0.74), 0.4), sweeps ? -0.2 : 2.3);
  };

  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, ink.night, pick([252, 226, 206], [118, 88, 150]));
        stars(g, from, RIGHT, -56);
        const q = seeded(5);
        for (let x = -900, i = 0; x < HOUSE.x; i++) {
          const w = 26 + q() * 18;
          if (x + w > from) front(g, x, w, 52 + q() * 26, mix(ink.slate, ink.night, 0.5), i + 3, 0.3, 0.7);
          x += w + 2;
        }
        mist(g, from, HOUSE.x + 6, -84, -20, pick([240, 234, 236], [58, 50, 108]), pick(0.72, 0.6));
        const near: readonly [number, number, number, Rgb][] = [[-106, 42, 56, ink.blue], [-160, 52, 46, ink.mint], [-208, 46, 60, ink.cream], [-262, 52, 48, ink.plum], [-310, 46, 60, ink.brick], [-366, 54, 47, ink.gold], [-416, 48, 58, ink.stone], [-470, 52, 50, ink.rose], [-520, 48, 60, ink.mint], [-574, 52, 47, ink.cream], [-624, 48, 60, ink.blue], [-680, 54, 48, ink.plum], [-730, 48, 58, ink.stone]];
        for (const [i, [x, w, h, tint]] of near.entries()) {
          if (x + w < from) continue;
          front(g, x, w, h, byNight(tint), i * 7 + 2, 0.5);
          form(g, `M${x - 2} ${-h - 1}L${x + w / 2} ${-h - 14}L${x + w + 2} ${-h - 1}Z`, c(byNight(mix(ink.slate, tint, 0.2)), 0.9, 0.56), 0.5);
          plate(g, x + w / 2 - 4, -12, 8, 12, 0.6, c(byNight(ink.wood), 0.95, 0.7), 0.4);
        }
        house(g);
        box(g, from, -0.6, RIGHT - from, 3.4, c(byNight(ink.slate), 0.5, 0.42));
        for (const x of [-80, 56, -232, -390, -540, -690]) if (x > from) lampPost(g, x, 0.4, 30, 0.66);
        for (const [x, s, who, near2] of [[-120, 17, 6, 1.5], [-130, 12, 3, 1.7], [-180, 17, 5, 0.3], [-250, -17, 2, 0.4], [-300, 17, 7, 1.2], [-430, 17, 0, 0.3], [-442, 17, 1, 0.3], [-600, -17, 5, 0.4]] as const) if (x > from) somebody(g, x, 0.4, s, guests[who], { near: near2, far: 0.3, step: near2 < 0.5 ? 0.45 : 0.1 });
      },
      moves: (g, now, from) => {
        const t = (now + BEFORE) % PICTURE_LOOP;
        const cheer = smooth((t - COUNT.midnight) / 0.5) * (1 - smooth((t - 46) / 3));
        const bright = light ? null : flash(t);
        for (const i of BALCONIES.keys()) {
          const [x, y, on] = [midOf(i), floorOf(i), litAt(t, i)];
          if (on > 0.01) glassDoor(g, i, on);
          party(g, i, t, cheer, on);
          // Before their lamp is on they are only shapes in the dark.
          if (!light && on < 0.99) {
            g.save();
            g.globalCompositeOperation = "source-atop";
            box(g, x - 28, y - 29, 56, 30, `rgba(26,28,72,${(0.66 * (1 - on)).toFixed(3)})`);
            g.restore();
          }
          railing(g, i, on);
          lantern(g, i, on, t);
        }
        // Paper streamers from every balcony. They are pulled in before the lamp goes out.
        for (const i of BALCONIES.keys()) {
          const k = i % 2;
          const [x, y] = [midOf(i) + (k ? 21 : -20), floorOf(i) - 8];
          const [flown, back] = [(t - COUNT.midnight - ((i * 3 + k) % 5) * 0.14) / 1.1, (t - sleepsAt(i) + 1.6) / 1.4];
          // Over the shops they lie along the rail, so that everybody can read the signs.
          const high = BALCONIES[i][1] > 0;
          streamer(g, [x, y], high ? [x + (k ? 5 : -4), y + 18 + ((i * 5 + k * 3) % 5)] : [x + (k ? -13 : 12), y], PAPER[(i * 2 + k * 3) % 6], { slack: high ? 0 : 3.4, curls: high ? 4.4 : 3, u: Math.min(1, Math.max(0, flown)) * (1 - smooth(back)), width: 1.1 });
        }
        bottles(g, t);
        lighter(g, t, cheer);
        parapet(g);
        inTheStreet(g, t, cheer);
        // For a second its light lies on the roofs, the wall and every face.
        if (bright) {
          const { x, y, tint, k } = bright;
          const warm = mix(tint, [255, 240, 214], 0.3);
          g.save();
          g.globalCompositeOperation = "source-atop";
          const G = g.createRadialGradient(x, y, 10, x, y, 130);
          G.addColorStop(0, shine(warm, 0.44 * k));
          G.addColorStop(1, shine(warm, 0));
          box(g, x - 130, y - 130, 260, 260, G);
          g.restore();
          g.save();
          g.globalCompositeOperation = "destination-over";
          for (const { x: px, w, floors } of PARTS) {
            const top = topOf(floors);
            const F = g.createLinearGradient(0, top - 2, 0, top + 34);
            F.addColorStop(0, shine(warm, 0.3 * k));
            F.addColorStop(1, shine(warm, 0));
            const near = Math.max(0.3, 1 - Math.abs(px + w / 2 - x) / 260);
            g.globalAlpha = near;
            box(g, px, top - 1, w, 36, F);
            box(g, px - 2, top - 1.4, w + 4, 2.2, shine(warm, 0.8 * k));
          }
          // The roof next to the terrace gets it from the side.
          g.globalAlpha = 1;
          const { x: bx, w } = PARTS[1];
          const R = g.createLinearGradient(bx + 8, 0, bx + w, 0);
          R.addColorStop(0, shine(warm, 0));
          R.addColorStop(1, shine(warm, 0.36 * k));
          form(g, `M${bx + 8} ${topOf(2) - 13}L${bx + w - 7} ${topOf(2) - 13}L${bx + w + 3} ${topOf(2)}L${bx + 8} ${topOf(2)}Z`, R, 0);
          g.restore();
        }
        BOTTLES.forEach(({ x, to, r }, k) => rocket(g, [x, TERRACE - 14], [to[0], to[1]], r, (t - startsAt(k)) / ROCKET.lasts, PAPER[k % 4], k + 2, "ring"));
        // Others see it over their own roofs.
        for (const [i, [x, y, r, late]] of ([[-104, -94, 15, 1], [-176, -92, 16, 3.4], [-140, -95, 14, 7.6], [-240, -93, 16, 5.4], [-330, -93, 16, 6.4], [-470, -94, 16, 2], [-600, -93, 16, 5]] as const).entries()) if (x > from) rocket(g, [x - 6, -74], [x, y], r, (t - COUNT.midnight - late) / 3.9, PAPER[i % 4], i + 2, "ring");
        confetti(g, HOUSE.x, RIGHT, t - COUNT.midnight, 12, 40, 130, 1);
        flags(g, [-80, -29], [HOUSE.x, -46], 3, t);
        for (const [a, b] of [[-232, -80], [-390, -232], [-540, -390], [-690, -540]]) if (b > from) flags(g, [a, -29], [b, -29], 9, t);
        sweeper(g, t, from);
      },
    },
  };
};
