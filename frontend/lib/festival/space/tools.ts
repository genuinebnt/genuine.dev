import { TAU, seeded, smooth, type Look, type Pen } from "../look";
import { WELCOME, assistantStar, thinningOut } from "../onTools";
import { at, fill as fillPath, line as linePath } from "../pen";
import { passed, places, traveller } from "../strip";
import { THIN, isCorner, nightStars, type WorldTools } from "../worldTools";
import type { Craft } from "./craft";
import { planets, type World } from "./planets";

/** Seconds the small moon round the assistant's star takes. */
const ORBIT = 2.4;
/** Where the tall ship and the dish stand, a long way from the garden. */
const [SHIP, DISH] = [-306, -616];
/** The world with rings over the Articles title: where, and how large. */
const RINGED = { x: -20, y: -88, size: 9 };
/** The worlds a series' parts go past. */
const ON_THE_WAY: readonly World[] = ["moon", "ocean", "desert", "garden", "ice"];

/** Space opera on the pages beyond Home and on the site's own tools: a small base on a quiet moon. */
export function spaceTools(look: Look, ship: Craft): WorldTools {
  const { light, tone, ground } = look;
  const { ink, line, panel, wash, stroke, poly, fill, lamp, shuttle, dish, rover, dome, astronaut, rocket } = ship;
  const { world, outline } = planets(look);
  const dust = light ? ink.sand : ink.hull;

  /** The top of the ground: low, and never quite even. */
  const rise = (x: number) => Math.sin(x * 0.031 + 1) * 0.9 + Math.sin(x * 0.012) * 1.1;
  const crater = (g: Pen, x: number, y: number, r: number) => {
    g.fillStyle = tone(light ? 0.62 : 0.2, dust);
    g.beginPath();
    g.ellipse(x, y, r, r * 0.22, 0, 0, TAU);
    g.fill();
    g.strokeStyle = tone(light ? 0.3 : 0.6, dust);
    g.lineWidth = 0.7;
    g.beginPath();
    g.ellipse(x, y, r, r * 0.22, 0, Math.PI * 0.05, Math.PI * 0.95);
    g.stroke();
  };
  const boulder = (g: Pen, x: number, y: number, r: number) => {
    poly(g, [[x - r, y], [x - r * 0.8, y - r * 0.7], [x - r * 0.1, y - r * 1.1], [x + r * 0.7, y - r * 0.8], [x + r, y]], tone(light ? 0.5 : 0.36, dust), 0.5);
    stroke(g, [[x - r * 0.1, y - r * 1.1], [x + r * 0.1, y - r * 0.4], [x + r * 0.5, y]], 0.4);
  };
  const ridge = (g: Pen, x: number, w: number, y: number, high: number, seed: number, colour: string) => {
    const q = seeded(seed);
    const [a, b, c] = [q() * 6, q() * 6, q() * 6];
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(x, y + 1);
    for (let at = x; at <= x + w; at += 3) {
      const u = (at - x) / w;
      const k = smooth(u * 5) * smooth((1 - u) * 5);
      const jag = (0.72 + 0.4 * Math.sin(at * 0.0067 + b * 2)) * (0.56 + 0.24 * Math.sin(at * 0.021 + a) + 0.16 * Math.sin(at * 0.057 + b) + 0.07 * Math.sin(at * 0.19 + c));
      g.lineTo(at, y - high * k * jag);
    }
    g.lineTo(x + w, y + 1);
    g.fill();
  };
  const moon = (g: Pen, x: number, w: number, y: number, high: number, seed: number) => {
    ridge(g, x, w, y, high, seed, tone(light ? 0.14 : 0.13, ink.violet));
    ridge(g, x, w, y, high * 0.6, seed + 5, tone(light ? 0.24 : 0.2, ink.hull));
    g.fillStyle = thinningOut(g, x, w, dust, light ? 0.8 : 0.46, 0.1);
    g.beginPath();
    g.moveTo(x, y + 1.4);
    for (let at = x; at <= x + w; at += 4) g.lineTo(at, y - 2 - rise(at) * 0.7);
    g.lineTo(x + w, y + 1.4);
    g.fill();
    const q = seeded(seed + 1);
    for (let i = 0; i < w / 44; i++) {
      const at = x + w * (0.1 + q() * 0.8);
      if (q() < 0.5) boulder(g, at, y - 1, 1.4 + q() * 2);
      else crater(g, at, y - 0.8, 4 + q() * 5);
    }
  };

  const land: WorldTools["land"] = (g, x, w, y, high) => moon(g, x, w, y, high, 3);
  const onward: WorldTools["onward"] = (g, x, w, high) => {
    if (!light) nightStars(g, x, w);
    moon(g, x, w, 0, high * 0.8, 22);
  };

  const flag = (g: Pen, s = 1) =>
    at(g, 0, 0, 0, s, () => {
      stroke(g, [[0, 0], [0, -19]], 0.9);
      g.beginPath();
      g.moveTo(0, -19);
      g.quadraticCurveTo(5, -20.6, 12, -18.6);
      g.lineTo(12, -11);
      g.quadraticCurveTo(5, -13, 0, -11.4);
      g.closePath();
      fill(g, wash(ink.violet), 0.5);
      fillPath(g, "#ffffff", "M4 -15.6 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0");
      linePath(g, "#ffffff", 0.7, "M2.6 -14.2 Q6 -14.8 9.6 -17.2");
    });
  /** The tower a tall ship leans on before it goes. */
  const gantry = (g: Pen, isLit: boolean) => {
    const [l, r] = [11, 17];
    for (const x of [l, r]) stroke(g, [[x, 0], [x, -48]], 0.8);
    for (let y = 0; y < 48; y += 6) stroke(g, y % 12 ? [[l, -y], [r, -y - 6]] : [[r, -y], [l, -y - 6]], 0.45);
    for (const y of [-20, -40]) stroke(g, [[l, y], [6, y]], 1.3, panel);
    lamp(g, 14, -50, 1.1, ink.coral, isLit ? 1 : 0);
  };
  /** The light on top of that tower where it comes and goes: `on` from 0 to 1. */
  const warning = (g: Pen, on: number) => {
    g.save();
    g.globalAlpha = on;
    lamp(g, 14, -50, 1.1, ink.coral);
    g.restore();
  };
  const landingPad = (g: Pen) => {
    g.beginPath();
    g.roundRect(-31, -2.4, 62, 3, 1);
    fill(g, panel, 0.5);
  };
  const launch = (g: Pen, isLit = true) => {
    gantry(g, isLit);
    rocket(g, 0, 0);
  };
  /** A small moon that goes round the world with rings, and out of sight behind it. */
  const ringedMoon = (g: Pen, turn: number) =>
    at(g, RINGED.x, RINGED.y, -0.36, 1, () => {
      if (Math.sin(turn) < 0) {
        g.beginPath();
        g.rect(-40, -40, 80, 80);
        g.arc(0, 0, RINGED.size + 0.4, 0, TAU, true);
        g.clip();
      }
      g.beginPath();
      g.arc(Math.cos(turn) * 23, Math.sin(turn) * 6.4, 1.7, 0, TAU);
      fill(g, tone(light ? 0.3 : 0.66, ink.hull), 0.5);
    });

  // ── A page that has drifted off ──
  const adrift: WorldTools["lost"] = {
    deep: { phone: 40, wide: 78 },
    headroom: { phone: 40, empty: 84, lost: 96 },
    draw: (g, { w, h, ground: top, phone, number, besideNumber }, s) => {
      const middle = (top + h) / 2 - (phone ? 8 : 16);
      const from = phone ? 0 : w * 0.1;
      const homeAt = phone ? w - 28 : besideNumber > w - 60 ? w - 84 : besideNumber + (w - besideNumber) * 0.62;
      world(g, "ocean", homeAt, middle - 16 * s, 15 * s, true, 3);
      ridge(g, from, w * 1.2, middle + 2, 34 * s, 3, tone(light ? 0.12 : 0.12, ink.violet));
      ridge(g, from, w * 1.2, middle + 4, 20 * s, 9, tone(light ? 0.22 : 0.18, ink.hull));
      const topAt = (x: number) => middle + rise(x) * s * 1.2 + 6 - 8 * smooth(x / w);
      const G = g.createLinearGradient(0, 0, w, 0);
      for (const [share, alpha] of [[0.06, 0], [0.4, light ? 0.42 : 0.3], [1, light ? 0.5 : 0.34]]) G.addColorStop(share, `rgba(${dust},${alpha})`);
      g.fillStyle = G;
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) g.lineTo(x, topAt(x));
      g.lineTo(w, h);
      g.fill();
      const q = seeded(15);
      for (let i = 0; i < w / 46; i++) {
        const [x, u] = [w * (0.24 + q() * 0.76), q()];
        crater(g, x, topAt(x) + 7 + u * (h - middle - 14), (4 + u * 13) * (phone ? 0.7 : 1));
      }
      // The rover has been round and round: its tracks come back to where they began.
      const postAt = phone ? w - 96 : Math.min(w - 250, besideNumber - 10);
      const trackY = topAt(postAt) + (phone ? 13 : 24);
      for (const r of [1, 0.9]) {
        g.strokeStyle = tone(light ? 0.6 : 0.62, dust);
        g.lineWidth = 1.3 * s;
        g.setLineDash([1.6 * s, 1.6 * s]);
        g.beginPath();
        g.ellipse(postAt - 44 * s, trackY, 40 * s * r, 8 * s * r, 0, 0, TAU);
        g.stroke();
        g.setLineDash([]);
      }
      rover(g, postAt - 66 * s, trackY - 5 * s, s * 1.3, -0.3);
      at(g, postAt, topAt(postAt) + 8, 0, s, () => {
        stroke(g, [[0, 0], [0, -26]], 1.2);
        g.beginPath();
        g.roundRect(-13, -35, 26, 12, 2);
        fill(g, panel, 0.7);
        g.fillStyle = light ? line : `rgb(${ink.lamp})`;
        g.font = "600 6.4px ui-monospace, monospace";
        g.textAlign = "center";
        g.fillText(`${number} ly`, 0, -26.8);
        astronaut(g, 19, 2, 1.36, ink.coral, 0.3);
        dish(g, 42, -3, 1.5, 1.1);
      });
    },
  };

  // ── The assistant ──
  const welcome = (g: Pen) => {
    const half = WELCOME / 2;
    ridge(g, -half, WELCOME, 0, 15, 5, tone(light ? 0.18 : 0.16, ink.violet));
    g.fillStyle = thinningOut(g, -half, WELCOME, dust, light ? 0.8 : 0.5);
    g.fillRect(-half, -1.4, WELCOME, 2.6);
    dome(g, -84, -1, 1.2);
    dish(g, -54, -1, 1.24);
    rocket(g, 88, -1, 0.72);
    astronaut(g, 62, -1, 1.1, ink.coral, 0.4);
    boulder(g, 107, -1, 2.4);
    boulder(g, -112, -1, 2);
  };
  /** Two small worlds go round the assistant's star. */
  const working = (g: Pen, t: number) => {
    const turn = (t / ORBIT) * TAU;
    const paths = [[12.4, 4.6, -0.5, 1, ink.coral, 1.9], [9, 3.4, 0.7, 1.5, ink.trace, 1.5]] as const;
    const at3 = (i: number) => {
      const [rx, ry, lean, speed] = paths[i];
      const a = turn * speed + i * 2.2;
      const [x, y] = [Math.cos(a) * rx, Math.sin(a) * ry];
      return { x: x * Math.cos(lean) - y * Math.sin(lean), y: x * Math.sin(lean) + y * Math.cos(lean), isNear: Math.sin(a) > 0 };
    };
    for (const [rx, ry, lean] of paths) {
      g.strokeStyle = tone(0.4, ink.hull);
      g.lineWidth = 0.6;
      g.beginPath();
      g.ellipse(0, 0, rx, ry, lean, 0, TAU);
      g.stroke();
    }
    const moon = (i: number) => {
      const { x, y } = at3(i);
      g.fillStyle = wash(paths[i][4], 1);
      g.beginPath();
      g.arc(x, y, paths[i][5], 0, TAU);
      g.fill();
    };
    for (const i of [0, 1]) if (!at3(i).isNear) moon(i);
    at(g, 0, 0, 0, 1.12, () => assistantStar(g, look));
    for (const i of [0, 1]) if (at3(i).isNear) moon(i);
  };

  // ── Along the top of the page ──
  const strip: WorldTools["strip"] = (g, w, p) => {
    const tip = w * p;
    places(9, w, 30, (x, q, i) => {
      const shown = passed(x, tip - 16, 40);
      if (!shown || x > w - 34) return;
      const [y, r] = [-3 - q() * 8, 0.5 + q() * 0.5];
      g.globalAlpha = shown * (0.5 + q() * 0.5);
      if (i % 5 === 2) at(g, x, y, 0, 0.44, () => fillPath(g, wash(ink.warn, 1), "M0 -4.6 Q.7 -.7 4.4 0 Q.7 .7 0 4.6 Q-.7 .7 -4.4 0 Q-.7 -.7 0 -4.6 Z"));
      else fillPath(g, wash(ink.hull, 1), `M${x - r} ${y} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0`);
      g.globalAlpha = 1;
    });
    const arrived = p > 0.985;
    g.save();
    g.beginPath();
    g.rect(w - 34, -22, 34, 22);
    g.clip();
    world(g, "ringed", w - 14, 0, 7, arrived, 4);
    g.restore();
    const x = traveller(w, p, 38);
    const trail = g.createLinearGradient(x - 60, 0, x - 8, 0);
    trail.addColorStop(0, `rgba(${ink.trace},0)`);
    trail.addColorStop(1, `rgba(${ink.trace},${light ? 0.75 : 0.85})`);
    g.fillStyle = trail;
    g.beginPath();
    g.moveTo(x - 60, -4.8);
    g.lineTo(x - 8, -6.2);
    g.lineTo(x - 8, -3.4);
    g.fill();
    shuttle(g, x, -0.8, 0.62, 0, 0);
  };

  // ── What reading earns ──
  const parts: WorldTools["parts"] = (g, x, foot, rows, phone) => {
    const flown = Math.max(0, ...rows.filter(({ read }) => read).map(({ y }) => y));
    const bend = (y: number) => x + Math.sin(y * 0.045) * (phone ? 1 : 1.8);
    const way = (from: number, to: number, colour: string, width: number, dash: number[]) => {
      if (to <= from) return;
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.setLineDash(dash);
      g.beginPath();
      for (let y = from; y <= to; y += 2) g.lineTo(bend(y), y);
      g.stroke();
      g.setLineDash([]);
    };
    way(flown, foot, outline, 0.9, [1.6, 3]);
    way(-6, flown, wash(ink.trace, 0.94), 1.5, []);
    rows.forEach(({ y, read }, i) => {
      const R = phone ? 4.2 : 6;
      g.fillStyle = ground;
      g.beginPath();
      g.arc(bend(y), y, R + 1.6, 0, TAU);
      g.fill();
      world(g, ON_THE_WAY[(i + 1) % ON_THE_WAY.length], bend(y), y, R, read, i + 5);
    });
  };
  /** A crew's patch, sewn round the medal, with a ship that has come all the way round. */
  const medal: WorldTools["medal"] = (g, R, p) => {
    const edge = R + 7.4;
    g.beginPath();
    g.arc(0, 0, edge, 0, TAU);
    g.arc(0, 0, R - 2.6, 0, TAU, true);
    g.fillStyle = light ? tone(0.84, ink.blue) : tone(0.4, ink.blue);
    g.fill();
    // The thread it is sewn with.
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU;
      stroke(g, [[Math.cos(a) * (edge - 1.7), Math.sin(a) * (edge - 1.7)], [Math.cos(a + 0.05) * (edge + 0.7), Math.sin(a + 0.05) * (edge + 0.7)]], 1.2, wash(ink.warn, i % 2 ? 1 : 0.8));
    }
    const q = seeded(6);
    for (let i = 0; i < 13; i++) {
      const [a, r] = [(i / 13) * TAU + q() * 0.3, R + 1 + q() * 4];
      fillPath(g, "rgba(255,255,255,.9)", `M${Math.cos(a) * r - 0.6} ${Math.sin(a) * r} a.6 .6 0 1 0 1.2 0 a.6 .6 0 1 0 -1.2 0`);
    }
    const end = -Math.PI * 0.78;
    const now = end - TAU * (1 - p) * 0.9;
    const r = R + 3;
    g.strokeStyle = "rgba(255,255,255,.85)";
    g.lineWidth = 1;
    g.beginPath();
    g.arc(0, 0, r, now - 1.5 * p, now - 0.1);
    g.stroke();
    at(g, Math.cos(now) * r, Math.sin(now) * r, now + Math.PI / 2, 1.05, () => {
      fillPath(g, wash(ink.coral, 1), "M6.4 0 C4 -3.4 -1 -3.4 -3.6 -4.8 L-2.4 0 L-3.6 4.8 C-1 3.4 4 3.4 6.4 0 Z");
      fillPath(g, "#ffffff", "M5.8 0 C3.6 -2 0 -2 -2.6 -2.4 L-1.8 0 L-2.6 2.4 C0 2 3.6 2 5.8 0 Z");
    });
  };

  return {
    land,
    onward,
    shelf: {
      // Somebody out for a walk with the flag, the garden under glass they came from, and a long way on the ship and the dish.
      stands: [[RINGED.x, (g) => world(g, "ringed", 0, RINGED.y, RINGED.size, true, 4)], [-104, (g) => dome(g, 0, 0), 2]],
      farther: [[SHIP, (g) => launch(g, false), 0.9], [-452, (g) => world(g, "ice", 0, -94, 5, true, 6)], [-742, (g) => world(g, "ocean", 0, -62, 3.4, true, 3)]],
      few: [[-27, (g) => dome(g, 0, 0), 1.3]],
      moves: (g, put, t, from) => {
        const wave = Math.sin((t / 1.5) * TAU) * 0.24 * smooth(Math.sin((t / 12) * TAU) * 3);
        const turn = (t / 24) * TAU;
        if (isCorner(from)) {
          put(38, (g) => astronaut(g, 0, 0, 1, ink.coral, wave), 0.8);
          return put(8 + Math.sin(turn) * 11, (g) => rover(g, 0, 0, 1, Math.sin(turn * 3) * 0.4), 0.7);
        }
        ringedMoon(g, turn + 2.4);
        if (SHIP > from + THIN) put(SHIP, (g) => warning(g, smooth(Math.cos(turn * 8) * 2 + 0.9)), 0.9);
        if (DISH > from + THIN) put(DISH, (g) => dish(g, 0, 0, 1, 0.3 + Math.sin(turn) * 0.4));
        put(-24 + Math.sin(turn) * 8, (g) => rover(g, 0, 0, 1, Math.sin(turn * 3) * 0.4), 1.2);
        put(138, (g) => {
          flag(g, 1.1);
          astronaut(g, -8, 0, 1, ink.coral, wave);
        }, 1.8);
      },
    },
    library: {
      // The shuttle has just landed, and everyone is out there to unload it. The house with the garden waits.
      stands: [[138, (g) => dome(g, 0, 0), 1.9], [-54, (g) => astronaut(g, 0, 0, 1, ink.coral, 0.2), 1.1]],
      farther: [[-150, (g) => (landingPad(g), shuttle(g, 0, -2.4)), 1.3], [-640, launch, 0.7], [-420, (g) => world(g, "moon", 0, -90, 7, true, 2)]],
      moves: (g, put, t, from) => {
        if (!isCorner(from)) put(-82 + Math.sin((t / 24) * TAU) * 8, (g) => rover(g, 0, 0, 1, Math.sin((t / 8) * TAU) * 0.4), 1);
      },
    },
    calendar: {
      // Waiting for the next pass: the dish follows the station, a very long way up.
      stands: [[-6, (g) => astronaut(g, 0, 0, 1, ink.coral, 0.9), 1.2]],
      farther: [[-300, (g) => dome(g, 0, 0), 0.8], [-352, launch, 0.7], [-690, (g) => world(g, "desert", 0, -80, 4, true, 5)]],
      moves: (g, put, t, from) => {
        if (isCorner(from)) return;
        const u = Math.sin((t / 24) * TAU);
        put(20 + u * 130, (g) => ship.station(g, 0, -150, 1, (t / 24) * TAU), 0.6);
        put(-66, (g) => dish(g, 0, 0, 1, u * 0.4, (t / 3) % 1), 2.5);
      },
    },
    facts: [
      launch,
      (g) => {
        rover(g, -12, 0, 1.4, -0.2);
        at(g, 17, 0, 0, 1, () => astronaut(g, 0, 0, 1.35, ink.coral, 0.2));
      },
      (g) => {
        dome(g, 10, 0, 1.4);
        dish(g, -17, 0, 1.5);
      },
    ],
    perch: (g) => {
      at(g, -33, 0, 0, 1, () => landingPad(g));
      shuttle(g, -33, -2.4, 1.6);
      astronaut(g, -78, 0, 1.36, ink.coral, 0.3);
      dish(g, -104, 0, 1.5, 0.2);
    },
    panel: (g, { w, r }) => {
      g.fillStyle = tone(0.42, ink.hull);
      for (const side of [-1, 1])
        for (let k = 0; k < 12; k++) {
          g.globalAlpha = 1 - k / 12;
          g.beginPath();
          g.arc(side < 0 ? r + 6 + k * 9 : w - r - 6 - k * 9, 4, 0.8, 0, TAU);
          g.fill();
        }
      g.globalAlpha = 1;
    },
    key: (g, w, index) => {
      const x = index % 2 ? w * 0.72 : w * 0.28;
      stroke(g, [[x, 0], [x, -4.4]], 0.7);
      g.beginPath();
      g.arc(x, -5, 0.9, 0, TAU);
      g.fillStyle = wash([ink.coral, ink.trace][index % 2], 1);
      g.fill();
    },
    lost: adrift,
    welcome,
    working,
    strip,
    parts,
    medal,
  };
}
