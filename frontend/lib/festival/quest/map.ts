import { ownOf } from "../../themeOptions";
import { SCENE, backdrop } from "../backdrop";
import { TAU, glow, haze, seeded, smooth, type Look, type Pen } from "../look";
import { EVENING_LAMP, twilight, type Airs } from "../twilight";
import { DIG } from "./alive";
import { icons, type Icons } from "./icons";

type P = readonly [number, number];
/** Where each stop of the journey stands on the sheet, in the order of `STOPS`, how large it is drawn, and how far below it the trail passes: over the bridge it goes behind the parapet. */
const PLACES: readonly (readonly [x: number, y: number, size?: number, below?: number])[] = [
  [1002, 158],
  [1040, 128],
  [1104, 112],
  [1081, 152, 0.9, -3],
  [1146, 164],
  [1186, 146],
  [1168, 108, 0.94],
  [1222, 172],
  [1258, 143],
  [1212, 82],
  [1268, 62],
  [1332, 52],
  [1316, 112],
  [1296, 172, 0.9],
  [1350, 164],
  [1398, 124, 1.06],
];
/** How the trail goes from each stop to the next: points between them that keep it off the drawings. */
const VIA: readonly P[][] = [[[1022, 152]], [[1062, 129], [1082, 120]], [[1122, 122], [1112, 133], [1084, 138], [1064, 143], [1065, 151]], [[1097, 152], [1112, 158], [1128, 166]], [[1166, 160]], [[1166, 138], [1156, 124]], [[1200, 119], [1213, 138], [1206, 162]], [[1240, 158]], [[1244, 118]], [[1238, 84]], [[1300, 68]], [[1340, 78]], [[1322, 136]], [[1322, 172]], [[1376, 156]]];

/** The stops with a window or a fire: village, mill, inn, watchtower, mine, camp, wizard and castle. */
const WITH_LIGHT = [0, 1, 5, 7, 9, 13, 14, 15];

/** Points along a smooth line through `points`. */
function through(points: readonly P[], steps = 12): P[] {
  const out: P[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const at = (n: 0 | 1) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3);
      out.push([at(0), at(1)]);
    }
  }
  return [...out, points[points.length - 1]];
}

const COAST: readonly P[] = [
  [1046, -20], [1030, 6], [1042, 26], [1022, 44], [1030, 62], [1008, 80], [1014, 98], [990, 112], [996, 130], [974, 144], [984, 160], [966, 176], [972, 196], [948, 214], [952, 250],
];

/** A lamp is held low over the map: the paper turns to honey, and by night to embers. */
const PARCHMENT: Airs = {
  dusk: {
    day: { top: [250, 214, 160], middle: [252, 206, 146], low: [246, 184, 120], strength: 0.42 },
    night: { top: [92, 66, 74], middle: [128, 84, 66], low: [168, 104, 66], strength: 0.3 },
  },
  dawn: {
    day: { top: [246, 222, 206], middle: [250, 226, 196], low: [252, 214, 168], strength: 0.4 },
    night: { top: [66, 76, 104], middle: [96, 92, 102], low: [150, 116, 96], strength: 0.3 },
  },
};

/** How far the reader has come: how many stops are in colour. The first one always is. */
export const stopsReached = (finished: number) => Math.min(PLACES.length, 1 + finished);

