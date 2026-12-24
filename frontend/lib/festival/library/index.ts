import type { MakeCostume } from "../costume";
import { TAU, type Look, type Pen } from "../look";
import { fadingEnds, strongEnds } from "../kit";
import { worldCostume } from "../world";
import { libraryAlive } from "./alive";
import { canyon } from "./canyon";
import { hall } from "./hall";
import { libraryStacks, type Reach } from "./stacks";
import { libraryThings, type Volume } from "./things";
import { libraryTools } from "./tools";

const PERIOD = 60;

/** An archive the size of a canyon, where somebody still puts every book back by hand. Each finished post fills one more shelf. */
export const library: MakeCostume = (look: Look, moving) => {
  const alive = libraryAlive(look);
  const { light, tone } = look;
  const things = libraryThings(look);
  const stacks = libraryStacks(look, things);
  const rooms = hall(look, things, stacks);
  const { ink, pens, dark, cream, brass, deskLamp, cloth, row, flat, pile, card, stamp, trolley, catalogue, globe, steps, reader, climber, ladder, enamel } = things;
  const { cliff } = stacks;
  const { wash, form, draw, disc, plate, at, line } = pens;
  const { still, move } = canyon(look, things, stacks);

  /** Where books come back. What it says is right, too. */
  const returns = (g: Pen) => {
    plate(g, -13, -30, 26, 30, 1, wash(ink.shade, light ? 0.72 : 0.6), 0.6);
    form(g, "M-14-30L-11-34L11-34L14-30Z", wash(ink.shade, light ? 0.86 : 0.74), 0.6);
    plate(g, -9.4, -25.6, 18.8, 4.2, 1.2, dark, 0.45);
    flat(g, -6, -22.2, 12, 2.2, 3);
    enamel(g, "return 0;", 0, -13.6, 23, 6.6, 4.1);
    plate(g, -14, -2.4, 28, 2.6, 0.4, wash(ink.shade, 0.9), 0.5);
  };
  const pencil = (g: Pen, x: number, way: number) => at(g, x, -0.6, way, () => {
    plate(g, 0, -1.2, 17, 2.4, 0, wash(ink.ochre, 0.95), 0.4);
    form(g, "M17-1.2L21.6 0L17 1.2Z", cream, 0.4);
    form(g, "M20-.42L21.6 0L20 .42Z", dark, 0);
    plate(g, -2.6, -1.2, 2.6, 2.4, 0.6, wash(ink.slip, 0.9), 0.4);
  });

  return worldCostume(look, {
    ...alive,
    period: PERIOD,
    beyond: libraryTools(look, things, stacks, rooms),
    avatarMargin: "9px 5px 0 5px",
    scene: { still, movesIn: { x: 870, y: 0, w: 570, h: 192 }, move: (g, t) => move(g, t, PERIOD, moving) },
    cards: {
      half: 23, tall: 42,
      things: [
        (g, x, on) => at(g, x - 5, 0.4, 1.12, () => deskLamp(g, on)),
        (g, x, on, since) => at(g, x - 23 + Math.sin(since * 1.6) * 3 * on, 0.4, 1.14, () => trolley(g, Math.sin(since * 1.6) * 2 * on)),
        (g, x, _, since) => at(g, x, 0.4, 0.98, () => globe(g, 0.1 + since * 0.09)),
        (g, x, on, since) => at(g, x, 0.4, 1.1, () => (steps(g), at(g, 1, -29.6, 1, () => pile(g, 0, 0, [[2, 11, 0], [1.8, 9.6, 1]]), Math.sin(since * 6) * 0.05 * on))),
        (g, x) => at(g, x, 0.4, 1.12, () => catalogue(g)),
      ],
      edge: (g, box, x, i) => {
        // Something flat that was put down for a moment.
        const way = x > box.w / 2 ? -1 : 1;
        if (i % 3 === 0) pencil(g, x + way * 32, way);
        else if (i % 3 === 1) flat(g, x + (way > 0 ? 30 : -48), 0.4, 18, 3, i);
        else for (const [k, turn] of [[0, 0.02], [1, -0.03]]) at(g, x + way * (38 + k * 5), -0.4 - k, 1, () => plate(g, -8, -0.6, 16, 1.2, 0.3, k ? cream : wash(ink.buckram, 0.9), 0.4), turn);
      },
    },
    tile: (g, { r }) => {
      // The brass corner of an old ledger, with its two rivets, and the end of a ribbon.
      form(g, `M-1 ${r + 13}L-1 ${r}Q-1-1 ${r}-1L${r + 13}-1Q${r + 11} 2.6 ${r + 5} 3.2Q${r * 0.9} 3 ${r * 0.62} ${r * 0.62}Q3 ${r * 0.9} 3.2 ${r + 5}Q2.6 ${r + 11}-1 ${r + 13}Z`, brass, 0.6);
      draw(g, `M1 ${r + 5}L1 ${r}Q1 1 ${r} 1L${r + 5} 1`, 0.6, "rgba(255,255,255,.55)");
      for (const [x, y] of [[r + 6, 1.1], [1.1, r + 6]]) disc(g, x, y, 0.9, wash(ink.wood, 0.9), 0.35);
    },
    button: (g, x) => at(g, x + 9, 0.4, 0.86, () => stamp(g)),
    bar: (g, x, big, i) => at(g, x, 0.4, big ? 1 : 0.86, () => {
      // Small ones: there is hardly any page over the bars at the top.
      const set = i * 3;
      row(g, -9, 0, [[2, 7.6, set], [2, 7.6, set], [2, 7.6, set], [2.6, 6.4, set + 1]] satisfies Volume[], 0.35);
      at(g, 1.2, 0, 1, () => row(g, 0, 0, [[2, 7.2, set + 2]], 0.35), -0.26);
    }),
    avatar: (g) => {
      // Asleep over a book, or under it.
      form(g, "M0-20.4L15.8-13.2L17.2-15.6L0-23.4L-17.2-15.6L-15.8-13.2Z", cream, 0.45);
      draw(g, "M-14-14.6L0-21.4L14-14.6", 0.35, tone(0.4, ink.line));
      form(g, "M0-25.6L19.4-16.8L18.4-14.6L0-23L-18.4-14.6L-19.4-16.8Z", cloth(0, 0.94), 0.6);
      form(g, "M-1.6-25.8Q0-27 1.6-25.8L1.4-22.6L-1.4-22.6Z", cloth(0, 1), 0.5);
      form(g, "M15.6-13.6L18-12.6L19.4-4.4L17.6-6L15.6-4.8Z", cloth(3, 0.96), 0.4);
    },
    rule: (g, w, q, i) => {
      // A shelf, with only a few books on it yet.
      g.fillStyle = fadingEnds(g, w, light ? [198, 168, 136] : [116, 88, 64], 1);
      g.fillRect(0, 0.4, w, 2.4);
      const x = w * (0.2 + q() * 0.5);
      row(g, x, 0.4, [[2, 9.6, i], [2, 9.6, i], [2, 9.6, i], [2, 9.6, i], [2.6, 8, i + 2], [1.8, 8.8, i + 3]]);
      at(g, x + 13.4, 0.4, 1, () => row(g, 0, 0, [[2.2, 9, i + 5]]), -0.3);
      if (w > 200) pile(g, w * (x < w / 2 ? 0.78 : 0.2), 0.4, [[2.2, 13, i + 4], [2, 11, i + 1], [1.8, 12, i + 6]]);
    },
    ring: (g, R, share) => {
      // Books all the way round, and those that were read have their colours.
      const wide = R > 24 ? 8.4 : 5.8;
      const inner = R + 1.8 - wide;
      const n = Math.round((TAU * (inner + wide / 2)) / (R > 24 ? 4.2 : 3.3));
      const angle = TAU / n;
      for (let i = 0; i < n; i++) {
        const outer = inner + wide * (0.82 + 0.18 * Math.sin(i * 2.1) ** 2);
        const isRead = (i + 0.5) / n < share;
        g.beginPath();
        g.arc(0, 0, outer, -TAU / 4 + i * angle, -TAU / 4 + (i + 0.94) * angle);
        g.arc(0, 0, inner, -TAU / 4 + (i + 0.94) * angle, -TAU / 4 + i * angle, true);
        g.closePath();
        g.fillStyle = isRead ? cloth(Math.floor(i / 3) * 3 + 2, 0.9) : tone(light ? 0.12 : 0.16, ink.stone);
        g.fill();
        g.strokeStyle = isRead ? line : tone(light ? 0.34 : 0.32, ink.stone);
        g.lineWidth = 0.45;
        g.stroke();
      }
    },
    tools: (g, R) => {
      // A reading glass.
      at(g, 0, 0, 1, () => {
        plate(g, R + 1.4, -1.5, 2.6, 3, 0.4, brass, 0.5);
        plate(g, R + 3.6, -2.4, 9, 4.8, 2, wash(ink.wood, 0.96), 0.6);
      }, TAU / 8);
      things.rail(g, R + 1, 2.2);
    },
    footer: (g, { w, right, field, isLow }) => {
      const s = isLow ? 0.62 : 1;
      const reach = (size: number, k: number, close: Reach["close"]): Reach => ({ lights: [], s: size * s, k: light ? k : k + 0.06, close, ambient: light ? 1 : 0.62, calm: 0.4 });
      const high = isLow ? 56 : 108;
      const [near, far] = [isLow ? w * 0.42 : 400, isLow ? w * 0.6 : 520];
      rooms.faded(g, { x: 0, w: near, top: -high, h: high }, [0, near * 0.66, high * 0.6], (c) => {
        cliff(c, { vx: near + 60, vy: -20 * s, drop: 14, lowest: 0, grounded: true }, reach(0.56, 0.24, "books"), 14, near * 0.96, 0);
        cliff(c, { vx: near + 60, vy: -20 * s, drop: 14, lowest: 0, grounded: true }, reach(0.86, 0.4, "bindings"), 16, near * 0.34, 0);
      });
      rooms.faded(g, { x: w - far, w: far, top: -high, h: high }, [far * 0.66, 0, high * 0.6], (c) => {
        const view = { vx: w - far - 60, vy: -20 * s, drop: 14, lowest: 0, grounded: true };
        cliff(c, view, reach(0.56, 0.24, "books"), 15, w - far * 0.96, w + 20);
        cliff(c, view, reach(0.9, 0.46, "bindings"), 17, w - far * 0.26, w + 20);
        ladder(c, reach(0.9, 0.62, "bindings"), w - 44 * s, -5 * s, 50 * s, 0.9 * s);
        at(c, w - 44 * s, -24 * s, 0.9 * s, () => climber(c));
      });
      g.fillStyle = strongEnds(g, w, light ? [206, 184, 158] : [70, 56, 46], 1);
      g.fillRect(0, -1.6, w, 9.6);
      at(g, 34 * s, 0, 1.1 * s, () => returns(g));
      at(g, 62 * s, 0, 1.15 * s, () => trolley(g));
      if (!isLow) at(g, 150, 0, 1.2, () => rooms.lampPost(g));
      at(g, right(isLow ? 1366 : 1258), 0, -1.16 * s, () => reader(g));
      if (field) at(g, field.x + field.w - 30, field.y + 0.4, 0.9, () => stamp(g));
    },
    bars: (g, bar, i) => {
      // A long day leaves a book lying on top.
      const wide = Math.max(8, bar.w + 4);
      flat(g, bar.x + bar.w / 2 - wide / 2, bar.y - 0.2, wide, 2.6, i, 0.4);
    },
    air: {
      count: 12, rounds: 1, rises: false,
      draw: (g, x, y, i, size, turn) => {
        const sway = Math.sin(turn * TAU * 4 + i * 2);
        // Dust, and now and then a card that fell out of a book a long way up.
        if (i % 4 === 0) at(g, x + sway * 10, y, 0.9 + size * 0.3, () => card(g), sway * 0.5 + i);
        else disc(g, x + sway * 5, y, 0.7 + size * 0.7, tone(light ? 0.34 : 0.3, ink.brass), 0);
      },
    },
  });
};
