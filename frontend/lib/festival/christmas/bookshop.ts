import type { Drawing, Part } from "../costume";
import { firs, pineInk } from "../firs";
import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { stretchArea } from "../onTools";
import { at, fill, line } from "../pen";
import { thinSmoke } from "../smoke";
import { snowInks } from "../snow";
import { DAY_LAMP, warmInk } from "./inks";
import { yard } from "./yard";

type Room = NonNullable<Part["room"]>;
/** Narrower than this nothing fits beside the title, and under `WIDE` only firs and the snowman do. */
const NARROWEST = 60;
const WIDE = 300;
/** The width the small scene is drawn for. */
const SMALL = 104;
const TALLEST = 124;
/** Where the shop stands, as a share of the stretch. */
const SHOP = 0.42;
/** The top of its chimney, measured from the middle of its foot. */
const CHIMNEY = { x: 17.6, y: -62 };
/** How long one round of its smoke takes, in seconds. */
const SMOKE = 6;
/** The firs behind the shop: how far from it each stands, how tall it is and how near, from 0 to 1. The far ones come first. */
const FIRS = [[-96, 40, 0.5], [-26, 84, 0.45], [16, 74, 0.4], [118, 52, 0.45], [176, 40, 0.5], [-70, 66, 0.8], [-46, 50, 1], [136, 82, 0.85], [162, 58, 1], [-112, 32, 0.9]];

