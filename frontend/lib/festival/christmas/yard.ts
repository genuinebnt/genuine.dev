import type { Drawing, Part } from "../costume";
import { firs } from "../firs";
import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { at, fill, line } from "../pen";
import { shelfBeside } from "../shelf";
import { snowInks } from "../snow";
import { farVillage } from "./farVillage";
import { DAY_LAMP, warmInk } from "./inks";

const RED: Rgb = [198, 58, 62];
/** Firs on the snow beside a title: how far along each stands, its height, and how near it is, from 0 to 1. The far ones come first. */
const LIBRARY_FIRS = [[0.215, 42, 0.5], [0.305, 32, 0.45], [0.775, 62, 0.6], [0.155, 56, 0.9], [0.255, 72, 1], [0.83, 46, 1], [0.735, 34, 0.8]];
const CALENDAR_FIRS = [[0.225, 58, 0.5], [0.335, 44, 0.5], [0.8, 48, 0.5], [0.28, 72, 1], [0.18, 36, 0.9], [0.85, 62, 0.9]];
/** The balls on the calendar's tree, one for each day up to Christmas Eve: how far down it each hangs, and how far out, from -1 to 1. */
const BALLS = Array.from({ length: 24 }, (_, i) => [0.24 + 0.72 * Math.sqrt((i + 0.4) / 24), Math.sin(i * 2.4 + 0.6) * 0.84]);

/**
 * What Christmas puts in the admin: a dog that brings a sledge of parcels, with a lantern on it, to the letter box beside the library's title, a tree being trimmed
 * by a bench under a lamp beside the calendar's, and a small tree on the 25th.
 */
