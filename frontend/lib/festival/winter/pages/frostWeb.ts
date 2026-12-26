import type { MakeOwnPage } from "../../costume";
import { TAU, haze, smooth, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks, eyes } from "../../small";
import { PICTURE_LOOP } from "../../stage";
import { birchWood } from "./birchWood";

/** The two birches the web hangs between, and the middle of it, where its spider sits. */
const [LEFT, RIGHT, HUB] = [-32, 74, { x: 21, y: -55 }];
/** Where its eight threads are tied, from the right one on. The lantern on the lowest one pulls it down a little. */
const TIED = [[RIGHT, -56], [RIGHT, -28], [HUB.x, -20], [LEFT, -27], [LEFT, -54], [LEFT, -84], [HUB.x, -84], [RIGHT, -86]] as const;
/** How far out each ring is, as a share of the way to where the outermost one meets a thread. */
const RINGS = [0.58, 0.78, 0.98];
/** Every so many seconds the spider plucks a thread, now the right one, now the left. It pulls first, and lets go at that second. Whoever opens the page sees it tremble. */
const [EVERY, LETS_GO, FROM] = [6, 1.2, 1.75];
/** So far from the middle its foot has hold of the thread. */
const FOOT = 21;
/** From which knots a little frost falls then, as ring and thread, and how much later than the first. */
const FROST = [[0, 1, 0], [1, 3, 0.25], [2, 1, 0.5], [2, 4, 0.6], [1, 0, 0.3], [2, 7, 0.75], [0, 3, 0.1]] as const;

