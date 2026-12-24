import { kit } from "../kit";
import { TAU, glow, seeded, type Look, type Pen, type Rgb } from "../look";
import { deepInks } from "./inks";

/** What lives and stands under water. Feet at x, y; `on` from 0 to 1 is how awake it is, `since` the seconds it has been. */
export function life(look: Look) {
  const ink = deepInks(look);
  const pens = kit(look, ink.line);
  const { light, tone, isLit } = look;
  const { line, wash, form, draw, disc, plate, at, lamp, label } = pens;
  const white = light ? "#ffffff" : tone(0.8, [224, 240, 252]);
  const dark = light ? "#24384a" : "#0c1420";
  const glass = light ? "rgba(255,255,255,.62)" : "rgba(150,220,255,.12)";

  /** Coral: `kind` is its build. `up` from 0 to 1 is how far it has grown. */
  const coral = (g: Pen, x: number, y: number, h: number, kind: number, colour: Rgb, up = 1) =>
    at(g, x, y, (h / 20) * (0.3 + 0.7 * up), () => {
      if (isLit(x)) glow(g, 0, -10, light ? 12 : 16, colour, (light ? 0.26 : 0.22) * up);
      const own = wash(colour, 0.78);
      if (kind % 4 === 0) {
        draw(g, "M0 0C0-6-1-9 0-13M0-5C-4-7-6-10-6.4-15M0-7C4-9 6-11 6-17M-4.6-9C-8-10-9.6-12-10-15M4.8-11C8-12 9.6-14 9.6-16M0-13C-2-16-1.4-18-2-20M0-13C2-15 2-18 2.6-19", 2.2, own);
        for (const [a, b] of [[-6.4, -15], [6, -17], [-10, -15], [9.6, -16], [-2, -20], [2.6, -19]]) disc(g, a, b, 1.3, own, 0);
      } else if (kind % 4 === 1) {
        for (const [a, t, w] of [[-6, 12, 4], [0, 19, 4.8], [6, 14, 4.2]]) {
          plate(g, a - w / 2, -t, w, t + 1, w / 2.4, own, 0.5);
          disc(g, a, -t + 0.6, w / 2, tone(light ? 0.36 : 0.4, colour), 0.45, 1.1);
        }
      } else if (kind % 4 === 2) {
        form(g, "M-1 0C-1.4-3-9-6-9.6-12C-9-19-3-20 0-20C5-20 10-17 9.8-11C8-6 1.4-3 1 0Z", own, 0.55);
        draw(g, "M0-2C-1-9-4-14-7-16M0-3C0-10 0-14 0-19M0-3C2-9 5-13 7.6-15M-2.4-8L-7.6-11M2.6-9L8-11", 0.6, tone(light ? 0.4 : 0.34, colour));
      } else {
        form(g, "M-9 0C-10-8-5-12 0-12C6-12 10-7 9 0Z", own, 0.55);
        draw(g, "M-6.6-2C-7-6-5-8-3-7C-1-6-2-3 0-3C2-3 1-7 3-8C6-8 7-5 6.4-2M-2-10C0-9 2-11 4-10.4", 0.7, tone(light ? 0.42 : 0.38, colour));
      }
    });
  /** Seaweed that leans with the water: `sway` in pixels at its tip. */
  const kelp = (g: Pen, x: number, y: number, h: number, sway: number, face = 0.6) => {
    const bend = (u: number) => x + sway * u * u + Math.sin(u * 5 + x) * 2.2 * u;
    g.strokeStyle = tone(face, ink.kelp);
    g.lineWidth = 1.3;
    g.beginPath();
    for (let i = 0; i <= 12; i++) g.lineTo(bend(i / 12), y - (h * i) / 12);
    g.stroke();
    g.fillStyle = tone(face * 0.86, ink.kelp);
    for (let i = 1; i < h / 4; i++) {
      const u = (i * 4) / h;
      const side = i % 2 ? 1 : -1;
      const [a, b] = [bend(u), y - h * u];
      g.beginPath();
      g.moveTo(a, b);
      g.quadraticCurveTo(a + side * 3, b - 4.4, a + side * 6.4 * (1 - u * 0.5), b - 5);
      g.quadraticCurveTo(a + side * 3.6, b - 0.4, a, b);
      g.fill();
    }
  };
  const fish = (g: Pen, x: number, y: number, s: number, colour: Rgb, wag: number) =>
    at(g, x, y, s, () => {
      form(g, `M-5 0L-8.6-2.8C-8-1-8 1-8.6 2.8Z`, wash(colour, 0.66), 0.35);
      form(g, `M6 0C3-3.4-2-3.6-5.4 ${(wag * 0.4).toFixed(2)}C-2 3.4 3 3.2 6 0Z`, wash(colour, 0.78), 0.4);
      disc(g, 3.6, -0.7, 0.5, dark, 0);
    });
  const jelly = (g: Pen, x: number, y: number, s: number, colour: Rgb, beat: number) =>
    at(g, x, y, s, () => {
      const w = 1 + beat * 0.12;
      if (isLit(x)) glow(g, 0, 0, light ? 16 : 20, colour, light ? 0.3 : 0.42);
      for (let i = -2; i <= 2; i++) draw(g, `M${i * 2.4} 1C${i * 2.4 + 2} 6 ${i * 2.4 - 2} ${(10 + beat * 2).toFixed(1)} ${i * 2.6} ${15 - Math.abs(i) * 2}`, 0.7, `rgba(${colour},.7)`);
      g.scale(w, 1 / w);
      form(g, "M-7.4 1C-8-6-3.4-9 0-9C3.4-9 8-6 7.4 1C5.6 0 4.6 2.2 2.6 1.2C1-.2-1-.2-2.6 1.2C-4.6 2.2-5.6 0-7.4 1Z", `rgba(${colour},${light ? 0.42 : 0.5})`, 0.5);
      draw(g, "M-4.6-3C-4-5.6-2-7 0-7", 0.7, "rgba(255,255,255,.7)");
    });
  /** The city's bus. Its name is a joke for whoever writes Rust. */
  const submarine = (g: Pen, x: number, y: number, s: number, on: number, spin: number) =>
    at(g, x, y, s, () => {
      const lit = light ? on : 0.4 + on * 0.6;
      if (lit) {
        const beam = g.createLinearGradient(14, 0, 52, 0);
        beam.addColorStop(0, `rgba(${ink.lamp},${0.6 * lit})`);
        beam.addColorStop(1, `rgba(${ink.lamp},0)`);
        form(g, "M15-9L50-19L50 6L15-6Z", beam, 0);
      }
      // Seen from the side, each of the screw's four blades is as long as it stands upright and as broad as it lies towards us.
      for (let i = 0; i < 4; i++) {
        const blade = spin + (i * TAU) / 4;
        const [tip, broad] = [-7.4 - Math.cos(blade) * 6.4, 0.5 + Math.abs(Math.sin(blade)) * 1.1];
        form(g, `M-20.4-7.4Q${-20.4 - broad} ${tip} -20.4 ${tip}Q${-20.4 + broad} ${tip} -20.4-7.4Z`, wash(ink.brass, 0.9), 0.4);
      }
      form(g, "M-12-11.4L-21-8.5V-6.5L-12-3.6Z", wash(ink.brass, 0.8), 0.5);
      plate(g, -17.6, -11.4, 2.8, 8, 0.5, wash(ink.brass, 0.95), 0.5);
      plate(g, -4, -20, 9, 7, 2, wash(ink.brass, 0.7), 0.55);
      draw(g, "M2-20L2-25L5-25", 1.1);
      form(g, "M-15-7.6C-14-13-6-14.4 1-14.4C10-14.4 16-12 16-7.6C16-3 10-1.6 1-1.6C-7-1.6-14-3-15-7.6Z", wash(ink.brass, light ? 0.62 : 0.66), 0.65);
      form(g, "M-14.6-6C-7-4.6 9-4.6 15.6-6C14-2.6 9-1.6 1-1.6C-7-1.6-13-2.6-14.6-6Z", wash(ink.coral, 0.62), 0.45);
      for (const dx of [-7, 0, 7]) {
        const isOn = isLit(dx + 9);
        if (isOn && !light) glow(g, dx, -9.4, 6, ink.lamp, 0.4);
        disc(g, dx, -9.4, 2.5, light ? (isOn ? "#ffd876" : "#e6f6fb") : isOn ? `rgb(${ink.lamp})` : tone(0.2, ink.water), 0.8);
      }
      label(g, "sub mut", 0.4, -3.9, 2.9, white);
    });
  const clam = (g: Pen, x: number, y: number, s: number, on: number) =>
    at(g, x, y, s, () => {
      const open = 0.24 + on * 0.62;
      at(g, 8, -4, 1, () => {
        form(g, "M0 0C-4-1.6-13-2-17 0C-17.6-7-12-12.4-7-12C-2-11.6 1-6 0 0Z", wash(ink.pink, 0.52), 0.6);
        draw(g, "M-1-1C-3-5-5-8-6.6-11M-2-1C-5-4-9-8-11-10M-2-.6C-7-3-12-5-15.4-5.4", 0.45);
      }, open);
      if (on > 0.2 || !light) glow(g, -1, -6, 12, ink.glow, 0.2 + on * 0.4);
      form(g, "M-9-3.6C-4-5.6 4-5.6 8-3.6C6-1.8-6-1.8-9-3.6Z", wash(ink.coral, 0.5), 0.45);
      disc(g, -1, -6, 2.7, light ? "#fdfcff" : "#dfe9ff", 0.5);
      disc(g, -1.8, -6.8, 0.8, "rgba(255,255,255,.9)", 0);
      form(g, "M-10-3.6C-4-1.6 5-1.6 9-3.6C9.6 0 4 1 0 1C-5 1-10.6 0-10-3.6Z", wash(ink.pink, 0.66), 0.6);
      draw(g, "M-6-2.4L-6.6-.4M-2-2L-2.2.4M2-2L2.2.4M6-2.6L6.6-.6", 0.45);
    });
  /** An octopus that waves with one arm and keeps the others busy. */
  const octopus = (g: Pen, x: number, y: number, s: number, on: number, since: number) =>
    at(g, x, y, s, () => {
      const own = wash(ink.violet, 0.7);
      const w = Math.sin(since * 4) * 3 * on;
      const legs = (d: string) => {
        draw(g, d, 3.6, line);
        draw(g, d, 2.6, own);
      };
      legs("M-4-6C-9-6-11-2-15-2.4C-17-2.8-17-5-15.4-5M-2-4C-5-2-7 0-10-.6M2-4C4-1 6 0 9-.8C11-1.6 11-3.4 9.6-3.6");
      legs(`M4-7C9-7 11-${(9 + on * 4).toFixed(1)} ${(13 + w * 0.3).toFixed(1)}-${(11 + on * 7).toFixed(1)}C${(14 + w).toFixed(1)}-${(14 + on * 8).toFixed(1)} ${(17 + w).toFixed(1)}-${(13 + on * 7).toFixed(1)} ${(16 + w).toFixed(1)}-${(11 + on * 6).toFixed(1)}`);
      form(g, "M-6-5C-8-9-9-12-9-15C-9-20-5-23 0-23C5-23 9-20 9-15C9-12 7.4-9 6-5C3-3-3-3-6-5Z", own, 0.65);
      disc(g, -4.4, -18.6, 1.5, "rgba(255,255,255,.34)", 0, 2.2, 0.5);
      for (const dx of [-3.2, 3.2]) {
        disc(g, dx, -10.6, 1.9, white, 0.4);
        disc(g, dx + 0.4, -10.4, 1, dark, 0);
      }
      draw(g, "M-1.4-7.2C-.6-6.4.6-6.4 1.4-7.2", 0.6);
    });
  /** A hermit crab in a painted shell. */
  const hermit = (g: Pen, x: number, y: number, s: number, on: number, since: number) =>
    at(g, x + Math.sin(since * 1.4) * 5 * on, y, s, () => {
      const own = wash(ink.coral, 0.78);
      const snap = on * Math.abs(Math.sin(since * 5)) * 2;
      draw(g, "M3-4L7-3L8 0M5-4.4L10-4L11.6 0M0-3L2 0M-2-3L-1.6 0", 1.3, own);
      form(g, "M1-5C4-8 8-8.6 10-6.4C10-3.4 6-2 2-2.4Z", own, 0.55);
      draw(g, "M8.6-8L9.4-11.6M6.6-8L6.6-11.6", 0.8, own);
      for (const dx of [9.4, 6.6]) disc(g, dx, -12, 1.1, dark, 0.3);
      form(g, `M10-5C14-6 16-8 ${15}-${(11 + snap).toFixed(1)}C13-10 12.4-9 12.6-8C12-9 11-${(9 + snap).toFixed(1)} 10.4-${(9.4 + snap).toFixed(1)}C9.6-7 9.6-6 10-5Z`, own, 0.55);
      form(g, "M4-2C6-8 3-14-3-15C-10-16-15-11-14-5C-13.6-2-11-.6-8-.6C-3-.4 1 0 4-2Z", wash(ink.brass, 0.5), 0.65);
      draw(g, "M3-4C1-10-4-12-8-10C-11-8-11-4-8-3C-5-2.6-4-5-5.4-6.4C-6.6-7-7.8-6-7.2-5", 0.7);
      draw(g, "M-3-15C-3-12-3-11-2-9.4M-10-14C-9-12-8.6-11.4-8-10M-14-7L-11-6.6M-10-1L-9-3", 0.45);
    });
  /** A diver in an old brass helmet, who waves. */
  const diver = (g: Pen, x: number, y: number, s: number, on: number, since: number) =>
    at(g, x, y, s, () => {
      const suit = wash(ink.sand, 0.72);
      const wave = Math.sin(since * 5) * 0.4 * on;
      for (const dx of [-3.4, 1.4]) {
        plate(g, dx - 1, -7, 3.6, 6, 1, suit, 0.55);
        form(g, `M${dx - 2} 0L${dx - 1.6}-2.6L${dx + 3}-2.6L${dx + 4} 0Z`, wash(ink.brass, 0.8), 0.5);
      }
      form(g, "M-5-15C-6.4-10-6-7-5-5.6L5-5.6C6-7 6.4-10 5-15Z", suit, 0.6);
      plate(g, -5.4, -8.6, 10.8, 1.8, 0.6, wash(ink.brass, 0.8), 0.45);
      draw(g, "M-5-13.6L-8.4-9.6L-6.6-6.4", 2.8, line);
      draw(g, "M-5-13.6L-8.4-9.6L-6.6-6.4", 1.9, suit);
      at(g, 5, -13.6, 1, () => {
        draw(g, "M0 0L4.6-1L6.6-6", 2.8, line);
        draw(g, "M0 0L4.6-1L6.6-6", 1.9, suit);
        disc(g, 6.8, -7, 1.4, suit, 0.5);
      }, (1 - on) * 1.1 + wave);
      form(g, "M-6-15.6C-4-17 4-17 6-15.6L5.4-13.4L-5.4-13.4Z", wash(ink.brass, 0.9), 0.55);
      disc(g, 0, -20, 5.8, wash(ink.brass, 0.72), 0.65);
      disc(g, 0.6, -20, 3.5, light ? "#dff2f6" : `rgba(${ink.glow},.5)`, 0.8);
      draw(g, "M-1.6-21.6C-1-22.8 0-23 1.2-23", 0.8, "rgba(255,255,255,.9)");
      draw(g, "M-6-20L-4.6-20M0-25.8L0-27.4M-1.4-27.4L1.4-27.4", 0.9);
      for (let i = 0; i < 3; i++) {
        const u = (since * 0.5 + i / 3) % 1;
        if (on) disc(g, -3 + Math.sin(u * 6 + i) * 1.6, -28 - u * 14, 0.8 + u, `rgba(255,255,255,${0.6 * on * (1 - u)})`, 0.4 * on);
      }
    });
  const starfish = (g: Pen, x: number, y: number, r: number, colour: Rgb, turn = 0) =>
    at(g, x, y, r / 5, () => {
      form(g, "M0-5.4L1.6-1.8L5.4-1.6L2.4.9L3.4 4.6L0 2.6L-3.4 4.6L-2.4.9L-5.4-1.6L-1.6-1.8Z", wash(colour, 0.76), 0.5);
      for (let i = 0; i < 5; i++) disc(g, Math.sin((i / 5) * TAU) * 2.2, -Math.cos((i / 5) * TAU) * 2.2, 0.4, "rgba(255,255,255,.7)", 0);
    }, turn);
  const bubble = (g: Pen, x: number, y: number, r: number, alpha = 1) => {
    g.strokeStyle = light ? `rgba(${ink.water},${0.75 * alpha})` : `rgba(190,232,255,${0.6 * alpha})`;
    g.lineWidth = 0.6;
    g.fillStyle = `rgba(255,255,255,${(light ? 0.5 : 0.1) * alpha})`;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    g.stroke();
    g.fillStyle = `rgba(255,255,255,${0.9 * alpha})`;
    g.beginPath();
    g.arc(x - r * 0.34, y - r * 0.36, r * 0.24, 0, TAU);
    g.fill();
  };
  /** Pebbles in two small heaps, over `wide` in all: one that lies alone looks like dirt. */
  const pebbles = (g: Pen, x: number, y: number, wide: number, seed: number) => {
    const q = seeded(seed * 13 + 5);
    for (const [middle, sizes] of [[-0.32, [1.5, 2.3, 1.7, 1.2]], [0.32, [1.3, 2, 1.4]]] as const) {
      let left = x + middle * wide - sizes.reduce((sum, r) => sum + r, 0);
      for (const [i, r] of sizes.entries()) {
        disc(g, left + r, y - r * 0.5, r, tone(light ? 0.4 + q() * 0.24 : 0.4 + q() * 0.2, i % 2 ? ink.sand : ink.rock), 0.45, r * 0.72);
        left += r * 1.8;
      }
    }
  };
  return { ink, pens, white, glass, coral, kelp, fish, jelly, submarine, clam, octopus, hermit, diver, starfish, bubble, pebbles, lamp };
}
export type Life = ReturnType<typeof life>;