export function yard(look: Look) {
  const { light, tone } = look;
  const { snow, snowEdge } = snowInks(look);
  const { fir } = firs(look);
  const beyond = farVillage(look, { fir });
  const warm = warmInk(look);
  const wood: Rgb = light ? [118, 84, 58] : [158, 122, 96];
  const iron = light ? tone(0.76, [58, 66, 84]) : tone(0.46, [150, 160, 184]);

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
  }, 1.15);
  /** A sledge dog on its way to the right, in a red harness, its feet at 0. 38 wide. */
  const dog = standing((g) => {
    const coat: Rgb = light ? [120, 128, 146] : [150, 160, 184];
    const back = tone(light ? 0.86 : 0.66, coat);
    const far = tone(light ? 0.98 : 0.5, light ? [104, 112, 130] : coat);
    const pale = light ? "#ffffff" : tone(0.86, [226, 234, 246]);
    const rim = light ? tone(0.7, coat) : "transparent";
    line(g, far, 2.4, "M8.6 -9 L6.4 -4.6 L3.6 -1 M-8.6 -9 L-12.4 -5 L-14.8 -1.6");
    // The tail is curled over its back.
    line(g, back, 3.6, "M-11.6 -13 C-17.6 -14.4 -17.4 -22 -12 -21.6");
    line(g, pale, 1.8, "M-15 -19.6 C-14.4 -21.6 -12.4 -22 -11 -20.4");
    fill(g, back, "M-13 -8.6 C-14.4 -15 -9 -17.2 -3 -16.4 C2 -15.8 5 -17 7.6 -20.4 L8.6 -24 L9.2 -29.4 L12 -25.8 L14 -29 L15.8 -24.4 L21 -21.6 Q22 -19.8 20 -19.2 L15.6 -17.8 L13.4 -13.6 C13 -9.4 11 -7.8 8 -7.6 C2 -7.4 -3 -9.6 -7 -7.4 Z");
    fill(g, pale, "M20.8 -21 Q21.6 -19.8 20 -19.2 L15.6 -17.8 L13.4 -13.6 C13 -9.4 11 -7.8 8 -7.6 C4 -7.4 0 -8.4 -3 -8.6 C3 -10.4 8.4 -11.6 9.8 -16 C10.8 -19.4 14 -21.4 16.6 -21.8 Z");
    line(g, rim, 0.45, "M20 -19.2 L15.6 -17.8 L13.4 -13.6 C13 -9.4 11 -7.8 8 -7.6 C2 -7.4 -3 -9.6 -7 -7.4");
    line(g, back, 2.7, "M-9.6 -10 L-7.4 -5 L-10 -1.6");
    line(g, pale, 2.4, "M10.2 -9.6 L12.4 -5 L11.8 -1.2 M11.8 -1.1 h1.4 M-10 -1.6 h1.2");
    fill(g, light ? "#2c3040" : "#1c2130", "M20.6 -21.8 a1 .9 0 1 0 1.8 .6 a1 .9 0 1 0 -1.8 -.6 M14.6 -22.6 a.7 .8 0 1 0 1.4 0 a.7 .8 0 1 0 -1.4 0");
    line(g, tone(light ? 0.92 : 0.86, RED), 1.7, "M8.4 -20 Q11.6 -17.4 14.4 -16.4 M8.6 -19 C6.6 -14 5.6 -11.4 6 -7.8 M7 -15.4 L-2.4 -15.8");
  }, 1.05);
  /** A lantern on a crook at the front of the sledge, for the way home: the only light there is by the letter box. */
  const wayLight = standing((g) => {
    if (!light) glow(g, 6, -25, 50, warm, 0.3);
    line(g, tone(light ? 0.8 : 0.62, wood), 1.3, "M0 0 V-33 C0 -38 6 -38 6 -34.4");
    line(g, iron, 0.6, "M6 -34.4 V-31.6");
    fill(g, light ? DAY_LAMP : `rgb(${warm})`, "M3 -28.6 H9 L9.6 -21.4 H2.4 Z");
    line(g, iron, 0.7, "M3 -28.6 H9 L9.6 -21.4 H2.4 Z M6 -28.6 V-21.4");
    fill(g, iron, "M2.2 -28.4 L4.6 -31.6 H7.4 L9.8 -28.4 Z M1.8 -21.6 H10.2 V-20 H1.8 Z");
  }, 1.1);
  /** Where the sledge's rope ends, on it and on the dog. */
  const ROPE = { from: [22, -9], to: [-2.4, -16.6] };

  const starOn = (g: Pen, x: number, y: number, R: number) => {
    g.fillStyle = light ? "#d99a26" : `rgb(${warm})`;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 ? R * 0.45 : R;
      g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    g.fill();
  };
  const BALL_INKS: Rgb[] = [RED, [214, 160, 60], [92, 128, 178]];
  const ball = (g: Pen, x: number, y: number, r: number, i: number) => {
    g.fillStyle = tone(light ? 0.94 : 0.86, BALL_INKS[i % 3]);
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    g.fillStyle = "rgba(255,255,255,.7)";
    g.beginPath();
    g.arc(x - r * 0.3, y - r * 0.35, r * 0.3, 0, TAU);
    g.fill();
  };
  /** Another ball every day of December until the tree is full, on Christmas Eve. */
  const hung = () => {
    const now = new Date();
    return now.getMonth() === 11 ? Math.min(now.getDate(), BALLS.length) : BALLS.length;
  };
  const trimmedFir = (g: Pen, x: number, y: number, h: number) => {
    if (!light) glow(g, x, y - h * 0.5, h * 0.72, warm, 0.16);
    fir(g, seeded(8), x, y, h, light ? 0.9 : 0.62);
    for (const [i, [down, out]] of BALLS.slice(0, hung()).entries()) {
      const half = h * 0.25 * down ** 0.84;
      ball(g, x + out * half, y - h + 3 + down * h * 0.9 + Math.abs(out) * half * 0.24, 1.75, i);
    }
    starOn(g, x, y - h - 0.5, 4.4);
  };
  /** Steps that stand open beside the tree, 42 high, and what is still to be hung in a box at their foot. */
  const steps = standing((g) => {
    const near = tone(light ? 0.74 : 0.62, wood);
    line(g, tone(light ? 0.56 : 0.4, wood), 1.2, "M3 -40 L12 0 M5.4 -28 h3.6 M7.6 -16 h3.6");
    line(g, near, 1.5, "M-1 -41 L-9 0 M5 -41 L1 0 M-2.8 -32 h7 M-4.8 -22.4 h8 M-6.6 -12.6 h8.6");
    fill(g, near, "M-3.4 -42.4 h10.4 v2.2 h-10.4 z");
  }, 1);
  const boxOfBalls = standing((g) => {
    for (const [i, x] of [-5.4, -1, 3.8].entries()) ball(g, x, -8.4 - (i % 2), 2.5, i);
    fill(g, tone(light ? 0.6 : 0.5, [186, 148, 104]), "M-9 -8 H9 L8 1 H-8 Z");
    line(g, tone(light ? 0.86 : 0.36, [150, 112, 74]), 0.5, "M-9 -8 H9 L8 1 H-8 Z M-8.8 -5.4 H8.8");
  }, 1);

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
    const { room, area, at, top, ground } = shelf;
    return {
      area,
      still: (g) => {
        beyond(g, room, room.floor);
        const q = seeded(14);
        for (const [share, height, near] of trees) fir(g, q, at(share), top(at(share)) + 1 + near, height, (light ? 0.64 : 0.42) * near);
        if (light) ground(g, [255, 255, 255], 1, { ink: snowEdge, strength: 0.45 });
        else ground(g, [148, 172, 212], 0.3, { ink: snow, strength: 0.7 });
        stand(g, at, top);
      },
    };
  };
  const besideLibrary = (part: Part) =>
    snowyGround(part, LIBRARY_FIRS, (g, along, top) => {
      const [load, puller, box] = [along(0.38), along(0.38) + 66, along(0.655)];
      const [x0, y0, x1, y1] = [load + ROPE.from[0], top(load) + 3 + ROPE.from[1], puller + ROPE.to[0], top(puller) + 2 + ROPE.to[1]];
      line(g, light ? tone(0.5, snowEdge) : tone(0.3, [120, 150, 190]), 0.8, `M${load - 74} ${top(load - 74) + 2.6} Q${load - 40} ${top(load - 40) + 2.2} ${load - 16} ${top(load) + 3}`);
      if (!light) haze(g, load + 24, top(load) + 3, 46, 4, 0, `rgb(${warm})`, 0.4);
      wayLight(g, load + 14, top(load) - 4);
      sledge(g, load, top(load) + 3);
      line(g, tone(light ? 0.8 : 0.6, wood), 0.7, `M${x0} ${y0} Q${(x0 + x1) / 2} ${(y0 + y1) / 2 + 2.4} ${x1} ${y1}`);
      dog(g, puller, top(puller) + 2);
      at(g, box, top(box) + 2, 0, 0.76, () => letterBox(g, 0, 0));
    });
  const besideCalendar = (part: Part) =>
    snowyGround(part, CALENDAR_FIRS, (g, at, top) => {
      const [tree, seat, post] = [at(0.48), at(0.645), at(0.72)];
      if (!light) haze(g, post, top(post) + 2, 44, 4, 0, `rgb(${warm})`, 0.4);
      trimmedFir(g, tree, top(tree) + 2, 80);
      steps(g, tree - 30, top(tree - 30) + 2);
      boxOfBalls(g, tree + 29, top(tree + 29) + 2);
      bench(g, seat, top(seat) + 2);
      lamp(g, post, top(post) + 2);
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
        starOn(g, x, foot - height, phone ? 1.8 : 3);
        g.fillStyle = light ? "#b8323c" : tone(0.86, [226, 82, 82]);
        for (const [aside, up] of [[-0.07, 0.62], [0.08, 0.48], [-0.16, 0.3], [0.04, 0.26], [0.18, 0.2]]) {
          g.beginPath();
          g.arc(x + aside * height, foot - up * height, phone ? 0.9 : 1.6, 0, TAU);
          g.fill();
        }
      },
    };
  };
  return { beyond, besideLibrary, besideCalendar, christmasDay, lamp, letterBox, sledge };
}
