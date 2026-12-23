import type { Drawing, Part } from "../costume";
import { haze, seeded, type Look, type Pen } from "../look";
import { at, fill, line } from "../pen";
import { shelfBeside } from "../shelf";
import { ghat } from "./ghat";
import { POWDERS, holiInks } from "./inks";
import { palash } from "./palash";
import { powder } from "./powder";

const PHONE = 600;

/** Small things for the places beside a title, and the page that is not there: a white wall with a door in it, and hands that were just here. */
export function yard(look: Look, moving: boolean) {
  const { light, tone } = look;
  const { stone, wall, shade, lamp, teal } = holiInks(look);
  const { plate, pot, bowl, syringe, drift, puff, hand, foot, thrown } = powder(look);
  const { spray, twig } = palash(look);
  const { kiosk, face, edge } = ghat(look);

  const put = (g: Pen, x: number, y: number, size: number, draw: () => void) => at(g, x, y, 0, size, draw);
  /** A pot with palash standing in it, about 56 high. */
  const blossoms = (g: Pen, seed = 1) => {
    for (const [a, l, s] of [[-1.95, 22, 1], [-1.57, 30, 2], [-1.2, 22, 3], [-2.3, 14, 4], [-0.86, 14, 5]]) {
      const [x, y] = [Math.cos(a) * l * 0.5, -22 + Math.sin(a) * l * 0.5];
      line(g, tone(light ? 0.7 : 0.42, [98, 82, 76]), 1, `M0 -21 L${x} ${y}`);
      spray(g, x, y, a, l * 0.66, s + seed * 7, 6.4);
    }
    pot(g, seed % 2 ? "yellow" : "teal", seed);
  };
  const plain = (part: Part, stand: (g: Pen, at: (share: number) => number, top: (x: number) => number) => void): Drawing | null => {
    const shelf = shelfBeside(part);
    if (!shelf) return null;
    return {
      area: shelf.area,
      still: (g) => {
        shelf.ground(g, stone, light ? 0.3 : 0.13, { ink: stone, strength: light ? 0.7 : 0.34 });
        stand(g, shelf.at, shelf.top);
      },
    };
  };
  const besideLibrary = (part: Part) =>
    plain(part, (g, to, top) => {
      const on = (share: number) => [to(share), top(to(share)) + 3] as const;
      drift(g, to(0.3), to(0.7), top(to(0.5)) + 2, 2.6, 5, 5);
      put(g, ...on(0.2), 1, () => blossoms(g, 1));
      put(g, ...on(0.82), 1, () => blossoms(g, 2));
      plate(g, ...on(0.42), 72, ["rose", "yellow", "teal", "orange", "violet"]);
      put(g, ...on(0.6), 0.92, () => pot(g, "rose", 4));
      put(g, to(0.71), top(to(0.71)) - 0.6, 0.8, () => syringe(g));
    });
  const besideCalendar = (part: Part) =>
    plain(part, (g, to, top) => {
      put(g, to(0.36), top(to(0.36)) + 3, 1, () => blossoms(g, 1));
      plate(g, to(0.56), top(to(0.56)) + 3, 56, ["rose", "yellow", "teal"]);
    });
  /** On the Articles page a white pavilion stands on the card under the title, already well coloured. */
  const besideArticles = ({ room }: Part): Drawing | null => {
    if (!room || room.w < 60) return null;
    const { x, w, floor } = room;
    const small = w < 300;
    return {
      area: { x: x - 12, y: floor - 122, w: w + 24, h: 126 },
      still: (g) => {
        const y = floor - 1;
        if (small) {
          put(g, x + w * 0.32, y, 0.86, () => pot(g, "rose", 4));
          plate(g, x + w * 0.7, y, Math.min(40, w * 0.46), ["yellow", "teal", "rose"]);
          return;
        }
        const mid = x + w / 2;
        const pavilion = asideOf(g, (p) => {
          for (const m of [-1, 1]) put(p, mid + m * 52, y - 6, 1.5, () => kiosk(p, 0, 0, 1, 1.05));
          put(p, mid, y - 6, 2.7, () => kiosk(p, 0, 0, 1, 1.12));
          p.fillStyle = face(1.05);
          p.fillRect(mid - 82, y - 6, 164, 7);
          line(p, edge, 0.6, `M${mid - 82} ${y - 6} h164 M${mid - 82} ${y - 3} h164`);
          for (const [i, [a, b, R]] of [[-46, 24, 26], [6, 42, 30], [44, 20, 24], [-8, 10, 22], [22, 66, 18], [-54, 44, 16]].entries()) thrown(p, mid + a, y - b, R, POWDERS[i], i + 3, 1);
        });
        g.drawImage(pavilion.sheet, pavilion.x, pavilion.y, pavilion.w, pavilion.h);
        if (!light) haze(g, mid, y - 4, 90, 9, 0, `rgb(${lamp})`, 0.16);
        put(g, mid - 112, y, 1, () => blossoms(g, 1));
        put(g, mid + 146, y, 0.94, () => blossoms(g, 2));
        plate(g, mid - 1, y - 6, 42, ["rose", "yellow", "teal"]);
        put(g, mid + 108, y, 0.86, () => pot(g, "rose", 4));
        put(g, mid - 146, y, 1.2, () => bowl(g, "violet", 3));
        put(g, mid - 164, y, 1, () => bowl(g, "yellow", 5));
        drift(g, mid - 176, mid - 76, y + 0.6, 2, 7, 3);
        drift(g, mid + 82, mid + 176, y + 0.6, 2, 9, 3);
      },
    };
  };
  /** A sheet of its own the size of `g`, so that colour can be thrown at one thing and not at what is behind it. */
  const asideOf = (g: Pen, draw: (p: Pen) => void) => {
    const sheet = document.createElement("canvas");
    [sheet.width, sheet.height] = [g.canvas.width, g.canvas.height];
    const p = sheet.getContext("2d")!;
    const m = g.getTransform();
    p.setTransform(m);
    p.lineCap = p.lineJoin = "round";
    draw(p);
    return { sheet, x: -m.e / m.a, y: -m.f / m.d, w: sheet.width / m.a, h: sheet.height / m.d };
  };

  /** The page that is not there: coloured footprints cross the yard to a door in a white wall. Nobody is behind it, but the hands on the wall are still wet. */
  const lost = ({ box, element }: Part): Drawing => {
    const { w, h, r } = box;
    const phone = w < PHONE;
    const code = element.querySelector<HTMLElement>(".st-code");
    const s = phone ? 0.68 : 1.06;
    const floor = h - (phone ? 30 : 50);
    const high = phone ? 82 : 128;
    const from = phone ? w * 0.3 : w * 0.4;
    const door = phone ? w - 92 : Math.min(w - 320, (code?.offsetLeft ?? w) - 40);
    const area = { x: 0, y: h - (phone ? 150 : 262), w, h: phone ? 150 : 262 };
    const clip = (g: Pen) => {
      g.beginPath();
      g.roundRect(1, 1, w - 2, h - 2, Math.max(0, r - 1));
      g.clip();
    };
    const wallTop = floor - high;
    return {
      area,
      still: (g) => {
        g.save();
        clip(g);
        const F = g.createLinearGradient(0, floor, 0, h);
        F.addColorStop(0, tone(light ? 0.42 : 0.24, stone));
        F.addColorStop(1, tone(light ? 0.18 : 0.12, stone));
        g.fillStyle = F;
        g.fillRect(0, floor - 1, w, h - floor + 1);
        g.strokeStyle = tone(light ? 0.56 : 0.32, stone);
        g.lineWidth = 0.6;
        g.beginPath();
        for (let i = -16; i < 30; i++) {
          g.moveTo(door + i * 36 * s, floor);
          g.lineTo(door + i * 62 * s, h);
        }
        for (const u of [0.24, 0.6]) {
          g.moveTo(0, floor + (h - floor) * u);
          g.lineTo(w, floor + (h - floor) * u);
        }
        g.stroke();
        const made = asideOf(g, (p) => {
          const G = p.createLinearGradient(0, wallTop, 0, floor);
          G.addColorStop(0, tone(light ? 0.42 : 0.3, wall));
          G.addColorStop(1, tone(light ? 0.72 : 0.22, wall));
          p.fillStyle = G;
          p.fillRect(from, wallTop, w - from + 10, high);
          p.beginPath();
          const step = 11 * s;
          for (let x = from; x < w + step; x += step) {
            p.moveTo(x + step * 0.1, wallTop);
            p.lineTo(x + step * 0.1, wallTop - 5 * s);
            p.quadraticCurveTo(x + step * 0.16, wallTop - 9 * s, x + step / 2, wallTop - 12 * s);
            p.quadraticCurveTo(x + step * 0.84, wallTop - 9 * s, x + step * 0.9, wallTop - 5 * s);
            p.lineTo(x + step * 0.9, wallTop);
          }
          p.fillStyle = tone(light ? 0.42 : 0.3, wall);
          p.fill();
          p.strokeStyle = edge;
          p.lineWidth = 0.6;
          p.stroke();
          line(p, edge, 0.8, `M${from} ${wallTop} H${w} M${from} ${wallTop + 5 * s} H${w} M${from} ${floor - 9 * s} H${w}`);
          for (const [i, [x, y, R]] of [[door - 118 * s, 0.62, 46], [door + 104 * s, 0.5, 50], [door - 66 * s, 0.26, 34], [door + 168 * s, 0.76, 40], [door + 58 * s, 0.9, 32], [door - 170 * s, 0.9, 30]].entries()) thrown(p, x, wallTop + high * y, R * s, POWDERS[i], i + 5, light ? 0.86 : 0.8);
          // Niches for lamps, either side of the door.
          for (const m of [-1, 1]) {
            const x = door + m * 52 * s;
            const y = wallTop + 52 * s;
            fill(p, tone(light ? 0.34 : 0.1, shade), `M${x - 6 * s} ${y} v${-10 * s} q${6 * s} ${-9 * s} ${12 * s} 0 v${10 * s} z`);
          }
          p.save();
          p.globalCompositeOperation = "destination-out";
          const fade = p.createLinearGradient(from - 4, 0, from + (phone ? 60 : 190), 0);
          fade.addColorStop(0, "#000");
          fade.addColorStop(1, "transparent");
          p.fillStyle = fade;
          p.fillRect(0, area.y, from + (phone ? 60 : 190), area.h);
          p.restore();
        });
        g.drawImage(made.sheet, made.x, made.y, made.w, made.h);
        // The door: carved leaves under a scalloped arch, one of them standing open on nothing.
        const [dw, dh] = [25 * s, 78 * s];
        const outer = `M${door - dw * 1.36} ${floor} V${floor - dh * 0.7} Q${door - dw * 1.3} ${floor - dh * 1.02} ${door} ${floor - dh * 1.24} Q${door + dw * 1.3} ${floor - dh * 1.02} ${door + dw * 1.36} ${floor - dh * 0.7} V${floor} Z`;
        fill(g, tone(light ? 0.36 : 0.36, wall), outer);
        line(g, edge, 0.9, outer);
        const inner = `M${door - dw} ${floor} V${floor - dh * 0.66} q0 ${-dh * 0.1} ${dw * 0.4} ${-dh * 0.13} q${dw * 0.1} ${-dh * 0.12} ${dw * 0.6} ${-dh * 0.21} q${dw * 0.5} ${dh * 0.09} ${dw * 0.6} ${dh * 0.21} q${dw * 0.4} ${dh * 0.03} ${dw * 0.4} ${dh * 0.13} V${floor} Z`;
        fill(g, light ? tone(0.2, [150, 190, 214]) : tone(0.03), inner);
        g.save();
        g.clip(new Path2D(inner));
        const leaf = tone(light ? 0.8 : 0.5, teal);
        const deep = tone(light ? 0.96 : 0.3, teal.map((v) => v * 0.7));
        fill(g, leaf, `M${door - dw} ${floor} V${floor - dh} H${door - 1} V${floor} Z`);
        line(g, deep, 0.8, `M${door - dw + 3 * s} ${floor - 5 * s} V${floor - dh * 0.32} H${door - 4 * s} V${floor - 5 * s} Z M${door - dw + 3 * s} ${floor - dh * 0.38} V${floor - dh * 0.62} H${door - 4 * s} V${floor - dh * 0.38} Z M${door - dw + 3 * s} ${floor - dh * 0.68} V${floor - dh} M${door - 4 * s} ${floor - dh * 0.68} V${floor - dh} M${door - dw + 3 * s} ${floor - dh * 0.68} H${door - 4 * s}`);
        fill(g, tone(light ? 0.62 : 0.36, teal), `M${door + dw} ${floor} V${floor - dh} L${door + dw * 0.6} ${floor - dh} V${floor + 3 * s} Z`);
        line(g, deep, 0.8, `M${door + dw * 0.6} ${floor - dh} V${floor + 3 * s} M${door - 1} ${floor - dh} V${floor}`);
        g.restore();
        line(g, edge, 0.8, inner);
        g.fillStyle = tone(light ? 0.4 : 0.36, stone);
        g.fillRect(door - dw * 1.5, floor - 1, dw * 3, 4 * s);
        if (!light) haze(g, door, floor + 8 * s, 66 * s, 12 * s, 0, `rgb(${lamp})`, 0.22);
        for (const [x, y, a, size, ink, left] of [
          [46, 0.52, 0.12, 1.02, "rose", false], [66, 0.4, 0.3, 0.86, "yellow", true], [-48, 0.6, -0.16, 0.94, "orange", true], [-72, 0.5, -0.3, 0.8, "violet", false], [86, 0.62, 0.1, 0.92, "teal", false], [-94, 0.68, 0.14, 0.74, "rose", true],
        ] as const) at(g, door + x * s, wallTop + high * (y + 0.06), a, size * s * 1.08, () => hand(g, ink, left));
        // The prints come in from the left, smaller and paler the further off they are, and end on the threshold.
        const steps = phone ? 8 : 15;
        const start = phone ? w * 0.12 : w * 0.24;
        for (let i = 0; i < steps; i++) {
          const u = i / (steps - 1);
          const x = start + (door - start) * u ** 0.9;
          const y = floor + (h - floor) * (0.62 - u * 0.44) + (i % 2 ? 4 : -4) * s * (1 - u * 0.4);
          g.save();
          g.globalAlpha = 0.25 + u * 0.7;
          g.translate(x, y);
          g.scale(1, 0.5);
          g.rotate(Math.PI / 2 - u * 0.5);
          g.scale(s * 1.08, s * 1.08);
          foot(g, POWDERS[Math.floor(i / 3) % 5], i % 2 === 0);
          g.restore();
        }
        put(g, door + 86 * s, floor + 8 * s, 1 * s, () => pot(g, "rose", 4));
        plate(g, door + 134 * s, floor + 12 * s, 58 * s, ["yellow", "teal", "orange"]);
        at(g, door + (phone ? 40 : 58) * s, floor + 20 * s, 0.05, 0.9 * s, () => syringe(g));
        drift(g, door + 70 * s, w - 8, floor + 13 * s, 2.4, 6, 4);
        // Palash leans in over the wall.
        twig(g, w + 6, wallTop + 4 * s, Math.PI + 0.24, 150 * s, 5, { size: 8 * s, w: 3 * s });
        twig(g, w + 6, wallTop + 34 * s, Math.PI - 0.02, 86 * s, 8, { size: 7.4 * s, w: 2.2 * s });
        g.restore();
      },
      move: (g, t) => {
        if (!moving) return;
        g.save();
        clip(g);
        // What was thrown last is still coming down.
        const q = seeded(9);
        for (let i = 0; i < (phone ? 3 : 5); i++) {
          const p = (q() + t / 12) % 1;
          const x = door + (q() - 0.4) * 240 * s + p * 24;
          puff(g, x, floor - high * (0.9 - q() * 0.3) + p * high * 0.7, (12 + q() * 8 + p * 8) * s, POWDERS[i], Math.sin(p * Math.PI) * 0.42, i + 2);
        }
        g.restore();
      },
    };
  };
  /** The day itself in the calendar: a bowl of colour at the foot of the box. */
  const theDay = (part: Part): Drawing | null => {
    const { box } = part;
    const phone = box.w < 60;
    const size = phone ? 0.9 : 1.9;
    const x = phone ? box.w / 2 : box.w - 24;
    const area = { x: x - 9 * size, y: box.h - 13 * size - 6, w: 18 * size, h: 13 * size + 4 };
    if (!part.isEmpty(area)) return null;
    return { area, still: (g) => put(g, x, box.h - 6, size, () => bowl(g, "rose", 3)) };
  };
  return { blossoms, besideLibrary, besideCalendar, besideArticles, lost, theDay };
}
