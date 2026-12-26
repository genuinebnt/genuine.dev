import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { HIGH, RIGHT } from "../../vista";
import { mix } from "../../paint";
import type { Town } from "../town";
import type { District } from "./district";

/** The dome over the town: where its middle is, how far it reaches and how high it is. */
const DOME = { x: 26, wide: 330, high: 150 };
/** The water that falls out of the round opening at its top. */
const FALL = { x: 26, w: 15, top: -HIGH - 4, foot: -15 };

/** One topic: inside Glasstown, the green town on the road out of the city. It is one garden under one dome, and rain that has been kept falls down through the middle of it. */
export function glasstownDistrict(town: Town): District {
  const { look, light, ink, pick, c, box, shine, people, pens, signs, afar } = town;
  const { isLit } = look;
  const { form, draw, disc, plate, at, lamp } = pens;
  const { somebody } = people;
  const steel = c(ink.steel, 0.94, 0.56);
  const wood = c(ink.rust, 0.86, 0.62);
  const white = c(ink.cloth, 0.97, 0.78);
  const leaf = c(ink.green, 0.82, 0.6);
  const LEAVES: readonly Rgb[] = pick([[104, 170, 112], [136, 190, 110], [84, 150, 116], [170, 200, 110]], [[34, 84, 70], [48, 100, 70], [28, 70, 72], [66, 104, 66]]);
  const rgb = (tint: Rgb) => `rgb(${tint.map(Math.round)})`;
  const haze: Rgb = pick([222, 238, 232], [24, 44, 52]);
  const far = (tint: Rgb, k: number) => rgb(mix(tint, haze, k));

  /** The glass, seen from inside: hoops that get lower, lines that all run to the opening, and the city outside. */
  const dome = (g: Pen, from: number) => {
    afar.sky(g, from, RIGHT, ink.green);
    afar.plane(g, from, RIGHT, { seed: 83, k: 0.2, low: 30, high: 120, wide: [9, 14] });
    afar.giants(g, from, [[-150, 34, 0.24], [138, 28, 0.22], [-420, 40, 0.24], [-700, 36, 0.24]]);
    afar.haze(g, from, RIGHT, -96, -26, 0.9, pick([214, 236, 230], [20, 40, 46]));
    // The cat is not let in, and leaves its paws on the glass. From here one sees them from below.
    at(g, -24, -55, 1, () => {
      town.cat.inLight(g, "M-8-3C-15 8-16 28-13 45L13 45C16 28 15 8 8-3Z", -3, 45, 0.5);
      town.cat.peeking(g, 0, 0, 1.16, []);
      for (const side of [-1, 1]) at(g, side * 14.6, 2, 1, () => {
        town.cat.inLight(g, "M-4 2C-5.4-2-4-5.6 0-5.6C4-5.6 5.4-2 4 2C3 5-3 5-4 2Z", -6, 4);
        const pads = light ? "rgb(214,110,130)" : "rgb(255,170,186)";
        disc(g, 0, 1.4, 1.8, pads, 0, 1.4);
        for (const [dx, dy] of [[-2.6, -1.4], [-0.9, -3], [0.9, -3], [2.6, -1.4]]) disc(g, dx, dy, 0.75, pads, 0);
      });
    });
    const { x, wide, high } = DOME;
    const glass = shine(pick([255, 255, 255], [150, 220, 220]), pick(0.8, 0.34));
    const thin = shine(pick([124, 160, 172], [150, 220, 220]), pick(0.5, 0.2));
    const point = (round: number, up: number) => [x + Math.cos(round) * wide * Math.cos(up), -Math.sin(up) * high] as const;
    // Triangles, each row of them turned by half a one.
    const rows = 9;
    const across = 26;
    let d = "";
    for (let r = 0; r < rows; r++) {
      const [a, b] = [(r / rows) * 1.42, ((r + 1) / rows) * 1.42];
      for (let i = 0; i < across; i++) {
        const turn = (i + (r % 2) / 2) * (Math.PI / across);
        const [p, q1, q2] = [point(turn, a), point(turn - Math.PI / across / 2, b), point(turn + Math.PI / across / 2, b)];
        if (p[0] < from - 40 && q2[0] < from - 40) continue;
        d += `M${q1.map((v) => v.toFixed(1)).join(" ")}L${p.map((v) => v.toFixed(1)).join(" ")}L${q2.map((v) => v.toFixed(1)).join(" ")}Z`;
      }
    }
    draw(g, d, 0.9, glass);
    draw(g, d, 0.35, thin);
    // Outside the dome on a wide page is the next one, and the next.
    for (const [dx, k] of [[-560, 0.7], [-800, 0.5]] as const) if (dx + wide * k > from) for (const s of [1, 0.72, 0.4]) {
      g.strokeStyle = glass;
      g.lineWidth = 0.8;
      g.beginPath();
      g.ellipse(dx, 0, wide * k * s, high * k, 0, Math.PI, TAU);
      g.stroke();
    }
    if (light) for (const [a, b, k] of [[-120, -70, 0.3], [70, 104, 0.24], [150, 168, 0.2]] as const) {
      const S = g.createLinearGradient(0, -HIGH, 0, -10);
      S.addColorStop(0, `rgba(255,252,226,${k})`);
      S.addColorStop(1, "rgba(255,252,226,0)");
      form(g, `M${a} ${-HIGH}L${b} ${-HIGH}L${b + 46} -8L${a + 30} -8Z`, S, 0);
    }
  };
  /** Leaves in heaps: `k` is how much air is before them. */
  const bush = (g: Pen, x: number, y: number, r: number, k: number, own: number) => {
    const q = seeded(own);
    for (let i = 0; i < 5; i++) disc(g, x + (q() - 0.5) * r * 1.9, y - r * (0.2 + q() * 0.6), r * (0.44 + q() * 0.3), far(LEAVES[Math.floor(q() * 4)], k), 0);
    disc(g, x - r * 0.3, y - r * 0.9, r * 0.34, far(mix(LEAVES[1], [255, 255, 220], pick(0.3, 0.12)), k), 0);
  };
  /** One terrace over the other, all the way up the side of the dome: homes in them, and gardens on them. `way` is where the water is. */
  const terraces = (g: Pen, from: number) => {
    for (let row = 6; row >= 0; row--) {
      const k = 0.1 + row * 0.1;
      const y = -10 - row * 13.4;
      const h = 10;
      for (const way of [-1, 1]) {
        const inner = FALL.x + way * (62 + row * 15 + (row % 2) * 4);
        const [x1, x2] = way < 0 ? [from, inner] : [inner, RIGHT + 4];
        if (x2 <= x1) continue;
        // The front of a storey: white, with round doors and warm rooms.
        box(g, x1, y - h, x2 - x1, h + 5, far(pick([246, 244, 234], [92, 100, 118]), k));
        box(g, x1, y - h, x2 - x1, 1.6, far(pick([255, 255, 250], [124, 134, 150]), k));
        box(g, x1, y - h + 1.6, x2 - x1, 1.4, shine([20, 40, 50], pick(0.14, 0.26) * (1 - k)));
        disc(g, inner, y - h / 2 + 2.4, 3.4, far(pick([246, 244, 234], [92, 100, 118]), k), 0, h / 2 + 2.5);
        for (let i = 0; ; i++) {
          const x = inner - way * -(8 + i * 11);
          if (way < 0 ? x < from - 6 : x > RIGHT + 6) break;
          const own = Math.abs(Math.round(x * 3 + row * 17));
          const q = seeded(own);
          const [kind, tint, dx] = [q(), q(), q() * 3];
          const isOn = isLit(own);
          const room = isOn ? (light ? far([255, 224, 150], k * 0.6) : `rgba(255,206,128,${1 - k * 0.9})`) : far(pick([110, 146, 160], [30, 48, 62]), k);
          if (kind < 0.44) {
            // A window as wide as the room behind it.
            box(g, x - 4 + dx, y - 5.4, 7, 5, room);
            box(g, x - 0.9 + dx, y - 5.4, 0.6, 5, far(pick([200, 206, 200], [70, 80, 96]), k));
            if (tint < 0.4) box(g, x - 4 + dx, y - 5.4, 7, 1.6, far([ink.red, ink.sign, ink.cyan, ink.violet][Math.floor(tint * 10)], k));
          } else if (kind < 0.7) {
            g.fillStyle = room;
            g.beginPath();
            g.arc(x + dx, y - 2.6, 2.9, Math.PI, TAU);
            g.rect(x + dx - 2.9, y - 2.7, 5.8, 3.4);
            g.fill();
          }
          bush(g, x + dx, y - h + 0.6, 2.6 + tint * 3.4, k, own + 5);
          if (kind > 0.8) {
            // What hangs down over the edge.
            for (let v = 0; v < 5; v++) box(g, x - 4 + v * 2, y - h + 1, 1.3, 3 + ((v * 7 + own) % 5) * 1.6, far(LEAVES[(v + own) % 4], k));
          }
          if (row > 1 && kind > 0.62 && kind < 0.72) box(g, x + 4, y - h - 4.6, 1.2, 4.6, far([ink.red, ink.sign, ink.cloth][own % 3], k));
        }
      }
    }
  };
  /** Trees that were built: steel that opens like a hand, with a forest in it, and a way from one to the other. */
  const GROWN = [[-74, -92, 34], [-140, -72, 28], [104, -100, 36], [168, -78, 27], [-230, -96, 34], [-330, -80, 30], [-450, -98, 36], [-590, -84, 30], [-720, -96, 34], [-850, -82, 30]] as const;
  const grown = (g: Pen, x: number, top: number, r: number) => {
    const trunk = g.createLinearGradient(x - 5, 0, x + 5, 0);
    trunk.addColorStop(0, rgb(pick([126, 110, 140], [88, 74, 112])));
    trunk.addColorStop(1, rgb(pick([92, 78, 108], [50, 42, 72])));
    form(g, `M${x - 6} -8C${x - 3} -30 ${x - 3} ${top + 40} ${x - 4} ${top + 22}C${x - 8} ${top + 12} ${x - r * 0.7} ${top + 5} ${x - r} ${top}L${x + r} ${top}C${x + r * 0.7} ${top + 5} ${x + 8} ${top + 12} ${x + 4} ${top + 22}C${x + 3} ${top + 40} ${x + 3} -30 ${x + 6} -8Z`, trunk, 0);
    let d = "";
    for (let i = -6; i <= 6; i++) d += `M${x + i * 0.6} ${top + 26}C${x + i * 1.2} ${top + 13} ${x + (i / 6) * r * 0.66} ${top + 6} ${x + (i / 6) * r} ${top}`;
    draw(g, d, 0.6, rgb(pick([214, 160, 190], [186, 126, 178])));
    // What climbs up it.
    const q = seeded(Math.round(Math.abs(x)));
    for (let y = -12; y > top + 24; y -= 4.4) disc(g, x + (q() - 0.5) * 8, y, 2 + q() * 1.8, far(LEAVES[Math.floor(q() * 4)], 0.04), 0);
    for (let u = -1; u <= 1; u += 0.17) bush(g, x + u * r * 0.94, top + 1.6, 3.4 + q() * 2.6, 0.02, Math.round(q() * 900));
    if (!light) glow(g, x, top + 8, r * 1.1, [214, 120, 200], 0.34);
    for (let i = 0; i < 9; i++) lamp(g, x - r + 3 + (i / 8) * (r * 2 - 6), top + 2.8, 0.7, i % 2 ? [255, 170, 214] : ink.lamp, light ? 0 : 1, 5);
  };
  /** The way between two of them, from trunk to trunk. Who is on it is not afraid. */
  const way = (g: Pen, x1: number, y1: number, x2: number, y2: number, who: (on: (u: number) => readonly [x: number, y: number]) => void) => {
    const sag = 5;
    draw(g, `M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + sag * 2} ${x2} ${y2}`, 1.8, rgb(pick([232, 200, 120], [190, 150, 90])));
    who((u) => [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u + sag * 4 * u * (1 - u) - 0.8]);
    draw(g, `M${x1} ${y1 - 4}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + sag * 2 - 4} ${x2} ${y2 - 4}`, 0.4, steel);
  };
  const ways = (g: Pen) => {
    way(g, -139, -56, -75, -64, (on) => {
      const COATS = [ink.red, ink.cyan, ink.sign, ink.violet];
      for (const [i, u] of [0.26, 0.46, 0.54, 0.8].entries()) somebody(g, ...on(u), i % 2 ? -6 : 6, { coat: COATS[i], legs: ink.steel }, { near: 0.5, step: 0.3 });
    });
    way(g, 105, -72, 167, -62, (on) => {
      // Somebody pushes a bicycle, a dog has seen enough, and two have stopped in the middle to look at the water.
      const [bx, by] = on(0.24);
      for (const dx of [2.6, 7.6]) disc(g, bx + dx, by - 1.7, 1.7, "rgba(0,0,0,0)", 0.5);
      draw(g, `M${bx + 2.6} ${by - 1.7}L${bx + 4.4} ${by - 4}L${bx + 7} ${by - 4}L${bx + 7.6} ${by - 1.7}M${bx + 4.4} ${by - 4}L${bx + 5.2} ${by - 1.7}L${bx + 7} ${by - 4}`, 0.45, c(ink.red, 0.9, 0.8));
      somebody(g, bx, by, 6, { coat: ink.cloth, legs: ink.steel, hat: "straw" }, { near: 0.8, step: 0.4 });
      const [px, py] = on(0.58);
      somebody(g, px - 1.8, py, 6, { coat: ink.violet, legs: ink.steel, hat: "bun" }, { near: 0.9, far: 0.9, lean: 0.04 });
      somebody(g, px + 1.8, py, 6, { coat: ink.sign, legs: ink.steel }, { near: 0.9, far: 0.9, lean: 0.05 });
      const [dx, dy] = on(0.78);
      form(g, `M${dx - 2.4} ${dy}L${dx - 2.2} ${dy - 2.6}L${dx + 1.4} ${dy - 2.6}L${dx + 1.8} ${dy - 3.8}L${dx + 3.8} ${dy - 3.4}L${dx + 3} ${dy - 2.2}L${dx + 2} ${dy - 1.8}L${dx + 2} ${dy}L${dx + 1.2} ${dy}L${dx + 1} ${dy - 1.2}L${dx - 1.4} ${dy - 1.2}L${dx - 1.6} ${dy}Z`, wood, 0.3);
      draw(g, `M${dx - 2.2} ${dy - 2.4}L${dx - 3.6} ${dy - 4}`, 0.5, wood);
    });
  };
  const lake = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, -16, 0, 0);
    G.addColorStop(0, rgb(pick([152, 208, 216], [44, 96, 108])));
    G.addColorStop(1, rgb(pick([96, 170, 192], [18, 48, 66])));
    box(g, from, -10, RIGHT - from, 10, rgb(pick([196, 214, 176], [40, 62, 58])));
    disc(g, FALL.x, -5.6, 104, white, 0, 7);
    g.fillStyle = G;
    g.beginPath();
    g.ellipse(FALL.x, -5.6, 101, 6, 0, 0, TAU);
    g.fill();
    for (const [x, y, w] of [[-52, -4, 16], [-30, -2, 10], [88, -3.4, 18], [64, -1.4, 11], [104, -6, 9], [-6, -1.2, 9]] as const) box(g, x, y, w, 0.5, "rgba(255,255,255,.5)");
    // Leaves on it as large as tables, some with a flower.
    for (const [x, y, r] of [[-58, -5.4, 5], [-46, -3, 6], [-66, -3.2, 4], [98, -4.8, 5.4], [110, -3.4, 4.4], [84, -1.8, 5]] as const) {
      disc(g, x, y, r, far(LEAVES[1], 0), 0.3, r * 0.26);
      if (r > 4.6) form(g, `M${x - 1.8} ${y - 0.4}L${x - 1.2} ${y - 2.6}L${x} ${y - 1.4}L${x + 1.2} ${y - 2.6}L${x + 1.8} ${y - 0.4}Z`, c([240, 150, 180], 0.95, 0.9), 0.25);
    }
  };
  const garden = (g: Pen, from: number) => {
    // The path in front, with everybody who works here.
    box(g, from, -1.6, FALL.x - 88 - from, 1.6, rgb(pick([226, 212, 180], [70, 70, 74])));
    box(g, FALL.x + 88, -1.6, RIGHT - FALL.x - 88, 1.6, rgb(pick([226, 212, 180], [70, 70, 74])));
    for (const [x, r, own] of [[-122, 7, 3], [-104, 5, 9], [138, 6, 5], [152, 8, 12], [220, 7, 15], [-186, 8, 21], [-206, 5, 24], [-300, 8, 27], [-390, 7, 30], [-520, 8, 33], [-650, 7, 36], [-780, 8, 39]] as const) if (x > from) bush(g, x, -1, r, 0, own);
    signs.along(g, { x: 190, y: -21, says: "NO STONES", size: 6.6, ink: ink.sign, isOn: true });
    draw(g, "M172-16L172-1M208-16L208-1", 1.1, wood);
    somebody(g, 126, -1, 9.6, { coat: ink.green, legs: ink.steel, hat: "straw" }, { near: 0.9 });
    somebody(g, -88, -1, 9.6, { coat: ink.red, legs: ink.steel, hat: "bun" }, { near: 0.5, step: 0.3 });
    somebody(g, -83, -1, 6.4, { coat: ink.sign, legs: ink.steel }, { near: 0.8, step: 0.3 });
    somebody(g, 160, -1, -9.6, { coat: ink.violet, legs: ink.steel }, { near: 0.4, step: 0.2 });
    // A bench is a bed for whoever has walked through half a city, and a suitcase is a pillow.
    plate(g, -165, -4.8, 24, 1.2, 0.4, wood, 0.35);
    draw(g, "M-163-3.6L-163-1M-143-3.6L-143-1", 0.8, wood);
    plate(g, -164.6, -7.4, 4, 2.6, 0.5, c([196, 60, 44], 0.94, 0.86), 0.35);
    draw(g, "M-152-5.8L-146.4-7.6L-143-5.6", 1.7);
    draw(g, "M-152-5.8L-146.4-7.6L-143-5.6", 1.2, c(ink.steel, 0.84, 0.46));
    form(g, "M-158.6-4.8C-158.8-8-157-8.6-153.6-8.2C-151.6-8-151-6.4-151.2-4.8Z", c(ink.sign, 0.92, 0.8), 0.4);
    disc(g, -160.6, -8.8, 1.7, c(ink.skin, 0.9, 0.8), 0.35);
    form(g, "M-162.4-8.6C-162.4-10.8-160-11.2-159.2-10.2L-160.6-9.6Z", c([60, 44, 40], 0.95, 0.8), 0.25);
    draw(g, "M-160-10.2L-159-8.8", 0.9, light ? c(ink.cyan, 0.95) : shine(ink.cyan, 1));
  };
  const beside: District["beside"] = {
    view: (g, from) => {
      dome(g, from);
      terraces(g, from);
      afar.haze(g, from, RIGHT, -90, -8, 0.36, haze);
      // The opening at the top, and the basin it falls into.
      lake(g, from);
      ways(g);
      for (const [x, top, r] of GROWN) if (x + r > from) grown(g, x, top, r);
      garden(g, from);
    },
    moves: (g, t) => {
      const turn = t / 60;
      const { x, w, top, foot } = FALL;
      // The water: strands that fall at one pace, and mist where they land.
      const G = g.createLinearGradient(0, top, 0, foot);
      const water: Rgb = pick([255, 255, 255], [196, 240, 246]);
      G.addColorStop(0, shine(water, pick(0.55, 0.3)));
      G.addColorStop(0.75, shine(water, pick(0.8, 0.46)));
      G.addColorStop(1, shine(water, pick(0.5, 0.3)));
      form(g, `M${x - w * 0.72} ${top}L${x + w * 0.72} ${top}L${x + w} ${foot + 9}L${x - w} ${foot + 9}Z`, G, 0);
      if (!light) glow(g, x, -40, 52, ink.cyan, 0.3);
      const q = seeded(29);
      for (let i = 0; i < 44; i++) {
        const u = (turn * (20 + (i % 3) * 4) + q()) % 1;
        const across = (q() - 0.5) * 2;
        const y = top + (foot + 8 - top) * u ** 1.3;
        const long = 5 + 13 * u;
        box(g, x + across * w * (0.7 + 0.26 * u) - 0.35, y - long, 0.7, long, shine(light ? [120, 184, 204] : [236, 254, 255], pick(0.55, 0.6) * smooth(u * 5)));
      }
      for (let i = 0; i < 9; i++) {
        const u = (turn * 6 + i / 9) % 1;
        disc(g, x + (i - 4) * 5 + Math.sin(i * 2) * 3, foot + 8 - u * 9, 5 + u * 7, shine(water, (1 - u) * pick(0.5, 0.16)), 0, 3 + u * 4);
      }
      for (let i = 0; i < 3; i++) {
        const u = (turn * 9 + i / 3) % 1;
        g.strokeStyle = shine([255, 255, 255], (1 - u) * 0.7);
        g.lineWidth = 0.6;
        g.beginPath();
        g.ellipse(x, foot + 9.4, 18 + u * 56, 1.4 + u * 4, 0, 0, TAU);
        g.stroke();
      }
      // Somebody is rowed round it, and never gets wet.
      const v = Math.sin(turn * TAU * 2);
      const [bx, by] = [x + 60 + v * 14, -4.6];
      at(g, bx, by, 1, () => {
        somebody(g, -3, 0.6, 9, { coat: ink.cloth, legs: ink.steel, hat: "straw" }, { near: 1.1 + Math.sin(turn * TAU * 24) * 0.3, sits: true });
        form(g, "M-9-2L9-2C8 1 6 2-0 2C-6 2-8 1-9-2Z", c(ink.red, 0.9, 0.74), 0.4);
      });
      const paper = afar.adrift(turn, 0.18, [70, -30], [204, -112]);
      g.globalAlpha = paper.seen;
      afar.lantern(g, paper.x, paper.y, 0.8);
      g.globalAlpha = 1;
    },
  };

  // ── On the cards: what grows here, and who looks after it ──
  const pot = (g: Pen, x: number, w: number, h: number) => (form(g, `M${x - w / 2} ${-h}L${x + w / 2} ${-h}L${x + w * 0.36} 0L${x - w * 0.36} 0Z`, wood, 0.55), plate(g, x - w / 2 - 1, -h - 2, w + 2, 2.8, 0.7, wood, 0.5));
  const waterer = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // A machine that has only ever done this one thing, and does it well.
    pot(g, 17, 12, 8);
    const grow = 0.86 + on * 0.24;
    draw(g, `M17-9L17-${22 * grow}`, 1.2, leaf);
    for (const [dx, dy, turn] of [[4.4, -15, -0.5], [-4.4, -18, 3.6]] as const) at(g, 17 + dx * 0.4, dy * grow, 1, () => form(g, "M0 0C3-4 8-4 10-1C7 2 3 2 0 0Z", leaf, 0.4), turn);
    disc(g, 17, -24 * grow, 4.4, c(ink.sign, 0.95, 0.86), 0.5);
    for (let i = 0; i < 8; i++) disc(g, 17 + Math.cos((i / 8) * TAU) * 5, -24 * grow + Math.sin((i / 8) * TAU) * 5, 1.9, c(ink.red, 0.9, 0.8), 0.3);
    disc(g, 17, -24 * grow, 2.6, c(ink.rust, 0.9, 0.6), 0.35);
    at(g, -9, 0, 1, () => {
      for (const dx of [-6, 0, 6]) disc(g, dx, -2.8, 2.8, c(ink.line, 0.9, 0.2), 0.5);
      plate(g, -10, -18, 20, 14, 4, white, 0.65);
      box(g, -10, -9, 20, 1.6, c(ink.green, 0.86, 0.7));
      plate(g, -7, -28, 14, 9, 4, white, 0.6);
      plate(g, -4.6, -25.8, 11, 4.4, 2, dark, 0.4);
      for (const dx of [-0.6, 3.6]) disc(g, dx, -23.6, 1, `rgb(${ink.cyan})`, 0);
      draw(g, "M0-28L0-32", 0.8);
      form(g, "M0-32C1-35 4-35 5-34C4-31.6 1.6-31.4 0-32Z", leaf, 0.35);
      draw(g, "M8-14L15-17", 2.2, steel);
      at(g, 15, -17, 1, () => form(g, "M-3-3L3-3L3 3L-3 3ZM3-1L8-4L8-3L3 1Z", c(ink.cyan, 0.86, 0.7), 0.5), on * 0.4);
    });
    if (on > 0.02) for (let i = 0; i < 5; i++) {
      const u = (since * 1.6 + i / 5) % 1;
      disc(g, 14.6 + i * 0.8 + u * 1.4, -19 + u * 11, 0.7 * on, light ? c(ink.cyan, 0.9) : shine(ink.cyan, 0.95), 0);
    }
  });
  const dark = c(ink.line, 0.9, 0.2);
  const hives = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    somebody(g, -12, 0, 31, { coat: ink.cloth, legs: ink.cloth, hat: "straw" }, { near: 1.3 + on * 0.2 });
    // A veil hangs from the hat.
    form(g, "M-17-31L-6-31L-6.6-23L-16.6-23Z", shine(ink.line, 0.24), 0.35);
    draw(g, "M4 0L5-4M20 0L19-4", 1.4, wood);
    for (const [i, tint] of [ink.sign, ink.cloth, ink.cyan].entries()) {
      plate(g, 3, -12 - i * 8, 18, 7.6, 0.8, c(tint, 0.94, 0.78), 0.55);
      box(g, 9, -8 - i * 8, 6, 1.4, dark);
    }
    form(g, "M1-28.4L23-28.4L20.6-32L3.4-32Z", wood, 0.5);
    for (let i = 0; i < 6; i++) {
      const a = since * (1.4 + (i % 3) * 0.5) + i * 1.9;
      const [bx, by] = [12 + Math.cos(a) * (13 + (i % 3) * 3), -24 + Math.sin(a * 1.3) * (8 + on * 4)];
      bee(g, bx, by, 0.62);
    }
  });
  const bee = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    for (const side of [-1, 1]) disc(g, side * 1.2, -2.8, 1.7, "rgba(255,255,255,.85)", 0.3, 2.3);
    disc(g, 0, 0, 3.4, c(ink.sign, 0.96, 0.92), 0.4, 2.3);
    for (const dx of [-1, 1]) box(g, dx - 0.4, -2, 0.9, 4, dark);
  });
  const lemon = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // A lemon tree under a glass of its own, which is lifted for whoever comes by.
    pot(g, 0, 15, 9);
    draw(g, "M0-10L0-22M0-16L-4-21M0-18L4-23", 1.4, wood);
    for (const [dx, dy, r] of [[-5, -25, 5.4], [5, -26, 5.6], [0, -31, 6.2], [-1, -23, 4.4]] as const) disc(g, dx, dy, r, leaf, 0.45);
    for (const [i, [dx, dy]] of [[-6, -22], [3, -22.6], [7, -27], [-2, -31], [2, -35]].entries()) disc(g, dx, dy + (on > 0.02 ? Math.sin(since * 3 + i) * 0.3 : 0), 1.7, c(ink.sign, 0.97, 0.93), 0.4, 2.1);
    const up = on * 7;
    g.save();
    g.translate(0, -up);
    form(g, "M-15-10L-15-28C-15-39-8-44 0-44C8-44 15-39 15-28L15-10Z", light ? "rgba(190,230,240,.3)" : shine(ink.cyan, 0.12), 0.7);
    draw(g, "M-11-14L-11-28C-11-34-8-38-5-39.6", 1.1, "rgba(255,255,255,.75)");
    disc(g, 0, -46, 2.2, c(ink.sign, 0.94, 0.8), 0.45);
    g.restore();
  });
  const lying: ((g: Pen) => void)[] = [
    (g) => {
      // A bed of seedlings, each with its name.
      plate(g, -26, -2.4, 52, 2.4, 1, wood, 0.45);
      for (let i = 0; i < 6; i++) {
        const x = -21 + i * 8.4;
        draw(g, `M${x} -2.4L${x} -4.6`, 0.7, leaf);
        for (const side of [-1, 1]) disc(g, x + side * 1.3, -5.2, 1.5, leaf, 0.3, 0.9);
        if (i % 2) (box(g, x + 3, -6, 2.6, 2, white), box(g, x + 4, -4.2, 0.6, 2, wood));
      }
    },
    (g) => {
      // A snail has the whole edge to itself.
      form(g, "M-12 0C-6-1.4 4-1 9-1.4C11-1.8 11.6-4 12.6-4C14-4 14 0 11 0Z", c(ink.sand, 0.9, 0.66), 0.45);
      draw(g, "M12.6-3.8L14-6.4M11.8-3.8L11.8-6.6", 0.5);
      disc(g, 0, -3.8, 4, c(ink.red, 0.8, 0.66), 0.5, 3.5);
      draw(g, "M1.8-3.6C1.8-5.6-1.6-5.6-1.6-3.6C-1.6-2.2.4-2.2.4-3.6", 0.6);
      draw(g, "M-26-.3L-13-.3", 0.7, "rgba(255,255,255,.4)");
    },
    (g) => {
      draw(g, "M-25-1.4C-18-1.4-18-5.4-11-5.4C-4-5.4-4-1.4 3-1.4L15-1.4", 2.4);
      draw(g, "M-25-1.4C-18-1.4-18-5.4-11-5.4C-4-5.4-4-1.4 3-1.4L15-1.4", 1.7, leaf);
      plate(g, 14, -2.8, 6, 2.8, 0.7, c(ink.sign, 0.94, 0.8), 0.4);
      for (const [x, y] of [[22.4, -2.4], [24.6, -1], [23.4, -4]]) disc(g, x, y, 0.7, light ? c(ink.cyan, 0.9) : shine(ink.cyan, 0.9), 0);
    },
  ];
  return {
    beside,
    onPage: {
      things: [waterer, hives, lemon],
      edge: (g, x, i, aside) => at(g, x + aside, 0.2, 1, () => lying[i % lying.length](g)),
      // One plant in a glass.
      bar: (g, x, big, i) => at(g, x, 0.3, big ? 1 : 0.9, () => {
        if (i % 2) {
          // It has come out of the pond to look round.
          form(g, "M-10-.4C-8-2.4 8-2.4 10-.4C8 1 -8 1 -10-.4Z", c(ink.green, 0.6, 0.42), 0.45);
          form(g, "M-7-1C-8.4-6-4-9.4 0-9.4C4-9.4 8.4-6 7-1Z", leaf, 0.5);
          for (const side of [-1, 1]) (disc(g, side * 3.6, -9.4, 2.3, leaf, 0.5), disc(g, side * 3.6, -9.6, 1.3, white, 0), disc(g, side * 3.4, -9.5, 0.7, dark, 0), form(g, `M${side * 7.4}-1C${side * 9.4}-4 ${side * 6}-6 ${side * 4.4}-1Z`, leaf, 0.45));
          draw(g, "M-3.6-5.4C-1.6-4 1.6-4 3.6-5.4", 0.6, dark);
          return;
        }
        plate(g, -5, -3, 10, 3, 0.8, wood, 0.45);
        draw(g, "M0-3L0-7", 0.9, leaf);
        for (const side of [-1, 1]) at(g, 0, -6, side, () => form(g, "M0 0C1-3 4-4 5-3C5-.6 2 .6 0 0Z", leaf, 0.35));
        form(g, "M-4.6-3L-4.6-8C-4.6-13.6 4.6-13.6 4.6-8L4.6-3Z", light ? "rgba(190,230,240,.3)" : shine(ink.cyan, 0.14), 0.5);
      }),
      // Bees on their way, and now and then a dragonfly from the pond.
      drifts: (i, size) => ({
        half: 8,
        sway: 7,
        draw: (g) => (i % 3 === 2
          ? at(g, 0, 0, 0.9 + size * 0.24, () => {
            for (const side of [-1, 1]) for (const [dy, tilt] of [[-3.4, -0.28], [-1, 0.24]]) disc(g, side * 4.4, dy + tilt * 3, 4, light ? "rgba(120,190,214,.5)" : shine(ink.cloth, 0.5), 0.35, 1.1, side * tilt);
            draw(g, "M0-2L0 8", 1.3, light ? c(ink.cyan, 0.95) : `rgb(${ink.cyan})`);
            disc(g, 0, -2.4, 1.5, c(ink.cyan, 0.8, 0.6), 0.35, 2.2);
            disc(g, 0, -5.2, 1.6, c(ink.red, 0.9, 0.78), 0.35, 1.2);
          })
          : bee(g, 0, 0, 1.6 + size * 0.4)),
      }),
    },
  };
}
