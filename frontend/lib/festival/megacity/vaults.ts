import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../look";
import { phase, phaseOn } from "../moon";
import type { Vista, WorldTools } from "../worldTools";
import { RIGHT } from "./districts/district";
import type { Town } from "./town";

/** The wall of drawers: how large one is, and where the arm that fetches from them runs. */
const DRAWER = { w: 12.4, h: 9.2 };
const RAIL = { top: -108, foot: -7 };
const DOOR = { x: 164, y: -52, r: 48 };
/** The station at the end of the lift, high over the city. */
const STATION = { x: 118, y: -67 };
/** How far below its middle the station's hub ends, where the lift docks. */
const DOCK = 27;

/** The two places only the owner sees: the vault where everything written is kept, and the station the days are counted from. */
export function megaVaults(town: Town): Pick<WorldTools, "library" | "calendar"> {
  const { look, light, ink, c, box, shine, people, pens } = town;
  const { isLit } = look;
  const { form, draw, disc, plate, at, lamp } = pens;
  const { somebody } = people;
  const steel = c(ink.steel, 0.92, 0.48);
  const TINTS: readonly Rgb[] = [ink.cyan, ink.cyan, ink.sign, ink.violet, ink.green, ink.red];

  const drawers = (g: Pen, from: number) => {
    box(g, from, -116, RIGHT - from, 110, c(ink.steel, 0.74, 0.2));
    const q = seeded(19);
    for (let col = Math.floor(from / DRAWER.w); col * DRAWER.w < RIGHT; col++) for (let row = 0; row < 11; row++) {
      const [x, y] = [col * DRAWER.w, -114 + row * DRAWER.h];
      const [tint, there] = [TINTS[Math.floor(q() * TINTS.length)], q()];
      box(g, x + 0.7, y + 0.7, DRAWER.w - 1.4, DRAWER.h - 1.4, c(ink.steel, 0.5 + there * 0.12, 0.28 + there * 0.1));
      box(g, x + 0.7, y + 0.7, DRAWER.w - 1.4, 0.7, shine([255, 255, 255], light ? 0.4 : 0.1));
      box(g, x + 4.2, y + 5.6, DRAWER.w - 8.4, 1, shine(ink.line, 0.6));
      const isOn = there < 0.74 && (light || isLit(col * 3 + row));
      box(g, x + 2, y + 2.4, 2.4, 1.6, isOn ? shine(tint, light ? 0.95 : 0.9) : shine(ink.line, 0.3));
      if (isOn && there < 0.1) {
        // One that is open: what is in it shines.
        if (!light) glow(g, x + 6, y + 4, 13, tint, 0.55);
        form(g, `M${x + 0.6} ${y + 2}L${x + DRAWER.w - 0.6} ${y + 2}L${x + DRAWER.w + 1.2} ${y + DRAWER.h + 0.8}L${x - 1.2} ${y + DRAWER.h + 0.8}Z`, c(tint, 0.86, 0.7), 0.4);
      }
    }
    for (let x = Math.ceil(from / 99.2) * 99.2; x < RIGHT; x += 99.2) box(g, x - 2, -116, 4, 110, c(ink.steel, 0.92, 0.34));
  };
  const library: Vista = {
    view: (g, from) => {
      drawers(g, from);
      const { x, y, r } = DOOR;
      // The door is as thick as a room, and it stands open: whoever wrote it may come in.
      box(g, x - r - 8, -116, r * 2 + 16, 116, c(ink.steel, 0.84, 0.3));
      disc(g, x, y, r, light ? "#fff3d6" : "rgb(255,214,150)", 0.8);
      if (!light) glow(g, x, y, r * 1.8, ink.lamp, 0.4);
      g.save();
      g.beginPath();
      g.arc(x, y, r - 0.6, 0, TAU);
      g.clip();
      // Inside, the shelves run away from us as far as anybody has walked.
      const floor = g.createLinearGradient(0, y, 0, y + r);
      floor.addColorStop(0, light ? "#ffe6b4" : "rgb(232,170,104)");
      floor.addColorStop(1, light ? "#e8c48c" : "rgb(120,82,62)");
      form(g, `M${x} ${y}L${x - r * 1.6} ${y + r}L${x + r * 1.6} ${y + r}Z`, floor, 0);
      for (let i = 11; i > 0; i--) for (const side of [-1, 1]) {
        const [k, back] = [1.24 / (i * 0.42 + 0.5), 1.24 / (i * 0.42 + 0.86)];
        const [near, far] = [x + side * 21 * k, x + side * 21 * back];
        for (let v = 0; v < 7; v++) {
          const at1 = (u: number, m: number) => y + (30 - u * 9.4) * m;
          form(g, `M${near} ${at1(v, k)}L${far} ${at1(v, back)}L${far} ${at1(v + 0.86, back)}L${near} ${at1(v + 0.86, k)}Z`, c(TINTS[(i * 5 + v * 3) % 6], 0.4 + Math.min(0.5, k * 0.3), 0.36 + Math.min(0.4, k * 0.26)), 0.2);
        }
      }
      somebody(g, x + 2, y + 40, 17, { coat: ink.sign, legs: ink.steel, hat: "bun" }, { near: 0.9, step: 0.3 });
      g.restore();
      g.lineWidth = 5;
      g.strokeStyle = steel;
      g.beginPath();
      g.arc(x, y, r + 1, 0, TAU);
      g.stroke();
      for (let i = 0; i < 16; i++) disc(g, x + Math.cos((i / 16) * TAU) * (r + 1), y + Math.sin((i / 16) * TAU) * (r + 1), 1.4, c(ink.sign, 0.94, 0.76), 0.35);
      // The door itself, seen from its edge.
      form(g, `M${x + r + 6} ${y - r - 2}C${x + r + 22} ${y - r + 8} ${x + r + 22} ${y + r - 8} ${x + r + 6} ${y + r + 2}Z`, c(ink.steel, 0.95, 0.56), 0.7);
      box(g, from, -6, RIGHT - from, 6, c(ink.steel, 0.5, 0.26));
      box(g, from, -6.6, RIGHT - from, 1, c(ink.line, 0.8, 0.5));
      for (const v of [RAIL.top - 3, RAIL.foot - 1.6]) box(g, from, v, x - r - 8 - from, 2, c(ink.sign, 0.92, 0.7));
      for (const [px, coat, s, near] of [[62, ink.red, 15, 1.4], [-140, ink.green, 15, 1.5], [-330, ink.sign, -15, 0.8]] as const) if (px > from) somebody(g, px, -5, s, { coat, legs: ink.steel, hat: "cap" }, { near });
      form(g, "M74-5L74-12L92-12L92-5Z", c(ink.rust, 0.86, 0.6), 0.5);
      for (let i = 0; i < 4; i++) box(g, 75.4 + i * 4, -17, 3.2, 5, c(TINTS[i + 1], 0.86, 0.7));
      // Whatever is warm from being read is slept on.
      town.cat.asleep(g, 83.4, -17, 0.56);
      people.traveller(g, -20, -5, -15, { near: 1.1 }, [-10, 0]);
    },
    moves: (g, t, from) => {
      // The arm goes to a drawer, waits, and brings what was in it to the door.
      const stops = [96, -28, 44, Math.max(-60, from + 40), 78, -4] as const;
      const highs = [-30, -86, -58, -40, -94, -66] as const;
      const u = (t / 60) * 6;
      const [i, v] = [Math.floor(u) % 6, smooth(((u % 1) - 0.3) / 0.7)];
      const next = (i + 1) % 6;
      const [x, y] = [stops[i] + (stops[next] - stops[i]) * v, highs[i] + (highs[next] - highs[i]) * v];
      box(g, x - 2, RAIL.top - 2, 4, RAIL.foot - RAIL.top + 2, c(ink.cloth, 0.95, 0.62));
      box(g, x + 1, RAIL.top - 2, 1, RAIL.foot - RAIL.top + 2, shine(ink.line, 0.4));
      plate(g, x - 6, y - 5, 12, 10, 1.4, c(ink.sign, 0.94, 0.78), 0.55);
      lamp(g, x, y - 2, 1.1, ink.cyan, 1, 8);
      const reach = v < 0.02 || v > 0.98 ? 5 : 0;
      draw(g, `M${x - 6} ${y + 2}l${-3 - reach} 0M${x + 6} ${y + 2}l3 0`, 1.6, steel);
      box(g, x - 4, y + 5, 8, 3, c(TINTS[(i + 2) % 6], 0.9, 0.8));
    },
  };

  /** A window on the ring of the station, by how far round it is: in front of the hub or behind it. */
  const RING = { rx: 52, ry: 13 };
  const calendar: Vista = {
    view: (g, from) => {
      // The planet's edge, with the city on it: from here it is one glow among many.
      const [px, r] = [60, 4600];
      const top = -30;
      /** How much lower the edge is at `x` than at its highest. */
      const bend = (x: number) => (x - px) ** 2 / (2 * r);
      if (light) {
        const sky = g.createLinearGradient(0, -122, 0, top);
        sky.addColorStop(0, "rgb(96,140,190)");
        sky.addColorStop(1, "rgb(186,212,234)");
        g.fillStyle = sky;
        g.fillRect(from, -122, RIGHT - from, 124);
      }
      const q0 = seeded(27);
      for (let i = 0; i < (RIGHT - from) / 5; i++) {
        const [sx, sy, wide, high, bright] = [from + q0() * (RIGHT - from), -122 + q0() * 100, 0.6 + q0() * 0.6, 0.6 + q0() * 0.6, q0()];
        // None of them shines through the air.
        if (sy < top - 17 + bend(sx) && (!light || i % 4 === 0)) box(g, sx, sy, wide, high, light ? `rgba(255,255,255,${0.3 + bright * 0.4})` : `rgba(226,234,255,${0.2 + bright * 0.7})`);
      }
      const air = g.createLinearGradient(0, top - 16, 0, 10);
      air.addColorStop(0, shine(light ? [214, 234, 246] : [84, 160, 230], 0));
      air.addColorStop(0.34, shine(light ? [226, 242, 250] : [96, 176, 240], light ? 0.75 : 0.5));
      air.addColorStop(1, shine(light ? [160, 210, 236] : [30, 60, 110], 0.5));
      g.save();
      g.beginPath();
      g.rect(from, -124, RIGHT - from, 126);
      g.clip();
      g.fillStyle = air;
      g.beginPath();
      g.arc(px, top + r - 14, r, 0, TAU);
      g.fill();
      const ground = g.createLinearGradient(0, top, 0, 12);
      ground.addColorStop(0, light ? "rgb(150,190,206)" : "rgb(26,44,74)");
      ground.addColorStop(1, light ? "rgb(196,214,204)" : "rgb(14,22,40)");
      g.fillStyle = ground;
      g.beginPath();
      g.arc(px, top + r, r, 0, TAU);
      g.fill();
      g.clip();
      const q = seeded(8);
      for (let i = 0; i < (RIGHT - from) / 26; i++) disc(g, from + q() * (RIGHT - from), top + 6 + q() * 34, 14 + q() * 34, light ? "rgba(222,206,164,.75)" : "rgba(40,58,72,.8)", 0, 1.6 + q() * 3);
      const towns = [[STATION.x, 1], [-20, 0.4], [-110, 0.5], [-250, 0.7], [-420, 0.5], [-600, 0.6], [-760, 0.4], [204, 0.3]] as const;
      for (const [x, k] of towns) {
        const y = top + 10 + bend(x);
        // It lies on the ground, so it is as flat as the city is from here.
        if (!light) at(g, x, y, 1, () => {
          g.scale(1, 0.24);
          glow(g, 0, 0, 54 * k, ink.glare, 0.9);
        });
        for (let i = 0; i < 90 * k; i++) {
          const [a, d] = [q() * TAU, q() ** 1.6];
          box(g, x + Math.cos(a) * 46 * k * d, y + Math.sin(a) * 6 * k * d, 0.9, 0.8, light ? shine(ink.rust, 0.7) : shine(q() < 0.8 ? ink.lamp : ink.cyan, 0.9));
        }
      }
      for (let i = 0; i < (RIGHT - from) / 40; i++) disc(g, from + q() * (RIGHT - from), top + 5 + q() * 26, 16 + q() * 26, `rgba(255,255,255,${light ? 0.7 : 0.12})`, 0, 1 + q() * 1.4);
      g.restore();
      // The lift comes up out of that glow.
      const line = g.createLinearGradient(0, STATION.y, 0, top + 8);
      line.addColorStop(0, light ? c(ink.steel, 0.95) : "rgba(226,240,255,.95)");
      line.addColorStop(1, light ? c(ink.steel, 0.5) : "rgba(255,214,170,.6)");
      draw(g, `M${STATION.x} ${STATION.y + DOCK}L${STATION.x} ${top + 9}`, 1, line);
      // The moon as it is tonight, with a base on it by now, and how it was on the seven days before the first of them was full.
      const [shade, bright] = light ? [c([150, 178, 210], 0.9), "rgb(250,252,255)"] : ["rgb(44,50,70)", "rgb(222,220,210)"];
      for (let i = 0; i < 7; i++) {
        const u = i / 6;
        const mx = -273 + 214 * u;
        if (mx > from) phase(g, mx, -65 - 23 * u - 16 * u * (1 - u), 3 + 2 * u, 0.1 + 0.13 * i, bright, shade);
      }
      const [mx, my] = [6, -92];
      if (!light) glow(g, mx, my, 26, [214, 222, 240], 0.22);
      phase(g, mx, my, 12, phaseOn(new Date()), bright, shade);
      for (const [dx, dy, s] of [[-4, -3, 2.6], [3, 3, 3.4], [-2, 6, 1.8]]) disc(g, mx + dx, my + dy, s, shine([90, 100, 126], light ? 0.16 : 0.24), 0);
      lamp(g, mx + 6, my - 4, 0.7, ink.sign, 1, 5);
      station(g);
    },
    moves: (g, t, from) => {
      const turn = t / 60;
      const { x, y } = STATION;
      // The front half of the ring: its windows go past, as days do.
      for (let i = 0; i < 24; i++) {
        const a = ((i / 24 + turn * 2) % 1) * TAU;
        if (Math.sin(a) < 0.06) continue;
        const near = Math.sin(a);
        box(g, x + Math.cos(a) * RING.rx - 1.7 * near, y + near * RING.ry - 1.4, 3.4 * near, 2.4, i % 12 === 0 ? `rgb(${ink.red})` : light ? "#ffcf6a" : "#ffe2ac");
      }
      // Two cabins, one well after the other. In the first somebody has not taken their eyes off the window since the ground.
      for (const [i, start] of [0.2, 0.7].entries()) {
        const u = (start + turn * 3) % 1;
        const cy = -20 + (STATION.y + DOCK + 26) * u;
        g.globalAlpha = smooth(u * 9) * smooth((1 - u) * 9);
        if (!light) glow(g, x, cy, 10, ink.sign, 0.5);
        plate(g, x - 3.6, cy - 5, 7.2, 9.4, 2, c(ink.red, 0.94, 0.8), 0.4);
        plate(g, x - 2.8, cy - 3.6, 5.6, 6.6, 1, light ? "rgb(255,246,220)" : "rgb(255,226,170)", 0);
        if (!i) people.traveller(g, x + 0.8, cy + 3, 6, { near: 1.2 }, [-9, 0]);
        g.globalAlpha = 1;
      }
      // A ship comes in, level, and slows down as it gets near.
      const u = (turn * 1.4 + 0.5) % 1;
      const way = 1 - (1 - smooth(u / 0.7)) ** 2;
      const [sx, sy] = [Math.max(from, -240) - 30 + (x - 74 - Math.max(from, -240) + 30) * way, y - 12];
      g.globalAlpha = smooth(u * 14) * smooth((1 - u) * 14);
      ship(g, sx, sy, u < 0.6);
      g.globalAlpha = 1;
    },
  };
  const ship = (g: Pen, x: number, y: number, isBurning: boolean) => at(g, x, y, 1, () => {
    if (isBurning) (glow(g, -15, 0, 9, ink.cyan, 0.8), form(g, "M-12-1.6L-20 0L-12 1.6Z", shine(ink.cyan, 0.9), 0));
    form(g, "M-12-3L4-4C10-3.6 13-1.4 14 0C13 1.4 10 3.6 4 4L-12 3Z", c(ink.cloth, 0.97, 0.74), 0.5);
    form(g, "M-11-3L-15-7L-7-3.4ZM-11 3L-15 7L-7 3.4Z", c(ink.red, 0.9, 0.7), 0.4);
    plate(g, 4, -2.4, 5, 2.4, 1, light ? c(ink.line, 0.8) : shine(ink.cyan, 0.9), 0.35);
  });
  const station = (g: Pen) => {
    const { x, y } = STATION;
    const { rx, ry } = RING;
    if (!light) glow(g, x, y, 70, ink.cyan, 0.16);
    const half = (from: number, to: number) => {
      for (const [width, colour] of [[8.4, pens.line], [7, c(ink.cloth, 0.96, 0.6)], [2.8, c(ink.steel, 0.8, 0.22)]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = width;
        g.beginPath();
        g.ellipse(x, y, rx, ry, 0, from, to);
        g.stroke();
      }
    };
    half(Math.PI, TAU);
    // Its wings catch the sun.
    for (const side of [-1, 1]) for (const v of [-24, -34]) {
      form(g, `M${x + side * 6} ${y + v}L${x + side * 32} ${y + v}L${x + side * 32} ${y + v + 7}L${x + side * 6} ${y + v + 7}Z`, c(ink.cyan, 0.72, 0.5), 0.5);
      for (const u of [12.5, 19, 25.5]) draw(g, `M${x + side * u} ${y + v}l0 7`, 0.4);
    }
    draw(g, `M${x - 30} ${y - 20.5}L${x + 30} ${y - 20.5}M${x - 30} ${y - 30.5}L${x + 30} ${y - 30.5}`, 0.7);
    for (const a of [0.4, Math.PI - 0.4, Math.PI + 0.5, -0.5]) draw(g, `M${x} ${y}L${x + Math.cos(a) * rx} ${y + Math.sin(a) * ry}`, 2, steel);
    plate(g, x - 6, y - 38, 12, 60, 3, c(ink.cloth, 0.97, 0.7), 0.7);
    form(g, `M${x - 4.6} ${y + 21.6}L${x + 4.6} ${y + 21.6}L${x + 1.8} ${y + DOCK}L${x - 1.8} ${y + DOCK}Z`, steel, 0.5);
    for (const v of [-32, -14, -8, 8]) box(g, x - 6, y + v, 12, 1.6, c(ink.red, 0.9, 0.7));
    for (const v of [-25, -1]) for (const u of [-3, 1]) box(g, x + u, y + v, 2, 2.4, light ? c(ink.line, 0.76) : "#ffe2ac");
    draw(g, `M${x} ${y - 38}l0-3`, 0.8);
    lamp(g, x, y - 41, 1.2, ink.red, 1, 8);
    half(0, Math.PI);
    // Nowhere in the city are the roofs as warm as up here.
    town.cat.asleep(g, x + 20, y - 34, 0.62);
  };
  return { library, calendar };
}
