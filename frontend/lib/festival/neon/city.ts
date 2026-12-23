import { SCENE, backdrop } from "../backdrop";
import { TAU, glow, haze, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import type { Sign, Signs } from "./signs";

/** Where the wet street begins, and the line the train runs on. */
const STREET = 168;
const RAIL = 116;
const STATION = 1236;

/** Every sign of the city in the order a reader switches them on, one for each post finished. */
export const SIGNS: Sign[] = [
  { x: 1287, y: 84, kind: "tall", says: "RUST", ink: "pink", size: 8.6 },
  { x: 1101, y: 141, kind: "flat", says: "{ }", ink: "cyan", size: 8 },
  { x: 1394, y: 72, kind: "round", says: "λ", ink: "amber", size: 11 },
  { x: 1186, y: 87, kind: "tall", says: "0xF", ink: "cyan", size: 7.6 },
  { x: 1337, y: 146, kind: "flat", says: "=>", ink: "pink", size: 7.6 },
  { x: 1030, y: 100, kind: "tall", says: "fn", ink: "violet", size: 8 },
  { x: 1160, y: 147, kind: "round", says: "&", ink: "lime", size: 7.4 },
  { x: 1418, y: 128, kind: "tall", says: "<T>", ink: "cyan", size: 7 },
  { x: 1246, y: 145, kind: "flat", says: "async", ink: "amber", size: 6.6 },
  { x: 1142, y: 62, kind: "flat", says: "::", ink: "pink", size: 8 },
  { x: 1372, y: 128, kind: "tall", says: "if", ink: "lime", size: 6.8 },
  { x: 1065, y: 146, kind: "flat", says: "#!", ink: "amber", size: 6.8 },
  { x: 1330, y: 46, kind: "bare", says: "log", ink: "violet", size: 9 },
  { x: 1209, y: 150, kind: "flat", says: "mut", ink: "cyan", size: 6.2 },
  { x: 1000, y: 132, kind: "tall", says: "io", ink: "pink", size: 6.6 },
  { x: 1296, y: 150, kind: "round", says: "?", ink: "violet", size: 6.6 },
];

/** A city at the edge of the water in the rain: its signs come on as a reader finishes posts, and a fish of light swims over it. */
export function city(look: Look, { ink, tube, sign }: Signs) {
  const { light, tone, ground, finished } = look;
  const { aside, stamp, fadeLeft, stars } = backdrop(look);
  const lit = (i: number) => (i < finished ? 1 : 0);
  const line = (k: number) => tone(k, ink.line);

  /** Small windows in rows, some of them lit. */
  const windows = (g: Pen, x: number, y: number, w: number, h: number, seed: number, strength: number, share: number) => {
    const q = seeded(seed);
    const [across, down] = [3.6, 5];
    for (let v = y + 4; v < y + h - 3; v += down)
      for (let u = x + 2.4; u < x + w - 2.6; u += across) {
        const p = q();
        const on = p < share;
        if (!on && p > 0.72) continue;
        const colour = [ink.lamp, ink.lamp, ink.cyan, ink.pink][Math.floor(q() * 4)];
        g.fillStyle = on ? (light ? `rgba(255,255,255,${0.55 * strength})` : `rgba(${colour},${(0.35 + q() * 0.5) * strength})`) : `rgba(${light ? ink.line : [0, 0, 0]},${light ? 0.12 * strength : 0.25})`;
        g.fillRect(u, v, 1.9, 2.1);
      }
  };

  /** One tower in steps, widest at the foot. `steps` are [half its width, where that step's top is]. */
  const tower = (g: Pen, x: number, steps: [number, number][], face: number, seed: number, share = 0.3) => {
    const q = seeded(seed);
    let foot = STREET + 1;
    for (const [i, [half, top]] of steps.entries()) {
      const h = foot - top;
      g.fillStyle = tone(face, ink.wall);
      g.fillRect(x - half, top, half * 2, h);
      // The side away from the harbour is in shade, all of it one flat tone.
      g.fillStyle = tone(face * (light ? 1.24 : 0.72), ink.wall);
      g.fillRect(x + half * 0.42, top, half * 0.58, h);
      windows(g, x - half, top, half * 1.42, h, seed * 7 + i, face > 0.14 ? 1 : 0.6, share);
      g.fillStyle = tone(face * (light ? 1.5 : 1.5), ink.wall);
      g.fillRect(x - half - 0.9, top - 0.5, half * 2 + 1.8, 1.5);
      // A seam of light up the front of some, ribs on the others.
      if (seed % 3 === 0) {
        g.fillStyle = light ? tone(0.5, ink.cyan) : `rgba(${seed % 2 ? ink.pink : ink.cyan},.7)`;
        g.fillRect(x + half * 0.42 - 0.4, top + 3, 0.8, h - 3);
      }
      g.fillStyle = tone(face * 1.5, ink.wall);
      if (seed % 3 === 1) for (let u = x + half * 0.56; u < x + half - 1; u += 2.4) g.fillRect(u, top + 2, 0.6, h - 2);
      for (let y = top + 19; y < foot - 8; y += 19 + q() * 12) g.fillRect(x - half, y, half * 2, 0.8);
      foot = top;
    }
    return foot;
  };
  /** What stands on a flat roof. */
  const roof = (g: Pen, x: number, y: number, kind: number, face: number) => {
    const body = tone(face * 1.35, ink.wall);
    g.strokeStyle = body;
    g.fillStyle = body;
    g.lineWidth = 0.9;
    const pole = (dx: number, h: number) => {
      g.beginPath();
      g.moveTo(x + dx, y);
      g.lineTo(x + dx, y - h);
      g.stroke();
    };
    if (kind === 0) {
      pole(0, 22);
      for (const [h, a] of [[8, 3], [13, 2.2], [17, 1.5]]) g.fillRect(x - a, y - h, a * 2, 0.8);
      if (!light) glow(g, x, y - 22, 7, ink.pink, 0.6);
      g.fillStyle = light ? tone(0.8, ink.pink) : `rgb(${ink.pink})`;
      g.beginPath();
      g.arc(x, y - 22.4, 1.1, 0, TAU);
      g.fill();
    } else if (kind === 1) {
      for (const dx of [-3.4, 3.4]) pole(dx, 5);
      g.beginPath();
      g.roundRect(x - 5, y - 13, 10, 8.4, 1.6);
      g.fill();
      g.beginPath();
      g.moveTo(x - 5.4, y - 12.6);
      g.lineTo(x, y - 16);
      g.lineTo(x + 5.4, y - 12.6);
      g.fill();
    } else if (kind === 2) {
      for (const dx of [-6, 0.6]) g.fillRect(x + dx, y - 4.2, 5.4, 4.4);
      pole(8, 11);
      pole(9.6, 7);
      g.beginPath();
      g.arc(x - 9, y - 4.6, 3.6, Math.PI * 0.95, Math.PI * 1.95);
      g.fill();
      pole(-9, 4);
    } else {
      // A landing deck with its lamps.
      pole(0, 7);
      g.beginPath();
      g.ellipse(x, y - 7.4, 14, 2.5, 0, 0, TAU);
      g.fill();
      for (let i = 0; i < 5; i++) {
        g.fillStyle = light ? tone(0.8, ink.amber) : `rgb(${ink.amber})`;
        g.beginPath();
        g.arc(x - 12 + i * 6, y - 6.4 + (i % 4 ? 1.6 : 0.4), 0.7, 0, TAU);
        g.fill();
      }
    }
  };

  const farCity = (g: Pen) => {
    const q = seeded(12);
    for (let x = 850; x < 1446; x += 9 + q() * 13) {
      const rise = 30 + q() * 44 + 34 * Math.exp(-(((x - 1230) / 120) ** 2));
      const half = 4 + q() * 7;
      const top = STREET - rise - 20;
      g.fillStyle = tone(light ? 0.09 : 0.075, ink.wall);
      g.fillRect(x - half, top, half * 2, STREET - top);
      if (q() < 0.5) g.fillRect(x - half * 0.5, top - 5 - q() * 9, half, 16);
      if (q() < 0.3) g.fillRect(x - 0.4, top - 20, 0.8, 22);
      windows(g, x - half, top, half * 2, STREET - top, Math.round(x), light ? 0.4 : 0.42, 0.2);
    }
    // The one that stands over all of them: a needle through two rings.
    g.fillStyle = tone(light ? 0.12 : 0.11, ink.wall);
    g.beginPath();
    g.moveTo(1228, STREET);
    g.quadraticCurveTo(1236, 70, 1239.4, 8);
    g.lineTo(1240.6, 8);
    g.quadraticCurveTo(1244, 70, 1252, STREET);
    g.fill();
    for (const [y, a] of [[52, 17], [40, 11]]) {
      g.strokeStyle = tone(light ? 0.2 : 0.2, ink.wall);
      g.lineWidth = 2.2;
      g.beginPath();
      g.ellipse(1240, y, a, a * 0.22, 0, 0, TAU);
      g.stroke();
      g.strokeStyle = light ? tone(0.5, ink.cyan) : `rgba(${ink.cyan},.75)`;
      g.lineWidth = 0.6;
      g.stroke();
    }
  };

  const midCity = (g: Pen) => {
    const face = light ? 0.2 : 0.15;
    const T: [number, [number, number][], number, number][] = [
      [905, [[15, 122], [9, 112]], 2, 31],
      [952, [[19, 108], [13, 92]], 1, 32],
      [1008, [[17, 92], [12, 74]], 0, 33],
      [1066, [[21, 98], [15, 78]], 2, 34],
      [1120, [[17, 64], [11, 48]], 3, 35],
      [1166, [[15, 82], [10, 60]], 0, 36],
      [1307, [[18, 56], [12, 34]], 1, 38],
      [1360, [[20, 78], [14, 62]], 3, 39],
      [1412, [[21, 52], [15, 32]], 0, 40],
    ];
    for (const [x, steps, top, seed] of T) roof(g, x, tower(g, x, steps, face + (seed % 3) * 0.018, seed), top, face);
    // Bridges from one tower to the next.
    for (const [a, b, y] of [[1022, 1050, 118], [1134, 1154, 96], [1324, 1342, 92], [1378, 1394, 108]]) {
      g.fillStyle = tone(face * 1.4, ink.wall);
      g.fillRect(a, y, b - a, 5);
      g.fillStyle = light ? "rgba(255,255,255,.6)" : `rgba(${ink.lamp},.6)`;
      for (let x = a + 2; x < b - 2; x += 3.4) g.fillRect(x, y + 1.4, 2, 1.8);
    }
  };

  const rail = (g: Pen) => {
    for (let x = 872; x < 1440; x += 92) {
      g.fillStyle = tone(light ? 0.3 : 0.2, ink.wall);
      g.beginPath();
      g.moveTo(x - 7, RAIL + 5);
      g.lineTo(x + 7, RAIL + 5);
      g.lineTo(x + 2.6, RAIL + 11);
      g.lineTo(x + 2.6, STREET);
      g.lineTo(x - 2.6, STREET);
      g.lineTo(x - 2.6, RAIL + 11);
      g.fill();
    }
    g.fillStyle = tone(light ? 0.36 : 0.26, ink.wall);
    g.fillRect(800, RAIL, 660, 5);
    g.fillStyle = light ? tone(0.6, ink.cyan) : `rgba(${ink.cyan},.7)`;
    g.fillRect(800, RAIL + 3.4, 660, 0.7);
    // The stop: a glass roof on two posts.
    g.strokeStyle = tone(light ? 0.5 : 0.42, ink.wall);
    g.lineWidth = 1;
    for (const x of [STATION - 30, STATION + 30]) {
      g.beginPath();
      g.moveTo(x, RAIL);
      g.lineTo(x, RAIL - 17);
      g.stroke();
    }
    g.fillStyle = light ? "rgba(255,255,255,.6)" : `rgba(${ink.cyan},.18)`;
    g.beginPath();
    g.moveTo(STATION - 38, RAIL - 16);
    g.quadraticCurveTo(STATION, RAIL - 24, STATION + 38, RAIL - 16);
    g.quadraticCurveTo(STATION, RAIL - 20.6, STATION - 38, RAIL - 16);
    g.fill();
    g.stroke();
  };

  /** The low houses along the water, with their awnings, stairs and pipes. */
  const shops = (g: Pen) => {
    const q = seeded(44);
    let x = 838;
    let n = 0;
    while (x < 1444) {
      const w = 30 + q() * 24;
      const top = 134 - q() * 9 + (n % 3) * 4;
      const face = (light ? 0.3 : 0.205) + (n % 2) * 0.03;
      g.fillStyle = tone(face, ink.wall);
      g.fillRect(x, top, w, STREET - top + 1);
      g.fillStyle = tone(face * (light ? 1.4 : 1.6), ink.wall);
      g.fillRect(x - 0.8, top - 0.6, w + 1.6, 1.8);
      // Pipes down the wall and boxes that hum.
      g.fillRect(x + w - 4, top, 1, STREET - top);
      g.fillRect(x + w - 9, top - 4.4, 6, 4);
      g.fillRect(x + w - 1.8 - q() * 12, top - 9, 0.8, 9);
      // The floor above it: shutters, a sill with something growing on it, and a joint every few feet.
      g.fillStyle = tone(face * (light ? 1.14 : 1.24), ink.wall);
      for (let v = top + 6; v < 150; v += 5) g.fillRect(x, v, w, 0.5);
      for (let u = x + 5, k = 0; u < x + w - 14; u += 9.6, k++) {
        const open = q() < 0.55;
        g.fillStyle = tone(face * (light ? 1.5 : 1.7), ink.wall);
        g.fillRect(u - 0.8, top + 4.6, 6.6, 8.6);
        g.fillStyle = open ? (light ? "rgba(255,255,255,.72)" : `rgba(${ink.lamp},.72)`) : tone(face * (light ? 1.2 : 0.7), ink.wall);
        g.fillRect(u, top + 5.4, 5, 7);
        g.fillStyle = tone(face * (light ? 1.7 : 0.55), ink.wall);
        if (open) g.fillRect(u + 2.2, top + 5.4, 0.6, 7);
        else for (let v = 0; v < 6; v += 1.5) g.fillRect(u, top + 6 + v, 5, 0.5);
        if (k % 3 === n % 3) {
          g.fillStyle = tone(light ? 0.6 : 0.5, ink.lime);
          for (let v = 0; v < 5; v++) {
            g.beginPath();
            g.arc(u + v * 1.3, top + 13 - (v % 2) * 0.8, 1.2, 0, TAU);
            g.fill();
          }
        }
      }
      // What is lit inside the shop, and the awning over it.
      const [from, wide] = [x + 5, w - 14];
      const colour = [ink.lamp, ink.cyan, ink.lamp, ink.pink][n % 4];
      const glass = g.createLinearGradient(0, 156, 0, STREET);
      glass.addColorStop(0, light ? "rgba(255,255,255,.75)" : `rgba(${colour},.85)`);
      glass.addColorStop(1, light ? "rgba(255,255,255,.4)" : `rgba(${colour},.36)`);
      g.fillStyle = glass;
      g.fillRect(from, 157, wide, STREET - 157);
      g.fillStyle = tone(face * (light ? 1.7 : 0.6), ink.wall);
      for (let u = from; u <= from + wide; u += wide / 3) g.fillRect(u - 0.4, 157, 0.8, STREET - 157);
      if (n % 2) {
        const awning = [ink.pink, ink.cyan, ink.amber][n % 3];
        for (let i = 0; i < 6; i++) {
          g.fillStyle = i % 2 ? tone(light ? 0.62 : 0.5, awning) : light ? "#fff" : tone(0.7, [220, 220, 240]);
          g.beginPath();
          g.moveTo(from + 1.5 + (i / 6) * (wide - 3), 153.6);
          g.lineTo(from + 1.5 + ((i + 1) / 6) * (wide - 3), 153.6);
          g.lineTo(from - 1.5 + ((i + 1) / 6) * (wide + 3), 158.6);
          g.lineTo(from - 1.5 + (i / 6) * (wide + 3), 158.6);
          g.fill();
        }
      } else {
        // Blinds with a paper lantern at each end.
        g.fillStyle = tone(light ? 0.55 : 0.34, ink.violet);
        g.fillRect(from - 1, 154.4, wide + 2, 2.4);
        for (const u of [from + 1.5, from + wide - 1.5]) {
          if (!light) glow(g, u, 160, 8, ink.amber, 0.5);
          g.fillStyle = light ? tone(0.7, ink.amber) : `rgb(${ink.amber})`;
          g.beginPath();
          g.ellipse(u, 160, 1.7, 2.3, 0, 0, TAU);
          g.fill();
        }
      }
      x += w + (q() < 0.3 ? 5 : 0.6);
      n++;
    }
  };

  /** Wires between the houses, never straight. */
  const wires = (g: Pen) => {
    g.strokeStyle = tone(light ? 0.42 : 0.36, ink.line);
    g.lineWidth = 0.5;
    for (const [a, ya, b, yb, sag] of [[1024, 84, 1108, 70, 13], [1024, 88, 1108, 76, 16], [1178, 70, 1292, 60, 20], [1180, 76, 1290, 68, 18], [1322, 66, 1396, 50, 12], [960, 100, 1000, 88, 7]]) {
      g.beginPath();
      g.moveTo(a, ya);
      g.quadraticCurveTo((a + b) / 2, (ya + yb) / 2 + sag, b, yb);
      g.stroke();
    }
  };

  /** Somebody under an umbrella. */
  const person = (g: Pen, x: number, y: number, colour: Rgb, body = light ? tone(0.78, ink.line) : tone(0.04, ink.line)) => {
    g.fillStyle = body;
    g.beginPath();
    g.arc(x, y - 9.2, 1.3, 0, TAU);
    g.fill();
    g.beginPath();
    g.moveTo(x - 1.9, y - 7.6);
    g.lineTo(x + 1.9, y - 7.6);
    g.lineTo(x + 2.3, y - 2.6);
    g.lineTo(x + 1.2, y);
    g.lineTo(x, y - 2.4);
    g.lineTo(x - 1.2, y);
    g.lineTo(x - 2.3, y - 2.6);
    g.fill();
    g.strokeStyle = g.fillStyle;
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(x + 1.6, y - 5.6);
    g.lineTo(x + 1.6, y - 13);
    g.stroke();
    // Clear umbrellas with a lit rim.
    g.fillStyle = `rgba(${colour},${light ? 0.4 : 0.34})`;
    g.beginPath();
    g.moveTo(x - 4.4, y - 11.4);
    g.quadraticCurveTo(x + 1.4, y - 18.4, x + 7.4, y - 11.4);
    g.quadraticCurveTo(x + 1.4, y - 13, x - 4.4, y - 11.4);
    g.fill();
    g.strokeStyle = `rgba(${colour},.95)`;
    g.lineWidth = 0.55;
    g.stroke();
  };
  /** People on the quay. */
  const people = (g: Pen) => {
    for (const [x, colour] of [[1050, ink.pink], [1132, ink.cyan], [1141, ink.violet], [1272, ink.amber], [1352, ink.pink], [1388, ink.lime]] as const) person(g, x, STREET + 3, colour);
  };

  const still = (g: Pen) => {
    const back = aside((c) => {
      const G = c.createLinearGradient(0, 0, 0, STREET);
      G.addColorStop(0, ground);
      G.addColorStop(1, tone(light ? 0.34 : 0.2, ink.haze));
      c.fillStyle = G;
      c.fillRect(SCENE.left, 0, SCENE.width, STREET);
      if (!light) stars(c, 40);
      haze(c, 1240, 150, 250, 70, 0, tone(light ? 0.36 : 0.34, ink.haze), light ? 0.6 : 0.7);
      farCity(c);
      haze(c, 1180, 160, 340, 34, 0, tone(light ? 0.26 : 0.24, ink.haze), 0.6);
      midCity(c);
    });
    const front = aside((c) => {
      rail(c);
      shops(c);
      wires(c);
      SIGNS.forEach((one, i) => sign(c, one, lit(i)));
    });
    const whole = aside((c) => {
      stamp(c, back);
      stamp(c, front);
      // The wet street gives all of it back, upside down and broken by the ripples.
      c.fillStyle = tone(light ? 0.2 : 0.07, ink.wall);
      c.fillRect(SCENE.left, STREET, SCENE.width, SCENE.height - STREET);
      const q = seeded(91);
      for (let y = 0; y < 74; y += 1.6) {
        const shift = (q() - 0.5) * (1 + y * 0.09);
        c.save();
        c.beginPath();
        c.rect(SCENE.left, STREET + y, SCENE.width, 1.3 + q() * 0.5);
        c.clip();
        c.globalAlpha = (light ? 0.5 : 0.62) * (1 - smooth(y / 74));
        c.translate(shift, STREET * 2);
        c.scale(1, -1);
        stamp(c, back);
        stamp(c, front);
        c.restore();
      }
      c.fillStyle = tone(light ? 0.44 : 0.34, ink.wall);
      c.fillRect(SCENE.left, STREET - 0.4, SCENE.width, 1.4);
      people(c);
      // Gone before it reaches the cards below it.
      c.globalCompositeOperation = "destination-in";
      const under = c.createLinearGradient(0, 196, 0, 246);
      under.addColorStop(0, "#000");
      under.addColorStop(1, "transparent");
      c.fillStyle = under;
      c.fillRect(SCENE.left, 0, SCENE.width, SCENE.height);
      c.globalCompositeOperation = "source-over";
      fadeLeft(c, 830, 1080);
    });
    stamp(g, whole);
  };

  // ── What moves ──
  /** A fish made of light. `swim` is where its tail is in its stroke. */
  const fish = (g: Pen, x: number, y: number, s: number, turn: number, swim: number) => {
    const spine = (u: number) => Math.sin(swim - u * 3.1) * (0.6 + u * u * 6.4);
    const thick = (u: number) => 8.4 * Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.03)) ** 0.62 * (1 - u * 0.5);
    const at = (u: number, side: number) => [-(u - 0.42) * 62, spine(u) + side * thick(u)] as const;
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.scale(s, s);
    if (!light) glow(g, 0, 0, 52, ink.cyan, 0.16);
    const body = () => {
      g.beginPath();
      for (let i = 0; i <= 20; i++) g.lineTo(...at(i / 20, -1));
      for (let i = 20; i >= 0; i--) g.lineTo(...at(i / 20, 1));
      g.closePath();
    };
    const colours = g.createLinearGradient(28, 0, -44, 0);
    colours.addColorStop(0, `rgba(${ink.pink},${light ? 0.5 : 0.62})`);
    colours.addColorStop(0.5, `rgba(${ink.violet},${light ? 0.3 : 0.4})`);
    colours.addColorStop(1, `rgba(${ink.cyan},${light ? 0.34 : 0.4})`);
    const edge = `rgba(${ink.cyan},${light ? 0.75 : 0.85})`;
    // Tail and fins, like thin cloth.
    const tail = spine(1);
    const flick = Math.cos(swim - 3.1) * 5;
    for (const side of [-1, 1]) {
      g.fillStyle = `rgba(${side < 0 ? ink.cyan : ink.pink},.22)`;
      g.beginPath();
      g.moveTo(-34, tail);
      g.bezierCurveTo(-46, tail + side * 4, -52, tail + side * 16 + flick, -64, tail + side * 15 + flick);
      g.bezierCurveTo(-57, tail + side * 7 + flick, -50, tail + side * 2, -34, tail);
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 0.5;
      g.stroke();
      g.beginPath();
      const [fx, fy] = at(0.36, side);
      g.moveTo(fx, fy);
      g.quadraticCurveTo(fx - 7, fy + side * 9, fx - 17, fy + side * 9 + Math.sin(swim) * 2);
      g.quadraticCurveTo(fx - 11, fy + side * 3, fx - 11, fy - side);
      g.fill();
      g.stroke();
    }
    body();
    g.fillStyle = colours;
    g.fill();
    g.save();
    g.clip();
    // Scales, and the lines the light is made of.
    g.strokeStyle = `rgba(255,255,255,${light ? 0.55 : 0.28})`;
    g.lineWidth = 0.45;
    for (let i = 5; i < 17; i++)
      for (let k = -2; k <= 2; k++) {
        const [sx] = at(i / 20, 0);
        g.beginPath();
        g.arc(sx, spine(i / 20) + k * 3.4 + (i % 2) * 1.7, 2.1, -1.2, 1.2);
        g.stroke();
      }
    g.fillStyle = light ? "rgba(255,255,255,.34)" : "rgba(8,9,12,.3)";
    for (let v = -14; v < 14; v += 2) g.fillRect(-40, v, 80, 0.6);
    g.restore();
    body();
    g.strokeStyle = edge;
    g.lineWidth = 0.7;
    g.stroke();
    g.fillStyle = light ? tone(0.9, ink.line) : "#fff";
    g.beginPath();
    g.arc(20.4, spine(0.08) - 2, 1.1, 0, TAU);
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 0.5;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(26, spine(0) + side);
      g.quadraticCurveTo(31, spine(0) + side * 3, 33, spine(0) + side * 6);
      g.stroke();
    }
    g.restore();
  };

  /** A small flying car, seen from the side. */
  const car = (g: Pen, x: number, y: number, way: 1 | -1, s: number, colour: Rgb) => {
    g.save();
    g.translate(x, y);
    g.scale(way * s, s);
    if (!light) {
      const beam = g.createLinearGradient(7, 0, 26, 0);
      beam.addColorStop(0, `rgba(${ink.lamp},.42)`);
      beam.addColorStop(1, `rgba(${ink.lamp},0)`);
      g.fillStyle = beam;
      g.beginPath();
      g.moveTo(7, 0);
      g.lineTo(26, -2);
      g.lineTo(26, 4);
      g.fill();
    }
    g.fillStyle = tone(light ? 0.66 : 0.4, ink.wall);
    g.beginPath();
    g.moveTo(-8, 0.6);
    g.quadraticCurveTo(-8, -2, -4.6, -2.2);
    g.quadraticCurveTo(-2, -4.8, 2, -4.4);
    g.quadraticCurveTo(4.6, -3.8, 5.6, -1.8);
    g.quadraticCurveTo(8.4, -1.4, 8.2, 0.8);
    g.quadraticCurveTo(4, 2.2, -6.6, 1.8);
    g.fill();
    g.fillStyle = light ? "rgba(255,255,255,.8)" : `rgba(${ink.cyan},.6)`;
    g.beginPath();
    g.moveTo(-2.6, -2.4);
    g.quadraticCurveTo(-0.4, -4, 1.8, -3.6);
    g.quadraticCurveTo(3.6, -3.2, 4.2, -2);
    g.fill();
    g.fillStyle = `rgba(${colour},.95)`;
    g.fillRect(-6, 1.7, 11, 0.9);
    g.fillStyle = `rgb(${ink.pink})`;
    g.fillRect(-8.2, -1, 1.1, 1.3);
    g.restore();
  };

  /** Three cars on one beam, their middle at x. */
  const train = (g: Pen, x: number) => {
    for (const [i, dx] of [-24, 0, 24].entries()) {
      g.fillStyle = light ? "#fff" : tone(0.5, [208, 206, 236]);
      g.strokeStyle = line(light ? 0.6 : 0.3);
      g.lineWidth = 0.6;
      g.beginPath();
      if (i === 2) {
        g.moveTo(x + dx - 11.4, RAIL - 10);
        g.lineTo(x + dx + 3, RAIL - 10);
        g.quadraticCurveTo(x + dx + 13, RAIL - 8, x + dx + 14, RAIL + 0.6);
        g.lineTo(x + dx - 11.4, RAIL + 0.6);
        g.closePath();
      } else g.roundRect(x + dx - 11.4, RAIL - 10, 22.8, 10.6, i ? 1 : [4, 1, 1, 4]);
      g.fill();
      g.stroke();
      g.fillStyle = light ? tone(0.66, ink.wall) : `rgb(${ink.lamp})`;
      for (let k = 0; k < 4; k++) g.fillRect(x + dx - 9 + k * 4.4, RAIL - 7.8, 3.2, 3.2);
      g.fillStyle = `rgb(${ink.pink})`;
      g.fillRect(x + dx - 11, RAIL - 3, i === 2 ? 23.6 : 22, 1);
    }
  };

  /** How long the train takes: it comes in, waits, and goes on. */
  const trainAt = (u: number) => {
    if (u < 0.22) return 860 + (STATION - 860) * (1 - (1 - u / 0.22) ** 2.4);
    if (u < 0.42) return STATION;
    if (u < 0.62) return STATION + 260 * ((u - 0.42) / 0.2) ** 2.4;
    return null;
  };

  const move = (g: Pen, t: number, period: number, moving: boolean) => {
    const q = (t / period) * TAU;
    // The train stands at its stop where nothing moves.
    const x = moving ? trainAt((t / period) % 1) : STATION;
    if (x !== null) {
      g.save();
      g.globalAlpha = smooth((x - 900) / 90);
      train(g, x);
      g.restore();
    }
    fish(g, 1050 + Math.sin(q) * 30, 31 + Math.sin(q * 2) * 5, 0.92, Math.cos(q * 2) * 0.05 - 0.05, q * 8);
    if (!moving) return;
    for (const [i, [y, way, s, colour, at]] of ([[22, 1, 0.8, ink.cyan, 0], [30, -1, 0.66, ink.amber, 0.3], [23, 1, 0.7, ink.lime, 0.62]] as const).entries()) {
      const u = (t / period + at) % 1;
      const over = way > 0 ? 1130 + u * 330 : 1450 - u * 330;
      g.globalAlpha = Math.min(1, Math.min(u, 1 - u) * 8);
      car(g, over, y + Math.sin(q * 3 + i) * 1.1, way, s, colour);
    }
    g.globalAlpha = 1;
    if (light) return;
    // Rain, thin and only against the dark of the city.
    const r = seeded(17);
    g.strokeStyle = "rgba(190,204,255,.2)";
    g.lineWidth = 0.6;
    g.beginPath();
    for (let i = 0; i < 46; i++) {
      const [a, b, speed] = [r(), r(), 6 + Math.floor(r() * 4)];
      const y = ((b + (t / period) * speed) % 1) * 190;
      const px = 940 + a * 510 - y * 0.12;
      g.moveTo(px, y);
      g.lineTo(px - 1.1, y + 9);
    }
    g.stroke();
  };

  return { still, move, person, car, train, windows, roof, tower, fish, tube };
}
