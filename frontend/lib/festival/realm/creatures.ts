import { kit } from "../kit";
import { TAU, glow, seeded, type Look, type Pen, type Rgb } from "../look";
import type { Runes } from "./runes";

/** What lives in this world beside its peoples. Feet at x, y; `on` is how awake it is, `since` how long it has been. */
export function creatures(look: Look, { ink, spark }: Runes) {
  const { light, tone } = look;
  const { line, wash, form, draw, disc, at, lamp, inside } = kit(look, ink.line);
  const white = light ? "#ffffff" : tone(0.78, [226, 232, 250]);
  const moss = tone(light ? 0.52 : 0.46, ink.grass);
  const dark = light ? "#2c2a3a" : "#12121a";

  /** A toadstool with a lit underside. */
  const toadstool = (g: Pen, x: number, y: number, s: number, colour: Rgb, on = 0.5) =>
    at(g, x, y, s, () => {
      if (!light) glow(g, 0, -8, 15, colour, 0.26 + on * 0.3);
      form(g, "M-1.6 0C-1-3-1.4-6-1-9L1.2-9C1-6 1.4-3 2.2 0Z", white, 0.5);
      form(g, "M-7.4-8C-7-13.4-3-16 .2-16C3.8-16 7.4-13 7.6-8C4-6.8-4-6.8-7.4-8Z", wash(colour, 0.76), 0.6);
      form(g, "M-6.2-7.8C-3-6.9 3-6.9 6.4-7.8C3-8.8-3-8.8-6.2-7.8Z", light ? "#fff4d6" : `rgb(${ink.lamp})`, 0.35);
      for (const [dx, dy, r] of [[-3.6, -11.4, 1.1], [0.4, -13.6, 1.3], [4, -10.8, 0.9]]) disc(g, dx, dy, r, white, 0);
    });

  /** A fairy no bigger than a mushroom, with a wand. */
  const fairy = (g: Pen, x: number, y: number, s: number, on: number, since: number) =>
    at(g, x, y, s, () => {
      toadstool(g, 0, 0, 1.06, ink.rose, on);
      toadstool(g, -10, 0, 0.6, ink.magic, on);
      toadstool(g, 9.6, 0, 0.5, ink.gold, on);
      const up = on * (4 + Math.sin(since * 3.4) * 1.2);
      const beat = 0.8 + Math.sin(since * 24) * 0.2 * on;
      at(g, 0, -17 - up, 1, () => {
        if (!light || on) glow(g, 0, -4, 15, ink.gold, 0.16 + on * 0.24);
        for (const side of [-1, 1]) at(g, side * 0.6, -5.6, 1, () => {
          g.scale(side * beat, 1);
          form(g, "M0 0C3-6 8.6-7.6 9.4-4.6C9.8-2 5 .6 0 .4Z", `rgba(${ink.rune},.42)`, 0.4);
          form(g, "M0 .4C4 1 6.6 3 5.4 5C4 6.4 1 4 0 .8Z", `rgba(${ink.magic},.36)`, 0.35);
        });
        draw(g, "M-.6-2L-1.2 1.6M.8-2L1.6 1.4", 0.9, wash(ink.skin, 0.96));
        form(g, "M-1-6.4L1.2-6.4L3-1.4L1.4-2L.2-1L-1-2L-2.8-1.4Z", wash(ink.leaf, 0.74), 0.45);
        disc(g, 0.2, -8, 1.8, wash(ink.skin, 0.96), 0.45);
        form(g, "M-1.8-7.8C-2-10.6 2.2-10.8 2.2-8C1-9-.6-9-1.8-7.8ZM.4-10C1-11.8 2.4-11.8 2.2-10.6Z", wash(ink.gold, 0.9), 0.4);
        draw(g, "M1-5.6L4.4-7", 0.8, wash(ink.skin, 0.96));
        draw(g, "M4.4-7L7-9.4", 0.5);
        spark(g, 7.4, -9.8, 1.8 + on * 0.8, ink.gold);
        if (on) for (let i = 0; i < 4; i++) {
          const u = (since * 0.7 + i / 4) % 1;
          spark(g, 7.4 + Math.sin(i * 3 + u * 5) * 4, -9 + u * 13, 1.3 * (1 - u * 0.5), i % 2 ? ink.rune : ink.gold, on * (1 - u));
        }
      });
    });

  /** A young griffin; it stretches its wings when somebody comes near. */
  const griffin = (g: Pen, x: number, y: number, s: number, on: number, since: number) =>
    at(g, x, y, s, () => {
      const fur = wash(ink.gold, 0.6);
      const down = light ? "#fdf5e4" : tone(0.62, [226, 212, 186]);
      const flap = on * (0.7 + 0.3 * Math.sin(since * 5));
      draw(g, "M-9-6C-14-5-15-10-12.6-12", 1.4, fur);
      form(g, "M-12.4-11.4C-15.6-12-15-15.6-12-16C-10.6-14-11-12-12.4-11.4Z", wash(ink.wood, 0.8), 0.45);
      const wing = (k: number, colour: string) => at(g, -0.4, -11, 1, () => {
        g.rotate(-0.1 + flap * 0.95);
        g.scale(k, k);
        form(g, "M0 1.4C-3-5-9-9-17-9.6C-15.4-7.6-14.4-7-12.6-6.4C-15-6-15.6-5.4-16-4.6C-13.6-3.4-12-3.4-10.4-3.4C-12-2.6-12.4-2-12.6-1C-8 1-3 3.4 0 4Z", colour, 0.55);
        draw(g, "M-2 .6C-5-2-9-4.6-13-6.2M-2 1.8C-5 .2-8-1.8-11-3.2", 0.35);
      });
      wing(0.86, wash(ink.gold, 0.44));
      form(g, "M-10-3.6C-10.6-9-6-11.4-1-11C4-11 6-8 5.4-4C2-2.6-6-2.6-10-3.6Z", fur, 0.6);
      form(g, "M-9.6-5C-11-2-9.6-1.4-9.4 0L-5.8 0C-6-1.6-6-2.6-5-4Z", fur, 0.5);
      draw(g, "M2.6-4L2.8-.4M5-4.6L5.8-.4", 1.6, wash(ink.ember, 0.8));
      draw(g, "M1.8 0L4.4 0M4.8 0L7.4 0", 1, wash(ink.ember, 0.8));
      wing(1, fur);
      form(g, "M1-10C1-15 3.4-18.4 7-18.4C10.4-18.4 11.4-15.6 10.2-13.4C9-10.6 7.4-8 6.4-4.6C4-4.4 2-6 1-10Z", down, 0.6);
      draw(g, "M3-9L4-8L5-9.2M4.4-6.6L5.4-5.6L6.2-7", 0.35);
      form(g, "M10.2-16.6C13-16.6 14.6-15 13.4-12.4C12.4-13.4 11.2-13.4 10-13.4Z", wash(ink.gold, 0.95), 0.5);
      form(g, "M4.4-17.6L3-21.4L6.6-18.6Z", down, 0.45);
      disc(g, 8.6, -15.6, 0.7, dark, 0);
    });

  /** A dragon just out of the egg: it hiccups a spark. */
  const hatchling = (g: Pen, x: number, y: number, s: number, on: number, since: number) =>
    at(g, x, y, s, () => {
      const skin = wash(ink.rune, 0.62);
      const belly = light ? "#fdf4dc" : tone(0.6, [226, 212, 176]);
      const puff = on * Math.max(0, Math.sin(since * 2.6));
      form(g, "M-6-6C-10-7-12-3.6-15.6-5.6L-14.4-2.6C-11-1-7-1.6-4-2.6Z", skin, 0.5);
      form(g, `M-2-11C-6-${18 + on * 4}-12-${17 + on * 5}-14-${14 + on * 4}C-11-14-11-12.4-10.4-11.4C-8.4-12-7.4-11-7-9.6C-5-10.4-3-9-2-7.6Z`, wash(ink.magic, 0.5), 0.5);
      form(g, "M-6-3C-7-9-4-12.6 0-12.6C4-12.4 5-8 4-3Z", skin, 0.6);
      form(g, "M0-10C3.4-9.6 4-6 3.4-2L-.6-2C-1-5-1-8 0-10Z", belly, 0.35);
      form(g, "M-1-12C-2-18 1-21.4 5-21.2C8-21 9.4-19 12.4-18.2C13.6-17 12.6-15 10.4-14.8C7-14.4 5-13 3.6-11Z", skin, 0.6);
      form(g, "M2-20.6L-1.6-24L3.6-21.4ZM-.4-17.6L-3.6-19.4L-.8-15.4Z", wash(ink.gold, 0.9), 0.45);
      disc(g, 5.8, -18.2, 1.3, white, 0.35);
      disc(g, 6.2, -18.1, 0.75, dark, 0);
      draw(g, "M8.4-15.6C9.6-15.6 11-15.8 12-16.4M11.4-17.6L11.5-17.5", 0.5);
      for (const dx of [-4.6, 2.6]) form(g, `M${dx - 1.6} 0C${dx - 1.6}-2 ${dx + 1}-2.4 ${dx + 2.6} 0Z`, skin, 0.45);
      // The egg it came from.
      form(g, "M-9 0C-9.4-3-8.8-4.6-8-5.6L-6.4-3.8L-4.8-6L-3-3.8L-1-5.4L.6-3.6L2.4-5.4C3.6-3.8 3.8-2 3.4 0Z", light ? "#fbf7f0" : tone(0.68, [220, 214, 226]), 0.6);
      for (const [dx, dy] of [[-6.6, -2], [-2, -1.8], [1.6, -2.6]]) disc(g, dx, dy, 0.6, wash(ink.magic, 0.6), 0);
      if (puff > 0.1) for (let i = 0; i < 3; i++) {
        const u = (since * 0.8 + i / 3) % 1;
        spark(g, 14 + u * 9, -17 - u * 5 + i, 2 * (1 - u * 0.6), i % 2 ? ink.gold : ink.ember, puff * (1 - u));
      }
    });

  /** A white hind with a horn of light, and flowers where it steps. */
  const unicorn = (g: Pen, x: number, y: number, s: number, nod = 0) =>
    at(g, x, y, s, () => {
      if (!light) glow(g, 0, -13, 26, ink.rune, 0.24);
      draw(g, "M-7-9L-8.4-4.6L-7.4 0M-5-9L-4.4-4.4L-5.2 0", 1.5, light ? tone(0.34, ink.rock) : tone(0.6, [200, 210, 236]));
      form(g, "M-9-14C-14-14-13-7-16-4C-12.6-5-10.6-9-8.6-11Z", wash(ink.magic, 0.4), 0.4);
      form(g, "M-9-9C-10-13.4-7-15.6-2-15C2-14.8 4-15.6 5.6-14C6-10.6 4-8 1-8.4C-3-7.6-6-7.6-9-9Z", white, 0.55);
      draw(g, "M3-9.4L4.4-4.6L3.4 0M5-10L7.4-5.6L7.2 0", 1.5, white);
      draw(g, "M2.2-9.4L3.6-4.6L2.6 0M8 0L8.2-5.6", 0.35);
      at(g, 4.6, -13.4, 1, () => {
        form(g, "M-2 0C-1-5 1.4-9 4.6-10.4L9.4-7.4C10-6 9-5.4 8-5.6L5-6.6C4-4 3-1 2 2Z", white, 0.55);
        form(g, "M-2.4 1C-3.4-4 .4-9.6 4-11C2.4-8.6 2.4-6 1-4C1-2-1 0-2.4 1Z", wash(ink.magic, 0.5), 0.4);
        draw(g, "M5.4-10L10-17", 1.1, wash(ink.gold, 0.95));
        if (!light) glow(g, 10, -17, 9, ink.gold, 0.6);
        spark(g, 10, -17, 1.8, ink.gold);
        disc(g, 6, -8, 0.45, dark, 0);
      }, nod);
    });

  /** An old one of the woods: a walking tree with a face and birds in its hair. `step` sways it. */
  const treefolk = (g: Pen, x: number, y: number, s: number, step: number) =>
    at(g, x, y, s, () => {
      const bark = tone(light ? 0.46 : 0.44, ink.wood);
      const shade = tone(light ? 0.6 : 0.3, ink.wood);
      form(g, "M-5-26C-7-14-8-8-13-1L-7.6-.4L-5-7L-2.6 0L2 0L1-8L5-1L11-.6C7-8 6-16 5-26Z", bark, 0.6);
      draw(g, "M-3.4-22C-4-16-4.6-10-6.4-5M2.6-22C3-15 3.6-10 5.6-5M-.4-12L-.2-6", 0.45, shade);
      g.save();
      g.rotate(step * 0.05);
      draw(g, "M-5-29C-11-27-13-21-13.6-14L-16-11M-13.6-14L-12-10.4M-13.6-14L-14-9.6", 2, bark);
      draw(g, "M5-29C10-31 13.6-34 16-40L15-44M16-40L18.6-43M16-40L19.6-40.4", 2, bark);
      form(g, "M-6-24C-7-34-5-42 0-42C5-42 7-34 6-24C3-22-3-22-6-24Z", bark, 0.6);
      for (const side of [-1, 1]) {
        disc(g, side * 2.4, -33.4, 0.9, light ? dark : `rgb(${ink.gold})`, 0);
        draw(g, side < 0 ? "M-4.4-35.8C-3-37-1.6-36.6-1-35.6" : "M4.4-35.8C3-37 1.6-36.6 1-35.6", 0.8, shade);
      }
      form(g, "M-1-32.6L1-32.6L1.6-29.4L-1.4-29.4Z", shade, 0);
      form(g, "M-5.4-28.6C-2-27.2 2-27.2 5.4-28.6C5-22-1-16-1.4-14C-4-18-5.4-23-5.4-28.6Z", moss, 0.5);
      draw(g, "M-2.4-27C0-26 1.6-26.2 2.6-27", 0.6);
      const q = seeded(8);
      for (const [cx, cy, r, k] of [[-6, -44, 7, 0.62], [6, -45, 7, 0.6], [0, -49, 8.6, 0.5], [-1, -43, 6, 0.42], [16, -44, 3.4, 0.5], [-15, -11, 2.6, 0.5]])
        for (let i = 0; i < r * 5; i++) {
          const [a, d] = [q() * TAU, Math.sqrt(q()) * r];
          disc(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.74, 1 + q() * 1.2, tone((light ? k : k * 0.86) + q() * 0.12, i % 6 ? ink.leaf : ink.rose), 0, 0.7 + q() * 0.6, q() * 3);
        }
      g.restore();
    });

  /** A hill that is somebody asleep: a stone giant on their back, with trees growing on them. The ground is y. */
  const giant = (g: Pen, x: number, y: number, s: number, breath: number, face: number) =>
    at(g, x, y, s, () => {
      const rock = tone(face, ink.rock);
      const up = breath * 1.6;
      const body = `M-66 2C-62-8-52-9-46-6C-42-20-30-${26 + up}-14-${25 + up}C0-${24 + up} 8-17 14-11C16-15 18-20 21-21C23-22 25-20 26-19C27-21 29-21.4 30-20C31-22 33-28 36-28C38-28 38.6-24 39-22C41-24.6 45-26 49-24C56-22 60-12 63-4C64-1 65 0 66 2Z`;
      form(g, body, rock, 0.6);
      inside(g, body, () => {
        g.fillStyle = light ? "rgba(60,66,104,.13)" : "rgba(4,6,18,.32)";
        g.beginPath();
        g.ellipse(-2, 6, 70, 13, 0, 0, TAU);
        g.fill();
        g.fillStyle = moss;
        g.beginPath();
        g.moveTo(-70, 4);
        for (let i = 0; i <= 14; i++) g.lineTo(-48 + i * 4.4, -8 - Math.sin((i / 14) * Math.PI) * (13 + up) - (i % 2) * 3);
        for (let i = 14; i >= 0; i--) g.lineTo(-48 + i * 4.4, -34);
        g.fill();
      });
      // The face looks at the sky: a shut eye, the corner of a mouth, an ear, and grass for a beard and hair.
      draw(g, "M39.6-17.6C41-16.2 43.4-16.4 44.6-18", 0.8);
      draw(g, "M27-17.4L30.4-15.4M38-23L39.4-20.6", 0.6);
      disc(g, 47, -11, 2.2, tone(face * (light ? 0.8 : 1.2), ink.rock), 0.5, 2.8);
      form(g, "M50-23.6C57-22 60-12 63-4C64-1 65 0 66 2L52 2C54-4 50-6 51-12C52-17 47-20 50-23.6Z", moss, 0.5);
      form(g, "M14.4-11C16-15 18-20 21-21C22.6-21.6 24-20.4 25-19.4C24-15 27-12 30-11C28-6 22-1 17 2L11 2C12-3 12.4-7 14.4-11Z", moss, 0.5);
      // An arm along the side, the hand open on the grass.
      form(g, "M-22-13C-12-15 2-11 8-4C14-4 18-2 20 2L-2 2C-8-3-16-7-22-7Z", tone(face * (light ? 0.78 : 1.24), ink.rock), 0.55);
      draw(g, "M11-1.4L13 1.6M14.6-1.6L16.6 1.6", 0.5);
      for (const [dx, dy, r, colour] of [[-32, -21, 3.6, ink.leaf], [-20, -26, 4.4, ink.silver], [-8, -25, 3.2, ink.rose], [-40, -14, 2.6, ink.leaf]] as const) {
        draw(g, `M${dx} ${dy - up + 3}L${dx} ${dy - up - r}`, 0.8, tone(0.6, ink.wood));
        for (const [a, b, k] of [[-0.6, -1.3, 0.8], [0.6, -1.4, 0.8], [0, -2, 0.9]]) disc(g, dx + a * r, dy - up + b * r, k * r, wash(colour, light ? 0.62 : 0.56), 0);
      }
    });

  /** Somebody of the lake on a stone, combing her hair. */
  const merfolk = (g: Pen, x: number, y: number, s: number, wave: number) =>
    at(g, x, y, s, () => {
      form(g, "M-9 1C-9-3-5-5-1-4.6C5-5 9-2 9.4 1Z", tone(light ? 0.34 : 0.4, ink.rock), 0.5);
      form(g, `M-2-6C4-7 9-4 11 1C13 3 ${15 + wave} 0 ${17 + wave}-3C${17 + wave} 1 ${16 + wave} 3 14 4C10 5 6 2 3-1C0-2-2-3-2-6Z`, wash(ink.rune, 0.64), 0.55);
      draw(g, "M3-4.6L5-2.6M6-3.6L7.4-1.6", 0.35);
      form(g, "M-2.4-5.4C-3-9-2-11.4-.6-12L1.6-12C2.6-10 2.6-7.6 2.6-5.6Z", wash(ink.skin, 0.96), 0.5);
      form(g, "M-2.6-9.6C-1-10.4 1.4-10.4 2.6-9.6L2.4-7.8C1-8.4-1-8.4-2.6-7.8Z", wash(ink.rose, 0.7), 0.4);
      disc(g, 0.4, -14.2, 2.1, wash(ink.skin, 0.96), 0.45);
      form(g, "M1.6-16.4C-2-17.4-3.4-13-3.8-9C-4-6-5-5-6-4C-3-3.6-1.6-6-1.4-9C-1.4-12-.6-14.6 2.4-14.8Z", wash(ink.ember, 0.7), 0.45);
      draw(g, "M1.4-10.6L4-12.6L2.6-15", 1, wash(ink.skin, 0.96));
    });

  /** A griffin in the air with a rider on it; `beat` is where the wings are. */
  const flyer = (g: Pen, x: number, y: number, s: number, beat: number, turn: number) =>
    at(g, x, y, s, () => {
      const flap = Math.sin(beat);
      const wing = (k: number, colour: string) => {
        g.fillStyle = colour;
        g.strokeStyle = line;
        g.lineWidth = 0.5;
        g.beginPath();
        g.moveTo(4, -2);
        g.quadraticCurveTo(0, -8 * flap - 6, -8 * k, -17 * flap - 4);
        for (const [a, b] of [[-11, 0.72], [-9, 0.62], [-12, 0.42], [-9, 0.34], [-10, 0.1]]) g.lineTo(a * k, (-17 * flap - 4) * b);
        g.quadraticCurveTo(-6, 0, -4, 0);
        g.closePath();
        g.fill();
        g.stroke();
      };
      wing(0.7, wash(ink.gold, 0.4));
      form(g, "M-14-1C-19 1-21-2-23-3C-20 2-17 3-13 2ZM-14-2C-8-4 4-4 9-2C11 0 9 3 5 3C-2 4-10 3-14 1Z", wash(ink.gold, 0.6), 0.5);
      form(g, "M5-2C7-7 10-10 14-11L16-6C14-4 11 0 7 2.4Z", light ? "#fdf5e4" : tone(0.62, [226, 212, 186]), 0.5);
      disc(g, 14.6, -8.4, 3, light ? "#fdf5e4" : tone(0.62, [226, 212, 186]), 0.5);
      form(g, "M17-10C20-10 21-8.4 20-6C19-7 18-7 16.8-6.8Z", wash(ink.gold, 0.95), 0.4);
      disc(g, 15.4, -9, 0.6, dark, 0);
      form(g, "M-1-3L-2-10L2.4-10L3-3Z", wash(ink.magic, 0.7), 0.45);
      form(g, "M-1.6-9.4C-5-8-7-6-10-6C-7-4-4-4-1.6-4.6Z", wash(ink.rose, 0.7), 0.4);
      disc(g, 0.6, -11.8, 1.7, wash(ink.skin, 0.96), 0.4);
      draw(g, "M1-8L6.4-6.6", 0.8, wash(ink.magic, 0.8));
      wing(1, wash(ink.gold, 0.62));
    }, turn);

  /** A great phoenix. `beat` moves its wings; it leaves a tail of light. */
  const phoenix = (g: Pen, x: number, y: number, s: number, beat: number) =>
    at(g, x, y, s, () => {
      const flap = Math.sin(beat) * 5;
      glow(g, 0, 0, 40, ink.ember, light ? 0.22 : 0.44);
      for (const [k, colour] of [[0, ink.gold], [1, ink.ember], [2, ink.rose]] as const)
        draw(g, `M-2 6C${-8 - k * 5} 16 ${-6 + k * 5} 24 ${-14 + k * 7} ${34 - k * 3}`, 1.6 - k * 0.2, `rgba(${colour},.85)`);
      for (const side of [-1, 1]) at(g, 0, 0, 1, () => {
        g.scale(side, 1);
        form(g, `M1-2C8-8 14-${12 + flap} 24-${15 + flap}C23-${11 + flap} 21-${8 + flap * 0.8} 24-${6 + flap * 0.6}C19-5 18-3 19 0C14-1 12 1 12 4C7 2 4 4 1 5Z`, wash(ink.ember, 0.8), 0.5);
        form(g, `M2-1C8-5 12-${8 + flap} 18-${10 + flap}C15-5 11-2 8 1Z`, wash(ink.gold, 0.9), 0);
      });
      form(g, "M-3-3C-3-8-1-11 1-12C3-12 4-10.6 6-9.6L3.6-8.6C4-5 4 2 0 9C-3 5-3.6 1-3-3Z", wash(ink.gold, 0.95), 0.5);
      draw(g, "M0-12C-1-15-3-15-4-14M1-12C1-15 0-17-1-17", 0.6, wash(ink.ember, 1));
      disc(g, 2.2, -10.2, 0.5, dark, 0);
    });

  return { toadstool, fairy, griffin, hatchling, unicorn, treefolk, giant, merfolk, flyer, phoenix, lamp };
}
export type Creatures = ReturnType<typeof creatures>;
