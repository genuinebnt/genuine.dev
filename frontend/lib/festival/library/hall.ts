import { ownOf } from "../../themeOptions";
import { TAU, haze, smooth, type Look, type Pen } from "../look";
import { isCorner, THIN, type Place, type Stand, type WorldTools } from "../worldTools";
import { floorOf, type LibraryStacks, type Reach, type Shelf, type View } from "./stacks";
import type { Light, LibraryThings } from "./things";
import { leftAt, pushTrolley, thereAndBack } from "./walk";

/** Beside a title we stand on the floor of the hall, close to one side: the stacks go off to the left, as far as there is room. */
const HALL: View = { vx: -330, vy: -31, drop: 25, lowest: 0, grounded: true };
/** The strip beside a title, up and down, and its right end. */
const [TALL, END] = [112, 230];
/** Where the reading table stands, whose lamp lights the shelves behind it. */
const TABLE = 86;
/** Seconds in which everything that moves is back where it was. */
const PERIOD = 60;
/** Where the archivist's round beside the Articles title begins and turns: clear of the catalogue, and of the end of the floor. */
const ROUND = [-68, -196] as const;
/** Where the globe stands, for the widest pages, and seconds from one push to the next: half a turn each, so that it is back after a round. */
const GLOBE = { x: -262, every: 15 };
/** Seconds from one page of the reader to the next, and how long a page takes to turn. */
const PAGE = { every: 12, turns: 1.6 };
/** The one bay on the far side that somebody is busy at, and how wide its light is. */
const BUSY = { x: -596, reach: 66 } as const;
/** The window needs this much of the hall to its left, or it would be cut in half. */
const WINDOW_FROM = -470;
const GLASS_SHAPE = "M-354-26L-354-84C-354-104-342-110-330-110C-318-110-306-104-306-84L-306-26Z";
const LIGHTS: readonly Light[] = [[TABLE - 28, -20, 46, 0.7], [121, -40, 64, 1], [-18, -34, 40, 0.8], [-112, -58, 24, 0.9], [BUSY.x, -34, 44, 1.1]];
type Strip = { x: number; w: number; top: number; h: number };

