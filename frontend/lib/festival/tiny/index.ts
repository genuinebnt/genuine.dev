import { ownOf } from "../../themeOptions";
import type { MakeCostume } from "../costume";
import { fadingEnds, strongEnds } from "../kit";
import { TAU, glow, haze, type Pen } from "../look";
import { banks, worldCostume } from "../world";
import { tinyAlive } from "./alive";
import { tinyBuildings } from "./buildings";
import { square } from "./square";
import { tinyThings } from "./things";
import { tinyTools } from "./tools";

const PERIOD = 60;

/** A town inside a computer: chips are houses, a memory stick is a long house of flats. Each finished post is somebody who moves in there. */
export const tiny: MakeCostume = (look, moving) => {
  const alive = tinyAlive(look);
  const { light, tone } = look;
  const { fans: hasFans } = ownOf("tiny", look);
  const things = tinyThings(look);
  const buildings = tinyBuildings(look, things);
  const { ink, pens, ledLamp, bus, fluff, via, track, bench, sweeper, cart, waiting } = things;
  const { tower, terraces, blades, shop, clock, kiosk } = buildings;
  const { line, wash, form, draw, disc, plate, at, lamp } = pens;
  const { still, move } = square(look, things, buildings);

  const led = (g: Pen, x: number, i: number, s: number, on = 1) => at(g, x, 0.4, s, () => {
    const colour = [ink.leaf, ink.yellow, ink.red][i % 3];
    for (const dx of [-1.8, 1.8]) draw(g, `M${dx} 0l0-5`, 1, wash(ink.tin, 1));
    if (!light) glow(g, 0, -9, 13, colour, 0.5 * on);
    form(g, "M-3.8-5L-3.8-10C-3.8-15 3.8-15 3.8-10L3.8-5Z", wash(colour, 0.86), 0.5);
    plate(g, -4.6, -5.8, 9.2, 1.8, 0.6, wash(colour, 1), 0.4);
    draw(g, "M-2-10.4C-1.8-12.2-.8-12.8 0-12.8", 0.7, "rgba(255,255,255,.85)");
  });
  /** A resistor on the edge, its worth in ohms on its back. */
  const resistor = (g: Pen, x: number, code: string, s: number) => at(g, x, 0.4, s, () => bench(g, -13, 0, 26, code));

  /** What lies along an edge, by turns: parts that were not soldered in yet. */
  const lying: ((g: Pen) => void)[] = [
    (g) => {
      // A resistor, bent to fit.
      draw(g, "M-24 0L-13 0L-9-3.9L9-3.9L13 0L24 0", 1.5, wash(ink.copper, 1));
      plate(g, -5.5, -6.2, 11, 4.6, 0.5, wash(ink.gold, 0.8), 0.4);
      for (const end of [-5.5, 3.1]) plate(g, end, -6.2, 2.4, 4.6, 0.4, wash(ink.tin, 0.95), 0.4);
    },
    (g) => {
      // A chip on its legs.
      for (let u = -12; u <= 12; u += 4) draw(g, `M${u}-2.4L${u} 0`, 1.3, wash(ink.tin, 1));
      plate(g, -15, -6.4, 30, 4.4, 0.6, wash(ink.slate, 0.95), 0.5);
      disc(g, -12, -4.2, 0.9, wash(ink.tin, 0.9), 0);
      draw(g, "M-7-4.2L10-4.2", 0.8, wash(ink.tin, 0.7));
    },
    (g) => {
      // A plug at the end of its cable.
      draw(g, "M-26 .2C-20 .2-18-3-8-3", 2, wash(ink.slate, 0.95));
      plate(g, -9, -6, 12, 6, 1.2, wash(ink.slate, 1), 0.5);
      plate(g, 3, -5.2, 9.6, 4.4, 0.3, wash(ink.tin, 0.95), 0.5);
      for (const v of [-4.4, -2.2]) plate(g, 6.4, v, 2.2, 1.1, 0, wash(ink.slate, 1), 0);
    },
    (g) => {
      // The flat battery that remembers the time.
      plate(g, -11, -3.4, 22, 3.6, 0.8, wash(ink.tin, 0.95), 0.5);
      plate(g, -8.4, -5.4, 16.8, 2.2, 0.8, wash(ink.gold, 0.8), 0.5);
    },
  ];

  return worldCostume(look, {
    ...alive,
    period: PERIOD,
    beyond: tinyTools(look, things, buildings),
    avatarMargin: "0 9px",
    scene: { still, movesIn: { x: 870, y: 0, w: 570, h: 192 }, move: (g, t) => move(g, t, PERIOD, moving) },
    cards: {
      half: 25, tall: 42,
      things: [
        (g, x, on) => ledLamp(g, x, 0.4, 0.5, 1, on),
        (g, x, on, since) => (cart(g, x - 8, 0.4, 0.92), at(g, x + 16, 0.4, 0.92, () => sweeper(g, 0, 0, 1), Math.sin(since * 5) * 0.05 * on)),
        (g, x) => at(g, x, 0.4, 0.92, () => kiosk(g)),
        (g, x, _, since) => at(g, x, 0.4, 0.66, () => {
          // A small fan on its foot, for the warm days.
          form(g, "M-9 0L-6-7L6-7L9 0Z", wash(ink.slate, 0.8), 0.7);
          plate(g, -23, -54, 46, 47, 5, wash(ink.slate, light ? 0.62 : 0.5), 0.8);
          disc(g, 0, -30.5, 21, light ? tone(0.14, ink.sky) : tone(0.5, [176, 202, 236]), 0.7);
          blades(g, 0, -30.5, 21, hasFans ? since * 5 : 0);
          for (const [dx, dy] of [[-19, -50], [19, -50], [-19, -11], [19, -11]]) disc(g, dx, dy, 1.5, tone(0.2, ink.line), 0.4);
        }),
        (g, x, on) => at(g, x + 6, 0.4, 0.47, () => clock(g, 0, 0, on)),
      ],
      edge: (g, x, i, aside) => at(g, x + aside, 0.2, 1, () => lying[i % lying.length](g)),
    },
    tile: (g, { r, w }, i) => {
      // Two tracks go round the corner together, as tracks do: in straight lines.
      track(g, `M.2 ${r + 15}L.2 ${r * 0.7}L${r * 0.7} .2L${r + 21} .2`, 1.8);
      track(g, `M-3.6 ${r + 9}L-3.6 ${r * 0.7 - 1.6}L${r * 0.7 - 1.6}-3.6L${r + 13}-3.6`, 1.2);
      for (const [x, y, size] of [[0.2, r + 16, 2.4], [r + 22, 0.2, 2.4], [-3.6, r + 10, 1.8], [r + 14, -3.6, 1.8]]) via(g, x, y, size);
      led(g, w - r - 12, i / 2, 0.72);
    },
    button: (g, x) => resistor(g, x + 9, "220", 0.62),
    bar: (g, x, big, i) => (i % 2 ? led(g, x, i, big ? 0.86 : 0.68) : resistor(g, x - 4, "10k", big ? 0.8 : 0.6)),
    avatar: (g) => {
      // The one who writes here is a part of the machine too: legs on both sides, and a dot where the first one is.
      for (const side of [-1, 1]) for (const y of [-9, -3, 3, 9]) {
        const from = Math.sqrt(17.4 ** 2 - y * y);
        form(g, `M${side * from} ${y - 1.5}L${side * 20.4} ${y - 1.5}L${side * 23.4} ${y + 0.4}L${side * 23.4} ${y + 1.9}L${side * 20} ${y + 1.5}L${side * from} ${y + 1.5}Z`, wash(ink.tin, 0.9), 0.45);
      }
      g.strokeStyle = wash(ink.slate, 0.8);
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(0, 0, 17.8, 0, TAU);
      g.stroke();
      lamp(g, -12.6, -12.6, 1.9, ink.leaf, 1, 9);
    },
    rule: (g, w, q, i) => {
      // The ribbon cable out of town, its first wire red, and the 64 on it.
      for (let k = 0; k < 4; k++) {
        g.fillStyle = fadingEnds(g, w, k ? ink.tin : ink.red, light ? 0.95 : 0.7);
        g.fillRect(0, 1.4 + k * 1.3, w, 0.9);
      }
      bus(g, w * (0.26 + q() * 0.46), 2.2, 0.38);
      if (w > 200) led(g, w * (i % 2 ? 0.16 : 0.84), i, 0.7);
    },
    ring: (g, R, share) => {
      // A coil. Its copper has been wound as far as the reader has come.
      const wide = R > 24 ? 8 : 5.6;
      const middle = R + 1.4 - wide / 2;
      g.strokeStyle = line;
      g.lineWidth = wide * 0.72 + 1;
      g.beginPath();
      g.arc(0, 0, middle, 0, TAU);
      g.stroke();
      g.strokeStyle = wash(ink.slate, light ? 0.42 : 0.5);
      g.lineWidth = wide * 0.72;
      g.stroke();
      const turns = Math.round((TAU * middle) / (R > 24 ? 3.4 : 2.9));
      for (let i = 0; i < Math.round(turns * share); i++) at(g, 0, 0, 1, () => {
        const d = `M-.5 ${-middle - wide / 2}L.5 ${-middle + wide / 2}`;
        draw(g, d, R > 24 ? 2.9 : 2.4, tone(light ? 0.92 : 0.2, light ? [150, 90, 54] : ink.copper));
        draw(g, d, R > 24 ? 2.1 : 1.7, wash(ink.copper, 0.86));
        draw(g, `M-.3 ${-middle - wide * 0.3}L0 ${-middle}`, 0.6, "rgba(255,255,255,.6)");
      }, ((i + 0.5) / turns) * TAU);
    },
    tools: (g, R) => {
      // A brass standoff, seen from above.
      const side = (r: number) => Array.from({ length: 6 }, (_, i) => `${(Math.sin((i / 6) * TAU) * r).toFixed(1)} ${(-Math.cos((i / 6) * TAU) * r).toFixed(1)}`).join("L");
      const [out, inside] = [(R + 2.4) / 0.866, R - 0.2];
      g.beginPath();
      for (let i = 0; i < 6; i++) g.lineTo(Math.sin((i / 6) * TAU) * out, -Math.cos((i / 6) * TAU) * out);
      g.closePath();
      g.arc(0, 0, inside, 0, TAU, true);
      g.fillStyle = wash(ink.gold, 0.86);
      g.fill("evenodd");
      draw(g, `M${side(out)}Z`, 0.7);
      draw(g, `M${side(out - 1.6)}Z`, 0.5, "rgba(255,255,255,.55)");
    },
    footer: (g, { w, right, field, isLow }) => {
      const s = isLow ? 0.62 : 1;
      const board = banks([90, 190, 5], [right(1330), 210, 6]);
      // The board, with its tracks: strongest at both ends.
      const ground = (alpha: number) => strongEnds(g, w, light ? [150, 200, 170] : [38, 78, 68], alpha);
      g.fillStyle = ground(light ? 0.8 : 0.9);
      g.beginPath();
      g.moveTo(0, 8);
      for (let x = 0; x <= w; x += 12) g.lineTo(x, board(x) - 1);
      g.lineTo(w, board(w) - 1);
      g.lineTo(w, 8);
      g.fill();
      // Left: the shop, and who sweeps in front of it.
      const y = board(90);
      shop(g, 14, y + 1, 0.76 * s);
      ledLamp(g, 14 + 124 * s, y + 1, 0.82 * s);
      if (!isLow) {
        cart(g, 176, board(176) + 1, 0.92);
        sweeper(g, 204, board(204) + 1, 0.94);
        fluff(g, 222, board(222) + 1, 1);
      }
      // Right: the houses at the other end of the board, and somebody who waits.
      const on = (x: number, draw: (at: number) => void) => draw(right(x));
      on(1404, (x) => tower(g, x, board(x), 17 * s, (isLow ? 54 : 78) * s, ink.blue, 0.94, 8.6 * s, "1000µF 16V", 12));
      if (!isLow) on(1364, (x) => tower(g, x, board(x), 12, 46, ink.plum, 0.86, 8.6, "", 3));
      if (!isLow) on(1276, (x) => terraces(g, x, board(x + 30), 1.9, [[4, 26], [5, 42], [3, 30]], 0.8, 7));
      on(isLow ? 1340 : 1206, (x) => at(g, x, board(x) + 1, 0.98 * s, () => kiosk(g)));
      on(isLow ? 1300 : 1156, (x) => ledLamp(g, x, board(x) + 1, 0.74 * s));
      if (!isLow) on(1088, (x) => at(g, x, board(x) + 1, 0.9, () => (bench(g, 0, 0, 40, "472"), waiting(g, 24, 1.6, 0.98))));
      if (field) at(g, field.x + field.w - 26, field.y, 1, () => (led(g, 0, 0, 0.8), led(g, 10, 1, 0.8)));
    },
    bars: (g, bar, i) => {
      // A tall day has its light on.
      at(g, bar.x + bar.w / 2, bar.y - 0.4, 1, () => led(g, 0, i, 0.62));
    },
    air: {
      count: 14, rounds: 1, rises: false,
      draw: (g, x, y, i, size, turn) => {
        const sway = x + Math.sin(turn * TAU * 3 + i) * 9;
        // Dust. Here it is as large as a hat.
        const s = 0.8 + size * 0.7;
        if (!light && i % 3 === 0) haze(g, sway, y, 9, 9, 0, tone(1, ink.lamp), 0.1);
        at(g, sway, y, s, () => {
          disc(g, 0, 0, 2.4, wash(ink.dust, light ? 0.34 : 0.3), 0.3, 1.9);
          draw(g, "M-2-1q2-3 4-1M-1 1.6q2 1 3-.6M-3 .6q-1.4 1-.6 2", 0.4, tone(0.5, ink.dust));
        }, turn * TAU * (i % 2 ? 2 : -2) + i);
      },
    },
  });
};
