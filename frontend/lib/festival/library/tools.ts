import { TAU, smooth, type Look, type Pen } from "../look";
import { WELCOME, assistantStar } from "../onTools";
import { passed, places, traveller } from "../strip";
import type { WorldTools } from "../worldTools";
import type { Hall } from "./hall";
import type { LibraryStacks, Reach, Shelf } from "./stacks";
import type { LibraryThings, Volume } from "./things";

/** Seconds in which the assistant turns a page. */
const PAGE = 1.7;
/** From the middle of the assistant's sign to where the hall may begin. */
const BESIDE_SIGN = 34;
/** How many of the places along the top of the page stay empty: a shelf in use has gaps. */
const GAPS = 0.36;

/** The endless library on the pages beyond Home and on the site's own tools. */
export function libraryTools(look: Look, things: LibraryThings, stacks: LibraryStacks, rooms: Hall): WorldTools {
  const { light, tone, ground } = look;
  const { ink, pens, cream, timber, brass, dark, area, pool, enamel, deskLamp, cloth, row, flat, pile, trolley, catalogue, globe, archivist, stander, reader, climber, rail } = things;
  const { shelves } = stacks;
  const { line, wash, form, draw, disc, plate, at, label } = pens;
  const { land, onward, faded, articles, workroom, counter, unread, lampPost } = rooms;

  // ── The shelf something is missing from ──
  const lost: WorldTools["lost"] = {
    deep: { phone: 34, wide: 70 },
    headroom: { phone: 52, empty: 88, lost: 118 },
    draw: (g, { w, h, ground: top, phone, number, besideNumber }, s) => {
      const y = (top + h) / 2 - (phone ? 6 : 10);
      const from = phone ? 0 : w * 0.16;
      faded(g, { x: from, w: w - from, top: y - 58 * s, h: h - y + 58 * s }, [w * 0.26, 0, 30 * s], (c) => {
        c.fillStyle = tone(light ? 0.18 : 0.12, light ? ink.stone : ink.night);
        c.fillRect(from, y - 9 * s, w, h - y + 9 * s);
        const far: Reach = { s: 0.52 * s, k: light ? 0.2 : 0.26, close: "books", lights: [], ambient: light ? 1 : 0.6, calm: 0.4 };
        shelves(c, far, 12, from, w, y - 66 * s, y - 38 * s, -1);
        shelves(c, far, 9, from, w, y - 36 * s, y - 9 * s, -1);
        area(c, far, ink.iron, 1, from, y - 38 * s, w - from, 2 * s);
      });
      const middle = phone ? w - 92 : Math.min(w - 250, besideNumber + 60);
      const [wide, high] = [36 * s, 44 * s];
      let gap: Shelf | undefined;
      const near: Reach = { s: s * 0.94, k: light ? 0.8 : 0.72, close: "bindings", lights: [[middle + 12 * s, y - 30 * s, 84 * s, 0.9]], ambient: 0.34 };
      shelves(g, near, 8, middle - wide, middle + wide - 6 * s, y - high, y - 3 * s, 1, (shelf) => {
        if (shelf.bay !== 1 || shelf.shelf !== 2) return false;
        gap = shelf;
        return true;
      });
      for (const [a, b, c, d] of [[-1.6, -46.4, 73, 2.6], [-1, -3.4, 72, 3.6], [65.4, -44, 2.2, 41]]) plate(g, middle - wide + a * s, y + b * s, (c === 73 ? 70 : c === 72 ? 69 : c) * s, d * s, 0.5, timber, 0.6);
      if (gap) {
        // Books left and right of it have not even closed up.
        const { x1, x2, y: board, h: room } = gap;
        for (const [x, bindings] of [[x1, [0, 0, 0]], [x2 - 6 * s, [2, 2, 5]]] as const) row(g, x, board, bindings.map((binding): Volume => [2 * s, room * 0.8, binding]));
        enamel(g, number, (x1 + x2) / 2, board - 2.9 * s, 13 * s, 5.6 * s, 4.8 * s);
      }
      at(g, middle - 13 * s, y + 5 * s, s, () => stander(g, ink.mustard, ink.hair, "M.4-18.6L4.4-17.4L9.4-20.6", [10, -21], true));
      at(g, middle - 32 * s, y + 6 * s, -s, () => trolley(g));
      if (phone) return;
      at(g, middle + 48 * s, y + 3 * s, s * 1.1, () => lampPost(g));
      at(g, middle + 84 * s, y - 1 * s, s * 0.94, () => catalogue(g));
    },
  };

  // ── The assistant ──
  const welcome = (g: Pen) => {
    // Two halves of a hall: nothing may lie over the sign in the middle.
    const half = WELCOME / 2 - BESIDE_SIGN;
    land(g, -WELCOME / 2, half, 0, 17);
    land(g, BESIDE_SIGN, half, 0, 17);
    at(g, -80, -1, 0.72, () => catalogue(g));
    pile(g, -50, -1, [[2.4, 15, 0], [2, 13, 1], [2.6, 14, 2]]);
    at(g, 63, -1, 0.8, () => deskLamp(g));
    at(g, 97, -1, 0.76, () => globe(g, 0.1));
  };
  /** An open book, and a page that turns for as long as the assistant reads. */
  const working = (g: Pen, t: number) => {
    const u = (t / PAGE) % 1;
    form(g, "M-13 8.4L0 11L13 8.4L13 9.8L0 12.6L-13 9.8Z", cloth(0, 0.92), 0.5);
    for (const side of [-1, 1]) at(g, 0, 0, side, () => {
      form(g, "M0 10.8C3 7.6 8 7 12 8.2L12-.6C8-1.8 3-1.2 0 2Z", cream, 0.5);
      draw(g, "M2.6 3.4Q6 1.6 9.8 2M2.6 5.6Q6 3.8 9.8 4.2M2.6 7.6Q5 6.2 7.6 6.2", 0.4, tone(0.4, ink.line));
    });
    // Traced by hand: an outline that changes in every frame must not be kept.
    const [x, up] = [Math.cos(smooth(u) * Math.PI) * 11.6, Math.sin(smooth(u) * Math.PI) * 6];
    g.beginPath();
    g.moveTo(0, 2);
    g.quadraticCurveTo(x * 0.5, 0 - up * 1.1, x, -0.4 - up);
    g.lineTo(x, 8 - up);
    g.quadraticCurveTo(x * 0.5, 8.4 - up * 1.1, 0, 10.8);
    g.closePath();
    g.fillStyle = cream;
    g.fill();
    g.strokeStyle = line;
    g.lineWidth = 0.5;
    g.stroke();
    at(g, 0, -8.4, 1, () => assistantStar(g, look));
  };

  // ── The focus timer: the rail that the ladders run on, and a ladder that goes round it ──
  const timer: WorldTools["timer"] = (g, R, share, small) => {
    const spent = tone(light ? 0.3 : 0.46, ink.iron);
    const start = -Math.PI / 2;
    const here = start + share * TAU;
    const [radius, wide] = small ? [R, 2] : [R + 1.6, 3];
    rail(g, radius, wide, 0, TAU, share > 0 ? spent : brass);
    if (share > 0 && share < 1) {
      g.strokeStyle = brass;
      g.lineWidth = wide;
      g.beginPath();
      g.arc(0, 0, radius, here, start + TAU);
      g.stroke();
    }
    if (small) return at(g, 0, 0, 1, () => plate(g, -1.7, -R - 3, 3.4, 5.4, 0.8, wash(ink.wood, 1), 0.5), share * TAU);
    for (let i = 0; i < 12; i++) at(g, 0, 0, 1, () => plate(g, -1.3, -radius - 2.6, 2.6, 5.2, 0.6, i / 12 < share ? spent : brass, 0.4), (i / 12) * TAU);
    at(g, 0, 0, 1, () => {
      for (let i = 0; i < 4; i++) plate(g, -2.6, -R - 5.2 - i * 2.5, 5.2, 1, 0, timber, 0.3);
      for (const x of [-3.6, 2.4]) plate(g, x, -R - 14, 1.4, 13, 0.4, wash(ink.wood, 1), 0.4);
      for (const x of [-2.9, 3.1]) disc(g, x, -R - 1.6, 1.3, dark, 0.3);
    }, share * TAU);
  };

  // ── Along the top of the page: what has been read is put on the shelf ──
  const strip: WorldTools["strip"] = (g, w, p) => {
    const tip = w * p;
    plate(g, 0, 0, tip, 2, 0, wash(ink.wood, 0.94), 0);
    places(9, w, 30, (x, q, i) => {
      const up = passed(x, tip - 32, 22);
      const isLamp = i % 9 === 4;
      if (!up || x > w - 62 || (q() < GAPS && !isLamp)) return;
      at(g, x, 0.2, up, () => {
        if (isLamp) return at(g, 0, 0, 0.3, () => deskLamp(g));
        if (i % 6 === 2) return void pile(g, 0, 0, [[1.8, 9, i], [1.6, 8, i + 3], [1.5, 8.6, i + 5]], 0.3);
        const [n, set, high] = [2 + Math.floor(q() ** 1.4 * 7), q() < 0.5, 6 + q() * 3];
        row(g, -5, 0, Array.from({ length: n }, (_, k): Volume => [1.6 + q() * (set ? 0 : 1), set ? high : 5 + q() * 4, set ? i : i + k]), 0.3);
      });
    });
    at(g, w - 12, 0.2, smooth((p - 0.96) / 0.04), () => at(g, 0, 0, 0.34, () => deskLamp(g)));
    at(g, traveller(w, p, 30) - 15, 0.2, 0.44, () => (trolley(g, tip / 0.6), archivist(g, tip / 2.2)));
  };

  // ── What reading earns ──
  /** A ladder down the side of a series: a part that has been read has its label filled in, and somebody is on the way to the next. */
  const parts: WorldTools["parts"] = (g, x, foot, rows, phone) => {
    const half = phone ? 2 : 2.7;
    for (let y = -2; y < foot; y += 6.4) plate(g, x - half, y, half * 2, 1.1, 0, wash(ink.wood, 0.6), 0.3);
    for (const side of [-1, 1]) plate(g, x + side * half - 0.7, -7, 1.4, foot + 7, 0.4, timber, 0.4);
    const R = phone ? 3.6 : 4.8;
    rows.forEach(({ y, read }, i) => {
      disc(g, x, y, R + 1.1, ground, 0);
      disc(g, x, y, R, read ? cloth(i, 0.94) : cream, 0.5);
      if (read) draw(g, `M${x - R * 0.42} ${y}L${x - R * 0.1} ${y + R * 0.36}L${x + R * 0.46} ${y - R * 0.36}`, 1.1, "#ffffff");
      else disc(g, x, y, R * 0.24, tone(0.4, ink.line), 0);
    });
    const next = rows.findIndex(({ read }) => !read);
    if (next > 0) at(g, x - 1, rows[next].y - R - 1, phone ? 0.5 : 0.62, () => climber(g));
  };
  /** Stamped, with two ribbons in it and a slip that says the right thing. */
  const medal: WorldTools["medal"] = (g, R, p) => {
    const down = smooth(p / 0.4);
    if (!down) return;
    const ribbon = smooth((p - 0.3) / 0.3);
    if (ribbon) for (const [x, long, binding] of [[-7, 13, 0], [4, 11, 2]]) at(g, x, R - 2, 1, () => form(g, `M-2.6 0L2.6 0L2.6 ${long}L0 ${long - 3}L-2.6 ${long}Z`, cloth(binding, 0.92), 0.5), 0.1);
    g.save();
    g.globalAlpha = down;
    g.scale(1.3 - 0.3 * down, 1.3 - 0.3 * down);
    const colour = wash(ink.slip, 0.95);
    for (const [r, width] of [[R + 1.2, 1.8], [R + 4.6, 0.8]]) {
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.stroke();
    }
    for (let i = 0; i < 28; i++) at(g, 0, 0, 1, () => draw(g, `M0 ${-R - 2.4}L0 ${-R - 4.4}`, 0.7, colour), (i / 28) * TAU);
    g.restore();
    const slip = smooth((p - 0.7) / 0.25);
    if (slip) at(g, 1, R + 12, slip, () => (plate(g, -14, -5, 28, 10, 0.8, cream, 0.5), draw(g, "M-13.6-2.6L13.6-2.6", 0.5, colour), label(g, "200 OK", 0, 1.2, 5.4, light ? line : "rgb(24,24,32)")), -0.05);
  };

  return {
    land,
    onward,
    shelf: articles,
    library: workroom,
    calendar: counter,
    facts: [
      (g) => at(g, 12, 0, 1.1, () => (deskLamp(g), pile(g, -20, 0, [[2.6, 16, 0], [2.2, 14, 1], [2.8, 15, 2], [2, 12, 3]]))),
      (g) => at(g, 0, 0, 1.12, () => catalogue(g)),
      (g) => at(g, 0, 0, 1.05, () => globe(g, 0.1)),
    ],
    perch: (g) => {
      pool(g, -50, -20, 44, 26, 0.14);
      at(g, 2, 0.4, 1.2, () => unread(g));
      at(g, -32, 0.4, -1.3, () => reader(g));
    },
    panel: (g, { r }) => {
      // A few things somebody put down on the edge.
      flat(g, r + 14, 0.4, 24, 3.2, 2);
      flat(g, r + 17, -2.8, 20, 2.6, 1);
      row(g, r + 44, 0.4, [[2.4, 9, 4], [2.4, 9, 4], [2.4, 9, 4], [3, 7.6, 3], [2, 8.4, 0]]);
    },
    key: (g, w, index) => (index % 2 ? flat(g, w - 17, 0.4, 11, 2.4, index) : row(g, 5, 0.4, [[1.6, 5.4, 0], [1.6, 5.4, 0], [1.8, 4.6, 3]], 0.3)),
    lost,
    welcome,
    working,
    timer,
    strip,
    parts,
    medal,
  };
}
