import { TAU, glow, seeded, type Pen, type Rgb } from "../look";
import type { MakeCostume } from "../costume";
import { banks, worldCostume } from "../world";
import { city } from "./city";
import { life } from "./life";
import { deepTools } from "./tools";

const PERIOD = 60;

/** A city on the sea bed. Each finished post grows one more coral on its reef. */
export const deep: MakeCostume = (look, moving) => {
  const { light, tone } = look;
  const sea = life(look);
  const { ink, pens, coral, kelp, starfish, bubble, pebbles } = sea;
  const { wash, form, draw, disc, plate, at, label } = pens;
  const town = city(look, sea);
  const colours: readonly Rgb[] = [ink.coral, ink.pink, ink.violet, ink.brass, ink.glow];
  const tuft = (g: Pen, x: number, i: number, h: number) => coral(g, x, 0.6, h, i, colours[i % 5]);

  return worldCostume(look, {
    period: PERIOD,
    beyond: deepTools(look, sea, town),
    avatarMargin: "0 14px 0 12px",
    scene: { still: town.still, movesIn: { x: 900, y: 0, w: 540, h: 172 }, move: (g, t) => town.move(g, t, PERIOD, moving) },
    fromHeader: {
      area: { x: 578, y: 0, w: 96, h: 50 },
      still: (g) => {
        // Net floats on their lines.
        for (const [x, y, r, colour] of [[596, 20, 6, ink.glow], [622, 32, 7.4, ink.coral], [648, 17, 5.4, ink.violet]] as const) {
          draw(g, `M${x} 0L${x} ${y - r}`, 0.7, wash(ink.brass, 0.9));
          if (!light) glow(g, x, y, r * 2.4, colour, 0.36);
          disc(g, x, y, r, tone(light ? 0.34 : 0.46, colour), 0.6);
          draw(g, `M${x - r} ${y}C${x - r * 0.4} ${y + r * 0.5} ${x + r * 0.4} ${y + r * 0.5} ${x + r} ${y}M${x} ${y - r}C${x - r * 0.6} ${y - r * 0.4} ${x - r * 0.6} ${y + r * 0.4} ${x} ${y + r}M${x} ${y - r}C${x + r * 0.6} ${y - r * 0.4} ${x + r * 0.6} ${y + r * 0.4} ${x} ${y + r}`, 0.5, wash(ink.brass, 0.9));
          disc(g, x - r * 0.4, y - r * 0.44, r * 0.2, "rgba(255,255,255,.85)", 0);
        }
      },
    },
    cards: {
      half: 22,
      tall: 31,
      things: [
        (g, x, on, since) => sea.octopus(g, x, 0.6, 1.04, on, since),
        (g, x, on, since) => sea.hermit(g, x, 0.6, 1.2, on, since),
        (g, x, on, since) => sea.diver(g, x, 0.6, 1.02, on, since),
        (g, x, on) => sea.clam(g, x, 0.6, 1.3, on),
        (g, x, on, since) => sea.submarine(g, x, -2 - on * 5 - Math.sin(since * 2) * on, 0.94, on, since * 14 * on),
      ],
      edge: (g, box, x, i) => {
        pebbles(g, x, 0.6, 50, i);
        const way = x > box.w / 2 ? -1 : 1;
        tuft(g, x + way * 30, i + 1, 9);
        tuft(g, x + way * 39, i + 3, 6);
      },
    },
    tile: (g, box, i) => {
      // Weed up one side, with a star on the corner.
      kelp(g, 1, box.h - box.r, box.h * 0.52, -3, light ? 0.5 : 0.5);
      starfish(g, box.w - 9, 1, 4.6, colours[i % 5], 0.3 + i);
    },
    button: (g, x) => starfish(g, x + 3, -2.6, 4.4, ink.coral, 0.4),
    bar: (g, x, big, i) => {
      tuft(g, x, i, big ? 12 : 8);
      if (big) tuft(g, x + 10, i + 2, 8);
      pebbles(g, x + 2, 0.5, 26, i);
    },
    avatar: (g) => {
      // A diver's helmet round the reader.
      const brass = wash(ink.brass, 0.72);
      g.strokeStyle = pens.line;
      g.lineWidth = 4.6;
      g.beginPath();
      g.arc(0, 0, 18.4, 0, TAU);
      g.stroke();
      g.strokeStyle = brass;
      g.lineWidth = 3.5;
      g.stroke();
      for (let i = 0; i < 8; i++) disc(g, Math.cos((i / 8) * TAU + 0.4) * 18.4, Math.sin((i / 8) * TAU + 0.4) * 18.4, 0.8, tone(light ? 0.95 : 0.4, ink.brass), 0);
      for (const side of [-1, 1]) plate(g, side * 22 - 2, -4, 4, 8, 1.4, brass, 0.55);
      form(g, "M-3.4-20.4L-2.6-23.6L2.6-23.6L3.4-20.4Z", brass, 0.55);
      draw(g, "M-4.6-24L4.6-24", 1.5);
    },
    rule: (g, w, q, i) => {
      // A rope with a knot or two, and what the tide tied to it.
      const at1 = w * (0.4 + q() * 0.3);
      const rope = tone(light ? 0.6 : 0.6, ink.brass);
      const y = (x: number) => Math.sin(x * 0.02 + i) * 1.6;
      for (const [width, colour] of [[2.6, pens.line], [1.8, rope]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = width;
        g.beginPath();
        for (let x = 6; x <= w - 6; x += 6) g.lineTo(x, y(x));
        g.stroke();
      }
      for (let x = 9; x < w - 8; x += 5) draw(g, `M${x} ${(y(x) + 0.8).toFixed(1)}l2-1.6`, 0.4);
      for (const x of [6, w - 6]) disc(g, x, y(x), 3, rope, 0.6);
      at(g, at1, y(at1), 1, () => {
        draw(g, "M0-8.4L0 7M-3.6-4.4L3.6-4.4M-6.6 2C-6 8.4 6 8.4 6.6 2", 2.2, wash(ink.rock, 1));
        disc(g, 0, -9.6, 1.7, "rgba(0,0,0,0)", 1);
      });
      starfish(g, at1 * 0.46, y(at1 * 0.46), 4.4, colours[i % 5], i);
      for (const dx of [18, 27, 33]) bubble(g, at1 + dx, y(at1 + dx) - 5 + (dx % 3), 1 + (dx % 4) * 0.5);
    },
    ring: (g, R, share) => {
      // A porthole: as much of its rim shines as has been read.
      g.lineWidth = 8.6;
      g.strokeStyle = tone(light ? 0.3 : 0.3, ink.brass);
      g.beginPath();
      g.arc(0, 0, R - 2.6, 0, TAU);
      g.stroke();
      if (share > 0.01) {
        g.strokeStyle = wash(ink.glow, 0.9);
        g.lineWidth = 3;
        g.lineCap = "round";
        g.beginPath();
        g.arc(0, 0, R - 2.6, -Math.PI / 2, -Math.PI / 2 + TAU * share);
        g.stroke();
      }
      g.strokeStyle = pens.line;
      g.lineWidth = 0.6;
      for (const r of [R + 1.7, R - 6.9]) {
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.stroke();
      }
      const bolts = R > 24 ? 10 : 6;
      for (let i = 0; i < bolts; i++) disc(g, Math.sin(((i + 0.5) / bolts) * TAU) * (R - 2.6), -Math.cos(((i + 0.5) / bolts) * TAU) * (R - 2.6), 1.2, wash(ink.brass, 0.9), 0.45);
    },
    tools: (g, R) => {
      // The round button is a pearl in its shell.
      for (const side of [-1, 1]) at(g, 0, 0, 1, () => {
        g.scale(side, 1);
        form(g, `M0 ${R + 7}C${R * 0.8} ${R + 7} ${R + 7} ${R * 0.6} ${R + 5} ${-R * 0.06}C${R + 2} ${R * 0.2} ${R + 1} ${R * 0.4} ${R * 0.8} ${R * 0.66}C${R * 0.5} ${R + 1} ${R * 0.2} ${R + 1.6} 0 ${R + 1.6}Z`, wash(ink.pink, 0.6), 0.6);
        draw(g, `M${R * 0.3} ${R + 1.4}L${R * 0.4} ${R + 6}M${R * 0.66} ${R * 0.86}L${R * 0.86} ${R * 0.86 + 4}M${R * 0.96} ${R * 0.4}L${R + 4.6} ${R * 0.5}`, 0.5);
      });
      if (!light) glow(g, 0, 0, R + 10, ink.glow, 0.24);
      g.strokeStyle = tone(light ? 0.24 : 0.5, ink.glow);
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(0, 0, R - 1, 0, TAU);
      g.stroke();
    },
    footer: (g, { w, right, field }) => {
      const bed = banks([right(1340), 130, 9], [20, 110, 7]);
      g.fillStyle = tone(light ? 0.34 : 0.3, ink.sand);
      for (const [from, to] of [[-2, 260], [right(1010), w + 4]]) {
        g.beginPath();
        g.moveTo(from, 1);
        for (let x = from; x <= to; x += 4) g.lineTo(x, Math.min(1, bed(x) + 1));
        g.lineTo(to, 1);
        g.fill();
      }
      const foot = (x: number) => bed(x) + 1;
      for (const [x, h] of [[14, 92], [26, 70], [40, 104], [56, 58], [70, 80]]) kelp(g, x, foot(x), h, 9, light ? 0.5 : 0.5);
      for (const [x, h, k] of [[96, 22, 0], [116, 15, 2], [134, 18, 1], [156, 10, 3]]) coral(g, x, foot(x), h, k, colours[k + 1]);
      // A wreck nobody has debugged yet.
      const [wx, wy] = [right(1296), foot(right(1296)) + 3];
      at(g, wx, wy, 1.24, () => {
        draw(g, "M6-16L10-50M4-32L17-35M7-42L15-44", 1.5, wash(ink.sand, 1));
        form(g, "M9-46C16-46 22-40 24-31L16-33C15-38 12-42 9-46Z", light ? "rgba(255,255,255,.8)" : tone(0.4, ink.rock), 0.5);
        form(g, "M-32-2C-34-10-36-14-40-19C-24-14 6-13 34-21C33-13 28-5 22 0Z", tone(light ? 0.5 : 0.46, ink.sand), 0.65);
        draw(g, "M-37-14.6C-22-10 8-9.6 32-16.6M-35-9C-22-6 8-5.6 29-11", 0.5);
        form(g, "M-9-8L-2-9L1-3L-5-1L-10-3Z", light ? tone(0.8, ink.abyss) : "#0a1220", 0.45);
        for (const dx of [-24, 12, 22]) disc(g, dx, -10 - dx * 0.05, 1.8, light ? tone(0.8, ink.abyss) : "#0a1220", 0.5);
        g.save();
        g.rotate(-0.04);
        label(g, "SEGFAULT", -20, -3.4, 4, light ? tone(0.9, ink.abyss) : tone(0.9, ink.line));
        g.restore();
      });
      sea.octopus(g, right(1222), foot(right(1222)), 1.1, light ? 0 : 0.4, 0);
      for (const [x, h, k] of [[1186, 14, 3], [1240, 12, 0], [1360, 24, 0], [1378, 17, 1], [1396, 21, 2]]) coral(g, right(x), foot(right(x)), h, k, colours[k]);
      for (const [x, h] of [[1412, 88], [1426, 64], [1438, 104]]) kelp(g, right(x), foot(right(x)), h, -9, light ? 0.5 : 0.5);
      if (field) at(g, field.x + field.w - 20, field.y + 0.6, 1, () => (tuft(g, 0, 0, 12), tuft(g, 9, 1, 8)));
    },
    footerMoves: (right) => ({
      area: { x: right(1080), y: -92, w: 110, h: 90 },
      move: (g, t) => {
        const q = (t / PERIOD) * TAU;
        const r = seeded(4);
        for (let i = 0; i < 6; i++) sea.fish(g, right(1134) + Math.sin(q * 2 + r()) * 34 + (r() - 0.5) * 24, -52 + (r() - 0.5) * 26, (Math.cos(q * 2) >= 0 ? 1 : -1) * 0.8, i % 3 ? ink.brass : ink.coral, Math.sin(q * 30 + i));
      },
    }),
    bars: (g, bar, i) => {
      // A tall day has grown a head of tentacles.
      const x = bar.x + bar.w / 2;
      for (let k = -2; k <= 2; k++) draw(g, `M${x + k * bar.w * 0.18} ${bar.y + 1}c${k * 0.6}-3 ${k * 1.4}-4 ${k * 1.1}-7`, 1.3, wash(colours[i % 5], 0.8));
    },
    air: { count: 22, rounds: 2, rises: true, draw: (g, x, y, i, size, turn) => bubble(g, x + Math.sin(turn * TAU * 6 + i) * 3, y, 1.2 + size * 2.2, 0.9) },
  });
};
