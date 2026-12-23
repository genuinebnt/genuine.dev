import type { Drawing, Part } from "../costume";
import { TAU, glow, haze, seeded, smooth, type Look, type Pen } from "../look";
import { at, fill, line } from "../pen";
import { shelfBeside } from "../shelf";
import { lunarInks } from "./inks";
import { lanterns } from "./lantern";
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
      for (const share of [0.2, 0.8]) put(g, to(share), top(to(share)) + 3, 1.12, () => kumquat(g, share * 10));
      put(g, to(0.5), top(to(0.5)) + 4, 1.12, () => teaTable(g));
      put(g, to(0.34), top(to(0.34)) + 3, 1.12, () => standing(g));
      put(g, to(0.68), top(to(0.68)) + 3, 1.12, () => standing(g));
    });
  const besideCalendar = (part: Part) =>
    plain(part, (g, to, top) => {
      put(g, to(0.4), top(to(0.4)) + 3, 1.12, () => standing(g));
      put(g, to(0.56), top(to(0.56)) + 3, 1.16, () => kumquat(g));
    });

  /** On the Articles page the same things stand on the card under the title, before a stretch of garden wall. */
  const besideArticles = ({ room }: Part): Drawing | null => {
    if (!room || room.w < 60) return null;
    const { x, w, floor } = room;
    const small = w < 300;
    return {
      area: { x: x - 10, y: floor - 118, w: w + 20, h: 122 },
      still: (g) => {
        const y = floor - 1;
        if (small) {
          put(g, x + w * 0.34, y, 0.94, () => kumquat(g));
          put(g, x + w * 0.68, y, 0.94, () => standing(g));
          return;
        }
        const span = 210;
        const mid = x + w * 0.5;
        const right = mid + span / 2;
        gardenWall(g, mid - span / 2, right, y, 52, mid, 20, 0.92);
        put(g, mid - span / 2 - 30, y, 1.08, () => kumquat(g, 4));
        put(g, right + 30, y, 1.08, () => kumquat(g, 6));
        for (const m of [-1, 1]) put(g, mid + m * 34, y, 0.96, () => (g.scale(m, 1), standing(g)));
        put(g, mid - 2, y, 0.27, () => yearCut(g, 0, 0, 1));
      },
    };
  };

  /** A whitewashed garden wall under a tiled coping, with a round gate in it at `gx`. */
  const gardenWall = (g: Pen, x0: number, x1: number, foot: number, high: number, gx: number, R: number, strength = 1) => {
    const top = (x: number) => foot - high - Math.sin(((x - x0) / (x1 - x0)) * Math.PI) * high * 0.06;
    const gy = foot - R * 0.86;
    const G = g.createLinearGradient(0, foot - high, 0, foot);
    G.addColorStop(0, tone((light ? 0.36 : 0.26) * strength, wall));
    G.addColorStop(1, tone((light ? 0.62 : 0.18) * strength, wall));
    g.save();
    g.beginPath();
    g.moveTo(x0, foot);
    for (let x = x0; x <= x1; x += 6) g.lineTo(x, top(x));
    g.lineTo(x1, top(x1));
    g.lineTo(x1, foot);
    g.closePath();
    g.moveTo(gx + R, gy);
    g.arc(gx, gy, R, 0, TAU);
    g.fillStyle = G;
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
    g.fillStyle = tone(light ? 0.84 : 0.4, tile);
    g.beginPath();
    for (let x = x0 - 3; x <= x1 + 3; x += 4) g.lineTo(x, top(x) - depth);
    for (let x = x1 + 4; x >= x0 - 4; x -= 4) g.lineTo(x, top(x) + depth * 0.2);
    g.fill();
    g.strokeStyle = tone(light ? 0.46 : 0.6, tile);
    g.lineWidth = 0.45;
    g.beginPath();
    for (let x = x0; x < x1; x += 4.4) {
      g.moveTo(x, top(x) - depth + 0.6);
      g.lineTo(x, top(x));
    }
    g.stroke();
    g.fillStyle = tone(light ? 0.5 : 0.62, tile);
    for (let x = x0; x < x1; x += 4.4) {
      g.beginPath();
      g.arc(x, top(x) + depth * 0.18, 1.05, 0, TAU);
      g.fill();
    }
    g.strokeStyle = tone(light ? 0.9 : 0.5, tile);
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
    const from = phone ? w * 0.32 : w * 0.4;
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
        hill([[from - 60, foot], [from + 60, foot - high * 1.06], [from + 150, foot - high * 0.9], [gx + 6, foot - high * 1.42], [gx + 120, foot - high * 0.96], [w - 60, foot - high * 1.3], [w + 40, foot - high]], light ? 0.16 : 0.13);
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
        gardenWall(g, from, w + 12, foot, high, gx, R);
        g.save();
        g.globalCompositeOperation = "destination-out";
        const fade = g.createLinearGradient(from - 6, 0, from + (phone ? 60 : 170), 0);
        fade.addColorStop(0, "#000");
        fade.addColorStop(1, "transparent");
        g.fillStyle = fade;
        g.fillRect(0, area.y, from + (phone ? 60 : 170), foot - area.y - 1);
        g.restore();
        if (!phone) for (const x of [gx - 168, gx + 168]) lattice(g, x, foot - high * 0.5, 17);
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
