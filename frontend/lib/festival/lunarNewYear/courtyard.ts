import type { Drawing, Part } from "../costume";
import { TAU, glow, haze, seeded, smooth, type Look, type Pen } from "../look";
import { at, fill, line } from "../pen";
import { shelfBeside } from "../shelf";
import { lunarInks } from "./inks";
import { lanterns } from "./lantern";
import { palace } from "./palace";
import { papercut } from "./papercut";
import { plum } from "./plum";

const PHONE = 600;

/** Small things for the places beside a title, and the page that is not there: a garden wall with a round gate. */
export function courtyard(look: Look, moving: boolean) {
  const { light, tone, ground } = look;
  const { red, deep, gold, lamp, leaf, bark, wall, tile, stone } = lunarInks(look);
  const { shape } = lanterns(look);
  const { twig, petal, flower } = plum(look);
  const { yearCut } = papercut(look);
  const { hall } = palace(look);
  const wood = tone(light ? 0.84 : 0.5, [120, 58, 48]);
  const glaze = tone(light ? 0.7 : 0.6, [92, 128, 176]);
  const white = light ? "#ffffff" : tone(0.8, [226, 232, 244]);

  /** A paper lantern on a red wooden stand, its foot at 0. 46 high. */
  const standing = (g: Pen, lit = 1) => {
    line(g, wood, 1.6, "M0 0 V-46 M-7 0 H7 M-4.6 0 Q-1 -1 0 -6 M4.6 0 Q1 -1 0 -6");
    line(g, wood, 1.3, "M0 -45 C5 -48.6 10 -47 10.6 -43.4");
    g.save();
    g.translate(10.6, -33.6);
    if (!light) glow(g, 0, 0, 40, lamp, 0.3 * lit);
    g.scale(0.86, 0.86);
    shape(g, lit, 0);
    g.restore();
    line(g, wood, 0.6, "M10.6 -43.4 V-41");
  };
  /** A kumquat tree in a blue and white pot, which stands by the door at New Year. 44 high. */
  const kumquat = (g: Pen, seed = 3) => {
    const q = seeded(seed);
    line(g, tone(light ? 0.8 : 0.5, bark), 1.3, "M0 -11 C.6 -16 -.6 -20 0 -26 M0 -18 L-4 -23 M0 -19 L4.4 -24");
    const inside = (): [number, number] => {
      const a = q() * TAU;
      const d = Math.sqrt(q());
      return [Math.cos(a) * d * 11.5, -28.6 + Math.sin(a) * d * 13];
    };
    for (let i = 0; i < 190; i++) {
      const [x, y] = inside();
      const shade = light ? 0.55 + q() * 0.42 : 0.34 + q() * 0.4;
      at(g, x, y, q() * TAU, 1, () => fill(g, tone(shade, leaf), "M-2 0 Q0 -1.5 2.2 0 Q0 1.5 -2 0 Z"));
    }
    for (let i = 0; i < 17; i++) {
      const [x, y] = inside();
      g.fillStyle = tone(light ? 0.95 : 0.88, [240, 146, 48]);
      g.beginPath();
      g.arc(x, y, 1.45, 0, TAU);
      g.fill();
      g.fillStyle = "rgba(255,246,220,.75)";
      g.beginPath();
      g.arc(x - 0.45, y - 0.5, 0.42, 0, TAU);
      g.fill();
    }
    fill(g, white, "M-7.6 -11 H7.6 L5.6 0 H-5.6 Z");
    line(g, glaze, 0.7, "M-7.6 -11 H7.6 L5.6 0 H-5.6 Z M-7.1 -8.8 H7.1 M-6 -1.8 H6");
    line(g, glaze, 0.55, "M-4.6 -5.2 q1.4 -2 2.6 0 q-1.4 1.6 -2.6 0 M-.6 -5.2 q1.4 -2 2.6 0 q-1.4 1.6 -2.6 0 M3 -5.2 q1 -1.6 2 0");
    fill(g, tone(light ? 0.88 : 0.76, red), "M-1.8 -14 l3.6 0 l-.6 5 l-1.2 -1 l-1.2 1 z");
  };
  /** A low lacquer table with tea for two and a dish of mandarins. 40 wide. */
  const teaTable = (g: Pen) => {
    line(g, wood, 1.6, "M-17 0 V-14 M17 0 V-14");
    line(g, wood, 0.7, "M-17 -4 H17 M-15 -13 V-9.6 H-9 V-12.4 M15 -13 V-9.6 H9 V-12.4");
    fill(g, tone(light ? 0.92 : 0.6, [150, 62, 50]), "M-20.6 -17 H20.6 L19.6 -14 H-19.6 Z");
    fill(g, white, "M-14 -23.4 C-14.6 -18.6 -13 -17 -9.4 -17 C-5.6 -17 -4.2 -18.6 -4.8 -23.4 Z");
    line(g, glaze, 0.6, "M-14 -23.4 C-14.6 -18.6 -13 -17 -9.4 -17 C-5.6 -17 -4.2 -18.6 -4.8 -23.4 Z M-4.9 -22 C-1.6 -23.6 -1.4 -19 -4.6 -19 M-13.9 -22 L-17.6 -24.4 M-9.4 -23.6 v-1.4 M-12 -20.6 q2.6 1.4 5.2 0");
    for (const x of [0.6, -20 + 38]) line(g, glaze, 0.5, `M${x - 2.2} -19.8 h4.4 l-.8 2.8 h-2.8 z`);
    for (const [x, y] of [[7, -18.6], [10.6, -18.6], [8.8, -21.4]]) {
      g.fillStyle = tone(light ? 0.94 : 0.88, [238, 142, 52]);
      g.beginPath();
      g.arc(x, y, 1.9, 0, TAU);
      g.fill();
    }
    fill(g, tone(light ? 0.9 : 0.7, leaf), "M8.8 -23 q2.4 -2.4 4 -1 q-1.8 1.8 -4 1 z");
    line(g, glaze, 0.7, "M4.6 -17.8 h8.6");
  };

  /** A long string of firecrackers on a bamboo pole, and the paper of those that have gone off under it. 62 high. */
  const crackers = (g: Pen) => {
    const bamboo = tone(light ? 0.86 : 0.62, [132, 152, 84]);
    line(g, bamboo, 1.8, "M-12 1 L4 -60");
    line(g, tone(light ? 0.95 : 0.4, [96, 116, 58]), 0.6, "M-9.4 -12 l2.2 .6 M-6.2 -24 l2.2 .6 M-3 -36 l2.2 .6 M.2 -48 l2.2 .6");
    line(g, tone(0.8, gold), 0.8, "M3.6 -59 Q9 -61 10 -56 V-8");
    fill(g, tone(light ? 0.94 : 0.84, gold), "M7.6 -56 h4.8 v3 h-4.8 z");
    for (let i = 0; i < 13; i++) for (const side of [-1, 1]) at(g, 10 + side * 0.6, -51 + i * 3.1, side * 0.95, 1, () => {
      fill(g, tone(light ? 0.94 : 0.82, i % 4 === 3 ? deep : red), "M-1.1 0 h2.2 v5.6 h-2.2 z");
      fill(g, tone(0.9, gold), "M-1.1 4.4 h2.2 v1.2 h-2.2 z");
    });
    const q = seeded(12);
    for (let i = 0; i < 30; i++) at(g, 9 + (q() + q() - 1) * 26, 0.4 - q() * 1.4, q() * TAU, 0.8 + q() * 0.6, () => fill(g, tone(light ? 0.92 : 0.8, i % 3 ? red : deep), "M-1.4 -.5 h2.8 v1 h-2.8 z"));
  };

  const [skin, hair, grey] = light ? ["#e6b896", "#3a3038", "#b9bac4"] : ["#dcb294", "#4a4250", "#a9adbc"];
  const jacket = { red, blue: light ? [70, 104, 150] : [104, 142, 196], plum: light ? [142, 74, 104] : [172, 104, 136], ochre: light ? [206, 150, 62] : [222, 172, 92] } as const;
  type Person = { coat: readonly number[]; look: "bun" | "cap" | "tufts" | "bob"; size?: number };
  /** Somebody at the table, from the chest up: the chest at 0, 21 high at size 1. `turn` is where they look. */
  const guest = (g: Pen, x: number, y: number, { coat, look: head, size = 1 }: Person, turn: number) =>
    at(g, x, y, 0, size, () => {
      const cloth = tone(light ? 0.86 : 0.74, [coat[0], coat[1], coat[2]]);
      const top = head === "bun" || head === "cap" ? grey : hair;
      if (head === "bun") fill(g, top, "M-3 -22.2 a3 2.6 0 1 0 6 0 a3 2.6 0 1 0 -6 0");
      if (head === "tufts") fill(g, top, "M-6.6 -19.4 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 M2.6 -19.4 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0");
      if (head === "bob") fill(g, top, "M-5.2 -14.6 C-6 -22.6 6 -22.6 5.2 -14.6 L5 -11 H-5 Z");
      fill(g, cloth, "M-9.6 1 V-3 C-9.6 -8.4 -6 -9.8 0 -9.8 C6 -9.8 9.6 -8.4 9.6 -3 V1 Z");
      line(g, tone(light ? 0.9 : 0.8, gold), 0.6, "M0 -9 V0 M-1.4 -6.6 h2.8 M-1.4 -3.6 h2.8");
      fill(g, skin, "M-4.3 -14.4 a4.3 4.6 0 1 0 8.6 0 a4.3 4.6 0 1 0 -8.6 0");
      fill(g, top, head === "cap" ? "M-4.6 -15.8 C-4.6 -20.6 4.6 -20.6 4.6 -15.8 Q0 -17.4 -4.6 -15.8 Z" : "M-4.7 -14.6 C-5 -20.6 5 -20.6 4.7 -14.6 C3.8 -17.2 1 -17.4 -1 -17.4 C-3 -17.2 -4.2 -16.4 -4.7 -14.6 Z");
      line(g, "#3a2c2c", 0.7, `M${turn - 1.7} -14 h.1 M${turn + 1.5} -14 h.1`);
      line(g, light ? "rgba(140,60,50,.8)" : "rgba(130,60,54,.9)", 0.5, `M${turn - 1.3} -11.9 q1.3 1 2.5 0`);
    });
  /** The dinner of New Year's Eve: everybody who came home, round a table with a hot pot, a fish and dumplings. 92 wide and 42 high. */
  const reunion = (g: Pen) => {
    guest(g, -30, -18, { coat: jacket.blue, look: "cap" }, 1);
    guest(g, -10.5, -18.6, { coat: jacket.red, look: "tufts", size: 0.8 }, 0.4);
    guest(g, 10, -18.4, { coat: jacket.plum, look: "bob", size: 0.94 }, -0.4);
    guest(g, 30, -18, { coat: jacket.ochre, look: "bun" }, -1);
    line(g, wood, 2.2, "M-24 -6 L-28 1 M24 -6 L28 1");
    const cloth = tone(light ? 0.88 : 0.66, red);
    fill(g, cloth, "M-45 -17 C-45 -22.4 45 -22.4 45 -17 L42 -5.4 Q35 -3 28 -5 Q19 -2.4 10 -4.4 Q0 -2 -10 -4.4 Q-19 -2.4 -28 -5 Q-35 -3 -42 -5.4 Z");
    fill(g, tone(light ? 0.98 : 0.8, light ? [222, 92, 78] : red), "M-45 -17 C-45 -22.4 45 -22.4 45 -17 C45 -12.4 -45 -12.4 -45 -17 Z");
    line(g, tone(0.9, gold), 0.7, "M-42.6 -7.6 Q-35 -5.2 -28 -7.2 Q-19 -4.6 -10 -6.6 Q0 -4.2 10 -6.6 Q19 -4.6 28 -7.2 Q35 -5.2 42.6 -7.6");
    // The hot pot, and its steam.
    fill(g, tone(light ? 0.9 : 0.76, gold), "M-8.6 -21.6 H8.6 C8.6 -17.2 5 -16 0 -16 C-5 -16 -8.6 -17.2 -8.6 -21.6 Z M-2 -26 h4 v4.6 h-4 z");
    line(g, light ? "rgba(120,130,150,.42)" : "rgba(226,232,244,.4)", 0.8, "M-4.6 -23.6 q-1.8 -2.4 0 -4.8 M4.6 -23.6 q1.8 -2.4 0 -4.8");
    const dish = (x: number, y: number, r: number) => fill(g, white, `M${x - r} ${y} a${r} ${r * 0.3} 0 1 0 ${r * 2} 0 a${r} ${r * 0.3} 0 1 0 ${-r * 2} 0`);
    dish(-23, -17.4, 8.4);
    fill(g, tone(light ? 0.86 : 0.74, [216, 122, 62]), "M-29.4 -18 C-26 -21 -20 -20.8 -18 -18.4 L-15.4 -20 L-15.8 -16.8 L-18 -18 C-21 -16.4 -26.6 -16.4 -29.4 -18 Z");
    dish(23, -17.4, 7.6);
    for (const [x, y] of [[19.4, -18], [23, -18.4], [26.6, -18], [21.2, -19.6], [24.8, -19.6]]) fill(g, light ? "#f6ead2" : "#dccdb2", `M${x - 2} ${y} q0 -2.6 2 -2.6 q2 0 2 2.6 z`);
    for (const x of [-37, -10.6, 10.8, 37]) line(g, glaze, 0.6, `M${x - 2} -15.6 h4 l-.8 2 h-2.4 z`);
  };
  /** A child in a padded jacket with both hands over their ears, 27 high. */
  const covering = (g: Pen) => {
    line(g, jacketDark, 2.8, "M-2.2 -7 V-1.4 M2.2 -7 V-1.4");
    fill(g, hair, "M-4.4 .5 v-2.4 h3.8 v2.4 z M.8 .5 v-2.4 h3.8 v2.4 z");
    fill(g, tone(light ? 0.9 : 0.78, red), "M-4 -17 Q0 -18.6 4 -17 L5.6 -6 Q0 -4.4 -5.6 -6 Z");
    line(g, tone(0.9, gold), 0.6, "M0 -17 V-5.4 M-1.4 -13.4 h2.8 M-1.4 -9.8 h2.8");
    fill(g, hair, "M-6 -24.8 a1.8 1.8 0 1 0 3.6 0 a1.8 1.8 0 1 0 -3.6 0 M2.4 -24.8 a1.8 1.8 0 1 0 3.6 0 a1.8 1.8 0 1 0 -3.6 0");
    fill(g, skin, "M-3.9 -21 a3.9 4 0 1 0 7.8 0 a3.9 4 0 1 0 -7.8 0");
    fill(g, hair, "M-4.2 -21.4 C-4.4 -26.6 4.4 -26.6 4.2 -21.4 Q0 -24 -4.2 -21.4 Z");
    line(g, "#3a2c2c", 0.6, "M-2.2 -20.6 l1.2 .5 M2.4 -20.6 l-1.2 .5");
    line(g, light ? "rgba(140,60,50,.8)" : "rgba(130,60,54,.9)", 0.5, "M-1 -18.6 q1 .9 2 0");
    line(g, tone(light ? 0.98 : 0.7, red), 2.5, "M-3.6 -15.6 L-7.6 -16.8 L-5 -20.4 M3.6 -15.6 L7.6 -16.8 L5 -20.4");
    fill(g, skin, "M-6.2 -20.8 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0 M3.4 -20.8 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0");
  };
  const jacketDark = tone(light ? 0.8 : 0.6, jacket.blue as unknown as [number, number, number]);

  const plain = (part: Part, stand: (g: Pen, at: (share: number) => number, top: (x: number) => number) => void): Drawing | null => {
    const shelf = shelfBeside(part);
    if (!shelf) return null;
    return {
      area: shelf.area,
      still: (g) => {
        shelf.ground(g, stone, light ? 0.24 : 0.2, { ink: stone, strength: light ? 0.7 : 0.4 });
        stand(g, shelf.at, shelf.top);
      },
    };
  };
  const put = (g: Pen, x: number, y: number, size: number, draw: () => void) => at(g, x, y, 0, size, draw);
  const besideLibrary = (part: Part) =>
    plain(part, (g, to, top) => {
      const table = to(0.52);
      put(g, table - 98, top(table - 98) + 3, 1.2, () => kumquat(g, 3));
      put(g, table - 60, top(table - 60) + 3, 1.3, () => (g.scale(-1, 1), standing(g)));
      put(g, table + 60, top(table + 60) + 3, 1.3, () => standing(g));
      put(g, table + 96, top(table + 96) + 3, 0.94, () => kumquat(g, 7));
      put(g, table, top(table) + 3, 1.2, () => reunion(g));
    });
  const besideCalendar = (part: Part) =>
    plain(part, (g, to, top) => {
      const here = to(0.5);
      put(g, here - 64, top(here - 64) + 3, 1.24, () => kumquat(g));
      put(g, here - 46, top(here - 46) + 3, 1.3, () => standing(g));
      put(g, here - 6, top(here - 6) + 3, 1.16, () => covering(g));
      put(g, here + 40, top(here + 40) + 3, 1.24, () => crackers(g));
    });

  /** On the Articles page the same things stand on the card under the title, before a stretch of garden wall. */
  const besideArticles = ({ room }: Part): Drawing | null => {
    if (!room || room.w < 60) return null;
    const { x, w, floor } = room;
    const small = w < 300;
    return {
      area: { x: x - 10, y: floor - 150, w: w + 20, h: 154 },
      still: (g) => {
        const y = floor - 1;
        if (small) {
          put(g, x + w * 0.34, y, 0.94, () => kumquat(g));
          put(g, x + w * 0.68, y, 0.94, () => standing(g));
          return;
        }
        const mid = x + w * 0.54;
        const R = 25;
        // The hall the garden belongs to looks over the wall.
        g.save();
        g.beginPath();
        g.rect(x, 0, w, y - 54);
        g.clip();
        put(g, mid - 62, y - 26, 0.86, () => hall(g, 0, 0));
        g.restore();
        for (const [a, l, seed] of [[Math.PI + 0.62, 70, 17], [Math.PI + 0.2, 60, 23]]) twig(g, mid + 122, y - 61, a, l, seed, { R: 3.7, w: 2.8, many: 1.5 });
        gardenWall(g, x, x + w, y, 56, mid, R, { fades: [w * 0.34, w * 0.26] });
        g.fillStyle = tone(light ? 0.5 : 0.36, stone);
        g.fillRect(mid - R * 0.66, y - 2, R * 1.32, 2.6);
        yearCut(g, mid, y - 2, (R * 1.12) / 92, undefined, ground);
        put(g, mid - 62, y, 1.2, () => kumquat(g, 4));
        for (const m of [-1, 1]) put(g, mid + m * 40, y, 1.06, () => (g.scale(m, 1), standing(g)));
      },
    };
  };

  /** A whitewashed garden wall under a tiled coping, with a round gate in it at `gx`. It runs out of sight over the first and last `fades` of its length. */
  const gardenWall = (g: Pen, x0: number, x1: number, foot: number, high: number, gx: number, R: number, { fades: [before, after] }: { fades: [number, number] }) => {
    const top = (x: number) => foot - high - Math.sin(((x - x0) / (x1 - x0)) * Math.PI) * high * 0.06;
    const gy = foot - R * 0.86;
    /** What is left of it at each end, seen through. Joints and tile ends would show there as stripes, so they begin where it is whole. */
    const seen = (ink: string, late = 0) => {
      const across = g.createLinearGradient(x0, 0, x1, 0);
      const [from, to] = [before / (x1 - x0), 1 - after / (x1 - x0)];
      for (const [share, a] of [[from * late, 0], [from, 1], [to, 1], [1 - (1 - to) * late, 0]]) across.addColorStop(share, ink.replace("rgb(", "rgba(").replace(")", `,${a})`));
      return across;
    };
    g.save();
    g.beginPath();
    g.rect(x0, 0, x1 - x0, foot);
    g.clip();
    g.beginPath();
    g.moveTo(x0, foot);
    for (let x = x0; x <= x1; x += 6) g.lineTo(x, top(x));
    g.lineTo(x1, top(x1));
    g.lineTo(x1, foot);
    g.closePath();
    g.moveTo(gx + R, gy);
    g.arc(gx, gy, R, 0, TAU);
    g.fillStyle = seen(light ? tone(0.74, [226, 219, 208]) : tone(0.23, wall));
    g.fill("evenodd");
    g.restore();
    g.save();
    g.beginPath();
    g.rect(gx - R * 1.4, foot - high * 1.2, R * 2.8, high * 1.2);
    g.clip();
    g.strokeStyle = tone(light ? 0.62 : 0.4, tile);
    g.lineWidth = Math.max(1.4, R * 0.09);
    g.beginPath();
    g.arc(gx, gy, R, 0, TAU);
    g.stroke();
    g.strokeStyle = tone(light ? 0.3 : 0.22, tile);
    g.lineWidth = 0.5;
    g.beginPath();
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * TAU;
      g.moveTo(gx + Math.cos(a) * R * 0.955, gy + Math.sin(a) * R * 0.955);
      g.lineTo(gx + Math.cos(a) * R * 1.045, gy + Math.sin(a) * R * 1.045);
    }
    g.stroke();
    g.restore();
    // The coping, with its round tile ends.
    const depth = Math.max(4, high * 0.09);
    g.fillStyle = seen(tone(light ? 0.84 : 0.4, tile));
    g.beginPath();
    for (let x = x0 - 3; x <= x1 + 3; x += 4) g.lineTo(x, top(x) - depth);
    for (let x = x1 + 4; x >= x0 - 4; x -= 4) g.lineTo(x, top(x) + depth * 0.2);
    g.fill();
    g.strokeStyle = seen(tone(light ? 0.46 : 0.6, tile), 0.8);
    g.lineWidth = 0.45;
    g.beginPath();
    for (let x = x0; x < x1; x += 4.4) {
      g.moveTo(x, top(x) - depth + 0.6);
      g.lineTo(x, top(x));
    }
    g.stroke();
    g.fillStyle = seen(tone(light ? 0.5 : 0.62, tile), 0.8);
    for (let x = x0; x < x1; x += 4.4) {
      g.beginPath();
      g.arc(x, top(x) + depth * 0.18, 1.05, 0, TAU);
      g.fill();
    }
    g.strokeStyle = seen(tone(light ? 0.9 : 0.5, tile));
    g.lineWidth = 1.6;
    g.beginPath();
    for (let x = x0 - 3; x <= x1 + 3; x += 4) g.lineTo(x, top(x) - depth - 0.6);
    g.stroke();
    return { gy, top };
  };
  /** A lattice window in the wall. */
  const lattice = (g: Pen, x: number, y: number, R: number) => {
    g.save();
    g.beginPath();
    for (let i = 0; i < 6; i++) g.lineTo(x + Math.cos((i * TAU) / 6) * R, y + Math.sin((i * TAU) / 6) * R);
    g.closePath();
    g.fillStyle = light ? tone(0.1, tile) : tone(0.06, tile);
    g.fill();
    g.strokeStyle = tone(light ? 0.6 : 0.42, tile);
    g.lineWidth = 1.3;
    g.stroke();
    g.clip();
    g.lineWidth = 0.6;
    g.beginPath();
    for (let i = -4; i <= 4; i++) {
      g.moveTo(x + i * R * 0.36 - R, y - R);
      g.lineTo(x + i * R * 0.36 + R, y + R);
      g.moveTo(x + i * R * 0.36 + R, y - R);
      g.lineTo(x + i * R * 0.36 - R, y + R);
    }
    g.stroke();
    g.restore();
  };

  /** The page that is not there: a garden wall along the foot of the card. The round gate stands open on nothing but a hill, and the year's animal has got there first. */
  const lost = ({ box, element }: Part): Drawing => {
    const { w, h, r } = box;
    const phone = w < PHONE;
    const code = element.querySelector<HTMLElement>(".st-code");
    const foot = h - (phone ? 26 : 46);
    const high = phone ? 72 : 112;
    const R = phone ? 28 : 46;
    const gx = phone ? w - 96 : Math.min(w - 330, (code?.offsetLeft ?? w) - 40);
    const area = { x: 0, y: h - (phone ? 142 : 236), w, h: phone ? 142 : 236 };
    const clip = (g: Pen) => {
      g.beginPath();
      g.roundRect(1, 1, w - 2, h - 2, Math.max(0, r - 1));
      g.clip();
    };
    const windows = phone ? [] : [gx - 168, gx + 168];
    const fade = phone ? 60 : 170;
    // Where there is little room the wall comes further out, so it is whole behind its first window.
    const from = phone ? w * 0.32 : Math.min(w * 0.4, windows[0] - 26 - fade);
    const lamps = [gx - R * 1.72, gx + R * 1.72];
    const swing = (t: number, i: number) => Math.sin((t / 6) * TAU + i * 1.4) * 0.045;
    return {
      area,
      still: (g) => {
        g.save();
        clip(g);
        // Far hills, seen over the wall and through the gate.
        const hill = (points: number[][], strength: number) => {
          const G = g.createLinearGradient(0, foot - high * 1.5, 0, foot);
          const ink = light ? [92, 120, 146] : [128, 152, 190];
          G.addColorStop(0, tone(strength, ink));
          G.addColorStop(1, ground);
          g.fillStyle = G;
          g.beginPath();
          g.moveTo(points[0][0], foot);
          points.forEach(([x, y], i) => {
            const [px, py] = points[Math.max(0, i - 1)];
            g.bezierCurveTo(px + (x - px) * 0.45, py, x - (x - px) * 0.45, y, x, y);
          });
          g.lineTo(points[points.length - 1][0], foot);
          g.fill();
        };
        hill([[from + fade, foot], [gx + 6, foot - high * 1.42], [gx + 120, foot - high * 0.96], [w - 60, foot - high * 1.3], [w + 40, foot - high]], light ? 0.16 : 0.13);
        // The floor of the court.
        const G = g.createLinearGradient(0, foot, 0, h);
        G.addColorStop(0, tone(light ? 0.34 : 0.22, stone));
        G.addColorStop(1, tone(light ? 0.12 : 0.1, stone));
        g.fillStyle = G;
        g.fillRect(0, foot - 1, w, h - foot + 1);
        g.strokeStyle = tone(light ? 0.44 : 0.28, stone);
        g.lineWidth = 0.6;
        g.beginPath();
        for (let i = 0; i < 4; i++) {
          const y = foot + ((h - foot) * (i + 0.4) ** 1.5) / 7;
          g.moveTo(0, y);
          g.lineTo(w, y);
        }
        for (let i = -16; i < 30; i++) {
          g.moveTo(gx + i * 34, foot);
          g.lineTo(gx + i * 58, h);
        }
        g.stroke();
        g.globalAlpha = 1;
        gardenWall(g, from, w + 12, foot, high, gx, R, { fades: [fade, 0] });
        for (const x of windows) lattice(g, x, foot - high * 0.5, 17);
        // The threshold, and the animal on it.
        g.fillStyle = tone(light ? 0.5 : 0.36, stone);
        g.fillRect(gx - R * 0.66, foot - 3, R * 1.32, 4);
        if (!light) haze(g, gx, foot + 5, R * 2.6, 9, 0, `rgb(${lamp})`, 0.34);
        yearCut(g, gx + 1, foot - 2, (R * 1.18) / 92, undefined, ground);
        // A plum tree leans over the wall.
        const s = phone ? 0.62 : 1;
        for (const [x, y, a, l, seed] of [[w + 4, foot - high * 0.9, Math.PI + 0.42, 150, 17], [w + 4, foot - high * 1.05, Math.PI + 0.12, 116, 23], [w + 4, foot - high * 0.7, Math.PI + 0.02, 92, 31]]) twig(g, x, y, a, l * s, seed, { R: 4.8 * (phone ? 0.8 : 1), w: 3.4 * s, many: 1.6 });
        const q = seeded(6);
        for (let i = 0; i < (phone ? 14 : 34); i++) petal(g, w - q() ** 1.4 * w * 0.5, foot + 5 + q() * (h - foot - 8), q() - 0.5, 3.6 + q() * 1.6, 0.42);
        flower(g, gx - R * 0.9, foot + 8, 4.2, 0.4, 0.6);
        g.restore();
      },
      move: (g, t) => {
        g.save();
        clip(g);
        lamps.forEach((x, i) => {
          const y = foot - high * 0.93;
          const size = phone ? 0.8 : 1.16;
          at(g, x, y, swing(t, i), 1, () => {
            line(g, tone(light ? 0.8 : 0.5, deep), 0.8, `M0 0 V${8 * size}`);
            g.translate(0, 17 * size);
            if (!light) glow(g, 0, 0, 46 * size, lamp, 0.34);
            g.scale(size, size);
            shape(g, 1, swing(t, i));
          });
        });
        if (moving) {
          const q = seeded(9);
          for (let i = 0; i < (phone ? 5 : 11); i++) {
            const p = (q() + t / 12) % 1;
            const x = w - q() * w * 0.12 - p * (60 + q() * w * 0.34);
            const y = foot - high * (1.1 - q() * 0.4) + p * (high * 0.9 + q() * 20);
            g.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 2.6);
            petal(g, x, y, p * 8 + i, 3.6 + q() * 1.6, Math.cos(p * 18 + i));
          }
          g.globalAlpha = 1;
        }
        g.restore();
      },
    };
  };

  /** New Year's Day in the calendar: a lantern on its stand at the foot of the box. */
  const theDay = (part: Part): Drawing | null => {
    const { box } = part;
    const phone = box.w < 60;
    const size = phone ? 0.46 : 1;
    const x = phone ? box.w / 2 - 3 : box.w - 34;
    const area = { x: x - 16, y: box.h - 56 * size - 8, w: 42, h: 56 * size + 6 };
    if (!part.isEmpty(area)) return null;
    return { area, still: (g) => put(g, x, box.h - 6, size, () => standing(g)) };
  };
  const ink = { gold: tone(0.86, gold), smooth };
  return { standing, kumquat, teaTable, besideLibrary, besideCalendar, besideArticles, lost, theDay, ink };
}
