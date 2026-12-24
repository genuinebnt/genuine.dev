import { ownOf } from "../../themeOptions";
import { backdrop } from "../backdrop";
import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { EVENING_LAMP, twilight } from "../twilight";
import { fadeScene } from "../world";
import type { TinyBuildings } from "./buildings";
import type { TinyThings } from "./things";

/** How many flats in the long house wait for somebody: one for each finished post. */
export const FLATS = 16;
const FAN = [1238, 55, 47] as const;

/** Home: the square in front of the shop, and the road out of town. */
export function square(look: Look, things: TinyThings, buildings: TinyBuildings) {
  const { light, tone, finished, hour, isLit } = look;
  const own = ownOf("tiny", look);
  const { ink, pens, dark, white, far, edge, pane, block, cut, silk, ledLamp, bench, sweeper, cart, waiting, walker } = things;
  const { tower, terraces, fan, blades, shop } = buildings;
  const { wash, form, draw, disc, plate, at, lamp, fall, label, dayNight } = pens;
  const { aside, stamp, fadeLeft } = backdrop(look);
  const { wash: evening } = twilight(look, 112);

  /** One vanishing point for everything: `s` is how tall a person is at a distance, and the eye is this many people up. */
  const [VX, H, EYE, FOCAL] = [1246, 106, 3.6, 320];
  const spot = (X: number, z: number): readonly [number, number] => [VX + (X * FOCAL) / z, H + (EYE * FOCAL) / z];
  /** A flat band on the ground along points given from above, so that its bends and widths are true. */
  const band = (g: Pen, points: readonly (readonly [number, number])[], w: number, colour: string | CanvasGradient) => {
    const sides: [number, number][][] = [[], []];
    points.forEach(([X, z], i) => {
      const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
      const unit = ([x1, z1]: readonly number[], [x2, z2]: readonly number[]) => {
        const d = Math.hypot(x2 - x1, z2 - z1) || 1;
        return [(x2 - x1) / d, (z2 - z1) / d];
      };
      const [p, q] = [i ? unit(a, [X, z]) : unit([X, z], b), i < points.length - 1 ? unit([X, z], b) : unit(a, [X, z])];
      const [tx, tz] = unit([0, 0], [p[0] + q[0], p[1] + q[1]]);
      const reach = w / 2 / Math.max(0.5, tx * p[0] + tz * p[1]);
      sides[0].push([X - tz * reach, z + tx * reach]);
      sides[1].push([X + tz * reach, z - tx * reach]);
    });
    g.beginPath();
    for (const [X, z] of [...sides[0], ...sides[1].reverse()]) g.lineTo(...spot(X, z));
    g.closePath();
    g.fillStyle = colour;
    g.fill();
  };
  /** Draws flat on the board, in people, with the pen at X, z. */
  const onBoard = (g: Pen, X: number, z: number, content: () => void) => {
    const [x, y] = spot(X, z);
    g.save();
    g.transform(FOCAL / z, 0, (0.16 * X * FOCAL) / z / z, (EYE * FOCAL) / z / z, x, y);
    content();
    g.restore();
  };

  const moved = Math.min(FLATS, finished);
  /** Which of its windows light up, in the order people move in: chip, floor and door. */
  const DOORS = [[0, 2, 1], [1, 1, 2], [0, 4, 3], [2, 3, 0], [1, 3, 0], [0, 0, 2], [2, 0, 1], [1, 4, 1], [0, 3, 0], [1, 0, 3], [2, 2, 2], [0, 1, 3], [1, 2, 1], [2, 4, 0], [0, 2, 3], [1, 4, 3]] as const;
  /** A memory stick in its slot: a long house of flats. Goes on to the right, past the page. A person is 6. */
  const flats = (g: Pen, x: number, foot: number) => {
    const k = 0.84;
    const [top, slot] = [foot - 80, foot - 14.6];
    const board = `M${x + 160} ${top}L${x + 3} ${top}Q${x} ${top} ${x} ${top + 3}L${x} ${top + 27}A3.4 3.4 0 0 1 ${x} ${top + 34}L${x} ${slot + 3}L${x + 160} ${slot + 3}Z`;
    cut(g, board, fall(g, top, slot, far(ink.dimm, k, 0.66), far(ink.dimm, k, 0.9)), k, 0.6);
    const q = seeded(8);
    for (let i = 0; i < 4; i++) {
      const u = x + 9 + i * 35;
      block(g, u, top + 6, 29, 43, 0.8, far(ink.slate, k, 0.9), k, 0.5);
      disc(g, u + 3, top + 9.2, 0.9, far(ink.cream, k, 0.6), 0);
      for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) {
        const [a, b] = [u + 4 + c * 6, top + 12 + r * 7.2];
        const since = DOORS.findIndex(([chip, floor, door]) => chip === i && floor === r && door === c);
        const lives = since >= 0 && since < moved;
        const place = i * 31 + r * 11 + c * 5;
        const isIn = lives || (since < 0 && q() < 0.24);
        block(g, a, b, 3.4, 4.2, 0.2, lives && light && !isLit(place) ? tone(0.8, ink.yellow) : pane(k, isIn, place), k, 0.35);
        if (lives) plate(g, a - 0.5, b + 3.4, 4.4, 1.5, 0.3, far([ink.red, ink.gold, ink.mask][since % 3], k, 0.95), 0);
      }
      for (let c = 0; c < 5; c++) plate(g, u + 2 + c * 5.4, top + 51.4, 3, 1.8, 0.2, far(c % 2 ? ink.gold : ink.cream, k, 0.8), 0);
    }
    for (let u = x + 4; u < x + 140; u += 4.2) {
      plate(g, u, slot - 10.4, 2.9, 12, 0.6, light ? "#dba94a" : tone(0.72, [232, 184, 92]), 0);
      plate(g, u + 0.5, slot - 9.6, 0.8, 10, 0.3, light ? "#f2d791" : tone(0.86, [246, 214, 142]), 0);
    }
    // The slot is the ground floor; the latch at its end holds the whole house.
    block(g, x - 5, slot, 170, 14.6, 0.8, far(light ? ink.cream : ink.tin, k, dayNight(0.9, 0.42)), k, 0.6);
    draw(g, `M${x - 5} ${slot + 3.4}l170 0`, 0.4, edge(k * 0.8));
    cut(g, `M${x - 8} ${foot}L${x - 8} ${slot - 14}C${x - 8} ${slot - 20} ${x - 5} ${slot - 22} ${x + 1} ${slot - 23}L${x + 1} ${slot - 18}C${x - 1.6} ${slot - 17} ${x - 2} ${slot - 15} ${x - 2} ${slot - 12}L${x - 2} ${foot}Z`, far(light ? ink.cream : ink.tin, k, dayNight(0.7, 0.6)), k, 0.55);
    for (const u of [x + 10, x + 62, x + 104]) {
      block(g, u, foot - 8, 5.4, 8, 0.4, pane(k, true, u), k, 0.45);
      draw(g, `M${u + 2.7} ${foot - 8}l0 8`, 0.35, edge(k));
    }
    for (const u of [x + 21, x + 51]) plate(g, u, top - 4, 1.2, 4.4, 0, far(ink.line, k, 0.9), 0);
    block(g, x + 15, top - 12, 42, 9, 0.8, light ? "#fffdf6" : tone(0.8, ink.lamp), k, 0.5);
    label(g, moved < FLATS ? "vacancy" : "no vacancy", x + 36, top - 7.4, 5.8, light ? tone(0.86, ink.red) : "#4a2018", "700 {} ui-monospace, monospace");
  };

  /** The rest of the town, too far off for doors. */
  const skyline = (g: Pen) => {
    const k = 0.42;
    const y = 116;
    const roof = (x: number, w: number, h: number, colour: Rgb, own = 0.8) => block(g, x, y - h, w, h + 3, 0.6, far(colour, k, own), k, 0.4);
    const can = (x: number, r: number, h: number, colour: Rgb) => {
      const d = `M${x - r} ${y + 3}L${x - r} ${y - h}Q${x} ${y - h - r * 0.4} ${x + r} ${y - h}L${x + r} ${y + 3}Z`;
      cut(g, d, far(colour, k, 0.72), k, 0.4);
      plate(g, x + r * 0.4, y - h + 0.6, r * 0.32, h, 0, far(ink.cream, k, 0.6), 0);
      draw(g, `M${x - r} ${y - 2}l${r * 2} 0`, 0.35, edge(k));
    };
    can(1196, 5, 20, ink.blue);
    can(1207, 4, 14, ink.blue);
    roof(1212, 26, 7, ink.slate);
    // A coil on its ring.
    disc(g, 1246, y - 7, 9, far(ink.copper, k, 0.8), 0);
    g.strokeStyle = edge(k);
    g.lineWidth = 0.4;
    g.stroke();
    for (let i = 0; i < 18; i++) at(g, 1246, y - 7, 1, () => draw(g, "M0-4L0-9", 0.5, edge(k)), (i / 18) * TAU);
    disc(g, 1246, y - 7, 3.8, tone(light ? 0.18 : 0.12, ink.sky), 0);
    roof(1262, 15, 11, ink.plum, 0.6);
    can(1286, 6, 26, ink.plum);
    can(1299, 4.4, 17, ink.plum);
    for (let i = 0; i < 8; i++) plate(g, 1172 + i * 2.6, y - 12 - (i > 2 ? 5 : 0), 1.3, 18, 0, far(ink.tin, k, 0.9), 0);
    const q = seeded(4);
    for (const [x, w, v] of [[1214, 22, 5], [1264, 11, 8], [1264, 11, 4]]) for (let u = 0; u < w; u += 2.6) if (q() < 0.7) plate(g, x + u, y - v, 1.1, 1.4, 0, pane(k + 0.1, q() < 0.6, x + u + v), 0);
  };

  /** A small outline chip, low enough to see its roof from here. Middle of its front foot at X, z. */
  const lowHouse = (g: Pen, X: number, z: number, w: number, deep: number, h: number, k: number, name: string, legs: number) => {
    const p = (dx: number, dz: number, up: number) => {
      const s = FOCAL / (z + dz);
      return `${(VX + (X + dx) * s).toFixed(1)} ${(H + (EYE - up) * s).toFixed(1)}`;
    };
    const s = FOCAL / z;
    const [x, y] = spot(X, z);
    haze(g, x, y + 1, w * s * 0.56, 3, 0, tone(light ? 0.8 : 0, ink.mask), 0.4);
    cut(g, `M${p(-w / 2, 0, h)}L${p(-w / 2, deep, h)}L${p(w / 2, deep, h)}L${p(w / 2, 0, h)}Z`, far(ink.slate, k, dayNight(0.6, 0.66)), k, 0.45);
    const top = FOCAL / (z + deep * 0.62);
    disc(g, VX + (X - w / 2 + 1) * top, H + (EYE - h) * top, top * 0.34, far(ink.cream, k, 0.66), 0, top * 0.1);
    block(g, x - (w / 2) * s, y - h * s, w * s, (h - 0.2) * s, 0.5, far(ink.slate, k, dayNight(0.88, 0.5)), k, 0.5);
    const q = seeded(Math.round(X * 7 + z));
    for (let i = 0; i < legs; i++) {
      const u = x + ((i + 0.5) / legs - 0.5) * w * s;
      const half = s * 0.2;
      const gap = (w * s) / legs;
      const v = y - h * s * 0.8;
      if (i < legs - 1) {
        const door = i === Math.floor(legs / 2) - 1;
        block(g, u + gap / 2 - s * 0.3, door ? y - s * 1.15 : v, s * 0.6, door ? s * 1.15 : s * 0.5, 0.2, pane(k, door || q() < 0.7, u), k, 0.35);
      }
      cut(g, `M${u - half} ${y - h * s * 0.55}l${half * 2} 0l0 ${h * s * 0.55}l${half * 0.8} ${s * 0.12}l${-half * 3.6} 0l${half * 0.8} ${-s * 0.12}Z`, far(ink.tin, k, 0.9), k, 0.35);
    }
    if (name) label(g, name, x + w * s * 0.42, y - h * s * 0.8, s * 0.42, far(ink.cream, k, 0.9));
  };

  const home = (g: Pen) =>
    stamp(
      g,
      aside((c) => {
        // The air in the case, and the back wall with its vents.
        c.fillStyle = light ? fall(c, 0, 118, tone(0.36, ink.sky), tone(0.22, ink.sky), tone(0.34, ink.air)) : fall(c, 0, 118, tone(0.08, ink.sky), tone(0.13, ink.sky), tone(0.26, ink.air));
        c.fillRect(700, 0, 744, 122);
        evening(c);
        const slots = (x1: number, n: number, colour = light ? "rgba(255,255,255,.6)" : tone(0.24, ink.sky)) => {
          for (let r = 0; r < 4; r++) for (let i = 0; i < n; i++) plate(c, x1 + i * 5 + (r % 2) * 2.5, 9 + r * 6.4, 2.2, 5, 1.1, colour, 0);
        };
        slots(902, 14);
        slots(992, 14);
        slots(1082, 14);
        slots(1318, 14);
        slots(1408, 14);
        // No sky is seen from in here: what tells the time of day is the light that falls in through the vents.
        const beams = (colour: Rgb, alpha: number, lean: number, { soft = 1, end = 1 } = {}) => {
          for (const [x, w] of [[902, 70], [992, 70], [1318, 70]])
            // One inside the other, so that the edge is soft.
            for (let i = 0; i < soft; i++) {
              const inset = (i / soft) * w * 0.45;
              const beam = c.createLinearGradient(x, 26, x + lean, 122);
              beam.addColorStop(0, `rgba(${colour},0)`);
              beam.addColorStop(0.2, `rgba(${colour},${alpha / soft})`);
              beam.addColorStop(end, `rgba(${colour},0)`);
              c.fillStyle = beam;
              c.beginPath();
              for (const [a, b] of [[x + inset, 26], [x + w - inset, 26], [x + w + lean + 14 - inset * 1.4, 122], [x + lean - 10 + inset * 1.4, 122]]) c.lineTo(a, b);
              c.fill();
            }
        };
        const sun: Rgb = hour.rising ? [255, 214, 150] : [255, 156, 74];
        if (light) beams([255, 255, 255], 0.4 * (1 - hour.warm), 60);
        if (hour.warm) {
          c.save();
          c.globalAlpha = hour.warm;
          slots(902, 14, tone(1, sun));
          slots(992, 14, tone(1, sun));
          slots(1318, 14, tone(1, sun));
          c.restore();
          beams(sun, (light ? (hour.rising ? 0.8 : 0.5) : 0.42) * hour.warm, hour.rising ? 24 : 150, { soft: 6, end: hour.rising ? 1 : 0.76 });
        }
        fan(c, ...FAN);
        if (hour.warm) {
          const [x, y, R] = FAN;
          glow(c, x, y, R * (light ? 2.1 : 1.5), sun, (light ? 0.75 : 0.4) * hour.warm);
        }

        // The board.
        c.fillStyle = light ? fall(c, 108, 190, tone(0.32, ink.near), tone(0.52, ink.near), tone(0.68, ink.near)) : fall(c, 108, 190, tone(0.3, ink.board), tone(0.26, ink.board), tone(0.2, ink.board));
        c.fillRect(700, 110, 744, 140);
        skyline(c);
        haze(c, 1230, 113, 280, 8, 0, tone(light ? 0.26 : 0.3, ink.air), light ? 0.75 : 0.4);

        const trace = tone(light ? 0.5 : 0.34, light ? ink.trace : ink.mask);
        for (let i = 0; i < 6; i++) band(c, [[-26 - i * 0.9, 24 + i * 0.36], [-15 - i * 0.9, 35 + i * 0.36], [-15 - i * 0.9, 58 + i * 0.36], [-9 - i * 0.9, 64 + i * 0.36], [-9 - i * 0.9, 190]], 0.36, trace);
        // Bare copper, broad: it joins the legs of one building to those of the next.
        const [copper, rim] = [tone(light ? 0.62 : 0.46, ink.copper), tone(light ? 0.8 : 0.2, light ? [176, 116, 76] : ink.copper)];
        const track = (points: readonly (readonly [number, number])[], w = 0.62) => (band(c, points, w + 0.1, rim), band(c, points, w, copper));
        for (let i = 0; i < 4; i++) track([[-5.54 + i * 1.12, 11], [-5.54 + i * 1.12, 20.6 - i * 0.46], [-3.34 + i * 1.12, 22.8 - i * 0.46], [-3.34 + i * 1.12, 45.6]]);
        track([[-8.76, 11], [-8.76, 34.6], [-10, 35.9], [-10, 38]]);
        track([[-10.55, 11], [-10.55, 19]]);
        for (let i = 0; i < 3; i++) track([[15.6 + i * 1.2, 12], [15.6 + i * 1.2, 25 + i * 0.5], [12.6 + i * 1.2, 28 + i * 0.5], [12.6 + i * 1.2, 45.6]]);
        for (const [X, z] of [[-3.34, 33], [-5.94, 28.8], [7.4, 27], [-1.1, 36]]) onBoard(c, X, z, () => {
          disc(c, 0, 0, 0.62, far(ink.tin, 0.9, 0.8), 0);
          disc(c, 0, 0, 0.3, tone(light ? 0.72 : 0.1, light ? ink.mask : ink.slate), 0);
        });

        // The ribbon cable: the road out of town. Its first wire is red, as on any ribbon cable.
        const road = [2.3, 5.9] as const;
        const lanes = 9;
        const wide = (road[1] - road[0]) / lanes;
        const shadow = tone(light ? 0.72 : 0.05, ink.mask);
        band(c, [[road[1] + 0.08, 9], [road[1] + 0.08, 200]], 0.3, shadow);
        for (let i = 0; i < lanes; i++) {
          const X = road[0] + (i + 0.5) * wide;
          band(c, [[X, 9], [X, 210]], wide, i === 0 ? tone(light ? 0.6 : 0.44, ink.red) : tone(light ? 0.42 : 0.3, ink.tin));
          band(c, [[X - wide * 0.1, 9], [X - wide * 0.1, 120]], wide * 0.44, i === 0 ? tone(light ? 0.42 : 0.54, ink.red) : tone(light ? 0.22 : 0.38, ink.tin));
        }

        // Half way: terraces, two towers, the flats.
        terraces(c, 1006, 129, 2.1, [[3, 28], [4, 42], [6, 58], [3, 46], [3, 30]], 0.64, 5.6);
        tower(c, 1105, 131, 16.5, 62, ink.plum, 0.74, 6.6, "470µF", 3);
        haze(c, 1080, 130, 100, 7, 0, tone(light ? 0.36 : 0.3, light ? ink.air : ink.board), 0.5);
        tower(c, 1158, 136, 18.6, 88, ink.blue, 0.86, 8, "1000µF 16V", 12);
        lowHouse(c, -1.1, 46, 5.6, 6, 1.5, 0.82, "", 5);
        flats(c, 1331, 131);
        if (!light) (haze(c, 1390, 134, 90, 5, 0, tone(0.7, ink.lamp), 0.2 * hour.lamps), haze(c, 1153, 139, 26, 4, 0, tone(0.7, ink.lamp), 0.24 * hour.lamps));

        walker(c, 1199, 146, 0.55, ink.plum, 0.85);
        ledLamp(c, 1313, 145, 0.52, 0.84);

        // The square.
        shop(c, 1000, 166, 0.83);
        onBoard(c, -12.4, 16.9, () => {
          c.scale(1, 2.3);
          label(c, "U3", 0, 0, 1.6, silk(0.95), "700 {} ui-sans-serif, sans-serif");
        });
        onBoard(c, -14.6, 17.6, () => disc(c, 0, 0, 0.32, silk(0.9), 0));
        ledLamp(c, 1129.6, 164, 0.8);

        // The bus stop.
        at(c, 1371, 168, 0.86, () => {
          haze(c, 34, 1, 44, 4, 0, tone(light ? 0.8 : 0.1, ink.mask), 0.4);
          plate(c, 2, -45, 62, 41, 0.6, light ? "rgba(236,246,250,.55)" : "rgba(120,150,190,.16)", 0.55);
          draw(c, "M22.6-45L22.6-4M43.4-45L43.4-4", 0.45);
          draw(c, "M7-22L15-34M27-20L38-37", 0.6, light ? "rgba(255,255,255,.95)" : "rgba(220,230,250,.2)");
          // A timetable.
          plate(c, 47, -37, 12, 15, 0.6, white, 0.45);
          draw(c, "M49-33.4l8 0M49-30.6l6 0M49-27.8l8 0M49-25l5 0", 0.45);
          for (const u of [1, 62]) plate(c, u, -46, 2.6, 46, 0.3, wash(ink.tin, 0.95), 0.5);
          plate(c, -4, -50, 74, 4.6, 1, wash(ink.dimm, 0.82), 0.65);
          if (isLit(1371)) {
            plate(c, 14, -45.4, 38, 1.4, 0.6, light ? "#ffc65e" : "#fff0cc", 0);
            // The roof keeps its light in.
            c.save();
            c.beginPath();
            c.rect(3, -45.4, 60, 50);
            c.clip();
            glow(c, 33, -42, 34, light ? EVENING_LAMP : ink.lamp, light ? 0.6 : 0.36);
            c.restore();
          }
          bench(c, 9, 0, 34, "472");
          waiting(c, 33, 1.6, 0.98);
          // The post.
          plate(c, -24.2, -56, 2.4, 56, 0.4, wash(ink.tin, 0.95), 0.5);
          cut(c, "M-27.4 1C-25.2 .4-24.6-1-24.4-3L-21.6-3C-21.4-1-20.8 .4-18.6 1Z", wash(ink.tin, 0.7), 1, 0.45);
          plate(c, -39, -63, 32, 13.4, 2, wash(ink.dimm, 0.95), 0.65);
          label(c, "BUS 64", -23, -56.3, 7.2, white, "700 {} ui-monospace, monospace");
        });
        onBoard(c, 9, 16.7, () => {
          c.scale(1, 2.3);
          label(c, "R7", 0, 0, 1.4, silk(0.95), "700 {} ui-sans-serif, sans-serif");
        });

        // Who keeps the place clean.
        for (const [x, w] of [[1200, 17], [1229, 10]]) haze(c, x, 180, w, 2, 0, tone(light ? 0.86 : 0.04, ink.mask), 0.5);
        cart(c, 1200, 180, 1);
        sweeper(c, 1230, 180, 1.02);
        for (const [dx, dy, r] of [[1250, 179, 2.2], [1253.6, 179.4, 1.7], [1256, 178.8, 1.2], [1248, 180.2, 1.4]]) disc(c, dx, dy, r, wash(ink.dust, 0.56), 0.3, r * 0.7);
        fadeScene(c, fadeLeft);
      }),
    );

  /** The 64, `z` away on the road. Its lamps come first. */
  const bus = (g: Pen, z: number) => {
    const [x, y] = spot(3.9, z);
    at(g, x, y, 16.1 / z, () => {
      const hasLamps = isLit(64);
      if (hasLamps) (glow(g, 0, -10, 40, light ? EVENING_LAMP : ink.lamp, light ? 0.5 : 0.3), haze(g, 0, 5, 26, 6, 0, tone(0.7, ink.lamp), 0.34));
      if (light) haze(g, 0, 0, 20, 3.4, 0, tone(0.5, ink.line), 0.5);
      for (const dx of [-14, 9]) plate(g, dx, -4, 5, 5, 1, dark, 0.4);
      form(g, "M-17-2L-17-34C-17-38-14-40-10-40L10-40C14-40 17-38 17-34L17-2Z", wash(ink.red, 0.72), 0.9);
      plate(g, -14, -29, 28, 15, 1.4, hasLamps ? (light ? "#ffd486" : tone(0.7, ink.lamp)) : tone(light ? 0.26 : 0.2, ink.sky), 0.8);
      draw(g, "M0-29L0-14", 0.8);
      plate(g, -8, -37.4, 16, 7, 1, dark, 0.6);
      label(g, "64", 0, -33.8, 6.6, light ? "#ffe9b8" : "#ffe2a0", "700 {} ui-monospace, monospace");
      plate(g, -17.6, -7, 35.2, 3, 0.8, wash(ink.tin, 0.9), 0.6);
      for (const dx of [-12, 12]) lamp(g, dx, -10, 1.8, light ? ink.cream : ink.lamp, 1, 14);
    });
  };
  const move = (g: Pen, t: number, period: number, moving: boolean) => {
    const turn = t / period;
    blades(g, ...FAN, moving && own.fans ? turn * TAU * 4 : 0);
    if (!own.traffic) return;
    // The 64 comes twice a round: from far down the road, past the square, and out of sight.
    const u = moving ? ((turn * 2 + 0.3) % 1) / 0.66 : 0.62;
    if (u >= 1) return;
    const z = 1 / (0.0075 + 0.055 * u ** 1.6);
    g.globalAlpha = Math.min(1, u * 9, (1 - u) * 7);
    bus(g, z);
    g.globalAlpha = 1;
  };
  return { still: home, move };
}