type Knot = readonly [x: number, y: number];
const knot = (ring: number, thread: number): Knot => {
  const [dx, dy] = [TIED[thread][0] - HUB.x, TIED[thread][1] - HUB.y];
  const reach = Math.min(1, 1 / Math.hypot(dx / 45, dy / 27));
  return [HUB.x + dx * reach * RINGS[ring], HUB.y + dy * reach * RINGS[ring]];
};
/** The thread between two knots hangs a little towards the middle: the point it bends to. */
const sags = ([ax, ay]: Knot, [bx, by]: Knot): Knot => [HUB.x + ((ax + bx) / 2 - HUB.x) * 0.86, HUB.y + ((ay + by) / 2 - HUB.y) * 0.86];
/** Graph: every knot of the web is tied to all the others. The spider plucks one thread, and the tremble goes outwards until the last of them has felt it. */
export const frostWeb: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { wood, drift, lantern, scarf, ice, warm, pick } = birchWood(look);
  const thread = light ? tone(0.72, ice) : tone(0.62, [196, 214, 240]);
  const frost = light ? "#ffffff" : tone(0.62, [214, 228, 250]);
  const [coat, dark] = [pick("#6d6489", "#8178a2"), pick("#4c4566", "#544d72")];

  /** The web, so many seconds after a pluck, while the foot on the `held` thread pulls it down by `pull`. */
  const web = (g: Pen, since: number, held: 0 | 4, pull: number) => {
    // A ring trembles the later the further out it is, and all its knots go to the same side.
    const feels = RINGS.map((far) => {
      const after = since - far * 0.8 + 0.3;
      return after > 0 ? Math.exp(-after * 0.9) * smooth(after / 0.12) * Math.sin(after * 10) : 0;
    });
    const knots = RINGS.map((_, ring) => TIED.map(([x, y], i): Knot => {
      const [at0, at1] = knot(ring, i);
      const away = Math.hypot(x - HUB.x, y - HUB.y);
      return [at0 - ((y - HUB.y) / away) * 2.6 * feels[ring], at1 + ((x - HUB.x) / away) * 2.6 * feels[ring]];
    }));
    let threads = `M${LEFT} -84 Q21 -80 ${RIGHT} -86 M${LEFT} -27 L${TIED[2].join(" ")} L${RIGHT} -28`;
    TIED.forEach((tied, i) => {
      threads += `M${HUB.x} ${HUB.y}`;
      if (i === held) threads += `L${HUB.x + (held ? -FOOT : FOOT)} ${HUB.y + pull}`;
      for (const ring of knots) threads += `L${ring[i].join(" ")}`;
      threads += `L${tied.join(" ")}`;
    });
    for (const ring of knots) for (let i = 0; i < 8; i++) threads += `M${ring[i].join(" ")} Q${sags(ring[i], ring[(i + 1) % 8]).join(" ")} ${ring[(i + 1) % 8].join(" ")}`;
    line(g, thread, 0.7, threads);
    g.fillStyle = frost;
    g.strokeStyle = thread;
    g.lineWidth = 0.4;
    g.beginPath();
    knots.forEach((ring, k) => {
      const r = 1.4 + 1.1 * Math.abs(feels[k]);
      for (const [x, y] of ring) {
        g.moveTo(x + r, y);
        g.arc(x, y, r, 0, TAU);
      }
    });
    g.fill();
    if (light) g.stroke();
    g.fillStyle = light ? tone(0.6, ice) : "#e6eefb";
    for (const [ring, i, late] of FROST) {
      const falls = since - late;
      if (falls < 0 || falls > 3) continue;
      const [x, y] = knot(ring, i);
      g.globalAlpha = smooth(falls / 0.2) * (1 - smooth((falls - 1.4) / 1.4));
      g.beginPath();
      g.arc(x + Math.sin(falls * 3 + i) * 1.6, y + 2 + 9 * falls, 0.9, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };
  /** Its body is 24 wide, and it has a sock on every foot. With the one on the `held` side it pulls at the thread. */
  const spider = (g: Pen, open: number, held: 0 | 4, pull: number) => {
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side, 1);
      const foot = side < 0 === (held === 4) ? pull : 0;
      for (const [x, y, bx, by] of [[17, -14, 13, -14], [FOOT, foot, 16, -8 + foot * 0.4], [20, 9, 16, 2], [13, 15, 14, 7]] as const) {
        line(g, dark, 1.7, `M8 ${y * 0.3} Q${bx} ${by} ${x} ${y}`);
        line(g, tone(light ? 0.86 : 0.78, scarf), 3, `M${x - 1.6} ${y * 0.9 - 0.4} L${x} ${y}`);
      }
      g.restore();
    }
    fill(g, coat, "M-12 1 C-12 -8 -6 -12 0 -12 C6 -12 12 -8 12 1 C12 9 6 12 0 12 C-6 12 -12 9 -12 1 Z");
    line(g, dark, 0.9, "M-2 -11.8 L-3 -14 M1 -12 V-14.6 M3.6 -11.4 L5 -13.4");
    eyes(g, [[-4.4, -2], [4.4, -2]], 2.8, open, "#201c2e", pick("#ffffff", "#f1eefa"));
    line(g, "#2b2540", 0.8, "M-2.6 3.4 Q0 5.6 2.6 3.4");
    line(g, tone(light ? 0.9 : 0.84, scarf), 3.6, "M-10.4 6.6 Q0 13 10.4 6.6");
    line(g, tone(light ? 0.9 : 0.84, scarf), 3.4, "M6.4 9.6 Q9.6 14 8.4 19");
    line(g, pick("#ffffff", "#e8dfe2"), 1, "M7 16.4 H10.2 M-5 9.4 L-5.6 12 M0 10.4 V13");
  };

  return {
    beside: {
      view: (g) => {
        g.save();
        // No twig between the threads.
        const free = new Path2D(`M-900 -140 H${RIGHT + 200} V9 H-900 Z M${LEFT + 2.8} -140 V-10 H${RIGHT - 2.8} V-140 Z`);
        g.clip(free, "evenodd");
        wood(g, [[LEFT, 82, 1, 0], [RIGHT, 82, 1, 0.02]], 1);
        g.restore();
        drift(g, LEFT, 30, 6);
        drift(g, RIGHT + 4, 34, 7);
        if (!light) haze(g, HUB.x, 0, 46, 4, 0, `rgb(${warm})`, 0.36);
        at(g, HUB.x, -4.6, 0, 1, () => lantern(g, false));
      },
      moves: (g, seconds) => {
        const t = (seconds + FROM) % PICTURE_LOOP;
        const second = t % EVERY;
        const held = Math.floor(t / EVERY) % 2 ? 4 : 0;
        const pull = 5.5 * smooth((second - 0.2) / 0.8) * (1 - smooth((second - LETS_GO) / 0.12));
        web(g, second - LETS_GO, held, pull);
        at(g, HUB.x, HUB.y + 0.35 * Math.sin((t / 60) * TAU * 15), 0.05 * (held ? -1 : 1) * (pull / 5.5), 1, () => spider(g, blinks(t, 9.7), held, pull));
      },
    },
  };
};
