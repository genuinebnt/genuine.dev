import { ownOf } from "../../themeOptions";
import { HOW_MANY } from "../amount";
import { SCENE, backdrop } from "../backdrop";
import { TAU, glow, seeded, type Look, type Pen, type Rgb } from "../look";
import { twilight, type Airs } from "../twilight";
import type { Craft } from "./craft";
import { planets, type World } from "./planets";

type P = readonly [number, number];
/** The worlds along the way, the first where the ship begins and then one for each series: where it hangs in the window and how large it is. */
const WORLDS: readonly (readonly [World, x: number, y: number, R: number])[] = [
  ["moon", 966, 112, 11],
  ["ocean", 1052, 62, 19],
  ["desert", 1150, 108, 15],
  ["ringed", 1236, 58, 25],
  ["garden", 1348, 110, 16],
  ["ice", 1396, 46, 19],
];
/** Stops between two worlds. */
const STOPS = 3;
/** Where the window ends and the desk begins. */
const DESK = 160;
/** The posts of the window: where each is at the top, and at the desk. */
const STRUTS = [[1112, 1088], [1281, 1293]] as const;
/** How far a stop is from the middle of a post and from the edge of a world, so that it is on the open glass and outside the brackets round that world. */
const CLEAR = { post: 15, world: 13 };
const isClearOfStruts = ([x, y]: P) => STRUTS.every(([top, foot]) => Math.abs(x - top - ((foot - top) * y) / DESK) > CLEAR.post);
/** Seen from above, a sunrise is a thin line of light along the edge of the world below, and the dark over it stays dark. */
const ORBIT: Airs = {
  dusk: {
    day: { top: [176, 190, 232], middle: [214, 186, 214], low: [255, 178, 120], strength: 0.62 },
    night: { top: [14, 18, 34], middle: [44, 34, 70], low: [236, 128, 84], strength: 0.5 },
  },
  dawn: {
    day: { top: [178, 204, 240], middle: [206, 214, 236], low: [255, 212, 170], strength: 0.6 },
    night: { top: [14, 20, 36], middle: [30, 52, 84], low: [132, 196, 232], strength: 0.5 },
  },
};

/** How far the ship has come, in stops from the first world. Every finished series is a world reached, and the posts outside them bring the next one nearer. */
export function wayFlown({ finished, series }: Pick<Look, "finished" | "series">): number {
  const reached = Math.min(WORLDS.length - 1, series.finished);
  const towardsNext = reached === WORLDS.length - 1 ? 0 : Math.min(STOPS, Math.max(0, finished - series.posts));
  return reached * (STOPS + 1) + towardsNext;
}

