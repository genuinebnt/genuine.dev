import { ownOf } from "../../themeOptions";
import { SCENE, backdrop } from "../backdrop";
import { TAU, glow, haze, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { twilight } from "../twilight";
import { fadeScene } from "../world";
import { floorOf, type LibraryStacks, type Reach, type Shelf, type View } from "./stacks";
import type { Light, LibraryThings } from "./things";

/** How many shelves of the nearest stack wait for books: one for each finished post. */
const SHELVES = 16;
/** We stand a little above the footbridge. The floor of the hall is two storeys further down. */
const HOME: View = { vx: 1151, vy: 127, drop: 33, lowest: -2 };
const MIDDLE = HOME.vx;
const floor = (s: number, n: number) => floorOf(HOME, s, n);
const BRIDGE = { x1: 970, x2: 1326, y: floor(1, 0) } as const;
/** Lamps on the bridge, and those that hang from the galleries: where, from which, how large, and whether the shade is cream. */
const POSTS = [1056, 1200] as const;
const HANGING = [[1384, 1, 1, false], [1424, 2, 1, true], [938, 1, 1, false], [1290, 1, 0.64, false], [1002, 2, 0.64, true], [1012, 0, 0.64, false], [1244, 0, 0.42, true], [1068, 4, 0.42, false]] as const;
/** What the lamps that are on show of the shelves round them. */
const lightsOf = (isLit: Look["isLit"]): Light[] => [
  ...POSTS.filter(isLit).map((x): Light => [x + 4, BRIDGE.y - 20, 42, 0.6]),
  ...HANGING.filter(([x]) => isLit(x)).map(([x, n, s]): Light => [x, floor(s, n) + 14 * s, 26 + 46 * s, 1.05]),
];
/** The window at the end of the hall. */
const GLASS = { x: 1119, w: 64, top: 7, foot: 151 } as const;
const GLASS_SHAPE = "M1119 151L1119 40C1119 16 1133 7 1151 7C1169 7 1183 16 1183 40L1183 151Z";
const FRAME_SHAPE = "M1115.6 153L1115.6 39C1115.6 13 1131 3 1151 3C1171 3 1186.4 13 1186.4 39L1186.4 153Z";
const ALL_BUT_GLASS = `M700 0L1440 0L1440 161L700 161Z${GLASS_SHAPE}`;
/** Where the book lift goes up and down. */
const LIFT = { x: 1055, top: 26, foot: 112 } as const;
/** Where the archivist turns round. */
const [FAR_END, NEAR_END] = [1030, 1292];

/** Home: a footbridge across the canyon of shelves, and a window as tall as a tower at the end of it. */
export function canyon(look: Look, things: LibraryThings, stacks: LibraryStacks) {
  const own = ownOf("library", look);
  const { light, tone, finished, hour, isLit } = look;
  const { ink, pens, shade, area, pool, enamel, hanging, post, row, ladder, trolley, archivist } = things;
  const { cliff, blade, stroke, rail } = stacks;
  const { line, form, draw, inside, disc, plate, at, fall, label } = pens;
  const { aside, stamp, fadeLeft, sky } = backdrop(look);
  const { wash: evening } = twilight(look, GLASS.foot);
  const white = "rgb(255,255,255)";
  const iron = tone(light ? 0.66 : 0.46, ink.iron);
  const read = Math.min(SHELVES, finished);

  const near: Reach = { s: 1, k: light ? 0.86 : 0.78, close: "bindings", lights: lightsOf(isLit), ambient: 0.28 + 0.12 * hour.warm, calm: 0.42 };
  const sun: Rgb = hour.rising ? [255, 220, 164] : [255, 158, 82];
  const nearer: Reach = { ...near, s: 0.64, k: light ? 0.62 : 0.48, ambient: 0.4, calm: 0.46 };
  const middle: Reach = { ...near, s: 0.42, k: light ? 0.42 : 0.34, close: "books", ambient: 0.5, calm: 0.3 };
  const back: Reach = { ...near, s: 0.27, k: light ? 0.27 : 0.24, close: "tone", ambient: 0.6 };

  /** The end of the hall, with a lot of air in front of it. */
  const window = (g: Pen) => {
    g.fillStyle = fall(g, 0, 160, tone(light ? 0.34 : 0.13, light ? ink.air : ink.night), tone(light ? 0.22 : 0.2, light ? ink.air : ink.night));
    g.fillRect(1060, 0, 190, 158);
    stacks.shelves(g, { ...back, s: 0.2, k: light ? 0.22 : 0.16, ambient: 0.8, lights: [] }, 5, 1098, 1204, 0, 157);
    form(g, FRAME_SHAPE, tone(light ? 0.3 : 0.22, light ? ink.stone : ink.night), 0);
    form(g, GLASS_SHAPE, light ? fall(g, 7, 151, tone(0.32, ink.sky), tone(0.12, ink.sky), "#ffffff") : fall(g, 7, 151, tone(0.24, ink.night), tone(0.4, ink.night), tone(0.6, [96, 118, 158])), 0);
    inside(g, GLASS_SHAPE, () => {
      const { x, w, foot } = GLASS;
      evening(g);
      if (light && hour.warm) {
        // From here the sun is seen for these few minutes only, low in the window.
        const y = 74 + hour.lamps * 34;
        g.save();
        g.globalAlpha = hour.warm;
        glow(g, 1151, y, 52, sun, 0.9);
        disc(g, 1151, y, 9, hour.rising ? "#fff4d6" : "#ff9a5c", 0);
        g.restore();
      }
      if (!light) {
        const q = seeded(23);
        for (let i = 0; i < 26; i++) disc(g, x + q() * w, 10 + q() * 96, 0.3 + q() * 0.35, `rgba(226,234,255,${0.35 + q() * 0.5})`, 0);
        glow(g, 1166, 38, 34, [220, 230, 255], 0.36);
        disc(g, 1166, 38, 7.4, "rgb(236,238,232)", 0);
        for (const [dx, dy, r] of [[-2.4, -1.6, 1.8], [2, 1.4, 2.1], [-1, 3.2, 1.2]]) disc(g, 1166 + dx, 38 + dy, r, "rgb(214,218,220)", 0);
      }
      const bar = light ? tone(0.36, ink.iron) : "rgb(20,27,44)";
      for (let i = 1; i < 8; i++) stroke(g, x + (w * i) / 8, 0, x + (w * i) / 8, foot, bar, i % 4 ? 0.35 : 1.1);
      for (let i = 0; i < 18; i++) stroke(g, x, foot - i * 8, x + w, foot - i * 8, bar, i % 4 ? 0.35 : 1);
    });
  };
  /** The floor of the hall, a long way down. */
  const ground = (g: Pen) => {
    g.fillStyle = fall(g, 156, 200, tone(light ? 0.16 : 0.16, light ? ink.stone : ink.night), tone(light ? 0.3 : 0.12, ink.stone));
    g.fillRect(960, 157, 380, 70);
  };
  const tables = (g: Pen) => {
    const wood = tone(light ? 0.42 : 0.4, ink.wood);
    for (const [x, y, s] of [[1137, 170, 0.3], [1165, 174, 0.34], [1118, 180, 0.4]]) at(g, x, y, s, () => {
      pool(g, 2, -9, 40, 13, 0.4, x);
      plate(g, -18, -11, 36, 2.4, 0, wood, 0);
      for (const u of [-16, 14]) plate(g, u, -9, 2.4, 9, 0, wood, 0);
      for (const u of [-9, 7]) plate(g, u, -16, 5, 16, 0.5, tone(light ? 0.32 : 0.3, ink.deep), 0);
      plate(g, 1.4, -18, 1, 7, 0, wood, 0);
      form(g, "M-3-17.4L-1-21L5-21L7-17.4Z", tone(light ? 0.5 : 0.6, ink.shade), 0);
      if (isLit(x)) plate(g, -1.6, -17.4, 7.2, 1.4, 0.4, light ? "#ffd06a" : "#ffe9b8", 0);
    });
  };
  const farBridge = (g: Pen, reach: Reach, x1: number, x2: number, y: number) => {
    const { s } = reach;
    area(g, reach, ink.iron, 1.1, x1, y, x2 - x1, 2.4 * s);
    rail(g, reach, x1, x2, y);
    draw(g, `M${x1} ${y + 9 * s}Q${(x1 + x2) / 2} ${y + 1.6 * s} ${x2} ${y + 9 * s}`, s, shade(reach, ink.iron, 1.1, MIDDLE, y));
  };
  /** How far to the side the light falls: by day beside the bridge's middle, and flat across the shelves when the sun is low. */
  const lean = hour.warm * (hour.rising ? 136 : -44);
  /** Daylight comes in high and falls across the hall on to the bridge. The bars of the window part it. */
  const RAYS: readonly (readonly [a: number, b: number, u: number, v: number, k: number])[] = [[1119, 1183, 994, 1176, 0.5], [1121, 1139, 1000, 1050, 0.24], [1143, 1159, 1062, 1110, 0.34], [1163, 1181, 1122, 1172, 0.34]];
  const ray = (g: Pen, colour: Rgb, [a, b, u, v]: readonly [number, number, number, number], high: number, low: number) => {
    const G = g.createLinearGradient((a + b) / 2, 40, (u + v) / 2, BRIDGE.y);
    G.addColorStop(0, `rgba(${colour},0)`);
    G.addColorStop(0.3, `rgba(${colour},${high})`);
    G.addColorStop(1, `rgba(${colour},${low})`);
    form(g, `M${a} 26L${b} 26L${v} ${BRIDGE.y}L${u} ${BRIDGE.y}Z`, G, 0);
  };
  const beam = (g: Pen, strength: number, content: () => void) => {
    if (!strength) return;
    g.save();
    // Over the glass itself it is not seen: nothing there is darker than the light.
    g.clip(new Path2D(ALL_BUT_GLASS), "evenodd");
    g.globalAlpha *= strength;
    content();
    g.restore();
  };
  const daylight = (g: Pen) => beam(g, 1 - hour.warm, () => {
    for (const [a, b, u, v, k] of RAYS) ray(g, [255, 250, 236], [a, b, u + lean, v + lean], k, k * 0.6);
  });
  /** The low sun's own beam has soft edges, and is nearly gone where it lands: the shelves behind it stay to be read. */
  const SOFT = 6;
  const lowSun = (g: Pen) => beam(g, hour.warm * (hour.rising ? 0.95 : 0.6), () => {
    for (const [a, b, u, v, k] of RAYS)
      for (let i = 0; i < SOFT; i++) {
        const inset = i / SOFT / 2.4;
        ray(g, sun, [a + (b - a) * inset, b - (b - a) * inset, u + lean + (v - u) * inset, v + lean - (v - u) * inset], (k * 1.2) / SOFT, (k * 0.24) / SOFT);
      }
  });
  const railing = (g: Pen) => {
    const { x1, x2, y } = BRIDGE;
    g.fillStyle = iron;
    for (let u = x1; u <= x2; u += 25.4) g.fillRect(u - 0.6, y - 14, 1.2, 14);
    for (const [up, w] of [[14, 1.3], [9.6, 0.5], [5.2, 0.5]]) g.fillRect(x1, y - up, x2 - x1, w);
  };
  const bridge = (g: Pen) => {
    const { x1, x2, y } = BRIDGE;
    for (const x of POSTS) at(g, x, y, 1, () => post(g, 32, ink.shade, x));
    plate(g, x1, y, x2 - x1, 3, 0, iron, 0.45);
    for (let u = x1 + 6; u < x2; u += 12.7) stroke(g, u, y + 3, u, y + 5 + 16 * ((u - MIDDLE) / 180) ** 2, iron, 0.5);
    draw(g, `M${x1} ${y + 21}Q${(x1 + x2) / 2} ${y - 11} ${x2} ${y + 21}`, 1.4, iron);
    if (light) plate(g, 994 + lean, y - 0.2, 182, 1.7, 0, hour.warm ? `rgba(${sun},.7)` : "rgb(255,248,230)", 0);
    railing(g);
  };

  /** The nearest stack. Its first storey is the reader's own: a shelf of it fills with each finished post, and one never will. */
  const ownStack = (g: Pen) => {
    let gone: Shelf | undefined;
    let place = 0;
    cliff(g, HOME, { ...near, calm: 0.62 }, 22, BRIDGE.x2, 1446, (storey) => storey ? undefined : (shelf) => {
      if (shelf.bay > 2 || (shelf.bay === 2 && shelf.shelf === 0)) return false;
      if (shelf.bay || shelf.shelf !== 3) return place++ >= read;
      gone = shelf;
      return true;
    });
    if (gone) {
      const x = (gone.x1 + gone.x2) / 2;
      plate(g, x - 11.5, gone.y - 0.9, 23, 4.6, 0.5, tone(light ? 0.8 : 0.5, ink.brass), 0.35);
      label(g, "/dev/null", x, gone.y + 1.4, 3.6, light ? line : "rgb(24,20,18)");
    }
    for (const n of [0, 1]) area(g, near, ink.brass, 1.15, BRIDGE.x2, floor(1, n + 1) + 6.4, 120, 0.9);
    ladder(g, near, 1408, floor(1, 0), 51, 1);
    rail(g, near, BRIDGE.x2, 1446, floor(1, 0));
  };
  const lamps = (g: Pen, isNear: boolean) => {
    for (const [x, n, s, isCream] of HANGING) if (s === 1 === isNear) hanging(g, x, floor(s, n) + 3.4 * s, s, isCream && own.lamps === "warm" ? ink.paper : ink.shade);
  };
  /** The rails of the book lift, and its wall brackets. */
  const shaft = (g: Pen) => {
    const { x } = LIFT;
    const steel = tone(light ? 0.56 : 0.4, ink.iron);
    for (const u of [x - 6.6, x + 6.6]) stroke(g, u, 0, u, floor(0.64, -2), steel, 0.8);
    for (let v = 14; v < 200; v += 37) stroke(g, x - 18, v, x + 7, v, steel, 0.6);
  };

  const still = (g: Pen) => {
    if (light) stamp(g, sky(ink.air, 0.22));
    stamp(
      g,
      aside((c) => {
        window(c);
        ground(c);
        haze(c, MIDDLE, 150, 60, 16, 0, light ? white : tone(0.42, ink.night), light ? 0.7 : 0.4);
        cliff(c, HOME, back, 3, 1104, 1050);
        cliff(c, HOME, back, 4, 1197, 1240);
        farBridge(c, back, 1104, 1197, floor(0.27, 2));
        haze(c, MIDDLE, 130, 80, 40, 0, light ? white : tone(0.34, ink.night), 0.16);
        tables(c);
        cliff(c, HOME, middle, 7, 1076, 1016);
        cliff(c, HOME, middle, 8, 1224, 1280);
        farBridge(c, { ...middle, k: middle.k * 1.2 }, 1076, 1224, floor(0.42, 2));
        for (const [x, y, w] of [[1060, 176, 60], [1240, 170, 50]]) haze(c, x, y, w, 22, 0, light ? white : tone(0.2, ink.night), 0.5);
        cliff(c, HOME, nearer, 11, 1034, 950);
        cliff(c, HOME, nearer, 12, 1262, 1340);
        lamps(c, false);
        blade(c, "man 3", 1224, floor(0.42, 2) + 5, 0.42, 0.7);
        blade(c, "man 2", 1262, floor(0.64, 1) + 5, 0.64, 0.86);
        ladder(c, nearer, 1016, floor(0.64, 1), 48 * 0.64, 0.64);
        shaft(c);
        cliff(c, HOME, near, 21, BRIDGE.x1, 800);
        ownStack(c);
        lamps(c, true);
        blade(c, "man 1", BRIDGE.x2, floor(1, 2) + 8, 1, light ? 1 : 0.7);
        enamel(c, "/usr/lib", 1357, floor(1, 1) - 7.6, 41, 10.6, 7);
        // By night's look the window shows the moon, and no sun comes in.
        if (light) (daylight(c), lowSun(c));
        bridge(c);
        fadeScene(c, fadeLeft);
      }),
    );
  };

  /** The cage of the lift, its floor at y. */
  const cage = (g: Pen, y: number) => {
    const steel = tone(light ? 0.56 : 0.44, ink.iron);
    stroke(g, LIFT.x, 0, LIFT.x, y - 13, steel, 0.45);
    at(g, LIFT.x, y, 1, () => {
      plate(g, -5.6, -11, 11.2, 11, 0.3, tone(light ? 0.24 : 0.12, ink.deep), 0);
      row(g, -4.6, -0.8, [[1.3, 5, 0], [1.3, 5, 0], [1.3, 5, 0], [1.6, 4.2, 1], [1.2, 4.8, 4], [1.2, 4.8, 4]], 0.3);
      draw(g, "M-5.6-11l0 11M5.6-11l0 11M-5.6-5.4l11.2 0M-4-11L0-14L4-11", 0.6, steel);
      plate(g, -6.4, -0.8, 12.8, 1.7, 0.2, steel, 0.3);
      plate(g, -6.4, -11.8, 12.8, 1.2, 0.2, steel, 0.3);
    });
  };
  /** There and back over the bridge, with a rest at each end while the trolley is turned round. */
  const walk = (turn: number): { x: number; way: number; steps: number } => {
    const [length, half] = [NEAR_END - FAR_END, (turn * 2) % 1];
    const gone = Math.min(1, half / 0.86);
    const back = turn >= 0.5;
    const way = 1 - 2 * smooth((half - 0.9) / 0.06);
    return { x: back ? FAR_END + length * gone : NEAR_END - length * gone, way: back ? way : -way, steps: gone * length };
  };
  const move = (g: Pen, t: number, period: number, moving: boolean) => {
    const turn = moving ? (t / period + 0.2) % 1 : 0;
    // The trolley goes nowhere by itself.
    const { x, way, steps } = moving && own.people ? walk(turn) : { x: 1156, way: -1, steps: 0 };
    // It goes up, waits to be unloaded, and comes down again.
    const up = moving ? smooth((turn % 1) / 0.3) * (1 - smooth((turn - 0.5) / 0.3)) : 0.5;
    cage(g, LIFT.foot - (LIFT.foot - LIFT.top) * up);
    if (light && moving) {
      // Dust, where the light shows it.
      const q = seeded(6);
      for (let i = 0; i < 22; i++) {
        const [u, v, size] = [q(), (q() + turn * (1 + (i % 2))) % 1, q()];
        const y = 60 + v * 92;
        const left = 1121 - ((y - 26) / (BRIDGE.y - 26)) * (118 - lean);
        g.fillStyle = `rgba(255,255,255,${0.9 * smooth(v * 5) * smooth((1 - v) * 5)})`;
        g.beginPath();
        g.arc(left + 8 + u * 74 + Math.sin(turn * TAU * 2 + i) * 4, y, 0.45 + size * 0.45, 0, TAU);
        g.fill();
      }
    }
    // Nobody is flat, not even while turning.
    const side = Math.abs(way) < 0.24 ? Math.sign(way || 1) * 0.24 : way;
    g.save();
    g.beginPath();
    g.rect(SCENE.left, 0, SCENE.width, BRIDGE.y + 0.4);
    g.clip();
    g.translate(x + way * -16, BRIDGE.y);
    g.scale(side, 1);
    pool(g, 14, 0, 26, 5, 0.12);
    trolley(g, steps / 1.4);
    archivist(g, moving && steps && Math.abs(way) === 1 ? steps / 4.6 : undefined);
    g.restore();
    railing(g);
  };
  return { still, move };
}