/** Beside the Articles page's title, in the snow on the card under it: a small bookshop among firs, and a snowman who reads by the lamp. */
export function bookshopBeside(look: Look) {
  const { light, tone } = look;
  const { snow, snowEdge } = snowInks(look);
  const { fir } = firs(look);
  const { lamp, beyond } = yard(look);
  const smoke = thinSmoke(look);
  const pine = pineInk(look);
  const warm = warmInk(look);
  const wood: Rgb = light ? [118, 84, 58] : [158, 122, 96];
  const white = light ? "#ffffff" : tone(0.86, snow);
  const edge = light ? tone(0.5, snowEdge) : tone(0.62, [150, 172, 206]);

  const BOOKS: Rgb[] = [[176, 66, 66], [78, 122, 168], [196, 150, 70], [88, 138, 104], [136, 100, 160]];
  const book = (g: Pen, x: number, y: number, w: number, h: number, i: number) => {
    g.fillStyle = tone(light ? 0.82 : 0.66, BOOKS[i % 5]);
    g.beginPath();
    g.roundRect(x, y - h, w, h, 0.7);
    g.fill();
    g.fillStyle = light ? "#fffaf0" : tone(0.8, [240, 232, 216]);
    g.fillRect(x + w - 1.6, y - h + 0.8, 1.6, h - 1.6);
  };
  /** A snowman with a scarf and a book, 26 wide. `byLamp` is for one with a lit lamp at its left. */
  const snowman = (g: Pen, byLamp = false) => {
    const ball = (x: number, y: number, rx: number, ry: number) => {
      const from = byLamp ? -0.75 : 0.35;
      const G = g.createRadialGradient(x + rx * from, y - ry * 0.4, ry * 0.2, x + (byLamp ? rx * from * 0.6 : 0), y, rx * (byLamp ? 1.7 : 1.15));
      G.addColorStop(0, byLamp ? "#ffe6b4" : white);
      if (byLamp) G.addColorStop(0.45, white);
      G.addColorStop(1, light ? tone(0.16, snowEdge) : tone(0.62, [160, 184, 220]));
      g.fillStyle = G;
      g.strokeStyle = edge;
      g.lineWidth = 0.5;
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0, 0, TAU);
      g.fill();
      g.stroke();
    };
    ball(0, -9.6, 13, 10.6);
    ball(0.6, -25.4, 9.4, 8.8);
    const twig = tone(light ? 0.9 : 0.72, wood);
    line(g, twig, 1, "M-8.4 -25 C-13 -23 -11 -18 -4.4 -16.8 M9 -25 C15 -22.6 14 -18.6 10.6 -17");
    ball(2, -39, 7, 6.6);
    // An open book, held where both twigs end.
    fill(g, tone(light ? 0.86 : 0.7, BOOKS[1]), "M-6.4 -20.4 L3.4 -18.2 L13 -20.6 L12.4 -12.8 L3.2 -10.4 L-6 -12.6 Z");
    fill(g, light ? "#fffaf0" : "#efe6d2", "M-5.4 -21.6 Q-1 -22.4 3.4 -19.2 L3.3 -11.8 Q-1 -14.4 -5.2 -13.6 Z M12.2 -21.8 Q7.4 -22.4 3.4 -19.2 L3.3 -11.8 Q7.4 -14.4 11.8 -13.8 Z");
    line(g, light ? "rgba(90,80,80,.55)" : "rgba(80,70,70,.7)", 0.4, "M-3.8 -19.6 Q-1 -19.8 1.8 -18 M-3.7 -17.6 Q-1 -17.8 1.8 -16 M5 -18.2 Q7.6 -19.8 10.6 -19.8 M5 -16.2 Q7.6 -17.8 10.4 -17.8");
    const scarf = tone(light ? 0.86 : 0.8, [198, 58, 62]);
    line(g, scarf, 3, "M-4 -33.4 Q2 -30.6 8.2 -33.6");
    line(g, scarf, 2.6, "M-3 -33 Q-6.4 -29 -5.6 -25.2");
    const coal = light ? "#2c3040" : "#20242f";
    fill(g, coal, "M2.4 -40.2 a.8 .9 0 1 0 1.6 0 a.8 .9 0 1 0 -1.6 0 M6 -39.8 a.7 .9 0 1 0 1.4 0 a.7 .9 0 1 0 -1.4 0");
    line(g, coal, 0.5, "M2.8 -35.6 q1.8 1.2 3.4 .2");
    fill(g, light ? "#e0782c" : "#e08a4a", "M5 -38.6 L11.4 -36.6 L5 -36.8 Z");
    // A woollen hat.
    const wool = tone(light ? 0.82 : 0.68, [84, 130, 100]);
    fill(g, wool, "M-4.6 -42 C-4.8 -49.6 7.4 -50.6 8.4 -43 Z");
    line(g, white, 2.2, "M-4.4 -42.2 Q2 -44.6 8.4 -42.8");
    fill(g, white, "M-.3 -49.6 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0");
  };
  /** A small bookshop: a lit window with books in it, a door, snow on the roof. 58 wide and 56 high. */
  const bookshop = (g: Pen) => {
    const wall = tone(light ? 0.5 : 0.34, [96, 122, 152]);
    const trim = tone(light ? 0.86 : 0.46, [70, 90, 118]);
    const lit = light ? DAY_LAMP : `rgb(${warm})`;
    fill(g, tone(light ? 0.6 : 0.44, [156, 84, 68]), "M14 -60 h7 v16 h-7 z");
    fill(g, white, "M12.8 -59.4 q4.7 -4.6 9.4 0 z");
    fill(g, wall, "M-27 0 V-36 L-20 -48 H20 L27 -36 V0 Z");
    line(g, tone(light ? 0.68 : 0.46, [84, 108, 138]), 0.4, "M-27 -30 H27 M-27 -5 H27");
    // The window: shelves of books against the light.
    if (!light) glow(g, -8, -17, 46, warm, 0.3);
    fill(g, lit, "M-23 -26 H6 V-6 H-23 Z");
    let x = -22;
    const q = seeded(3);
    for (let i = 0; x < 3.6; i++) {
      const w = 1.7 + q() * 1.2;
      g.fillStyle = tone(light ? 0.86 : 0.5, BOOKS[i % 5]);
      const h = 5 + q() * 2.6;
      g.fillRect(x, -7.4 - h, w, h);
      if (i % 3) g.fillRect(x + 0.4, -17 - h * 0.8, w, h * 0.8);
      x += w + 0.5;
    }
    line(g, trim, 1, "M-23 -26 H6 V-6 H-23 Z M-8.5 -26 V-6 M-23 -16.6 H6");
    fill(g, trim, "M10 0 V-24 H22 V0 Z");
    fill(g, lit, "M12 -22 H20 V-12 H12 Z");
    line(g, light ? "#d9a441" : "#e6bd6a", 1, "M19.6 -8.6 v1.6");
    // An awning, snow, and a wreath on the door.
    for (let i = 0; i < 8; i++) fill(g, i % 2 ? (light ? "#fff6ee" : "#d9d2cc") : tone(light ? 0.82 : 0.66, [198, 58, 62]), `M${-25 + i * 4} -32.6 h4 l.4 6.4 q-2 2 -4.4 0 z`);
    fill(g, white, "M-29.6 -35 C-26 -44 -22.6 -50.6 -19 -51 H19 C22.6 -50.6 26 -44 29.6 -35 C24 -32.6 18 -35.4 12 -33.6 C6 -32 0 -35 -8 -33.4 C-16 -32 -22 -35 -29.6 -35 Z");
    line(g, edge, 0.5, "M-29.6 -35 C-26 -44 -22.6 -50.6 -19 -51 H19 C22.6 -50.6 26 -44 29.6 -35");
    line(g, tone(0.7, pine), 1.3, "M13.8 -17 a2.2 2.2 0 1 0 4.4 0 a2.2 2.2 0 1 0 -4.4 0");
    fill(g, white, "M-24.4 -5.8 h31.8 q-.4 -2 -3 -1.6 h-26 q-2.6 -.4 -2.8 1.6 z M9 .4 q6.6 -3 14 0 z");
  };
  const drift = (g: Pen, x: number, y: number, w: number, h: number) => {
    fill(g, white, `M${x - w / 2} ${y} C${x - w * 0.3} ${y - h} ${x + w * 0.1} ${y - h * 1.2} ${x + w / 2} ${y} Z`);
  };

  const small = (g: Pen, { x, w }: Room, y: number) => {
    const q = seeded(31);
    const s = Math.min(1, w / SMALL);
    fir(g, q, x + w * 0.2, y + 1, 40 * s, light ? 0.62 : 0.4);
    fir(g, q, x + w * 0.84, y + 1, 50 * s, light ? 0.66 : 0.44);
    fir(g, q, x + w * 0.98, y + 1, 30 * s, light ? 0.6 : 0.36);
    at(g, x + w * 0.52, y + 1, 0, 0.86 * s, () => snowman(g));
  };
  const large = (g: Pen, room: Room, y: number) => {
    const { x, w } = room;
    beyond.lies(g, room, y + 1);
    const q = seeded(31);
    // The shop is what the scene is about: the lamp stands at its door, and the snowman has just come out with a book.
    const shop = x + w * SHOP;
    const [post, reader] = [shop + 42, shop + 70];
    for (const [from, h, near] of FIRS) fir(g, q, shop + from, y + 1.5, h, (light ? 0.66 : 0.44) * near);
    if (!light) haze(g, post + 8, y + 1, 62, 5, 0, `rgb(${warm})`, 0.4);
    at(g, shop, y + 1.5, 0, 1.02, () => bookshop(g));
    lamp(g, post, y + 1.5);
    at(g, reader, y + 1.5, 0, 1, () => snowman(g, !light));
    const pile = reader + 25;
    let up = 0;
    for (const [i, [dx, bw, bh]] of [[0, 17, 3.8], [1.4, 14.4, 3.2], [-0.6, 15.6, 4.2], [2, 12, 3]].entries()) {
      book(g, pile + dx - 8, y + 1.5 - up, bw, bh, i);
      up += bh;
    }
    drift(g, pile + 0.4, y + 2 - up, 12, 3);
    for (const [dx, dw] of [[shop - 28, 20], [shop + 30, 24], [reader - 12, 18], [reader + 13, 14]]) drift(g, dx, y + 2.4, dw, 5);
  };

  const besideTitle = ({ room }: Part): Drawing | null => {
    if (!room || room.w < NARROWEST) return null;
    const y = room.floor - 2.6;
    const area = stretchArea(room, TALLEST);
    if (room.w < WIDE) return { area, still: (g) => small(g, room, y) };
    const chimney = { x: room.x + room.w * SHOP + CHIMNEY.x, y: y + CHIMNEY.y };
    return {
      area,
      still: (g) => large(g, room, y),
      move: (g, t) => {
        beyond.moves(g, room, y + 1, t / SMOKE);
        at(g, chimney.x, chimney.y, 0, 1, () => smoke(g, t / SMOKE, 26));
      },
    };
  };
  return { besideTitle, snowman };
}
