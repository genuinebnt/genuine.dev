import { ownOf } from "../../themeOptions";
import { type MakeCostume, type Theme } from "../costume";
import { fadingEnds, strongEnds } from "../kit";
import { TAU, glow, type Pen } from "../look";
import { banks, worldCostume } from "../world";
import { tinyAlive } from "./alive";
import { tinyBuildings } from "./buildings";
import { tinyPages } from "./pages";
import { square } from "./square";
import { tinyThings } from "./things";
import { tinyTools } from "./tools";

const PERIOD = 60;

/** A town inside a computer: chips are houses, a memory stick is a long house of flats. Each finished post is somebody who moves in there. */
const make: MakeCostume = (look, moving) => {
  const alive = tinyAlive(look);
  const { light, tone } = look;
  const { fans: hasFans } = ownOf("tiny", look);
  const things = tinyThings(look);
  const buildings = tinyBuildings(look, things);
  const { ink, pens, ledLamp, bus, fluff, via, track, bench, sweeper, cart, little, waiting } = things;
  const { tower, terraces, blades, shop, clock, kiosk } = buildings;
  const { line, wash, form, draw, disc, plate, at, lamp } = pens;
  const { still, move } = square(look, things, buildings);

  const led = (g: Pen, x: number, i: number, s: number, y = 0.4) => at(g, x, y, s, () => {
    const colour = [ink.leaf, ink.yellow, ink.red][i % 3];
    for (const dx of [-1.8, 1.8]) draw(g, `M${dx} 0l0-5`, 1, wash(ink.tin, 1));
    if (!light) glow(g, 0, -9, 13, colour, 0.5);
    form(g, "M-3.8-5L-3.8-10C-3.8-15 3.8-15 3.8-10L3.8-5Z", wash(colour, 0.86), 0.5);
    plate(g, -4.6, -5.8, 9.2, 1.8, 0.6, wash(colour, 1), 0.4);
    draw(g, "M-2-10.4C-1.8-12.2-.8-12.8 0-12.8", 0.7, "rgba(255,255,255,.85)");
  });
  /** A resistor on the edge, its worth in ohms on its back. */
  const resistor = (g: Pen, x: number, code: string, s: number) => at(g, x, 0.4, s, () => bench(g, -13, 0, 26, code));

  /** What there is along an edge, by turns: parts of the machine, and those who live between them. */
  const lying: ((g: Pen) => void)[] = [
    (g) => {
      // A resistor on its two wires, and somebody who has to go round it.
      draw(g, "M-20 0L-11 0L-7.6-3.9L7.6-3.9L11 0L16 0", 1.5, wash(ink.copper, 1));
      plate(g, -7, -6.4, 14, 5, 1.6, wash(ink.gold, 0.8), 0.5);
      for (const [dx, colour] of [[-4.4, ink.red], [-1.4, ink.plum], [1.6, ink.orange]] as const) plate(g, dx, -6.2, 1.6, 4.6, 0, wash(colour, 0.95), 0);
      little(g, 22, 0.2, ink.blue);
    },
    (g) => {
      // The 64 on its way past a chip.
      for (let u = -21; u <= -5; u += 4) draw(g, `M${u}-2.4L${u} 0`, 1.3, wash(ink.tin, 1));
      plate(g, -24, -6.4, 22, 4.4, 0.6, wash(ink.slate, 0.95), 0.5);
      disc(g, -21, -4.2, 0.9, wash(ink.tin, 0.9), 0);
      bus(g, 12, 0.2, 0.23);
    },
    (g) => {
      // Two who pull a plug along by its cable.
      draw(g, "M-26-2.6C-20-3.4-16-3-8-3", 1.8, wash(ink.slate, 0.95));
      plate(g, -9, -6, 12, 6, 1.2, wash(ink.slate, 1), 0.5);
      plate(g, 3, -5.2, 9.6, 4.4, 0.3, wash(ink.tin, 0.95), 0.5);
      for (const v of [-4.4, -2.2]) plate(g, 6.4, v, 2.2, 1.1, 0, wash(ink.slate, 1), 0);
      little(g, -15, 0.2, ink.orange, [2.6, 1]);
      little(g, -22, 0.2, ink.plum, [2.6, 1]);
    },
    (g) => {
      // A battery as long as a garden wall, and who lives behind it.
      plate(g, -16, -6, 24, 6.2, 1, wash(ink.slate, 0.95), 0.5);
      plate(g, 1, -6, 7, 6.2, 1, wash(ink.copper, 1), 0.5);
      plate(g, 8, -4.2, 1.8, 2.6, 0.4, wash(ink.tin, 0.95), 0.4);
      draw(g, "M-13-3L-10-3M-5-3L-1.6-3M-3.3-4.7L-3.3-1.3", 0.9, "#ffffff");
      little(g, 17, 0.2, ink.leaf, [-2.6, 0.6]);
    },
  ];
  /** Who is about on the parts with little room over them, by turns. */
  const small: ((g: Pen, x: number, i: number) => void)[] = [
    (g, x) => (resistor(g, x, "10k", 0.72), waiting(g, x, 0.4, 0.76)),
    (g, x, i) => (led(g, x - 4, i, 0.94), at(g, x + 5.5, 0.4, 1.1, () => little(g, 0, 0, ink.orange))),
    (g, x) => (cart(g, x - 5, 0.4, 0.54), sweeper(g, x + 8, 0.4, 0.66)),
    (g, x) => bus(g, x, 0.6, 0.5, 1, false),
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
      led(g, w - r - 16, i / 2, 0.86);
      little(g, w - r - 8, 0.4, ink.plum);
    },
    button: (g, x) => (resistor(g, x + 9, "220", 0.62), little(g, x + 9, -5.8, ink.red)),
    bar: (g, x, _, i) => small[i % small.length](g, x, i),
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
      g.translate(0, -3);
      for (let k = 0; k < 4; k++) {
        g.fillStyle = fadingEnds(g, w, k ? ink.tin : ink.red, light ? 0.95 : 0.7);
        g.fillRect(0, 1.4 + k * 1.3, w, 0.9);
      }
      bus(g, w * (0.26 + q() * 0.46), 2.2, 0.38);
      if (w > 200) led(g, w * (i % 2 ? 0.16 : 0.84), i, 0.7, 1.6);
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
      count: 14, rounds: 1, waves: 3, rises: false,
      // Dust. Here it is as large as a hat, and some fly with it.
      one: (i, size) => {
        const colour = [ink.blue, ink.orange, ink.plum, ink.leaf][i % 4];
        const s = 1 + size * 0.4;
        const fluff = (g: Pen) => {
          if (i % 3) {
            draw(g, "M0 2.6L0 6.8", 0.5);
            little(g, 0, 12.4, colour, [-0.6, -2.4]);
          }
          for (const [dx, dy, r] of [[-2.2, 0.6, 2.2], [2.2, 0.4, 2.4], [0, -1.4, 2.8]]) disc(g, dx, dy, r, tone(light ? 0.42 : 0.6, colour), 0);
          draw(g, "M-3-.8q1.6-2.4 3.6-1.2t3 0M-2.6 1.6q2.4 1.6 4.6 0", 0.6, tone(light ? 0.9 : 0.95, colour));
        };
        return { half: 5 * s, sway: 9, draw: (g, turn) => at(g, 0, 0, s, () => fluff(g), Math.sin(turn * TAU * 3 + i) * 0.24) };
      },
    },
  });
};

export const tiny: Theme = { make, pages: tinyPages };