/** A map of a small country. Everything on it is there from the start as a thin outline; each finished post takes the trail one stop further and puts that stop in colour. */
export function questMap(look: Look, drawn: Icons = icons(look)) {
  const { light, tone, ground, hour } = look;
  const own = ownOf("quest", look);
  const { aside, stamp, fadeLeft, stars } = backdrop(look);
  const { wash: evening } = twilight(look, 236, PARCHMENT);
  const { ink, line, pencil, blank, wash, stroke, STOPS } = drawn;
  const W = SCENE.sheet;
  const reached = stopsReached(look.finished);
  const coast = through(COAST);
  /** One smooth line through every stop, cut into the stretch before each. It passes under the drawings. */
  const legs = PLACES.map(([x, y, , below = 4], i): P[] => (i ? [...VIA[i - 1], [x, y + below]] : [[x, y + below]]));
  const whole = through(legs.flat());
  const ends = legs.map((_, i) => (legs.slice(0, i + 1).flat().length - 1) * 12);
  const trail = legs.slice(1).map((_, i) => whole.slice(ends[i], ends[i + 1] + 1));

  const land = (g: Pen, shift = 0) => {
    g.beginPath();
    g.moveTo(W + 20, -20);
    coast.forEach(([x, y]) => g.lineTo(x - shift, y));
    g.lineTo(W + 20, 260);
    g.closePath();
  };

  const seaAndLand = (g: Pen) => {
    // The sea: a wash that is deepest at the shore, and the lines a map-maker draws along it.
    const deep = g.createLinearGradient(800, 0, 1040, 0);
    deep.addColorStop(0, ground);
    deep.addColorStop(1, tone(light ? 0.3 : 0.26, ink.sea));
    g.fillStyle = deep;
    g.fillRect(SCENE.left, 0, 360, 230);
    for (let i = 1; i < 5; i++) {
      g.strokeStyle = tone(light ? 0.6 : 0.52, ink.sea);
      g.globalAlpha = 0.72 - i * 0.14;
      g.lineWidth = 0.7;
      land(g, i * i * 0.9 + i * 2.4);
      g.stroke();
    }
    g.globalAlpha = 1;
    land(g);
    const soil = g.createLinearGradient(0, 0, 0, 240);
    soil.addColorStop(0, tone(light ? 0.42 : 0.34, ink.paper));
    soil.addColorStop(0.7, tone(light ? 0.36 : 0.3, ink.paper));
    soil.addColorStop(1, ground);
    g.fillStyle = soil;
    g.fill();
    g.save();
    g.clip();
    // Old paper is never one colour.
    const q = seeded(3);
    for (let i = 0; i < 26; i++) haze(g, 1000 + q() * 440, q() * 190, 22 + q() * 40, 12 + q() * 20, q(), tone(light ? 0.6 : 0.36, q() < 0.6 ? ink.paper : ink.leaf), 0.16);
    g.restore();
    // The sea keeps its blue and takes only a little of the colour.
    g.save();
    g.globalAlpha = 0.34;
    evening(g);
    g.globalAlpha = 1;
    land(g);
    g.clip();
    evening(g);
    g.restore();
    land(g);
    g.strokeStyle = line;
    g.lineWidth = 1.1;
    g.stroke();
  };

  /** The river, from the mountains under the bridge to the sea. */
  const river = (g: Pen) => {
    const course = through([[1194, 84], [1197, 96], [1188, 104]]).concat(through([[1150, 109], [1130, 134], [1106, 141], [1088, 148], [1079, 158], [1050, 172], [1010, 184], [968, 188]]));
    const split = 25;
    for (const part of [course.slice(0, split), course.slice(split)]) {
      for (const [width, colour] of [[4.6, tone(light ? 0.62 : 0.56, ink.line)], [3.4, tone(light ? 0.42 : 0.4, ink.sea)]] as const) {
        g.strokeStyle = colour;
        part.forEach((p, i) => {
          if (!i) return;
          g.lineWidth = width * (0.5 + (0.9 * i) / part.length);
          g.beginPath();
          g.moveTo(...part[i - 1]);
          g.lineTo(...p);
          g.stroke();
        });
      }
    }
  };

  /** Small marks that fill the country between the stops: tufts, dots of ploughed land, far hills. */
  const country = (g: Pen) => {
    const q = seeded(11);
    const marks: P[] = [[DIG.x, DIG.y], [DIG.x + 14, DIG.y]];
    const isFree = (x: number, y: number) => marks.every(([mx, my]) => Math.hypot(x - mx, y - my) > 12) && PLACES.every(([px, py, s = 1]) => Math.hypot((x - px) / 1.3, y - py + 8) > 20 * s) && trail.every((part) => part.every(([tx, ty]) => Math.hypot(x - tx, y - ty) > 7));
    const shore = (y: number) => coast.reduce((best, p) => (Math.abs(p[1] - y) < Math.abs(best[1] - y) ? p : best))[0];
    for (let i = 0; i < 700 && marks.length < 66; i++) {
      const y = 12 + q() * 180;
      const x = shore(y) + 14 + q() * (W - shore(y) - 18);
      const inRange = (x > 1170 && y < 84) || (x > 1060 && x < 1144 && y > 34 && y < 90);
      if (!isFree(x, y) || inRange) continue;
      marks.push([x, y]);
      const kind = q();
      if (kind < 0.5) for (const d of [-2, 0, 2]) stroke(g, [[x + d, y], [x + d * 1.5, y - 2.6 - q()]], false, 0.55);
      else if (kind < 0.62) drawn.pineTree(g, x, y, 8 + q() * 3, false);
      else if (kind < 0.74) drawn.roundTree(g, x, y, 2.4 + q() * 0.6, false, i);
      else if (kind < 0.84) drawn.hill(g, x, y, 16 + q() * 8, 4 + q() * 2, false);
      else {
        g.fillStyle = pencil;
        for (let k = 0; k < 5; k++) {
          g.beginPath();
          g.arc(x + (q() - 0.5) * 12, y + (q() - 0.5) * 5, 0.45, 0, TAU);
          g.fill();
        }
      }
    }
    // The range goes on behind the pass.
    for (const [x, y, w, h, s] of [[1236, 34, 40, 24, 61], [1296, 30, 36, 22, 62], [1378, 40, 44, 28, 63], [1420, 52, 44, 30, 64], [1186, 48, 30, 18, 65]]) drawn.mountain(g, x, y, w, h, false, s);
    // Fields and a flock above the mill.
    const field = (x: number, y: number, turn: number, w: number, h: number) => {
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.strokeStyle = pencil;
      g.lineWidth = 0.5;
      g.strokeRect(-w / 2, -h / 2, w, h);
      for (let i = 1; i < h / 2.4; i++) stroke(g, [[-w / 2 + 1, -h / 2 + i * 2.4], [w / 2 - 1, -h / 2 + i * 2.4]], false, 0.4);
      g.restore();
    };
    field(1078, 78, -0.14, 22, 12);
    field(1101, 71, 0.2, 18, 13);
    field(1080, 62, 0.06, 20, 11);
    for (const [x, y] of [[1118, 44], [1127, 47], [1122, 51], [1134, 43]] as const) {
      g.beginPath();
      g.ellipse(x, y, 3.4, 2.3, 0, 0, TAU);
      g.fillStyle = blank;
      g.fill();
      g.strokeStyle = pencil;
      g.lineWidth = 0.5;
      g.setLineDash([1.5, 0.6]);
      g.stroke();
      g.setLineDash([]);
      stroke(g, [[x - 1, y + 2], [x - 1, y + 3.6], [x - 1, y + 2], [x + 1.4, y + 2], [x + 1.4, y + 3.6]], false, 0.5);
      g.fillStyle = pencil;
      g.beginPath();
      g.ellipse(x - 3.6, y - 0.3, 1.2, 0.9, 0.3, 0, TAU);
      g.fill();
    }
  };

  const road = (g: Pen) => {
    trail.forEach((part, i) => {
      const walked = i + 1 < reached;
      g.strokeStyle = walked ? tone(light ? 0.88 : 0.9, ink.trail) : pencil;
      g.lineWidth = walked ? 1.7 : 1;
      g.setLineDash(walked ? [4, 3.4] : [2, 3.6]);
      g.beginPath();
      part.forEach((p) => g.lineTo(...p));
      g.stroke();
    });
    g.setLineDash([]);
  };

  /** The rose a map is read by, out at sea. */
  const rose = (g: Pen, x: number, y: number, R: number) => {
    g.save();
    g.translate(x, y);
    g.strokeStyle = tone(light ? 0.5 : 0.46, ink.line);
    g.lineWidth = 0.6;
    for (const r of [R * 0.62, R * 0.7]) {
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.stroke();
    }
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU;
      g.beginPath();
      g.moveTo(Math.cos(a) * R * 0.62, Math.sin(a) * R * 0.62);
      g.lineTo(Math.cos(a) * R * 0.7, Math.sin(a) * R * 0.7);
      g.stroke();
    }
    for (const [turn, length, colour] of [[Math.PI / 4, 0.6, ink.gold], [0, 1, ink.trail]] as const)
      for (let i = 0; i < 4; i++) {
        g.save();
        g.rotate(turn + (i * Math.PI) / 2);
        for (const s of [-1, 1]) {
          g.beginPath();
          g.moveTo(0, -R * length);
          g.lineTo(s * R * 0.13, -R * 0.13);
          g.lineTo(0, 0);
          g.closePath();
          g.fillStyle = s < 0 ? ground : wash(colour, 0.8);
          g.fill();
          g.strokeStyle = tone(light ? 0.7 : 0.62, ink.line);
          g.lineWidth = 0.5;
          g.stroke();
        }
        g.restore();
      }
    g.restore();
  };
  /** Rays run from the rose across the whole map, as on a sailor's chart. */
  const rays = (g: Pen, x: number, y: number) => {
    g.strokeStyle = tone(light ? 0.3 : 0.24, ink.line);
    g.lineWidth = 0.45;
    g.globalAlpha = 0.6;
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * 34, y + Math.sin(a) * 34);
      g.lineTo(x + Math.cos(a) * 640, y + Math.sin(a) * 640);
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  const waves = (g: Pen) => {
    const q = seeded(19);
    for (let i = 0; i < 46; i++) {
      const y = 10 + q() * 180;
      const x = 850 + q() * 130;
      if (Math.hypot(x - 936, y - 66) < 36) continue;
      g.globalAlpha = 0.3 + q() * 0.4;
      g.strokeStyle = tone(light ? 0.72 : 0.66, ink.sea);
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 2.4, y - 2.6, x + 4.8, y);
      g.quadraticCurveTo(x + 7.2, y - 2.6, x + 9.6, y);
      g.stroke();
    }
    g.globalAlpha = 1;
  };

  /** By night the map lies under a lamp, which stands where the reader is and lights the road behind them. On a light page only the windows and the fires shine. */
  const lamplight = (g: Pen) => {
    if (light) return WITH_LIGHT.filter((stop) => stop < reached).forEach((stop) => glow(g, PLACES[stop][0], PLACES[stop][1] - 6, 18, EVENING_LAMP, 0.3 * hour.lamps));
    g.save();
    g.globalCompositeOperation = "lighter";
    const pool = (x: number, y: number, r: number, alpha: number) => {
      const G = g.createRadialGradient(x, y, 0, x, y, r);
      for (const [at, k] of [[0, 1], [0.35, 0.72], [0.7, 0.24], [1, 0]]) G.addColorStop(at, `rgba(${ink.lamp},${alpha * k * hour.lamps})`);
      g.fillStyle = G;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    };
    const [x, y] = PLACES[reached - 1];
    pool(x + 40, y - 24, 210, 0.2);
    for (const [px, py] of PLACES.slice(0, reached)) pool(px, py - 8, 62, 0.16);
    g.restore();
  };

  const far = (c: Pen) => {
    if (!light) stars(c, 20);
    stamp(
      c,
      aside((g) => {
        seaAndLand(g);
        waves(g);
        if (own.rays) rays(g, 936, 66);
        rose(g, 936, 66, 30);
        river(g);
        country(g);
        road(g);
        // What stands lower on the map is nearer, and covers what is behind it.
        STOPS.map((draw, i) => ({ draw, place: PLACES[i], inked: i < reached }))
          .sort((a, b) => a.place[1] - b.place[1])
          .forEach(({ draw, place: [x, y, size = 1], inked }) => {
            g.save();
            g.translate(x, y);
            g.scale(size, size);
            draw(g, inked);
            g.restore();
          });
        lamplight(g);
        // Down where the tiles stand the map ends in the page.
        g.globalCompositeOperation = "destination-in";
        const down = g.createLinearGradient(0, 176, 0, 236);
        down.addColorStop(0, "#000");
        down.addColorStop(1, "transparent");
        g.fillStyle = down;
        g.fillRect(SCENE.left, 0, SCENE.width, SCENE.height);
        g.globalCompositeOperation = "source-over";
        fadeLeft(g, 800, 1000);
      }),
    );
  };

  const ship = (g: Pen, x: number, y: number, s: number, tilt: number) => {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    g.rotate(tilt);
    const sail = light ? "#fffdf4" : tone(0.74, [240, 228, 204]);
    g.beginPath();
    g.moveTo(-12, -4);
    g.quadraticCurveTo(-11, 2, -7, 3);
    g.lineTo(7, 3);
    g.quadraticCurveTo(12, 0, 14, -6);
    g.quadraticCurveTo(8, -3, 0, -3);
    g.closePath();
    drawn.paint(g, true, ink.wood, 0.84);
    stroke(g, [[-10.6, -0.6], [0, 0.4], [11, -1.6]], true, 0.4);
    for (const [mx, h, w] of [[-5, 17, 9], [4, 20, 11]]) {
      stroke(g, [[mx, -3], [mx, -h - 2]], true, 0.8);
      g.beginPath();
      g.moveTo(mx - w * 0.36, -h);
      g.quadraticCurveTo(mx + w * 0.2, -h - 0.8, mx + w * 0.5, -h);
      g.quadraticCurveTo(mx + w * 0.86, -h * 0.6, mx + w * 0.5, -5);
      g.lineTo(mx - w * 0.36, -5);
      g.quadraticCurveTo(mx + w * 0.02, -h * 0.55, mx - w * 0.36, -h);
      g.fillStyle = sail;
      g.fill();
      g.strokeStyle = line;
      g.lineWidth = 0.6;
      g.stroke();
      stroke(g, [[mx + w * 0.12, -h * 0.55], [mx + w * 0.72, -h * 0.55]], true, 0.35);
    }
    drawn.pennant(g, 4, -20, 4, true);
    g.restore();
    g.strokeStyle = tone(light ? 0.74 : 0.7, ink.sea);
    g.lineWidth = 0.8;
    for (const d of [-1, 1]) {
      g.beginPath();
      g.moveTo(x - 12 * s + d * 3, y + 5 * s + d);
      g.quadraticCurveTo(x + d * 3, y + 3 * s + d, x + 12 * s + d * 3, y + 5 * s + d);
      g.stroke();
    }
  };
  /** The old friend every sea on an old map has: three humps and a mild face. */
  const serpent = (g: Pen, x: number, y: number, up: number, q: number) => {
    if (up <= 0) return;
    g.save();
    g.beginPath();
    g.rect(x - 40, y - 40, 80, 40);
    g.clip();
    g.translate(x, y + (1 - up) * 20);
    g.lineWidth = 0.7;
    [[13, 7.4, 5.4], [25, 5.6, 4], [34, 3.6, 2.6]].forEach(([dx, r, h], i) => {
      const lift = Math.sin(q * 2 + i * 1.1) * 0.8;
      g.beginPath();
      g.ellipse(dx, 1 - lift, r, h + 3, 0, Math.PI, TAU);
      g.ellipse(dx, 1 - lift, r * 0.42, h * 0.62, 0, TAU, Math.PI, true);
      g.closePath();
      g.fillStyle = wash(ink.scale, 0.8);
      g.fill();
      g.strokeStyle = line;
      g.stroke();
    });
    g.beginPath();
    g.moveTo(1.6, 2);
    g.bezierCurveTo(3, -7, -1, -9, -1.6, -13);
    g.bezierCurveTo(-2, -17.6, -8.6, -17, -11.4, -13.8);
    g.quadraticCurveTo(-13, -11.6, -9.6, -11.2);
    g.lineTo(-6, -11);
    g.bezierCurveTo(-5.6, -7, -3.6, -4, -4.6, 2);
    g.closePath();
    g.fillStyle = wash(ink.scale, 0.8);
    g.fill();
    g.stroke();
    g.fillStyle = line;
    g.beginPath();
    g.arc(-6.4, -14, 0.7, 0, TAU);
    g.fill();
    stroke(g, [[-3.4, -16.4], [-2, -19]], true, 0.7);
    stroke(g, [[-5, -16.6], [-5, -19.2]], true, 0.7);
    g.restore();
    g.strokeStyle = tone(light ? 0.74 : 0.7, ink.sea);
    g.lineWidth = 0.7;
    g.globalAlpha = up;
    for (const [dx, w] of [[-2, 7], [13, 9], [25, 7]]) {
      g.beginPath();
      g.moveTo(x + dx - w, y + 0.6);
      g.quadraticCurveTo(x + dx, y - 1, x + dx + w, y + 0.6);
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  /** Where the reader is now. */
  const marker = (g: Pen, q: number) => {
    const [x, y] = PLACES[reached - 1];
    const at: P = [x + 13, y + 6];
    g.fillStyle = light ? "rgba(60,40,24,.24)" : "rgba(0,0,0,.4)";
    g.beginPath();
    g.ellipse(at[0], at[1], 3.6, 1.3, 0, 0, TAU);
    g.fill();
    stroke(g, [at, [at[0], at[1] - 19]], true, 1.1);
    const wave = Math.sin(q * 2) * 0.9;
    g.beginPath();
    g.moveTo(at[0], at[1] - 19);
    g.bezierCurveTo(at[0] + 4, at[1] - 21 + wave, at[0] + 7, at[1] - 17 - wave, at[0] + 11.6, at[1] - 18.6 + wave);
    g.lineTo(at[0] + 8.8, at[1] - 15.4 + wave * 0.6);
    g.lineTo(at[0] + 11.2, at[1] - 12 + wave);
    g.bezierCurveTo(at[0] + 7, at[1] - 10.6 - wave, at[0] + 4, at[1] - 14 + wave, at[0], at[1] - 12);
    g.closePath();
    drawn.paint(g, true, ink.trail, 0.92, 0.7);
  };

  const near = (g: Pen, t: number, moving: boolean) => {
    const q = (t / 12) * TAU;
    ship(g, 914 + Math.sin(q) * 5, 134 + Math.sin(q * 2) * 0.7, 0.86, Math.sin(q * 2 + 0.6) * 0.03);
    if (own.serpent) serpent(g, 984, 40, moving ? smooth(Math.sin(q - 0.9) * 1.6 + 0.5) : 1, q);
    const [mx, my] = PLACES[1];
    g.save();
    g.translate(mx, my);
    drawn.sails(g, 0.3 + (moving ? (t / 12) * (TAU / 2) : 0), reached > 1);
    g.restore();
    const [dx, dy] = PLACES[11];
    g.save();
    g.translate(dx + 4, dy - 14);
    drawn.dragon(g, 0.5 - 0.5 * Math.cos(q * 3), reached > 11);
    g.restore();
    marker(g, q);
    if (!moving) return;
    // Smoke from the inn, once there is somebody in it.
    if (reached > 5) {
      const [ix, iy] = PLACES[5];
      for (let i = 0; i < 5; i++) {
        const u = (t / 6 + i / 5) % 1;
        g.globalAlpha = Math.sin(u * Math.PI) * (light ? 0.5 : 0.36);
        g.strokeStyle = line;
        g.lineWidth = 0.6;
        g.beginPath();
        g.arc(ix + 6 + Math.sin(u * 5) * 2 + u * 4, iy - 15 - u * 15, 1 + u * 2.6, 0.4, 5);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    // Three gulls over the harbour.
    g.strokeStyle = line;
    g.lineWidth = 0.7;
    for (let i = 0; i < 3; i++) {
      const u = (t / 12 + i * 0.05) % 1;
      const x = 1060 - u * 130 + i * 6;
      const y = 92 - Math.sin(u * Math.PI) * 16 + i * 6;
      const flap = Math.sin(q * 12 + i * 2) * 1.6;
      g.globalAlpha = Math.min(1, Math.sin(u * Math.PI) * 4) * 0.8;
      g.beginPath();
      g.moveTo(x - 4, y - flap);
      g.quadraticCurveTo(x - 1.6, y - 2, x, y);
      g.quadraticCurveTo(x + 1.6, y - 2, x + 4, y - flap);
      g.stroke();
    }
    g.globalAlpha = 1;
  };

  return { far, near };
}
