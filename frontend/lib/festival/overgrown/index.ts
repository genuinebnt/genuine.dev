import { ownOf } from "../../themeOptions";
import type { MakeCostume } from "../costume";
import { fadingEnds, strongEnds } from "../kit";
import { TAU, glow, seeded, type Pen } from "../look";
import { banks, worldCostume } from "../world";
import { overgrownAlive } from "./alive";
import { overgrownCity } from "./city";
import { POUR, overgrownGarden } from "./garden";
import { overgrownPlants } from "./plants";
import { overgrownStreet } from "./street";
import { overgrownTools } from "./tools";

const PERIOD = 60;

/** A city many years after its people: plants have taken it back, and one small robot keeps a garden in the street. Each finished post is something more that grows there. */
export const overgrown: MakeCostume = (look) => {
  const alive = overgrownAlive(look);
  const { light, tone } = look;
  const { animals } = ownOf("overgrown", look);
  const plants = overgrownPlants(look);
  const garden = overgrownGarden(plants);
  const city = overgrownCity(plants, garden);
  const { ink, pens, c, close, white, dark, stem, greens, leaf, tuft, flower, umbel, tree, seedling, bird } = plants;
  const { robot, barrow, bench, pumpkin, sunflower } = garden;
  const { meter, screen, hydrant, shelter, lampPost, deer, fox, hedgehog, mushrooms } = city;
  const { line, form, draw, disc, plate, at } = pens;
  const { still, move } = overgrownStreet(plants, garden, city);
  const [deep, middling, , fresh] = greens(0.86);

  /** A flower's face, seen from the front. */
  const face = (g: Pen, x: number, y: number, r: number, tint: string, petals = 8) => {
    for (let i = 0; i < petals; i++) leaf(g, x, y, r, r * 0.34, (i / petals) * TAU + 0.2, tint, 0.3);
    disc(g, x, y, r * 0.32, c(ink.sun, 0.95), 0.3);
  };

  /** A poppy with its two leaves, 13 high. */
  const poppy = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    stem(g, deep, 1.1, 0, 0, 0.4, -4, 0, -8);
    for (const turn of [-0.6, -2.54]) leaf(g, 0, -0.6, 6.4, 1.9, turn, close(ink.leaf, 0.95), 0.35);
    const petal = close(ink.coral, 1);
    for (const side of [-1, 1]) at(g, 0, -7.4, side, () => form(g, "M0 .4C3.4 1 5.8-1.2 5.2-4.2C3.6-5.8 1-5.4 0-3.6Z", petal, 0.5));
    form(g, "M0-6.9C-3.2-7.8-3.4-11-2.2-12.2C-1-13.2 1-13.2 2.2-12.2C3.4-11 3.2-7.8 0-6.9Z", petal, 0.5);
    disc(g, 0, -10.8, 1.5, dark, 0, 1.1);
  });

  /** Grass, highest in its middle and gone after `half` to each side, with a small round flower at each of `heads`. */
  const patch = (g: Pen, half: number, seed: number, heads: readonly (readonly [dx: number, h: number])[] = [], petal = "", eye = "") => {
    const q = seeded(seed);
    for (let dx = -half; dx <= half; dx += 1.6 + q() * 1.4) {
      const h = 2 + 4.4 * (1 - (dx / half) ** 2) * (0.5 + q() * 0.5);
      draw(g, `M${dx.toFixed(1)} .2q0-${(h * 0.6).toFixed(1)} ${((q() - 0.5) * 4).toFixed(1)} -${h.toFixed(1)}`, 1.1, close(q() < 0.65 ? ink.leaf : ink.fresh, light ? 1 : 0.9));
    }
    for (const [dx, h] of heads) {
      stem(g, deep, 0.7, dx, 0, dx, -h);
      for (let p = 0; p < 5; p++) disc(g, dx + Math.cos((p / 5) * TAU) * 1.4, Math.sin((p / 5) * TAU) * 1.4 - h, 1.1, petal, light ? 0.3 : 0);
      disc(g, dx, -h, 0.9, eye, 0);
    }
  };
  /** What lies along an edge, by turns: what came up there, and who lives in it. */
  const lying: ((g: Pen) => void)[] = [
    (g) => patch(g, 23, 2, [[-9, 3.8], [4, 4.6]], white, close(ink.sun, 1)),
    (g) => (at(g, -10, 0, 1, () => patch(g, 7, 5)), mushrooms(g, 3, 0, 0.8, seeded(3))),
    (g) => patch(g, 15, 8, [[-3, 4.6], [7, 3.6]], close(ink.coral, 1), dark),
    (g) => {
      if (!animals) return patch(g, 19, 4, [[2, 4.6]], close(ink.sun, 1), close(ink.wood, 1));
      // A snail on its way.
      form(g, "M-10 0C-7-1.8 2-1.8 4-1.6C5-3.4 7-4 8.4-3C9.4-1.6 8 0 6 0Z", close(ink.cream, 0.9), 0.45);
      draw(g, "M7.4-3.4L8-6M8.6-3L10.4-5", 0.7);
      disc(g, -1.4, -3.6, 3.2, close(ink.brick, 0.95), 0.5);
      draw(g, "M-1.4-3.6C-.4-4.8 .8-3.4-.2-2.2C-1.6-1-3.8-2.4-3.2-4.4", 0.6);
    },
  ];

  return worldCostume(look, {
    ...alive,
    period: PERIOD,
    beyond: overgrownTools(plants, garden, city),
    avatarMargin: "0 7px",
    scene: { still, movesIn: { x: 1040, y: 0, w: 400, h: 190 }, move: (g, t) => move(g, t, PERIOD) },
    cards: {
      half: 25, tall: 43,
      things: [
        // It bends over to its flower when somebody comes to look.
        (g, x, on, since) => {
          const q = seeded(5);
          flower(g, x + 18, 0.4, 9, "daisy", q);
          seedling(g, x + 23, 0.4, 5);
          robot(g, x - 7, 0, 0.86, { tip: POUR * on, falls: on > 0.9 ? 20 : 0, flow: since * 16 });
        },
        (g, x, on, since) => meter(g, x, 0.4, 1, on * ((since * 0.6) % 1)),
        (g, x, on) => screen(g, x, 0.4, 0.98, on),
        (g, x) => barrow(g, x + 1, 0.4, 0.98),
        (g, x, on, since) => hydrant(g, x, 0.4, 1, on, since),
      ],
      edge: (g, x, i, aside) => at(g, x + aside, 0.4, 1, () => lying[i % lying.length](g)),
    },
    tile: (g, { r, w }, i) => {
      // Ivy has come round the corner.
      const q = seeded(i + 3);
      const points: [number, number, number][] = [];
      for (let y = r + 22; y > r; y -= 4.4) points.push([0, y, -Math.PI / 2]);
      for (let a = 0; a <= 1; a += 0.2) points.push([r - Math.cos((a * Math.PI) / 2) * r, r - Math.sin((a * Math.PI) / 2) * r, -Math.PI / 2 + (a * Math.PI) / 2]);
      for (let x = r + 4.4; x < r + 34; x += 4.4) points.push([x, 0, 0]);
      stem(g, c(ink.bark, 0.8), 1, ...points.flatMap(([x, y]) => [x, y]));
      for (const [k, [x, y, turn]] of points.entries()) for (const side of [-1, 1]) {
        const s = (6.4 + q() * 2.4) * (1 - (k / points.length) * 0.4);
        if (q() < 0.84) leaf(g, x, y, s * (side > 0 ? 0.62 : 1), s * 0.44, turn + side * (0.7 + q() * 0.5), [deep, middling, fresh][Math.floor(q() * 3)], 0.28);
      }
      if (i % 4 === 0) bird(g, w - r - 12, 0, 1);
      else mushrooms(g, w - r - 12, 0.4, 1, q);
    },
    button: (g, x) => {
      seedling(g, x + 3, 0.4, 9);
      seedling(g, x + 11, 0.4, 6);
    },
    bar: (g, x, big, i) => (i % 2 || !animals ? poppy(g, x, 0.4, big ? 1 : 0.9) : hedgehog(g, x - 1, 0.4, big ? 1 : 0.9)),
    avatar: (g) => {
      // A straw hat, for whoever is out in the garden.
      const [straw, shade] = [close([232, 204, 136], 0.94), close([190, 154, 92], 0.94)];
      at(g, 0, -14.2, 0.92, () => {
        form(g, "M-10.4 0C-10.4-9-7-12.6 0-12.6C7-12.6 10.4-9 10.4 0Z", straw, 0.6);
        form(g, "M-10.6-.6C-10.6-2.6-10.4-3.6-10-5C-4-3 4-3 10-5C10.4-3.6 10.6-2.6 10.6-.6C4 1.4-4 1.4-10.6-.6Z", close(ink.coral, 0.86), 0.45);
        form(g, "M-21 1.6C-17-1.6-13-2.2-10.4-1.4C-4 1-1 1 0 1C1 1 4 1 10.4-1.4C13-2.2 17-1.6 21 1.6C14 5.4 7 5.8 0 5.8C-7 5.8-14 5.4-21 1.6Z", straw, 0.65);
        draw(g, "M-17 2C-9 4.2 9 4.2 17 2M-6-11.4C-7.6-9-8.2-7-8.4-5M0-12.2L0-4M6-11.4C7.6-9 8.2-7 8.4-5", 0.45, shade);
        face(g, 8.6, -2.6, 4, white, 7);
      }, -0.12);
    },
    rule: (g, w, q) => {
      // An old road, broken by what wanted to come up.
      const [asphalt, paint] = [fadingEnds(g, w, light ? [176, 180, 178] : [58, 70, 78], 0.95), fadingEnds(g, w, light ? [255, 252, 240] : [150, 156, 150], 0.95)];
      const breaks = [0.2 + q() * 0.1, 0.48 + q() * 0.1, 0.74 + q() * 0.08].map((u) => u * w);
      let from = 0;
      for (const at1 of [...breaks, w]) {
        g.fillStyle = asphalt;
        g.beginPath();
        for (const [x, y] of [[from + 2, 0], [at1 - 3, 0], [at1 - 1, 2], [at1 - 4, 5], [from + 1, 5], [from + 3.4, 2.6]]) g.lineTo(x, y);
        g.fill();
        g.fillStyle = paint;
        for (let x = from + 9; x < at1 - 12; x += 17) g.fillRect(x, 2, 9, 1.1);
        from = at1;
      }
      for (const [i, x] of breaks.entries()) {
        tuft(g, x, 4, 8, 11, q, 0.8, 7);
        if (i !== 1 || w > 300) flower(g, x + 3, 4, 10, (["daisy", "poppy", "buttercup"] as const)[i], q);
      }
    },
    ring: (g, R, share) => {
      // A wreath whose leaves come out as far as one has read. The rest is still in bud.
      const big = R > 24;
      const n = big ? 26 : 18;
      const r = R - (big ? 3 : 2);
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      for (const [width, colour] of [[big ? 8 : 5.6, c(ink.moss, 0.22, 0.24)], [big ? 1.5 : 1.1, c(ink.bark, 0.7)]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = width;
        g.stroke();
      }
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * TAU - Math.PI / 2;
        const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
        if ((i + 0.5) / n > share) {
          disc(g, x, y, big ? 1.3 : 0.9, c(ink.moss, 0.7), 0.25);
          continue;
        }
        const s = big ? 9 : 6;
        leaf(g, x, y, s, s * 0.4, a + Math.PI / 2 - 0.75, [middling, fresh, deep][i % 3], 0.3);
        leaf(g, x, y, s * 0.56, s * 0.24, a + Math.PI / 2 + 0.8, [fresh, deep, middling][i % 3], 0.25);
      }
    },
    tools: (g, R) => {
      // The garden hose, laid round it, with its nozzle at the end.
      const r = R + 2.6;
      const hose = (from: number, to: number, at1: number) => {
        for (const [width, colour] of [[3.6, line], [2.5, c(ink.leaf, 0.86)], [0.7, light ? "rgba(255,255,255,.55)" : "rgba(255,255,255,.2)"]] as const) {
          g.strokeStyle = colour;
          g.lineWidth = width;
          g.beginPath();
          g.arc(0, 0, at1, from, to);
          g.stroke();
        }
      };
      hose(0.62, TAU + 0.3, r);
      at(g, Math.cos(0.62) * r, Math.sin(0.62) * r, 1, () => {
        plate(g, -1.8, -4, 3.6, 4.4, 0.6, c(ink.sun, 0.9), 0.45);
        form(g, "M-1.6-4L1.6-4L.9-7.4L-.9-7.4Z", c(ink.coral, 0.9), 0.45);
      }, 0.5);
    },
    footer: (g, { w, right, field, isLow }) => {
      const rise = banks([110, 200, 6], [right(1300), 230, 8]);
      const q = seeded(41);
      const on = (x: number, draw: (x: number, y: number) => void) => draw(x, rise(x) + 0.6);
      // Far things first, on the ground's own edge.
      if (!isLow) {
        for (const [x, h, seed] of [[right(1000), 26, 21], [right(1022), 17, 8]]) on(x, (u, y) => tree(g, u, y, h, seed, { k: 0.4, size: 1.8, many: 7, levels: 3 }));
        on(right(944), (u, y) => (deer(g, u, y, 0.42, false), deer(g, u - 22, y, -0.4, true)));
      }
      g.fillStyle = strongEnds(g, w, light ? [204, 214, 178] : [38, 54, 52], 0.95);
      g.beginPath();
      g.moveTo(0, 8);
      for (let x = 0; x < w + 12; x += 12) g.lineTo(Math.min(x, w), rise(Math.min(x, w)) - 1);
      g.lineTo(w, 8);
      g.fill();
      for (let i = 0; i < w / 10; i++) {
        const u = q();
        const x = u < 0.5 ? u * w * 0.7 : w - (1 - u) * w * 0.7;
        const near = Math.abs(x / w - 0.5) * 2;
        tuft(g, x, rise(x) + 0.6, 3 + near * 4 + q() * 2, 6, q, 0.5 + near * 0.26);
      }
      if (isLow) {
        on(58, (x, y) => shelter(g, x, y, 0.56));
        on(right(1390), (x, y) => barrow(g, x, y, 0.86));
        return;
      }
      on(92, (x, y) => shelter(g, x, y, 1.1));
      on(182, (x, y) => lampPost(g, x, y, 1.06, 7));
      on(222, (x, y) => hedgehog(g, x, y, 1.1));
      on(right(1372), (x, y) => tree(g, x, y, 106, 58, { k: 0.74, size: 3.2, many: 12 }));
      on(right(1300), (x, y) => (bench(g, x, y, 1.06), fox(g, x, y - 12, 0.9)));
      on(right(1236), (x, y) => (umbel(g, x, y, 27, q), umbel(g, x - 11, y, 20, q, 0.74)));
      on(right(1416), (x, y) => (pumpkin(g, x, y, 1), sunflower(g, x + 14, y, 40, -0.6)));
      if (field) bird(g, field.x + field.w - 24, field.y + 0.4, 1.1);
    },
    bars: (g, bar, i) => {
      const [x, y] = [bar.x + bar.w / 2, bar.y + 0.3];
      seedling(g, x, y, i % 3 ? 7 : 5);
      if (i % 3) return;
      stem(g, middling, 0.7, x, y, x, y - 7);
      face(g, x, y - 7.4, 3.4, c([ink.coral, ink.sun, ink.plum][(i / 3) % 3], 0.92, 0.7), 6);
    },
    air: {
      count: 12, rounds: 1, rises: true,
      draw: (g, x, y, i, size, turn) => {
        const a = turn * TAU;
        const sway = x + Math.sin(a * 3 + i) * 9;
        // By night every other one is a firefly.
        if (!light && i % 2) {
          const on = 0.5 + 0.5 * Math.sin(a * 9 + i * 2);
          glow(g, sway, y, 9, [214, 240, 130], 0.5 * on);
          return disc(g, sway, y, 1, `rgba(244,255,196,${0.3 + 0.7 * on})`, 0);
        }
        // The seed of a dandelion.
        at(g, sway, y, 0.8 + size * 0.5, () => {
          const thread = tone(light ? 0.4 : 0.46, ink.steel);
          stem(g, thread, 0.5, 0, 5, 0, -1);
          disc(g, 0, 5.6, 0.7, c(ink.wood, 0.9), 0, 1.4);
          for (let k = -3; k <= 3; k++) stem(g, thread, 0.4, 0, -1, k * 1.5, -5 + Math.abs(k) * 0.7);
        }, Math.sin(a * 2 + i) * 0.4);
      },
    },
  });
};
