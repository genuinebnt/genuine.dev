import type { Drawing, Part } from "../costume";
import { firs } from "../firs";
import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { shelfBeside } from "../shelf";
import { snowInks } from "../snow";
import { DAY_LAMP, warmInk } from "./inks";

const RED: Rgb = [198, 58, 62];
/** Firs on the snow beside a title: how far along each stands, and its height. */
const LIBRARY_FIRS = [[0.12, 40], [0.19, 58], [0.26, 36], [0.72, 44], [0.8, 66], [0.88, 48]];
const CALENDAR_FIRS = [[0.13, 34], [0.17, 50], [0.215, 38], [0.7, 40], [0.745, 58], [0.79, 46], [0.83, 30]];

/** What Christmas puts in the admin: a letter box and a sledge beside the library's title, a bench under a lamp beside the calendar's, and a small tree on the 25th. */
export function yard(look: Look) {
  const { light, tone } = look;
  const { snow, snowEdge } = snowInks(look);
  const { fir } = firs(look);
  const warm = warmInk(look);
  const wood: Rgb = light ? [118, 84, 58] : [158, 122, 96];
  const iron = light ? tone(0.76, [58, 66, 84]) : tone(0.46, [150, 160, 184]);

  const fill = (g: Pen, ink: string, path: string) => {
    g.fillStyle = ink;
    g.fill(new Path2D(path));
  };
  const line = (g: Pen, ink: string, width: number, path: string) => {
    g.strokeStyle = ink;
    g.lineWidth = width;
    g.stroke(new Path2D(path));
  };
  /** Snow lying on something `w` wide whose top is at y, with x in its middle. */
  const snowLies = (g: Pen, x: number, y: number, w: number, deep: number) => {
    g.fillStyle = light ? "#fff" : tone(0.88, snow);
    g.strokeStyle = light ? tone(0.4, snowEdge) : "transparent";
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(x - w / 2 - 1, y + 1.2);
    g.bezierCurveTo(x - w / 2, y - deep * 1.2, x + w / 2, y - deep * 1.3, x + w / 2 + 1, y + 1.2);
    g.quadraticCurveTo(x + w * 0.2, y + 0.4, x, y + 1.6);
    g.quadraticCurveTo(x - w * 0.3, y + 0.2, x - w / 2 - 1, y + 1.2);
    g.fill();
    g.stroke();
  };
  /** Draws something with its foot at x, y. */
  const standing = (draw: (g: Pen) => void, size: number) => (g: Pen, x: number, y: number) => {
    g.save();
    g.translate(x, y);
    g.scale(size, size);
    draw(g);
    g.restore();
  };

  const letterBox = standing((g) => {
    const face = tone(light ? 0.86 : 0.74, RED);
    g.fillStyle = tone(light ? 0.6 : 0.46, wood);
    g.fillRect(-1.7, -24, 3.4, 26);
    fill(g, face, "M-13 -22 V-32 a6.4 6.4 0 0 1 6.4 -6.4 H7 a6.4 6.4 0 0 1 6.4 6.4 V-22 Z");
    fill(g, tone(light ? 1 : 0.5, RED), "M-13 -22 V-32 a6.4 6.4 0 0 1 12.8 0 V-22 Z");
    line(g, light ? tone(0.6, [255, 240, 236]) : tone(0.9, RED), 0.5, "M-11.6 -23.4 V-31.8 a5 5 0 0 1 10 0 V-23.4 Z");
    // A letter looks out, and the flag is up.
    fill(g, light ? "#fffaf0" : tone(0.84, [240, 232, 216]), "M-10.6 -30.8 L-3 -32.4 L-1.9 -27 L-9.4 -25.4 Z");
    line(g, light ? "rgba(120,90,70,.6)" : "rgba(60,44,40,.7)", 0.45, "M-10.6 -30.8 L-5.8 -28.4 L-3 -32.4");
    line(g, light ? tone(0.9, [120, 84, 30]) : tone(0.8, warm), 1, "M8 -27 V-37");
    fill(g, light ? tone(0.8, [214, 160, 60]) : tone(0.84, warm), "M8 -41.4 h6.2 l-1.8 2.3 l1.8 2.3 H8 Z");
    snowLies(g, 0.2, -38, 22, 4.4);
  }, 1.2);

  const parcel = (g: Pen, x: number, y: number, w: number, h: number, paper: Rgb, ribbon: Rgb) => {
    g.fillStyle = tone(light ? 0.72 : 0.62, paper);
    g.strokeStyle = tone(light ? 0.95 : 0.36, paper);
    g.lineWidth = 0.5;
    g.beginPath();
    g.roundRect(x, y - h, w, h, 0.8);
    g.fill();
    g.stroke();
    g.fillStyle = tone(light ? 0.9 : 0.84, ribbon);
    g.fillRect(x + w * 0.44, y - h, w * 0.14, h);
    g.fillRect(x, y - h * 0.58, w, h * 0.13);
    const knot = x + w * 0.51;
    g.beginPath();
    g.ellipse(knot - 1.9, y - h - 1, 2, 1.1, 0.5, 0, TAU);
    g.ellipse(knot + 1.9, y - h - 1, 2, 1.1, -0.5, 0, TAU);
    g.fill();
  };
  const sledge = standing((g) => {
    const dark = tone(light ? 0.86 : 0.42, wood);
    parcel(g, -13, -7.4, 12, 9, [92, 142, 112], RED);
    parcel(g, 0, -7.4, 11, 12, [186, 128, 78], [240, 226, 196]);
    parcel(g, -9.6, -16.6, 8.6, 6.4, [112, 142, 186], [236, 204, 120]);
    g.fillStyle = tone(light ? 0.62 : 0.6, wood);
    g.beginPath();
    g.roundRect(-16, -7.6, 31, 2.1, 0.8);
    g.fill();
    g.fillStyle = dark;
    for (const leg of [-10, 8]) g.fillRect(leg, -5.6, 1.6, 5);
    line(g, dark, 1.4, "M-17 -0.4 H12 C19 -0.4 21 -4.6 19.4 -8.2 C18.4 -10.4 15.6 -10 15.8 -7.6");
    line(g, tone(light ? 0.6 : 0.5, wood), 0.6, "M16 -8 C24 -6 30 1.4 38 1");
  }, 1.15);

  const bench = standing((g) => {
    line(g, iron, 1.3, "M-15 1 V-9 M-15 -8 L-16.6 -20 M15 1 V-9 M15 -8 L16.6 -20 M-15 -4 h-3 M15 -4 h3");
    g.fillStyle = tone(light ? 0.62 : 0.54, wood);
    for (const slat of [-19.4, -15.8, -9.6]) g.fillRect(-18, slat, 36, 2.3);
    snowLies(g, 0, -9.4, 34, 5.2);
    snowLies(g, 0, -19.2, 36, 3);
  }, 1.1);
  const lamp = standing((g) => {
    if (!light) glow(g, 0, -34, 56, warm, 0.26);
    g.fillStyle = iron;
    g.fillRect(-0.9, -29, 1.8, 30);
    fill(g, iron, "M-3 1 h6 l-1 -3 h-4 Z M-2.8 -29 h5.6 l-1.2 -1.8 h-3.2 Z");
    fill(g, light ? DAY_LAMP : `rgb(${warm})`, "M-3.2 -39.4 h6.4 l-1.5 8.8 h-3.4 Z");
    line(g, iron, 0.7, "M-3.2 -39.4 h6.4 l-1.5 8.8 h-3.4 Z M0 -39.4 V-30.6");
    fill(g, iron, "M-4.6 -39 L0 -44 L4.6 -39 Z");
    snowLies(g, 0, -41, 7.4, 3.4);
  }, 1.15);

  const snowyGround = (part: Part, trees: number[][], stand: (g: Pen, at: (share: number) => number, top: (x: number) => number) => void): Drawing | null => {
    const shelf = shelfBeside(part);
    if (!shelf) return null;
    const { area, at, top, ground } = shelf;
    return {
      area,
      still: (g) => {
        const q = seeded(14);
        for (const [share, height] of trees) fir(g, q, at(share), top(at(share)) + 2, height, light ? 0.58 : 0.36);
        if (light) ground(g, [255, 255, 255], 1, { ink: snowEdge, strength: 0.45 });
        else ground(g, [148, 172, 212], 0.62);
        stand(g, at, top);
      },
    };
  };
  const besideLibrary = (part: Part) =>
    snowyGround(part, LIBRARY_FIRS, (g, at, top) => {
      letterBox(g, at(0.4), top(at(0.4)) + 3);
      sledge(g, at(0.56), top(at(0.56)) + 5);
    });
  const besideCalendar = (part: Part) =>
    snowyGround(part, CALENDAR_FIRS, (g, at, top) => {
      const [seat, post] = [at(0.5) - 8, at(0.5) + 32];
      if (!light) haze(g, post, top(post) + 4, 44, 5, 0, `rgb(${warm})`, 0.4);
      bench(g, seat, top(seat) + 3);
      lamp(g, post, top(post) + 3);
    });

  /** Christmas Day in the calendar: a small tree at the foot of its box, unless there is a post in it. */
  const christmasDay = (part: Part): Drawing | null => {
    const { box } = part;
    const phone = box.w < 60;
    const height = phone ? 24 : 54;
    const x = phone ? box.w / 2 : box.w - 28;
    const area = { x: x - 21, y: box.h - height - 10, w: 42, h: height + 9 };
    if (!part.isEmpty(area)) return null;
    return {
      area,
      still: (g) => {
        const foot = box.h - 6;
        g.fillStyle = light ? tone(0.2, snowEdge) : tone(0.5, [150, 176, 214]);
        g.beginPath();
        g.ellipse(x, foot + 1.4, phone ? 13 : 20, phone ? 2 : 3, 0, 0, TAU);
        g.fill();
        fir(g, seeded(8), x, foot, height, light ? 0.9 : 0.62);
        const R = phone ? 1.8 : 3;
        g.fillStyle = light ? "#d99a26" : `rgb(${warm})`;
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const reach = i % 2 ? R * 0.45 : R;
          g.lineTo(x + Math.cos(a) * reach, foot - height + Math.sin(a) * reach);
        }
        g.fill();
        g.fillStyle = light ? "#b8323c" : tone(0.86, [226, 82, 82]);
        for (const [aside, up] of [[-0.07, 0.62], [0.08, 0.48], [-0.16, 0.3], [0.04, 0.26], [0.18, 0.2]]) {
          g.beginPath();
          g.arc(x + aside * height, foot - up * height, phone ? 0.9 : 1.6, 0, TAU);
          g.fill();
        }
      },
    };
  };
  return { besideLibrary, besideCalendar, christmasDay, lamp, letterBox, sledge };
}