/** The view from the bridge of a small ship: the worlds ahead, the way between them, and the desk the page's tiles stand on. */
export function bridge(look: Look, ship: Craft) {
  const { light, tone, ground, hour, isLit } = look;
  const own = ownOf("space", look);
  const { aside, stamp, fadeLeft, sky } = backdrop(look);
  const { wash: evening } = twilight(look, 160, ORBIT);
  const { world, nebula, white, outline } = planets(look);
  const { ink, line, shell, panel, dark, wash, stroke, fill, lamp } = ship;
  const done = wayFlown(look);
  const isReached = (i: number) => i * (STOPS + 1) <= done;

  /** The way from one world to the next, as points. */
  const way = WORLDS.slice(1).map(([, x1, y1], i) => {
    const [, x0, y0] = WORLDS[i];
    const lift = i % 2 ? 26 : -22;
    return Array.from({ length: 41 }, (_, k): P => {
      const u = k / 40;
      return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * (3 * u * u - 2 * u ** 3) + Math.sin(u * Math.PI) * lift];
    });
  });
  /** Whether a point of a way is not on one of its two worlds, with `room` to spare. */
  const outside = (i: number, [x, y]: P, room = 4) => [WORLDS[i], WORLDS[i + 1]].every(([kind, wx, wy, R]) => Math.hypot(x - wx, y - wy) > R * (kind === "ringed" ? 1.5 : 1) + room);
  /** Which points of each way are its stops: spread over what shows of it, clear of its two worlds and the window's posts. */
  const stops = way.map((points, i) => {
    const free = points.map((_, k) => k).filter((k) => outside(i, points[k], CLEAR.world) && isClearOfStruts(points[k]));
    return Array.from({ length: STOPS }, (_, n) => free[Math.round((n / (STOPS - 1)) * (free.length - 1))]);
  });
  const stopAt = (leg: number, n: number) => way[leg][stops[leg][n - 1]];
  const course = (g: Pen) => {
    way.forEach((points, i) => {
      const come = done - i * (STOPS + 1);
      const reached = come > STOPS ? points.length : come > 0 ? stops[i][come - 1] : 0;
      points.forEach((p, k) => {
        if (!k || !outside(i, p) || !outside(i, points[k - 1])) return;
        const flown = k <= reached;
        if (!flown && k % 2) return;
        stroke(g, [points[k - 1], p], flown ? 1.2 : 0.7, flown ? wash(ink.teal, 0.9) : outline);
      });
      for (let n = 1; n <= STOPS; n++) {
        const [x, y] = stopAt(i, n);
        const lit = i * (STOPS + 1) + n <= done;
        g.beginPath();
        g.arc(x, y, lit ? 2.2 : 1.7, 0, TAU);
        g.fillStyle = lit ? wash(ink.teal, 0.94) : ground;
        g.fill();
        g.strokeStyle = lit ? wash(ink.teal, 0.94) : outline;
        g.lineWidth = 0.8;
        g.stroke();
      }
    });
  };

  const starfield = (g: Pen) => {
    const q = seeded(27);
    for (let i = 0; i < 260 * HOW_MANY[own.stars]; i++) {
      const x = 850 + q() * 590;
      const y = q() * DESK;
      const r = 0.3 + q() ** 6 * 1;
      g.globalAlpha = 0.25 + q() * 0.55;
      g.fillStyle = ["#fff", "#cfdcff", "#ffe6cc", "#d6fff6"][Math.floor(q() * 4)];
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };
  /** The world the ship goes round: its edge, bright where its air is, with thin weather along it. */
  const below = (g: Pen) => {
    const [cx, cy, R] = [1170, 1548, 1406];
    g.save();
    g.beginPath();
    g.rect(SCENE.left, 0, SCENE.width, DESK);
    g.clip();
    const arc = (r: number) => {
      g.beginPath();
      g.arc(cx, cy, r, 0, TAU);
    };
    // The sun itself is on the edge: it sinks behind it as the lamps come on, and is up again when the last is out.
    const SUN = 1222;
    const sunlight: Rgb = hour.rising ? [214, 236, 255] : [255, 206, 140];
    if (hour.warm) {
      const y = cy - R - 5 + 11 * hour.down;
      g.save();
      g.globalAlpha = hour.warm;
      glow(g, SUN, y, 92, light ? (hour.rising ? [255, 214, 160] : [255, 150, 84]) : sunlight, light ? 0.62 : 0.5);
      glow(g, SUN, y, 30, light ? [255, 246, 214] : sunlight, 0.9);
      g.beginPath();
      g.arc(SUN, y, 6, 0, TAU);
      g.fillStyle = "#fffaf0";
      g.fill();
      g.restore();
    }
    for (const [up, k] of [[9, 0.1], [5, 0.16], [2, 0.3]]) {
      arc(R + up);
      g.fillStyle = light ? `rgba(255,255,255,${k * 2})` : wash(ink.blue, k);
      g.fill();
    }
    arc(R);
    g.fillStyle = tone(light ? 0.44 : 0.2, ink.blue);
    g.fill();
    g.save();
    g.clip();
    const q = seeded(12);
    for (let i = 0; i < 34; i++) {
      const [turn, deep, long] = [(q() - 0.5) * 0.42, 3 + q() ** 1.6 * 26, 0.008 + q() * 0.024];
      g.strokeStyle = light ? `rgba(255,255,255,${0.5 + q() * 0.4})` : `rgba(190,206,255,${0.1 + q() * 0.14})`;
      g.lineWidth = 0.8 + deep * 0.07;
      g.lineCap = "round";
      g.beginPath();
      g.arc(cx, cy, R - deep, -Math.PI / 2 + turn, -Math.PI / 2 + turn + long);
      g.stroke();
    }
    g.restore();
    arc(R);
    g.strokeStyle = light ? "rgba(255,255,255,.95)" : wash(ink.blue, 0.8);
    g.lineWidth = 0.9;
    g.stroke();
    if (hour.warm) {
      // Its light runs along the edge both ways.
      const along = g.createLinearGradient(SUN - 230, 0, SUN + 230, 0);
      for (const [share, alpha] of [[0, 0], [0.4, 0.6], [0.5, 1], [0.6, 0.6], [1, 0]]) along.addColorStop(share, `rgba(${light ? [255, 252, 236] : sunlight},${alpha * hour.warm})`);
      g.strokeStyle = along;
      g.lineWidth = 2;
      g.stroke();
    }
    g.restore();
  };

  const strut = (g: Pen, top: number, foot: number, w: number) => {
    const at = (u: number) => top + (foot - top) * u;
    g.beginPath();
    g.moveTo(at(0) - w * 0.4, -2);
    g.lineTo(at(1) - w * 0.7, DESK + 4);
    g.lineTo(at(1) + w * 0.7, DESK + 4);
    g.lineTo(at(0) + w * 0.4, -2);
    g.closePath();
    fill(g, light ? tone(0.12, ink.hull) : tone(0.13, ink.hull), 0.8);
    stroke(g, [[at(0) - w * 0.1, -2], [at(1) - w * 0.16, DESK]], 0.6, light ? "#fff" : tone(0.3, ink.hull));
    for (let y = 14; y < DESK - 6; y += 28) {
      g.fillStyle = tone(light ? 0.5 : 0.44, ink.hull);
      g.beginPath();
      g.arc(at(y / DESK) + w * 0.16, y, 1, 0, TAU);
      g.fill();
    }
  };

  /** The glass of an instrument. When the watch changes for the night, each is lit from behind in its turn. */
  const glass = (g: Pen, x: number, y: number, half: number) => {
    if (!light) return tone(0.05, ink.hull);
    if (!isLit(x)) return "#fff";
    for (let dx = -half; dx <= half; dx += 7) glow(g, x + dx, y, 13, ink.behind, half ? 0.2 : 0.5);
    return `rgb(${ink.glass})`;
  };
  /** A light on the desk that by night is still off. */
  const asleep = (x: number, colour: string) => (light || isLit(x) ? colour : tone(0.2, ink.hull));
  const gauge = (g: Pen, x: number, y: number, r: number, share: number) => {
    const back = glass(g, x, y, 0);
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    fill(g, back, 0.8);
    g.strokeStyle = tone(light ? 0.26 : 0.3, ink.hull);
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(x, y, r - 2.4, Math.PI * 0.8, Math.PI * 2.2);
    g.stroke();
    g.strokeStyle = asleep(x, wash(share > 0.6 ? ink.warn : ink.trace));
    g.beginPath();
    g.arc(x, y, r - 2.4, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * share));
    g.stroke();
    const a = Math.PI * (0.8 + 1.4 * share);
    stroke(g, [[x, y], [x + Math.cos(a) * (r - 3.4), y + Math.sin(a) * (r - 3.4)]], 0.8);
  };
  const desk = (g: Pen) => {
    const top = (x: number) => DESK + 3 * Math.cos((x - 1160) / 170);
    const front = g.createLinearGradient(0, DESK, 0, 262);
    front.addColorStop(0, tone(light ? 0.17 : 0.17, ink.hull));
    front.addColorStop(0.3, tone(light ? 0.1 : 0.1, ink.hull));
    front.addColorStop(1, ground);
    g.beginPath();
    g.moveTo(780, 264);
    for (let x = 780; x <= SCENE.sheet + 6; x += 6) g.lineTo(x, top(x));
    g.lineTo(SCENE.sheet + 6, 264);
    g.fillStyle = front;
    g.fill();
    const edge = (dy: number) => Array.from({ length: 112 }, (_, i): P => [780 + i * 6, top(780 + i * 6) + dy]);
    stroke(g, edge(0), 1, line);
    stroke(g, edge(1.6), 1.1, light ? "#fff" : tone(0.36, ink.hull));
    stroke(g, edge(5), 0.5, tone(light ? 0.34 : 0.3, ink.hull));
    // Instruments between the edge and the tiles, in groups with room between them.
    for (const [x, share] of [[934, 0.5], [952, 0.72]]) gauge(g, x, 174, 7, share);
    for (let i = 0; i < 4; i++) {
      const x = 976 + i * 9;
      g.beginPath();
      g.roundRect(x, 170, 5, 9, 2.5);
      fill(g, tone(light ? 0.1 : 0.06, ink.hull), 0.6);
      g.fillStyle = i === 2 ? wash(ink.warn) : shell;
      g.beginPath();
      g.arc(x + 2.5, i === 2 ? 176.4 : 172.6, 1.9, 0, TAU);
      g.fill();
    }
    const screen = (x: number, w: number, draw: () => void) => {
      const back = glass(g, x + w / 2, 174.5, w / 2 - 2);
      g.beginPath();
      g.roundRect(x, 168, w, 13, 3);
      fill(g, light ? back : tone(0.04, ink.hull), 0.8);
      g.save();
      g.clip();
      draw();
      g.restore();
    };
    screen(1066, 46, () => {
      g.strokeStyle = asleep(1089, wash(ink.trace));
      g.lineWidth = 0.8;
      g.beginPath();
      for (let x = 0; x <= 46; x++) g.lineTo(1066 + x, 174.6 + Math.sin(x * 0.42) * 3 * Math.exp(-(((x - 25) / 14) ** 2)));
      g.stroke();
    });
    screen(1206, 58, () => {
      const q = seeded(4);
      for (let i = 0; i < 14; i++) {
        g.fillStyle = i < 9 ? asleep(1235, wash(ink.level, 0.76)) : tone(light ? 0.2 : 0.2, ink.hull);
        const h = 2 + q() * 7;
        g.fillRect(1209 + i * 3.9, 179.4 - h, 2.6, h);
      }
    });
    for (let i = 0; i < 6; i++) {
      const [x, y] = [1128 + (i % 3) * 9, 171 + Math.floor(i / 3) * 7];
      const isButton = i % 2 === 0;
      if (light && isButton && isLit(x + y)) glow(g, x + 3, y, 9, ink.behind, 0.8);
      g.beginPath();
      g.roundRect(x, y - 2.4, 6, 4.6, 1.4);
      fill(g, isButton ? asleep(x + y, wash([ink.coral, ink.mint, ink.warn][i / 2], 0.7)) : panel, 0.45);
    }
    for (const x of [1284, 1300]) gauge(g, x, 174, 6.4, x / 2000);
    stroke(g, [[1024, 175], [1050, 175]], 1.4, tone(light ? 0.34 : 0.32, ink.hull));
    g.beginPath();
    g.roundRect(1033, 170.6, 6, 8.8, 2);
    fill(g, shell, 0.6);
  };
  /** What makes it somebody's desk: a plant in a tin, and a mug. */
  const belongings = (g: Pen) => {
    g.beginPath();
    g.moveTo(1398, 146);
    g.lineTo(1400, 159);
    g.lineTo(1412, 159);
    g.lineTo(1414, 146);
    g.closePath();
    fill(g, wash(ink.coral, 0.8), 0.7);
    stroke(g, [[1398.4, 149], [1413.6, 149]], 0.5);
    g.beginPath();
    g.roundRect(1341, 149.4, 11, 11, [1, 1, 3, 3]);
    fill(g, shell, 0.7);
    stroke(g, [[1341.4, 153.4], [1351.6, 153.4]], 1.3, wash(ink.trace));
    g.strokeStyle = line;
    g.lineWidth = 1.3;
    g.beginPath();
    g.arc(1352.4, 154.6, 3, -1.3, 1.5);
    g.stroke();
  };
  const plant = (g: Pen, q: number) => {
    for (const [i, [a, l]] of [[-1.15, 16], [-0.62, 22], [-0.12, 26], [0.36, 23], [0.86, 18], [1.3, 12]].entries()) {
      const lean = a + Math.sin(q + i) * 0.03;
      const [x, y] = [1406 + i * 0.5 - 1.2, 146.6];
      const tip: P = [x + Math.sin(lean) * l, y - Math.cos(lean) * l];
      const turn = Math.atan2(tip[1] - y, tip[0] - x);
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(l * 0.3, -l * 0.17, l * 0.7, -l * 0.15, l, 0);
      g.bezierCurveTo(l * 0.7, l * 0.12, l * 0.3, l * 0.14, 0, 0);
      fill(g, wash(ink.leaf, 0.66 + (i % 3) * 0.12), 0.5);
      stroke(g, [[1, 0], [l * 0.9, 0]], 0.35);
      g.restore();
    }
  };

  const far = (c: Pen) => {
    if (light) stamp(c, sky([176, 196, 232], 0.72));
    // To the left the desk fades out, and the sky has to be gone before it.
    evening(c, [910, 1110]);
    stamp(
      c,
      aside((g) => {
        if (light) {
          nebula(g, 3, [[1320, 90, 190, 50, ink.coral, 0.026], [1060, 90, 170, 46, ink.violet, 0.03]]);
        } else {
          nebula(g, 3, [[1290, 70, 190, 80, ink.violet, 0.055], [1080, 96, 200, 60, ink.blue, 0.05], [1390, 120, 120, 40, ink.coral, 0.022], [1180, 40, 130, 44, ink.teal, 0.03]]);
          starfield(g);
        }
        course(g);
        WORLDS.forEach(([kind, x, y, R], i) => world(g, kind, x, y, R, isReached(i), i + 2));
        // Two moons of the garden world, outside the brackets that stand round it.
        world(g, "moon", 1376, 100, 3, isReached(4), 9);
        world(g, "ice", 1316, 134, 2.2, isReached(4), 10);
        below(g);
        fadeLeft(g, 820, 960);
      }),
    );
    stamp(
      c,
      aside((g) => {
        for (const [top, foot] of STRUTS) strut(g, top, foot, 9);
        // The top of the window.
        g.beginPath();
        g.moveTo(780, -2);
        g.lineTo(SCENE.sheet + 4, -2);
        g.lineTo(SCENE.sheet + 4, 6);
        g.lineTo(780, 6);
        g.closePath();
        fill(g, light ? tone(0.12, ink.hull) : tone(0.13, ink.hull), 0.8);
        for (let x = 900; x < 1440; x += 46) {
          g.fillStyle = tone(light ? 0.5 : 0.44, ink.hull);
          g.beginPath();
          g.arc(x, 2.2, 0.9, 0, TAU);
          g.fill();
        }
        desk(g);
        belongings(g);
        fadeLeft(g, 830, 990);
      }),
    );
  };

  /** Brackets round the world the reader is flying to, or round the one just reached. */
  const target = (g: Pen, q: number) => {
    const [kind, x, y, r] = WORLDS[Math.ceil(done / (STOPS + 1))];
    const R = r * (kind === "ringed" ? 1.45 : 1) + 2.4 + Math.sin(q * 2) * 0.8;
    g.strokeStyle = wash(ink.warn, 0.96);
    g.lineWidth = 1.2;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      g.beginPath();
      g.moveTo(x + sx * R, y + sy * (R - 4));
      g.lineTo(x + sx * R, y + sy * R);
      g.lineTo(x + sx * (R - 4), y + sy * R);
      g.stroke();
    }
  };
  /** A freighter, far off: a spine with boxes on it. */
  const freighter = (g: Pen, x: number, y: number, s: number) => {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    const jet = g.createLinearGradient(-44, 0, -15, 0);
    jet.addColorStop(0, `rgba(${ink.teal},0)`);
    jet.addColorStop(1, `rgba(${ink.teal},.75)`);
    g.fillStyle = jet;
    g.fillRect(-44, -0.9, 29, 1.8);
    stroke(g, [[-14, 0], [14, 0]], 1.1);
    [ink.coral, ink.amber, ink.blue, ink.mint].forEach((colour, i) => {
      g.beginPath();
      g.roundRect(-11 + i * 5.2, -3 + (i % 2) * 2.6, 4.6, 3.2, 0.5);
      fill(g, wash(colour, 0.8), 0.4);
    });
    g.beginPath();
    g.moveTo(10, -2.6);
    g.lineTo(15, -2);
    g.quadraticCurveTo(17.4, 0, 15, 2);
    g.lineTo(10, 2.6);
    g.closePath();
    fill(g, shell, 0.5);
    g.beginPath();
    g.rect(-15.6, -2.4, 3.4, 4.8);
    fill(g, dark, 0.5);
    g.restore();
  };

  const near = (g: Pen, t: number, moving: boolean) => {
    const q = (t / 12) * TAU;
    target(g, q);
    ship.station(g, 1200, 24, 0.74, q / 4);
    if (!own.traffic) {
      // Nobody passes.
    } else if (moving) {
      const u = (t / 24 + 0.3) % 1;
      g.save();
      // It passes behind the struts and the frame.
      g.beginPath();
      g.rect(880, 7, 560, 140);
      for (const [a, b] of STRUTS) {
        g.moveTo(a - 5, 0);
        g.lineTo(b - 7, DESK);
        g.lineTo(b + 7, DESK);
        g.lineTo(a + 5, 0);
        g.closePath();
      }
      g.clip("evenodd");
      g.globalAlpha = Math.min(1, u * 8, (1 - u) * 8);
      freighter(g, 900 + u * 560, 146 - u * 8 - Math.sin(u * Math.PI) * 6, 0.8);
      g.restore();
    } else freighter(g, 1190, 142, 0.8);
    plant(g, q * 2);
    // One lamp on the desk breathes; the sweep goes round the scope.
    lamp(g, 1149, 178, 1, ink.mint, 0.5 + 0.5 * Math.sin(q * 3));
    const [x, y, r] = [1424, 176, 9];
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    fill(g, light ? "#fff" : tone(0.05, ink.hull), 0.8);
    g.strokeStyle = wash(ink.trace, 0.5);
    g.lineWidth = 0.4;
    for (const k of [0.36, 0.7]) {
      g.beginPath();
      g.arc(x, y, r * k, 0, TAU);
      g.stroke();
    }
    const a = q * 3;
    stroke(g, [[x, y], [x + Math.cos(a) * (r - 1), y + Math.sin(a) * (r - 1)]], 0.8, wash(ink.trace));
    if (!light) glow(g, x + 3, y - 3, 4, ink.trace, 0.5 + 0.4 * Math.sin(a));
    // Steam from the mug.
    if (moving)
      for (let i = 0; i < 2; i++) {
        g.strokeStyle = white;
        g.globalAlpha = 0.4 + 0.2 * Math.sin(q * 3 + i * 2);
        g.lineWidth = 0.8;
        g.beginPath();
        for (let k = 0; k <= 8; k++) g.lineTo(1344.6 + i * 4 + Math.sin(k * 0.8 + q * 4 + i) * 1.1, 147 - k * 1.4);
        g.stroke();
      }
    g.globalAlpha = 1;
  };

  return { far, near };
}
