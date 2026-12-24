import { TAU, seeded, smooth, type Look, type Pen } from "../look";
import { WELCOME } from "../onTools";
import { passed, places, traveller } from "../strip";
import { isCorner, type WorldTools } from "../worldTools";
import { CELL, ROOM_FOR_BUSH, cell, dithered, sprite, type Art, type Sprite } from "./pixels";

/** Blocks in the focus timer's ring. */
const BLOCKS = 24;
const DAYS = 7;
/** Where the gap in the long level begins, from the middle of what stands at its end. */
const GAP_AT = -390;
/** How wide the piece of ground is that somebody forgot to build, in cells. */
const MISSING = 46;

/** Retro arcade on the pages beyond Home and on the site's own tools: one more screen of the same level. */
export function arcadeTools(look: Look, { ink, fox, gems, taken, crate, gemBlock, brick, snail, bush, tree, pine, flower, sign, cloud, smallCloud, turf, earth, island, number, flash, goal }: Art): WorldTools {
  const { light, tone, ground } = look;
  /** Draws in cells `size` pixels wide. */
  const inCells = (g: Pen, draw: () => void, size = CELL) => {
    g.save();
    g.scale(size, size);
    draw();
    g.restore();
  };
  const cells = (px: number) => Math.round(px / CELL);

  /** The fox as small as it gets, on its way to the right. */
  const LITTLE = ["..........o.o.", "..........fof.", ".o.......fffff", "ofo.....ffefeb", "wffo.sssffffww", ".offsfffffff..", "..offfffwwo..."];
  const little = (step: number): Sprite => ({
    inks: { o: ink.dark, f: ink.fur, w: ink.white, s: ink.scarf, e: ink.dark, b: ink.dark },
    rows: [...LITTLE, ...(step % 2 ? ["..fo.of.fo....", ".o...o...o...."] : ["...ofo..of....", "...o.o..o.o..."])],
  });
  const star: Sprite = { inks: { s: light ? "#8a63d2" : "#b69cf4" }, rows: ["....s....", "....s....", "...sss...", ".sssssss.", "...sss...", "....s....", "....s...."] };

  /** Hills in steps, one colour each, thinning out towards both ends. */
  const hills = (g: Pen, x: number, w: number, y: number, high: number, seed: number, colour: string) => {
    const q = seeded(seed);
    const [a, b] = [q() * 6, q() * 6];
    for (let i = 0; i < w; i++) {
      const u = i / w;
      const k = smooth(u * 5) * smooth((1 - u) * 5);
      const h = Math.round(high * k * (0.6 + 0.3 * Math.sin(i * 0.07 + a) + 0.14 * Math.sin(i * 0.19 + b)));
      if (h > 0) cell(g, x + i, y - h, 1, h, colour);
    }
  };
  const far = tone(light ? 0.12 : 0.14, light ? [96, 168, 190] : [90, 120, 190]);
  const nearer = tone(light ? 0.22 : 0.22, light ? [104, 176, 120] : [80, 150, 140]);
  const GAP = 24;
  /** The level before this screen: low hills, and a gap that is no trouble to anyone who has come this far. */
  const onward: WorldTools["onward"] = (g, x, w, high) => {
    g.save();
    g.translate(Math.round(x), 0);
    inCells(g, () => {
      const [wide, tall, q] = [cells(w), cells(high), seeded(35)];
      // A few stars, square like everything here.
      if (!light) for (let i = 0; i < wide / 16; i++) cell(g, 8 + Math.floor(q() * (wide - 16)), -16 - Math.floor(q() * 40), 1, 1, tone(0.3 + q() * 0.5, [214, 222, 255]));
      hills(g, 0, wide, 0, Math.round(tall * 0.8), 14, far);
      hills(g, 0, wide, 0, Math.round(tall * 0.5), 23, nearer);
      const gap = cells(GAP_AT - x);
      for (let at = 12; at < wide - 12; at += 12 + Math.floor(q() * 26)) if (at < gap - 4 || at > gap + GAP + 4) sprite(g, flower([ink.rose, ink.gold, ink.white][Math.floor(q() * 3)]), at, -1);
      if (gap > 20) turf(g, 4, -1, gap - 4, seeded(6), true);
      const on = gap > 20 ? gap + GAP : 4;
      turf(g, on, -1, wide - 4 - on, seeded(7), true);
    });
    g.restore();
  };
  const land: WorldTools["land"] = (g, x, w, y, high) => {
    g.save();
    g.translate(Math.round(x), Math.round(y));
    inCells(g, () => {
      const [wide, tall, q] = [cells(w), cells(high), seeded(21)];
      hills(g, 0, wide, 0, tall, 4, far);
      hills(g, 0, wide, 0, Math.round(tall * 0.6), 9, nearer);
      for (let at = Math.round(wide * 0.08); at < wide * 0.92; at += 14 + Math.floor(q() * 30)) if (q() < 0.7) sprite(g, flower([ink.white, ink.rose, ink.gold][Math.floor(q() * 3)]), at, -1);
      turf(g, 4, -1, wide - 8, seeded(5), true);
    });
    g.restore();
  };

  const row = (g: Pen, x: number, y: number, ...what: Sprite[]) => what.forEach((one, i) => sprite(g, one, x + i * 11, y));
  /** A ledge in the air with something to fetch on it. */
  const ledge = (g: Pen) =>
    inCells(g, () => {
      island(g, -15, -25, 30, seeded(8));
      row(g, -14, -26, gems[0], gems[1]);
      sprite(g, gems[0], 8, -26);
    });
  const stack = (g: Pen) =>
    inCells(g, () => {
      row(g, -17, -1, crate, crate, crate);
      row(g, -6, -12, crate, gemBlock);
    });
  const wood = (g: Pen) =>
    inCells(g, () => {
      sprite(g, pine, -16, -1);
      sprite(g, tree, -7, -1);
      sprite(g, bush, 7, -1);
    });
  /** A block for a day, each a little higher than the one before. */
  const week = (g: Pen) =>
    inCells(g, () => {
      for (let day = 1; day <= DAYS; day++) {
        cell(g, -28 + day * 7, -1 - day * 3, 7, day * 3, day > 5 ? tone(light ? 0.7 : 0.6, [206, 150, 74]) : tone(light ? 0.5 : 0.44, [206, 150, 74]));
        cell(g, -28 + day * 7, -1 - day * 3, 7, 1, ink.edge);
        cell(g, -28 + day * 7, -day * 3, 1, day * 3 - 1, ink.edge);
      }
    });
  const end = (wave: number) => (g: Pen) => inCells(g, () => goal(g, -8, -1, wave));

  // ── A level with a piece missing ──
  const missing: WorldTools["lost"] = {
    deep: { phone: 40, wide: 78 },
    headroom: { phone: 40, empty: 110, lost: 110 },
    draw: (g, { w, h, ground: top, phone, number: lost, besideNumber }) => {
      const size = phone ? 1.5 : 3;
      inCells(
        g,
        () => {
          const [wide, high] = [Math.ceil(w / size), Math.ceil(h / size)];
          const y = Math.round((top + (h - top) * 0.42) / size);
          const gapAt = Math.round((phone ? w - 176 : Math.min(w - 420, besideNumber - 130)) / size);
          const over = gapAt + MISSING;
          const q = seeded(33);
          // The ground comes in out of nothing at its far end. The clearing starts a cell early, or a thread of the first column stays.
          const [from, fades] = [Math.round(wide * 0.14), Math.round(wide * 0.3)];
          earth(g, from, y, gapAt - from, high - y, q);
          for (let i = -1; i < fades; i++) for (let j = -2; j < high - y; j++) if (!dithered(i, j, Math.max(0, i / fades) ** 1.6)) g.clearRect(from + i, y + j, 1, 1);
          earth(g, over, y, wide - over, high - y, q);
          g.globalCompositeOperation = "destination-over";
          hills(g, from, wide + 40 - from, y, 10, 9, nearer);
          hills(g, from, wide + 40 - from, y, 17, 4, far);
          g.globalCompositeOperation = "source-over";
          for (const x of [gapAt - 1, over]) cell(g, x, y + 1, 1, high - y, ink.edge);
          // Where the blocks should be are only their corners, and the number of what is not found.
          for (let k = 0; k < 3; k++) {
            const x = gapAt + 5 + k * 12;
            for (const [cx, cy] of [[0, 0], [2, 0], [9, 0], [11, 0], [0, 2], [11, 2], [0, 9], [11, 9], [0, 11], [2, 11], [9, 11], [11, 11]]) cell(g, x + cx, y + cy, 1, 1, ink.ghost);
          }
          number(g, Number(lost), gapAt + 17, y + 3, ink.ghost);
          sprite(g, sign, gapAt - 34, y);
          sprite(g, fox.stands, gapAt - 18, y);
          if (w > ROOM_FOR_BUSH) sprite(g, bush, gapAt - 66, y);
          sprite(g, tree, over + 4, y);
          sprite(g, snail(true), over + 24, y, true);
          if (over + 60 < wide) goal(g, over + 44, y, 1.4);
          if (over + 96 < wide) sprite(g, pine, over + 74, y);
        },
        size,
      );
    },
  };

  // ── The assistant ──
  const welcome = (g: Pen) =>
    inCells(g, () => {
      const half = cells(WELCOME / 2);
      hills(g, -half, half * 2, 0, 8, 6, nearer);
      sprite(g, tree, -half + 9, -1);
      sprite(g, fox.stands, -half + 25, -1);
      sprite(g, flower(ink.rose), 18, -1);
      sprite(g, crate, 24, -1);
      sprite(g, gems[0], 26, -14);
      sprite(g, bush, 38, -1);
      turf(g, -half, -1, half * 2, seeded(3), true);
    });
  /** The fox runs, with the assistant's star over its head. */
  const working = (g: Pen, t: number) => {
    const step = Math.floor(t * 6);
    g.save();
    g.translate(-8, 13);
    sprite(g, step % 2 ? fox.steps : fox.stands, 0, step % 2 ? 0 : -1);
    for (let i = 0; i < 4; i++) cell(g, 19 - ((Math.floor(t * 14) + i * 7) % 26), 1, 3, 1, ink.grassDark);
    sprite(g, star, 4, -18 + (step % 4 < 2 ? 0 : 1));
    g.restore();
  };

  // ── The focus timer: a ring of blocks that fill up ──
  const timer: WorldTools["timer"] = (g, R, share, small) => {
    const size = small ? 1 : 1.5;
    inCells(
      g,
      () => {
        const inner = R / size - (small ? 1 : 0.6);
        const thick = small ? 2.6 : 5;
        const reach = Math.ceil(inner + thick) + 1;
        for (let y = -reach; y <= reach; y++)
          for (let x = -reach; x <= reach; x++) {
            const d = Math.hypot(x + 0.5, y + 0.5) - inner;
            if (d < 0 || d > thick) continue;
            const turn = ((Math.atan2(y + 0.5, x + 0.5) / TAU + 1.25) % 1) * BLOCKS;
            const full = Math.floor(turn) + 1 <= share * BLOCKS + 0.001;
            if (small) {
              if (turn % 1 > 0.2) cell(g, x, y, 1, 1, full ? ink.gem : tone(0.26));
              continue;
            }
            const seam = turn % 1 < 0.14;
            if (d < 0.9 || d > thick - 1) cell(g, x, y, 1, 1, full ? ink.gemDark : tone(light ? 0.34 : 0.32));
            else if (seam) cell(g, x, y, 1, 1, tone(light ? 0.3 : 0.24));
            else cell(g, x, y, 1, 1, full ? (d > thick - 2.2 ? ink.gemLit : ink.gem) : tone(0.1));
          }
        if (share >= 1 && !small) sprite(g, gems[1], -4, -Math.round(inner) + 2);
      },
      size,
    );
  };

  // ── Along the top of the page ──
  const strip: WorldTools["strip"] = (g, w, p) => {
    const tip = traveller(w, p, 30);
    // Grass where the fox has been, and gems where it has not.
    const q = seeded(2);
    for (let x = 0; x < w * p - 2; x += 2) if (q() < 0.55) cell(g, x, -1 - Math.floor(q() * 2), 1, 2, q() < 0.5 ? ink.grass : ink.grassLit);
    places(7, w - 40, 74, (x, _, i) => {
      const gone = passed(x, tip + 8, 16);
      if (!gone) sprite(g, gems[i % 3 ? 0 : 1], Math.round(x) - 4, -1);
      else if (gone < 1) flash(g, Math.round(x), -8, gone, ink.gold);
    });
    const x = Math.round(w) - 12;
    const up = Math.round(5 * smooth((p - 0.985) / 0.015));
    cell(g, x, -12, 1, 12, tone(0.6));
    for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) cell(g, x + 1 + i, -7 - up + j, 1, 1, (Math.floor(i / 2) + Math.floor(j / 2)) % 2 ? ink.white : ink.scarf);
    sprite(g, little(Math.floor(tip / 5)), Math.round(tip) - 8, 0);
  };

  // ── What reading earns ──
  /** A ladder down the side, with a gem to fetch at every part. */
  const parts: WorldTools["parts"] = (g, x, foot, rows, phone) => {
    const size = phone ? 1 : 1.5;
    g.save();
    g.translate(Math.round(x), 0);
    inCells(
      g,
      () => {
        const end = Math.round((foot + 10) / size);
        for (const side of [-4, 3]) {
          cell(g, side, -6, 1, end + 6, ink.woodDark);
          if (side < 0) cell(g, side + 1, -6, 1, end + 6, ink.woodLit);
        }
        for (let y = -3; y < end; y += 5) cell(g, -2, y, 5, 1, ink.wood);
        for (const [i, { y, read }] of rows.entries()) {
          const at = Math.round(y / size);
          cell(g, -6, at - 6, 12, 12, ground);
          sprite(g, read ? gems[i % 2] : taken, -5, at + 4);
        }
      },
      size,
    );
    g.restore();
  };
  /** A crown of gold blocks round the medal, and the gems that come with it. */
  const medal: WorldTools["medal"] = (g, R, p) => {
    inCells(
      g,
      () => {
        const inner = R / 1.5 - 1.4;
        const reach = Math.ceil(inner) + 8;
        for (let y = -reach; y <= reach; y++)
          for (let x = -reach; x <= reach; x++) {
            const a = Math.atan2(y + 0.5, x + 0.5);
            const d = Math.hypot(x + 0.5, y + 0.5) - inner;
            const point = Math.abs(((a / TAU) * 12 + 12.5) % 1 - 0.5) * 2;
            const thick = 3.4 + (1 - point) * 2.8;
            if (d < 0 || d > thick) continue;
            cell(g, x, y, 1, 1, d > thick - 1 || d < 0.8 ? ink.edge : y < 0 && d > 1.6 ? ink.goldLit : ink.gold);
          }
        for (const [a, k, i] of [[-2.3, 0, 1], [-1.62, 0.1, 0], [2.5, 0.2, 0], [-3.05, 0.3, 0]] as const) {
          const u = smooth((p - k) / (1 - k));
          if (u < 0.1) continue;
          const far = (inner + 9) * u;
          sprite(g, gems[i], Math.round(Math.cos(a) * far) - 4, Math.round(Math.sin(a) * far) + 4);
        }
      },
      1.5,
    );
  };

  return {
    land,
    onward,
    shelf: {
      // One level: over the gap in the wood, past the gems, up the crates, and there is the flag.
      stands: [[-160, wood], [-110, (g) => inCells(g, () => sprite(g, sign, -6, -1))], [-18, ledge], [74, stack], [132, end(1.4)]],
      farther: [
        [-214, (g) => inCells(g, () => sprite(g, cloud, -8, -46), 1.6)],
        [-486, (g) => inCells(g, () => sprite(g, smallCloud, -6, -40))],
        [-276, (g) => inCells(g, () => (row(g, -16, -13, brick, gemBlock, brick), sprite(g, gems[1], -3, -27)))],
        [-600, (g) => inCells(g, () => island(g, -11, -24, 22, seeded(12)))],
        [-664, (g) => inCells(g, () => (sprite(g, crate, -12, -1), sprite(g, crate, -1, -1), sprite(g, gems[0], -8, -13)))],
        [-722, (g) => inCells(g, () => (sprite(g, tree, -14, -1), sprite(g, bush, 0, -1)))],
      ],
      few: [[22, (g) => inCells(g, () => goal(g, -8, -1, 1.4), 1.5)]],
      moves: (g, put, t, from) => {
        const there = (t / 12) * 2;
        const back = there > 1;
        const u = back ? 2 - there : there;
        const hop = Math.max(0, Math.sin(((u * 2) % 1) * Math.PI * 2.2)) * (u > 0.04 && u < 0.96 ? 1 : 0);
        put(!isCorner(from) ? Math.round(-74 + u * 12) : -18, (g) => inCells(g, () => sprite(g, hop > 0.12 ? fox.jumps : Math.floor(t * 6) % 2 && u > 0.03 && u < 0.97 ? fox.steps : fox.stands, -8, -1 - Math.round(hop * 4), back), isCorner(from) ? 1.5 : CELL));
      },
    },
    library: {
      // Everything found so far, in boxes at the edge of the wood.
      stands: [
        [-112, wood],
        [6, (g) => inCells(g, () => (row(g, -17, -1, crate, crate, crate), row(g, -12, -12, crate, crate), sprite(g, gems[0], -4, -24)))],
        [-46, (g) => inCells(g, () => sprite(g, fox.stands, -8, -1))],
        [66, (g) => inCells(g, () => sprite(g, snail(true), -6, -1, true))],
        [110, (g) => inCells(g, () => (sprite(g, bush, -8, -1), sprite(g, gemBlock, -5, -20)))],
      ],
      farther: [
        [-280, (g) => inCells(g, () => (island(g, -13, -18, 26, seeded(15)), sprite(g, gems[1], -4, -19)))],
        [-606, (g) => inCells(g, () => row(g, -11, -14, brick, brick))],
        [-660, (g) => inCells(g, () => (sprite(g, snail(false), -14, -1), sprite(g, bush, 0, -1)))],
        [-716, (g) => inCells(g, () => (sprite(g, pine, -13, -1), sprite(g, pine, -2, -1)))],
      ],
    },
    calendar: {
      // A step for each day of the week, and the flag at the end of it.
      stands: [[-124, (g) => inCells(g, () => sprite(g, tree, -7, -1))], [-6, week], [98, end(1.4)]],
      moves: (g, put, t, from) => {
        // One step a second, a rest at the top, and from the start again.
        if (isCorner(from)) return;
        const step = Math.min(DAYS, Math.floor(t % (DAYS + 4)));
        const [x, y] = step ? [-28 + step * 7, Math.min(step, DAYS) * 3] : [-38, 0];
        put(-6, (g) => inCells(g, () => sprite(g, fox.stands, x, -1 - y)));
      },
    },
    facts: [
      (g) =>
        inCells(
          g,
          () => {
            goal(g, 0, -1, 1.4);
            sprite(g, fox.stands, -18, -1);
          },
          1.5,
        ),
      (g) =>
        inCells(g, () => {
          sprite(g, snail(true), -16, -1);
          sprite(g, crate, 0, -1);
          sprite(g, gems[1], 2, -13);
        }),
      (g) =>
        inCells(g, () => {
          sprite(g, tree, -14, -1);
          sprite(g, sign, 3, -1);
        }),
    ],
    perch: (g) =>
      inCells(g, () => {
        sprite(g, tree, -11, -1);
        sprite(g, crate, -26, -1);
        sprite(g, gemBlock, -26, -12);
        sprite(g, fox.stands, -46, -1);
        sprite(g, flower(ink.rose), -52, -1);
        turf(g, -60, -1, 66, seeded(7), true);
      }),
    panel: (g, { w, r }) =>
      inCells(g, () => {
        turf(g, cells(r) + 2, -1, 34, seeded(11), true);
        sprite(g, flower(ink.gold), cells(r) + 16, -1);
        turf(g, cells(w * 0.42), -1, 26, seeded(12), true);
        turf(g, cells(w - r) - 36, -1, 34, seeded(13), true);
      }),
    key: (g, w, index) => {
      turf(g, 2, -1, Math.round(w) - 4, seeded(index + 60), true);
      if (index % 2) sprite(g, flower(ink.rose), Math.round(w * 0.6), -1);
    },
    lost: missing,
    welcome,
    working,
    timer,
    strip,
    parts,
    medal,
  };
}