/** The hall at the foot of the stacks: what is beside the titles of the pages, and what stands there. */
export function hall(look: Look, things: LibraryThings, stacks: LibraryStacks) {
  const { people: hasPeople } = ownOf("library", look);
  const { light, tone, dpr } = look;
  const { ink, pens, dark, cream, timber, brass, steel, shade, enamel, hanging, post, pile, stamp, ladder, trolley, catalogue, table, globe, stander, reader, climber, deskLamp } = things;
  const { cliff, shelves, stroke } = stacks;
  const { line, wash, form, inside, draw, disc, plate, at, fall } = pens;
  const white = light ? "rgb(255,255,255)" : tone(0.3, ink.night);
  const depth = { lights: LIGHTS, ambient: 0.3 };

  /** Draws on a sheet of its own that is gone at its left and right ends, and towards the top. Where it lies on a coloured card, `share` lets the card through. */
  const faded = (g: Pen, { x, w, top, h }: Strip, [left, right, upper]: readonly [number, number, number], draw: (c: Pen) => void, share = 1) => {
    const scale = Math.min(3, Math.max(dpr, g.getTransform().a));
    const sheet = document.createElement("canvas");
    sheet.width = Math.ceil(w * scale);
    sheet.height = Math.ceil(h * scale);
    const c = sheet.getContext("2d")!;
    c.scale(scale, scale);
    c.translate(-x, -top);
    c.lineCap = c.lineJoin = "round";
    draw(c);
    c.globalCompositeOperation = "destination-in";
    const mask = (G: CanvasGradient, from: number, to: number) => {
      for (let i = 0; i <= 8; i++) G.addColorStop(from + ((to - from) * i) / 8, `rgba(0,0,0,${smooth(i / 8)})`);
      c.fillStyle = G;
      c.fillRect(x, top, w, h);
    };
    if (upper) mask(c.createLinearGradient(0, top, 0, top + h), 0, upper / h);
    if (left) mask(c.createLinearGradient(x, 0, x + w, 0), 0, left / w);
    if (right) mask(c.createLinearGradient(x + w, 0, x, 0), 0, right / w);
    g.save();
    g.globalAlpha *= share;
    g.drawImage(sheet, x, top, w, h);
    g.restore();
  };
  const ground = (g: Pen, x: number, w: number, y: number, deep: number) => {
    g.fillStyle = fall(g, y - deep, y, tone(light ? 0.12 : 0.12, light ? ink.stone : ink.night), tone(light ? 0.3 : 0.15, ink.stone));
    g.fillRect(x, y - deep, w, deep);
  };

  /** The window again, from below and from a long way off, and what it lays on the floor. */
  const window = (g: Pen) => {
    shelves(g, { ...depth, s: 0.12, k: light ? 0.16 : 0.2, close: "tone", lights: [] }, 9, -416, -244, -TALL, -27);
    g.fillStyle = light ? "rgba(226,231,234,.6)" : "rgba(17,23,34,.7)";
    g.fillRect(-416, -TALL, 172, TALL - 26);
    draw(g, GLASS_SHAPE, 5, tone(light ? 0.26 : 0.2, light ? ink.stone : ink.night));
    form(g, GLASS_SHAPE, light ? fall(g, -110, -26, tone(0.24, ink.sky), "#ffffff") : fall(g, -110, -26, tone(0.4, ink.night), tone(0.66, [96, 118, 158])), 0);
    inside(g, GLASS_SHAPE, () => {
      if (!light) for (const [x, y, a] of [[-346, -70, 0.8], [-339, -58, 0.5], [-323, -74, 0.6], [-314, -52, 0.8], [-332, -44, 0.4]]) disc(g, x, y, 0.55, `rgba(226,234,255,${a})`, 0);
      const bar = light ? tone(0.28, ink.iron) : "rgb(20,27,44)";
      for (let i = 1; i < 6; i++) stroke(g, -354 + 8 * i, -TALL, -354 + 8 * i, -26, bar, i % 3 ? 0.35 : 0.8);
      for (let i = 1; i < 12; i++) stroke(g, -354, -26 - i * 8, -306, -26 - i * 8, bar, i % 4 ? 0.35 : 0.8);
    });
    form(g, "M-352-25L-308-25L-246-4L-414-4Z", light ? fall(g, -25, -4, "rgba(255,255,255,.8)", "rgba(255,255,255,0)") : fall(g, -25, -4, "rgba(120,146,200,.24)", "rgba(120,146,200,0)"), 0);
  };
  /** Where one stack begins and ends, its size, its strength, how closely it is seen, and its seed. */
  type Stack = readonly [x: number, out: number, s: number, k: number, close: Reach["close"], seed: number];
  const FAR_SIDE: readonly Stack[] = [[-407, -470, 0.16, 0.12, "tone", 51], [-445, -540, 0.24, 0.16, "tone", 52], [-502, -920, 0.36, 0.2, "stripes", 53]];
  const THIS_SIDE: readonly Stack[] = [[-253, -200, 0.16, 0.13, "tone", 41], [-215, -140, 0.24, 0.2, "tone", 42], [-158, -40, 0.36, 0.3, "books", 43], [-67, END, 0.55, 0.46, "bindings", 44]];
  const stack = (g: Pen, [x, out, s, k, close, seed]: Stack) => {
    // The wall is full of books all along. Round the ladder they are only a little plainer to see.
    const focus = close === "stripes" ? ([BUSY.x, BUSY.reach, light ? 0.18 : 0.16] as const) : undefined;
    const reach: Reach = { ...depth, s, k: light ? k : 0.14 + k * 0.8, close: focus ? "books" : close, ambient: light ? 1 : 0.72 - s * 0.5, calm: focus ? 0.2 : 0.44, focus };
    cliff(g, HALL, reach, seed, x, out);
    haze(g, x + Math.sign(out - x) * 60 * s, -31 + 25 * s, 120 * s + 24, 14 * s + 6, 0, white, light ? 0.5 : 0.16);
  };
  const onward: WorldTools["onward"] = (g, x) => {
    faded(g, { x, w: END - x, top: -TALL, h: TALL }, [170, THIN, 56], (c) => {
      c.fillStyle = fall(c, -TALL, 0, tone(0.05, light ? ink.air : ink.night), tone(0.16, light ? ink.air : ink.night));
      c.fillRect(x, -TALL, END - x, TALL);
      ground(c, x, END - x, 0, 29);
      const isLong = x < WINDOW_FROM;
      if (isLong) window(c);
      haze(c, HALL.vx, -34, 90, 26, 0, white, light ? 0.6 : 0.3);
      for (const each of [...(isLong ? FAR_SIDE : []), ...THIS_SIDE]) stack(c, each);
      if (x < BUSY.x - THIN) {
        const [s, foot] = [0.36, floorOf(HALL, 0.36, 0)];
        const busy = { ...depth, k: light ? 0.62 : 0.7, ambient: 0.6 };
        ladder(c, busy, BUSY.x + 4, foot + 1.2, 19, 0.46);
        at(c, BUSY.x + 4, foot - 5.6, 0.42, () => climber(c));
        hanging(c, BUSY.x - 6, floorOf(HALL, s, 1) + 1.2, 0.4);
      }
      hanging(c, -112, floorOf(HALL, 0.36, 2) + 1.2, 0.36);
      hanging(c, -18, floorOf(HALL, 0.55, 1) + 1.9, 0.55);
    });
  };
  /** Where there is only room for a corner of the hall: soft stacks that go up into the dark, and the floor. */
  const land: WorldTools["land"] = (g, x, w, y, high) => {
    const h = Math.min(TALL, high * 2.6);
    const s = high / 48;
    faded(g, { x, w, top: y - h, h }, [Math.min(THIN, w * 0.3), Math.min(THIN, w * 0.24), h * 0.66], (c) => {
      const view: View = { vx: x + w * 0.4, vy: y - 20 * s, drop: 14, lowest: 0, grounded: true };
      const reach = (size: number, k: number, close: Reach["close"]): Reach => ({ lights: [], s: size * s, k: light ? k : k + 0.08, close, ambient: light ? 1 : 0.52, calm: 0.4 });
      const [a, b] = [w * 0.6, w * 0.4];
      // The end wall, a long way back: without it the stacks would stop at nothing.
      const [end, foot] = [reach(0.34, light ? 0.2 : 0.12, "tone"), y - 13 * s];
      for (let n = 0; n < 6; n++) shelves(c, end, 11 + n, x, x + w, foot - (n + 1) * 20 * s, foot - n * 20 * s);
      ground(c, x, w, y, 13 * s);
      for (const [size, k, close, from, seed] of [[0.5, 0.26, "tone", 0.18, 5], [0.8, 0.42, "books", 0.42, 7]] as const) {
        cliff(c, view, reach(size, k, close), seed, view.vx + a * from, x + w);
        cliff(c, view, reach(size, k, close), seed + 1, view.vx - b * from, x);
      }
    }, light ? 0.62 : 1);
  };

  // ── What stands in the hall ──
  /** The nearest stack, with a shelf for whatever is short enough: two leaflets fit. */
  const shortShelf = (g: Pen) => {
    const reach: Reach = { ...depth, s: 0.9, k: light ? 0.7 : 0.72, close: "bindings", ambient: 0.28 };
    faded(g, { x: 60, w: END - 60, top: -TALL, h: TALL }, [0, THIN, 56], (c) => {
      let thin: Shelf | undefined;
      cliff(c, HALL, reach, 45, 100, 240, (storey) => storey ? undefined : (shelf) => {
        if (shelf.bay || shelf.shelf !== 2) return false;
        thin = shelf;
        return true;
      });
      if (thin) {
        const { x1, x2, y, h } = thin;
        const board = y - h + 2.9;
        plate(c, x1, board, x2 - x1, 1, 0, shade(reach, ink.wood, 1, x1 + 10, y), 0.3);
        plate(c, x1 + 3, board - 1, 9, 1, 0, shade(reach, ink.paper, 1.3, x1, y), 0.3);
        plate(c, x2 - 11, board - 1, 7, 1, 0, shade(reach, ink.oxblood, 1.2, x2, y), 0.3);
        enamel(c, "TL;DR", (x1 + x2) / 2, board + 3.9, 18, 5.4, 4.5, light ? 1 : 0.9);
      }
      ladder(c, reach, 184, floorOf(HALL, 0.9, 0) + 1, 47, 0.9);
      hanging(c, 121, floorOf(HALL, 0.9, 1) + 3.2, 0.95);
    });
  };
  /** Books somebody means to get to, on a low board with wheels. */
  const unread = (g: Pen) => {
    plate(g, -11, -3.4, 23, 1.6, 0.3, timber, 0.45);
    for (const x of [-8, 9]) disc(g, x, -1, 1, dark, 0.3);
    pile(g, -5, -3.4, [[1.9, 9.6, 2], [1.6, 8.4, 4], [2.3, 9.8, 7], [1.4, 9, 1], [1.8, 8.2, 5], [2.1, 9.4, 6], [1.5, 8.8, 0], [2.2, 9, 4], [1.6, 9.8, 3], [1.9, 8.4, 6], [2, 9.2, 7], [1.4, 8.6, 1], [2.2, 9.4, 6], [1.7, 8.2, 4], [1.5, 8.8, 3]], 0.35);
    const top = pile(g, 6, -3.4, [[1.8, 9.2, 1], [2, 8.4, 7], [1.6, 9, 4], [1.8, 8.2, 3], [2.2, 9.2, 2], [1.5, 8.6, 5], [1.8, 8, 2]], 0.35);
    enamel(g, "unread", 6.6, top - 3.2, 19, 6, 4.6);
  };
  /** Where books are made: a screw press, sheets that wait, and somebody who leans on the wheel. */
  const bindery = (g: Pen) => {
    table(g, -34, 68);
    at(g, -20, -11, 1, () => {
      plate(g, -9, -2, 18, 2, 0.4, steel, 0.5);
      for (const x of [-7.4, 5.4]) plate(g, x, -19, 2, 17.4, 0.4, steel, 0.5);
      pile(g, 0, -2, [[1.8, 10, 0], [1.8, 10, 2], [1.8, 10, 4]], 0.35);
      plate(g, -6, -9.2, 12, 1.8, 0.4, steel, 0.45);
      plate(g, -1, -24, 2, 15, 0.3, wash(ink.iron, 0.5), 0.45);
      plate(g, -8.4, -20.6, 16.8, 3, 1, steel, 0.5);
      plate(g, -8, -26, 16, 1.6, 0.8, brass, 0.45);
      for (const x of [-8, 8]) disc(g, x, -25.2, 1.5, brass, 0.4);
    });
    // Sheets on their way to being a book.
    for (let i = 0; i < 6; i++) plate(g, 8 + (i % 2) * 0.8, -12.2 - i * 1.1, 13, 1.1, 0, cream, 0.3);
    at(g, 27, -11, 0.44, () => deskLamp(g));
  };
  const binder = (g: Pen) => stander(g, ink.moss, [70, 62, 66], "M.6-18.6L4.6-19.4L8.6-22.6", [9.2, -23.2]);
  /** Where books go out, with a day stamped in each. The hours are on the front: at nine, Monday to Friday. */
  const issueDesk = (g: Pen) => {
    plate(g, -31, -16, 62, 16, 0.6, wash(ink.wood, 0.74), 0.6);
    for (const x of [-28, 9.4]) plate(g, x, -13, 18.6, 10.4, 0.4, wash(ink.wood, 0.6), 0.4);
    plate(g, -33, -18, 66, 2.4, 0.6, timber, 0.55);
    enamel(g, "0 9 * * 1-5", 0, -7.8, 36, 7.4, 5.2);
    pile(g, 23, -18, [[2, 12, 2], [1.8, 11, 3], [2, 11.4, 6]], 0.4);
    form(g, "M-3-18.2L2.6-19.4L8.4-18.2L8.4-20L2.6-21.2L-3-20Z", cream, 0.4);
    at(g, -25, -18, 0.5, () => deskLamp(g));
  };
  const clerk = (g: Pen) => {
    if (!hasPeople) return;
    stander(g, ink.plum, [196, 188, 180], "M.6-18.6L4.8-17.6L9-20.4", [9.4, -20.8], true);
    at(g, 9.6, -18.6, 0.4, () => stamp(g));
  };
  const borrower = (g: Pen) => {
    if (!hasPeople) return;
    stander(g, ink.slate, [72, 56, 48], "M.4-18.6L1.6-14L6.4-13.6", [7, -13.6]);
    plate(g, 4.4, -18, 1.8, 6.6, 0.3, wash(ink.oxblood, 0.9), 0.4);
  };
  /** The clock over the desk. */
  const clock = (g: Pen) => {
    plate(g, -1.4, -62, 2.8, 62, 0.4, steel, 0.5);
    form(g, "M-5 0C-4-2-2.4-2.6-1.4-4L1.4-4C2.4-2.6 4-2 5 0Z", steel, 0.5);
    disc(g, 0, -66, 10.4, brass, 0.6);
    disc(g, 0, -66, 8.8, cream, 0.4);
    for (let i = 0; i < 12; i++) at(g, 0, -66, 1, () => draw(g, "M0-7.8L0-6.6", i % 3 ? 0.5 : 1, line), (i / 12) * Math.PI * 2);
    draw(g, "M0-66L-4-66", 1.4, line);
    draw(g, "M0-66L0-72", 0.9, line);
    disc(g, 0, -66, 0.9, line, 0);
  };

  /** Further along, for the widest pages. */
  const FARTHER: readonly Stand[] = [[GLOBE.x, (g) => at(g, 0, -13, 1, () => globe(g, 0.1)), 0.5]];
  /** The globe, and who looks for a place on it: a push of the hand, and it runs on by itself for a while. */
  const globePushed = (g: Pen, t: number) => {
    const since = t % GLOBE.every;
    const ran = 1 - (1 - Math.min(1, since / 8)) ** 3;
    at(g, 0, -13, 1, () => {
      globe(g, 0.1 + (hasPeople ? (Math.floor(t / GLOBE.every) + ran) / 2 : 0));
      at(g, -20, 0, 1.36, () => stander(g, ink.moss, [70, 62, 66], "M.4-18.6L4.4-19.4L7.6-22.4", [8.2, -23]), Math.sin(Math.PI * Math.min(1, since / 1.8)) * 0.07);
    });
  };
  /** What moves at the reading table, over `reader`: now and then a page is turned, and the tea steams. */
  const reading = (g: Pen, t: number) => {
    if (!hasPeople) return;
    g.fillStyle = tone(light ? 0.34 : 0.6, ink.air);
    for (let i = 0; i < 4; i++) {
      const u = (t / 5 + i / 4) % 1;
      g.globalAlpha = Math.sin(u * Math.PI) * 0.5;
      g.beginPath();
      g.arc(19.8 + Math.sin(u * 5 + i) * 0.9, -14 - u * 9, 0.6 + u * 1.2, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
    const u = smooth(((t % PAGE.every) - 4) / PAGE.turns);
    if (!u || u === 1) return;
    // Its outer edge goes over from one side of the book to the other. Traced by hand: an outline that changes in every frame must not be kept.
    const [over, up] = [Math.cos(u * Math.PI), Math.sin(u * Math.PI) * 2.6];
    g.beginPath();
    g.moveTo(12.6, -12.4);
    g.lineTo(12.6 + over * 3.4, -12.4 + Math.abs(over) * 1.1 - up);
    g.lineTo(13 + over * 3.5, -16.4 + Math.abs(over) * 1.1 - up);
    g.lineTo(13, -16.4);
    g.closePath();
    g.fillStyle = cream;
    g.fill();
    g.strokeStyle = line;
    g.lineWidth = 0.4;
    g.stroke();
  };
  const lampPost = (g: Pen) => {
    post(g, 34);
    form(g, "M-3 0C-2.6-1.6-1.4-1.6-.8-3L.8-3C1.4-1.6 2.6-1.6 3 0Z", steel, 0.45);
  };
  const articles: Place & { few: readonly Stand[] } = {
    stands: [[0, shortShelf], [-22, (g) => at(g, 0, -7, 1, () => catalogue(g)), 0.86], [148, (g) => at(g, 0, -2, 1, () => unread(g)), 1.1], [TABLE, (g) => at(g, 0, -1, -1, () => reader(g)), 1.18]],
    few: [[34, (g) => at(g, 0, 0, -1, () => reader(g)), 1.2]],
    moves: (g, put, t, from) => {
      if (isCorner(from)) return put(34, (pen) => at(pen, 0, 0, -1, () => reading(pen, t)), 1.2);
      put(TABLE, (pen) => at(pen, 0, -1, -1, () => reading(pen, t)), 1.18);
      if (GLOBE.x > from + THIN) put(GLOBE.x, (pen) => globePushed(pen, t), 0.5);
      // The books go back where they belong, one slow round after another, in the open floor before the catalogue.
      pushTrolley(g, things, hasPeople ? thereAndBack(t / PERIOD, ...ROUND) : leftAt(ROUND[0]), -11, 0.72);
    },
  };
  const workroom: Place = {
    stands: [[-160, (g) => at(g, 0, -13, 1, () => trolley(g)), 0.7], [-86, (g) => at(g, 0, -4, 1, () => catalogue(g)), 1], [-4, (g) => at(g, 0, -1, 1, () => binder(g)), 1.18], [44, bindery, 1.18], [120, (g) => at(g, 0, -3, 1, () => unread(g)), 1.1]],
    farther: FARTHER,
  };
  const counter: Place = {
    stands: [[-150, (g) => at(g, 0, -10, 1, () => catalogue(g)), 0.8], [-62, (g) => at(g, 0, -3, 1, () => clock(g)), 1.2], [27, (g) => at(g, 0, -4, 1, () => clerk(g)), 1.18], [36, issueDesk, 1.18], [100, (g) => at(g, 0, -1, -1, () => borrower(g)), 1.16], [136, (g) => at(g, 0, -3, 1, () => lampPost(g)), 1.2]],
    farther: FARTHER,
  };
  return { land, onward, faded, articles, workroom, counter, unread, lampPost };
}
export type Hall = ReturnType<typeof hall>;
