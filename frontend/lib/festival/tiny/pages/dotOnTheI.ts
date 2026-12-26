import type { MakeOwnPage } from "../../costume";
import { smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { FLOOR, onBoard, walk, type Who } from "./onBoard";

/** Three times a minute somebody writes into the book, each time with another pencil. A round begins just before the dot is there. */
const ROUND = 20;
/** In a round: the two hops up to where the dot belongs, the dot, and when they go. */
const [HOPS, DOTTED, GOES] = [[0.55, 1.6], 1.8, 5];
/** The next ones are there before their round begins: when they write, when they think they are done, and when they are shown what they have forgotten. */
const [WRITES, WRITTEN, REMINDED] = [-7.6, -4.7, -3.4];
/** How fast they walk with it, and from where to where one sees them. */
const [PACE, COMES_FROM, AWAY] = [46, 300, -440];

/** The open book, which stands: its middle, how wide a page is, and how high up it goes in the middle and at its outer edge. */
const BOOK = { x: -40, wide: 88, high: 77, edge: 83 };
/** Where the one who looks after it stands. */
const KEEPER = -68;
/** The lamp that is clipped to it. */
const LAMP: Place = [BOOK.x + 21, -BOOK.high - 11];

const curve = ([ax, ay]: Place, [bx, by]: Place, [cx, cy]: Place, [dx, dy]: Place): Place[] =>
  Array.from({ length: 11 }, (_, i) => {
    const [k, l] = [i / 10, 1 - i / 10];
    return [l ** 3 * ax + 3 * l * l * k * bx + 3 * l * k * k * cx + k ** 3 * dx, l ** 3 * ay + 3 * l * l * k * by + 3 * l * k * k * cy + k ** 3 * dy];
  });
/** What they write, stroke by stroke, and where its dot belongs. */
const STROKES: readonly { from: number; to: number; way: Place[] }[] = [
  { from: 0, to: 0.7, way: curve([-22, -62.6], [-23.4, -52], [-22.6, -42], [-24, -32.4]) },
  { from: 0.7, to: 1.8, way: [...curve([-24, -32.4], [-22.4, -46], [-13, -52], [-9.6, -45]), ...curve([-9.6, -45], [-7.8, -41], [-9.6, -37], [-8, -32])] },
  { from: 2.35, to: 2.9, way: curve([8.6, -49], [7.6, -43], [9.4, -38], [8.8, -32]) },
];
const DOT: Place = [9, -61.4];
const [FIRST, LAST] = [STROKES[0].way[0], STROKES[2].way[10]];
/** How far a stroke has come at `s`: what of it is there. */
const drawnOf = ({ from, to, way }: (typeof STROKES)[number], s: number): Place[] => {
  const along = smooth((s - from) / (to - from)) * (way.length - 1);
  const i = Math.min(way.length - 2, Math.floor(along));
  return [...way.slice(0, i + 1), mix(way[i], way[i + 1], along - i)];
};

/** A pencil is so long and half so thick, and so far behind its point the small one and the strong one have it. */
const [LONG, THICK, SMALL_AT, STRONG_AT] = [100, 5.4, 31, 59];
const SIZE = { small: 0.52, strong: 0.7, last: 0.64, keeper: 0.74 };
/** How high up its point is while it lies on their shoulders. */
const SHOULDERED = -29.6;
/** How high they have hopped, from 0 to 1. The first hop is not enough. */
const hopsAt = (v: number) => Math.max(...HOPS.map((when, i) => (i ? 1 : 0.62) * Math.max(0, 1 - ((v - when - 0.2) / 0.24) ** 2)));

/** Where the point of their pencil is, `v` seconds after their round has begun, and how much it is `carried` instead of written with, from 0 to 1. */
const pointAt = (v: number): { point: Place; carried: number } => {
  if (v < WRITES) {
    const k = smooth((v - WRITES + 0.7) / 0.7);
    return { point: mix([FIRST[0] + 6 + PACE * Math.max(0, WRITES - 0.7 - v), SHOULDERED], FIRST, k), carried: 1 - k };
  }
  if (v < WRITTEN) {
    const s = v - WRITES;
    const next = STROKES.findIndex(({ to }) => s < to);
    const [before, stroke] = [STROKES[next - 1], STROKES[next]];
    return { point: s < stroke.from ? mix(before.way[before.way.length - 1], stroke.way[0], smooth((s - before.to) / (stroke.from - before.to))) : drawnOf(stroke, s).at(-1) ?? DOT, carried: 0 };
  }
  const rests: Place = [LAST[0] + 13, SHOULDERED];
  if (v < DOTTED) {
    // Done, they think, and have it on their shoulders again.
    const [down, up] = [smooth((v - WRITTEN) / 0.8), smooth((v - REMINDED - 0.7) / 1.5)];
    const under: Place = [DOT[0] + 1, DOT[1] + 6.4 - 6.4 * hopsAt(v) - 0.18 * Math.sin(v * 21)];
    return { point: mix(mix(LAST, rests, down), under, up), carried: down * (1 - up) };
  }
  const [lowers, gone] = [smooth((v - DOTTED - 0.24) / 1.1), Math.max(0, v - GOES)];
  const [x, y] = mix([DOT[0] + 1, DOT[1]], rests, lowers);
  return { point: [x - PACE * (gone - 0.4 * (1 - Math.exp(-gone / 0.4))), y], carried: lowers };
};
/** The pencil at that time: its point, which way it lies, and any place `far` behind its point. The higher its point has to go, the lower is its end. */
const pencilAt = (v: number) => {
  const { point: [x, y], carried } = pointAt(v);
  const end = (-11.4 - 7 * smooth((y + 62) / 34)) * (1 - carried) - 19 * carried;
  const slope = Math.asin((end - y) / LONG);
  const [cos, sin] = [Math.cos(slope), Math.sin(slope)];
  return { x, y, carried, slope, on: (far: number, down = 0): Place => [x + far * cos - down * sin, y + far * sin + down * cos] };
};
/** Whoever pushes at its end stands so close that both hands get there. */
const lastAt = (v: number) => pencilAt(v).on(LONG)[0] + 5.8;
/** The last one of them takes the edge of the page along and so turns it over: where it is, from 1 at the right to -1 at the left, and how much they have it in their hand. */
const edgeAt = (v: number) => (v < GOES ? 1 : Math.max(-1, Math.min(1, (lastAt(v) + 9.6 - BOOK.x) / BOOK.wide)));
const holdsEdge = (v: number) => (v < GOES ? 0 : smooth((BOOK.x + BOOK.wide + 23 - lastAt(v)) / 16) * smooth((lastAt(v) - BOOK.x + BOOK.wide + 11) / 10));

/** The sockets in the wall of the machine, through which guests come in: where each is, how wide, how high, and what for. */
const SOCKETS = [[-318, 38, 42, "bus"], [-272, 44, 62, "net"], [-222, 22, 60, "sound"], [-194, 38, 46, "bus"], [-150, 44, 56, "net"], [66, 38, 46, "bus"], [128, 22, 62, "sound"], [160, 44, 52, "net"], [212, 38, 42, "bus"]] as const;

/** Guestbook: whoever has been here writes it into the book, three to a real pencil. Now only the dot on the i is missing. */
export const dotOnTheI: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, plate, rod, board, rays, shine, glass, burns, person, faces, often, pale, near, hint, behind, white, pick } = onBoard(look);
  type Crew = { pencil: Rgb; writes: Rgb; hasRubber?: boolean; small: Who; strong: Who; last: Who };
  const crews: readonly Crew[] = [
    {
      pencil: ink.yellow, writes: [74, 78, 90], hasRubber: true,
      small: { size: SIZE.small, head: faces.child, coat: ink.red, legs: ink.denim }, strong: { size: SIZE.strong, head: faces.beard, coat: ink.blue, legs: ink.slate }, last: { size: SIZE.last, head: faces.tail, coat: ink.orange, legs: ink.slate },
    },
    {
      pencil: ink.red, writes: ink.red,
      small: { size: SIZE.small, head: faces.fringe, coat: ink.gold, legs: ink.slate }, strong: { size: SIZE.strong, head: faces.bun, coat: ink.dimm, legs: ink.denim }, last: { size: SIZE.last, head: faces.red, coat: ink.denim, legs: ink.slate },
    },
    {
      pencil: ink.blue, writes: ink.blue,
      small: { size: SIZE.small, head: faces.scarf, coat: ink.leaf, legs: ink.denim }, strong: { size: SIZE.strong, head: faces.crop, coat: ink.red, legs: ink.slate }, last: { size: SIZE.last, head: faces.bob, coat: ink.plum, legs: ink.denim },
    },
  ];
  const keeper: Who = { size: SIZE.keeper, head: { ...faces.grey, glasses: rim }, coat: ink.leaf, legs: ink.slate };
  // By night only the light of the lamp makes it white.
  const paper = pick("#fdfaf1", "#8d8b88");

  const pencil = (g: Pen, { x, y, slope }: ReturnType<typeof pencilAt>, { pencil: colour, writes, hasRubber }: Crew) => at(g, x, y, slope, 1, () => {
    const [cone, ends] = [15, hasRubber ? 86 : 96];
    fill(g, pick("#e9c99b", "#bd9f78"), `M0 0L${cone + 2} ${-THICK}V${THICK}Z`);
    fill(g, wash(writes, 1, 0.8), "M0 0L5 -1.7Q4.4 0 5 1.7Z");
    // Three of its six sides, each with its own light, and the wavy edge where it was sharpened.
    fill(g, wash(colour, 0.92, 0.78), `M${cone + 1.4} ${-THICK}Q${cone - 3} ${-THICK * 0.66} ${cone} ${-THICK * 0.33}Q${cone - 4} 0 ${cone} ${THICK * 0.33}Q${cone - 3} ${THICK * 0.66} ${cone + 1.4} ${THICK}H${ends}V${-THICK}Z`);
    fill(g, wash(colour, 0.62, 0.92), `M${cone + 1.4} ${-THICK}Q${cone - 3} ${-THICK * 0.66} ${cone} ${-THICK * 0.33}H${ends}V${-THICK}Z`);
    fill(g, "rgba(40,34,52,.24)", `M${cone} ${THICK * 0.33}Q${cone - 3} ${THICK * 0.66} ${cone + 1.4} ${THICK}H${ends}V${THICK * 0.33}Z`);
    line(g, rim, 0.8, `M0 0L${cone + 1.4} ${-THICK}H${ends}M0 0L${cone + 1.4} ${THICK}H${ends}`);
    if (hasRubber) {
      plate(g, wash(ink.tin, 0.9, 0.8), `M85 ${-THICK - 0.3}H93V${THICK + 0.3}H85Z`, 0.6);
      line(g, rim, 0.6, `M87.6 ${-THICK}V${THICK}M90.4 ${-THICK}V${THICK}`);
      plate(g, pick("#ec9aa0", "#b8727a"), `M93 ${-THICK + 0.3}H97.6Q100 ${-THICK + 0.3} 100 -2.6V2.6Q100 ${THICK - 0.3} 97.6 ${THICK - 0.3}H93Z`, 0.7);
    } else {
      fill(g, wash(ink.gold, 0.9, 0.8), `M88 ${-THICK}h2.6v${2 * THICK}h-2.6Z`);
      plate(g, wash(colour, 1, 0.66), `M95 ${-THICK}Q100 ${-THICK} 100 0T95 ${THICK}Z`, 0.6);
    }
  });

  /** One page of it: `k` is where its edge is, from 1 at the right to -1 at the left. In between it is nearer to us. */
  const page = (g: Pen, k: number, written: () => void) => {
    const comes = Math.sqrt(1 - k * k);
    const [x, top, foot] = [BOOK.x + BOOK.wide * k, -BOOK.edge - 6 * comes, -6 + 4 * comes];
    const bow = BOOK.x + (x - BOOK.x) * 0.4;
    const path = `M${BOOK.x} ${-BOOK.high}Q${bow} ${top - 1.4} ${x} ${top}V${foot}Q${bow} ${foot - 1.4} ${BOOK.x} -10Z`;
    plate(g, paper, path, 0.8);
    g.save();
    g.clip(new Path2D(path));
    fill(g, `rgba(40,44,60,${0.14 * comes})`, path);
    if (burns) {
      const falls = g.createRadialGradient(...LAMP, 4, ...LAMP, 96);
      for (const [share, much] of [[0, 0.8], [0.45, 0.46], [1, 0]] as const) falls.addColorStop(share, `rgba(${ink.lamp},${much * (light ? 0.6 : 0.9)})`);
      fill(g, falls, path);
    }
    g.translate(BOOK.x, 0);
    g.scale(Math.abs(k), 1);
    g.translate(-BOOK.x, 0);
    written();
    g.restore();
  };
  const word = (g: Pen, crew: Crew, v: number) => {
    const colour = wash(crew.writes, 0.95, light ? 1 : 0.62);
    for (const stroke of STROKES) if (v - WRITES > stroke.from) line(g, colour, 4.4, `M${drawnOf(stroke, v - WRITES).join("L")}`);
    const there = smooth((v - DOTTED + 0.1) / 0.14);
    if (there) oval(g, colour, ...DOT, 3.6 * there, 3.3 * there, 0.3);
  };
  /** Who has been here before, on the page at the left: a heart, a very long name, and a flower. */
  const others = (g: Pen) => at(g, BOOK.x - BOOK.wide, 0, 0, 1, () => {
    const own = (colour: Rgb) => wash(colour, 0.62, 0.5);
    line(g, own(ink.red), 2.4, "M20 -58C10 -66 13 -74 20 -68.6C27 -74 30 -66 20 -58");
    line(g, own(ink.blue), 2.2, "M42 -62q3 -9 5 -1t5 0t5 -1t5 1t5 -1t7 -1");
    line(g, own(ink.leaf), 2.2, "M22 -30V-42M22 -34q5 -5 7 -4M22 -47.6a3 3 0 1 0 .1 0M22 -51.6v-2.6M27.4 -46l2.6 -1M16.6 -46l-2.6 -1");
  });

  /** The small lamp one clips to a book to read in bed. */
  const lamp = (g: Pen) => {
    const [x, y] = LAMP;
    shine(g, x, y, 26);
    rod(g, wash(ink.slate, 0.9, 0.8), 1.5, `M${BOOK.x - 9} ${-BOOK.high - 2}Q${BOOK.x - 11} -96 ${BOOK.x + 4} -97Q${BOOK.x + 14} -97.4 ${x - 1} ${y - 4}`);
    plate(g, wash(ink.slate, 0.9, 0.8), `M${BOOK.x - 13} ${-BOOK.high - 7}h8v10h-8Z`, 0.7);
    at(g, x, y, -0.4, 1, () => {
      oval(g, glass(tone(0.24, ink.yellow), `rgb(${ink.lamp})`), 0, 0.6, 5, 2.4);
      plate(g, wash(ink.slate, 0.9, 0.8), "M-7 1Q-6 -6.4 0 -6.4Q6 -6.4 7 1Q0 -1.4 -7 1Z", 0.7);
    });
  };

  /** All three with their pencil, `v` seconds after their round has begun. */
  const crewWithPencil = (g: Pen, crew: Crew, v: number, t: number) => {
    const now = pencilAt(v);
    const isOnTheWay = v > GOES || v < WRITES - 0.7;
    const strains = smooth((v - REMINDED - 1.2) / 0.9) * (1 - smooth((v - DOTTED) / 0.2));
    const asks = momentOf(v, [REMINDED + 0.1], 1, 0.25);
    const glad = momentOf(v, [DOTTED + 0.1], 2.5, 0.25);
    /** Both hands under the pencil, so far behind its point, as somebody at x, y has them. */
    const under = (left: number, right: number, x: number, y: number, size: number): [Place, Place] => [own(now.on(left, 3.6), x, y, size), own(now.on(right, 3.6), x, y, size)];
    pencil(g, now, crew);

    // The last one pushes at its end, and has a hand free for the page: whoever has written turns it over for the next.
    const [x3, y3] = [lastAt(v), FLOOR + 1];
    const low = smooth((now.on(LONG)[1] + 18) / 6.6);
    const steps = walk(lastAt, v, SIZE.last);
    person(g, x3, y3, crew.last, {
      feet: [mix(steps.feet[0], [-4, 0], low), mix(steps.feet[1], [7, 0], low)], way: isOnTheWay ? steps.way : -0.7,
      hips: [steps.hips[0] + 2.4 * low, steps.hips[1] + 5.4 * low], lean: -0.1 - 0.5 * low, tilt: 0.3 * low,
      hands: [own(now.on(LONG + 0.4, -3), x3, y3, SIZE.last), mix(own(now.on(LONG + 1.6, 3.4), x3, y3, SIZE.last), [15, -21], holdsEdge(v))], elbows: [[0.2, 1], [0.6, 1]],
      mood: { gaze: mix([-0.8, -0.1 - 0.5 * low], [0.3, -0.2], glad), open: blinks(t, 11), laughs: 0.4 + 0.5 * glad, brows: strains, says: 0.4 * strains * (1 - glad) },
    });

    const [x2, y2] = [now.on(STRONG_AT)[0], FLOOR + 1 - (isOnTheWay ? 0 : 4.2 * hopsAt(v))];
    person(g, x2, y2, crew.strong, {
      ...walk((s) => pencilAt(s).on(STRONG_AT)[0], v, SIZE.strong),
      hands: under(STRONG_AT - 8, STRONG_AT + 12.5, x2, y2, SIZE.strong), elbows: [[-1, 0.8], [1, 0.8]],
      mood: { gaze: mix([-0.6, -0.4 - 0.6 * Math.max(strains, asks)], [0, 0.2], glad), open: blinks(t, 5), laughs: 0.25 + 0.7 * glad, isMerry: strains > 0.6 || glad > 0.6, brows: 1.4 * asks, says: 0.7 * asks },
    });

    // The small one helps too. When it goes up high, they lift them as well.
    const x1 = now.on(SMALL_AT)[0];
    const y1 = Math.min(FLOOR + 1.6, now.on(SMALL_AT - 5, 3.6)[1] + 43.6 * SIZE.small);
    // Then it has no ground under its feet and swings on it like a bell, its legs behind the rest.
    const lifted = FLOOR + 1.6 - y1;
    const hangs = smooth(lifted / 5);
    const tiptoe = Math.min(1.3, lifted / SIZE.small);
    const swings = (late: number) => 0.15 * hangs * often(t, 44, -late);
    const paces = walk((s) => pencilAt(s).on(SMALL_AT)[0], v, SIZE.small);
    person(g, x1, y1, crew.small, {
      feet: [mix([paces.feet[0][0], paces.feet[0][1] + tiptoe], [-1.8 + 52 * swings(1), -0.8], hangs), mix([paces.feet[1][0], paces.feet[1][1] + tiptoe], [2.6 + 52 * swings(1), -2.2], hangs)],
      hips: [paces.hips[0] + 30 * swings(0.4), paces.hips[1]], way: mix([paces.way, 0], [5 * swings(1), 0], hangs)[0], lean: -1.15 * swings(0.4),
      hands: under(SMALL_AT - 5, SMALL_AT + 6, x1, y1, SIZE.small), elbows: [[-1, 0.3], [1, 0.3]],
      mood: { gaze: mix([-0.6, -0.5], [0, 0.3], Math.max(hangs * 0.6, glad)), open: blinks(t, 15), laughs: 0.5 + 0.4 * Math.max(hangs, glad) },
    });
  };

  /** What is in one of the sockets, whose upper left corner is at 0, 0. */
  const socket = (g: Pen, kind: (typeof SOCKETS)[number][3]) => {
    if (kind === "sound") for (const [i, colour] of [ink.blue, ink.leaf, ink.red].entries()) {
      oval(g, hint(colour, light ? 0.34 : 0.24), 11, 11 + 18 * i, 7);
      oval(g, near, 11, 11 + 18 * i, 3.6);
    } else if (kind === "net") fill(g, near, "M6 12H38V33H31V37H27V40H17V37H13V33H6Z");
    else for (const y of [7, 24]) {
      fill(g, near, `M4 ${y}h30v11h-30Z`);
      fill(g, hint(ink.blue, light ? 0.3 : 0.24), `M7 ${y + 2}h24v3.4h-24Z`);
    }
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const [x, wide, high, kind] of SOCKETS) {
            fill(g, pale, `M${x} -4V${-high}h${wide}V-4Z`);
            at(g, x, -high, 0, 1, () => socket(g, kind));
          }
          rays(g, [[-250, 16], [-150, 14], [120, 18]]);
        });
        board(g, 91);
        plate(g, wash(ink.plum, 0.95, 0.76), `M${BOOK.x} ${-BOOK.high - 3}Q${BOOK.x + 36} ${-BOOK.edge - 5} ${BOOK.x + BOOK.wide + 4.6} ${-BOOK.edge - 3}V-2.4H${BOOK.x - BOOK.wide - 4.6}V${-BOOK.edge - 3}Q${BOOK.x - 36} ${-BOOK.edge - 5} ${BOOK.x} ${-BOOK.high - 3}Z`, 0.9);
      },
      moves: (g, t) => {
        // The two small lamps of a socket for the net, one of which is never quiet.
        behind(g, () => {
          for (const [x, , high, kind] of SOCKETS) if (kind === "net") {
            fill(g, hint(ink.leaf, 0.6), `M${x + 6} ${4 - high}h7v4h-7Z`);
            fill(g, hint(ink.orange, 0.2 + 0.4 * smooth(0.5 + 1.4 * often(t, 24, x) * often(t, 41))), `M${x + 31} ${4 - high}h7v4h-7Z`);
          }
        });
        const [round, u] = [Math.floor(t / ROUND) % crews.length, t % ROUND];
        const [now, next] = [crews[round], crews[(round + 1) % crews.length]];
        const edge = edgeAt(u);
        page(g, -1, () => others(g));
        page(g, 1, () => word(g, next, u - ROUND));
        if (edge > -1) page(g, edge, () => (edge > 0 ? word(g, now, u) : others(g)));
        line(g, rim, 0.9, `M${BOOK.x} ${-BOOK.high}V-10`);
        lamp(g);

        // The one who looks after the book sees it at once, every time. He stands on a rubber, and so looks over whoever goes by.
        plate(g, white, `M${KEEPER - 13} ${FLOOR + 2}v-9q0 -1.4 1.4 -1.4h23.2q1.4 0 1.4 1.4v9Z`, 0.7);
        plate(g, wash(ink.blue, 0.8, 0.8), `M${KEEPER - 6} ${FLOOR + 2}v-10.4h19v10.4Z`, 0.7);
        const v = u > 12 ? u - ROUND : u;
        const points = smooth((v - REMINDED) / 0.35) * (1 - smooth((v - DOTTED) / 0.2));
        const cheers = momentOf(v, [DOTTED + 0.05], 2.2, 0.25);
        const waves = momentOf(u, [5.4], 5, 0.5);
        const calls = points * (0.55 + 0.45 * often(t, 110));
        const towards = ({ x, y }: ReturnType<typeof pencilAt>): Place => [Math.max(-1, Math.min(1, (x - KEEPER + 26) / 60)), Math.max(-0.7, Math.min(0.3, (y + 34) / 30))];
        const follows = mix(towards(pencilAt(u)), towards(pencilAt(u - ROUND)), smooth((u - 8.6) / 0.9));
        person(g, KEEPER, FLOOR - 7.6 - 3 * cheers * Math.abs(Math.sin((v - DOTTED) * 6)) - 1.4 * points * Math.abs(often(t, 60)), keeper, {
          tilt: 0.08 * points,
          hands: [mix(mix([-9.6, -13], [-13.6, -38], cheers), [-12.6, -36 + 3.4 * often(t, 100)], waves), mix(mix([9.6, -13], [14, -38], cheers), [16.4 + 0.6 * calls, -36.4 - 1.6 * calls], points)],
          elbows: [[-1, 0.6], [1, 0.6]],
          mood: { gaze: mix(follows, [0.8, -0.8], points), open: blinks(t, 12), laughs: 0.3 + 0.6 * Math.max(cheers, waves * 0.6), says: points * (0.5 + 0.3 * calls), brows: 1.2 * points, isMerry: cheers > 0.6 },
        });

        for (const [crew, v] of [[now, u], [next, u - ROUND]] as const) {
          const { x } = pencilAt(v);
          if (x > COMES_FROM || x < AWAY) continue;
          g.globalAlpha = smooth((x - AWAY) / 90);
          crewWithPencil(g, crew, v, t);
          g.globalAlpha = 1;
        }
      },
    },
  };
};
/** A place on the board as somebody of this size who stands at x, y has it. */
const own = ([px, py]: Place, x: number, y: number, size: number): Place => [(px - x) / size, (py - y) / size];
