import { TAU, glow, smooth, type Pen } from "../look";
import type { Mega } from "./inks";

/** The cat's outline, 100 high, sitting at 0, 0. */
const CAT = "M-19 0C-30-1-34.6-8-33.6-19C-31.6-33-23-43.4-17.4-52C-21.6-55.6-24.6-61-24.4-67.4C-24.4-72-23.4-76-21.8-79.4C-22.8-85.6-23-92-22-97.6C-17.4-95.6-12.4-91.8-9.2-88C-3.4-89.8 3.4-89.8 9.2-88C12.4-91.8 17.4-95.6 22-97.6C23-92 22.8-85.6 21.8-79.4C23.4-76 24.4-72 24.4-67.4C24.6-61 21.6-55.6 17.4-52C23-43.4 31.6-33 33.6-19C34.6-8 30-1 19 0Z";
/** How far apart the lines of light are that it is made of, in hundredths of its height. */
const LINE = 2.3;

/** A hologram as high as a hundred storeys: a cat that watches the lift to orbit go up and down as if it were a string. */
export function giantCat({ light, ink }: Mega) {
  const cat = new Path2D(CAT);
  const bright = light ? ink.cyan : [196, 248, 255];
  /** A tail that lies round it and lifts its end, thinner towards the tip. */
  const tailOf = (sway: number) => {
    const bend = (a: number, b: number, c: number, d: number, u: number) => (1 - u) ** 3 * a + 3 * (1 - u) ** 2 * u * b + 3 * (1 - u) * u * u * c + u ** 3 * d;
    const along = (u: number) => [bend(16, 46, 62 + sway * 1.4, 42 + sway * 3, u), bend(-7, -1, -14, -42 - sway * 2, u)] as const;
    const [one, other]: [number, number][][] = [[], []];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      // Its end is round.
      const half = (5.2 - u * 2.6) * Math.sqrt(1 - smooth((u - 0.86) / 0.14) ** 2 * 0.98);
      const [[x, y], [ax, ay], [bx, by]] = [along(u), along(Math.max(0, u - 0.03)), along(Math.min(1, u + 0.03))];
      const long = Math.hypot(bx - ax, by - ay) || 1;
      const [nx, ny] = [(-(by - ay) / long) * half, ((bx - ax) / long) * half];
      one.push([x + nx, y + ny]);
      other.unshift([x - nx, y - ny]);
    }
    const tail = new Path2D();
    for (const [x, y] of [...one, ...other]) tail.lineTo(x, y);
    tail.closePath();
    return tail;
  };

  /** Its feet are on `foot`. `turn` goes from 0 to 1 while everything comes back to where it began. */
  return (g: Pen, x: number, foot: number, high: number, turn: number) => {
    const s = high / 100;
    const sway = Math.sin(turn * TAU * 9);
    g.save();
    g.translate(x, foot);
    if (!light) glow(g, 0, -high * 0.46, high * 0.8, ink.cyan, 0.16);
    // The square it is projected from, and the light that comes up out of it.
    const beam = g.createLinearGradient(0, 2, 0, -high * 0.36);
    beam.addColorStop(0, `rgba(${ink.cyan},${light ? 0.3 : 0.4})`);
    beam.addColorStop(1, `rgba(${ink.cyan},0)`);
    g.fillStyle = beam;
    g.beginPath();
    for (const [px, py] of [[-9, 2.4], [9, 2.4], [30, -36], [-30, -36]]) g.lineTo(px * s, py * s);
    g.fill();
    g.fillStyle = `rgba(${bright},${light ? 0.7 : 0.9})`;
    g.beginPath();
    g.ellipse(0, 2.4 * s, 9 * s, 1.1 * s, 0, 0, TAU);
    g.fill();
    g.scale(s, s);

    const inLight = (path: Path2D) => {
      g.save();
      g.clip(path);
      const body = g.createLinearGradient(0, -98, 0, 2);
      for (const [at, alpha] of [[0, 0.36], [0.5, 0.2], [1, 0.03]]) body.addColorStop(at, `rgba(${ink.cyan},${alpha * (light ? 0.9 : 1)})`);
      g.fillStyle = body;
      g.fillRect(-60, -100, 140, 102);
      const lines = g.createLinearGradient(0, -98, 0, 2);
      for (const [at, alpha] of [[0, 0.62], [0.6, 0.4], [1, 0.12]]) lines.addColorStop(at, `rgba(${bright},${alpha * (light ? 0.8 : 1)})`);
      g.fillStyle = lines;
      const run = ((turn * 30) % 1) * LINE;
      for (let y = 2; y > -102; y -= LINE) g.fillRect(-60, y - run, 140, 0.8);
      // Its edges hold the most light, so it has a shape without an outline.
      for (const [width, alpha] of [[11, 0.1], [5, 0.2], [1.8, 0.5]]) {
        g.strokeStyle = `rgba(${bright},${alpha * (light ? 1.2 : 1)})`;
        g.lineWidth = width;
        g.stroke(path);
      }
      g.restore();
    };
    // It leans a little to one side and to the other, as far as the lift goes.
    g.transform(1, 0, -0.03 * Math.sin(turn * TAU * 2), 1, 0, 0);
    // Its tail comes out from behind it.
    const behind = new Path2D("M-120-120L120-120L120 20L-120 20Z");
    behind.addPath(cat);
    g.save();
    g.clip(behind, "evenodd");
    inLight(tailOf(sway));
    g.restore();
    inLight(cat);
    g.strokeStyle = `rgba(${bright},${light ? 0.5 : 0.34})`;
    g.lineWidth = 0.8;
    g.lineCap = "round";
    const ear = smooth(1 - Math.abs(((turn * 6) % 1) - 0.5) * 16);
    g.stroke(new Path2D(`M-8.4 0C-9.4-14-8-26-5-36M8.4 0C9.4-14 8-26 5-36M0-1L0-16M-28-12C-26-22-19-25-14-19M28-12C26-22 19-25 14-19M${13 + ear}-86L${18.6 + ear * 2}-92.6M-13-86L-18.6-92.6M23.6-64L36-67M23.4-61.6L36.4-61.4M-23.6-64L-36-67M-23.4-61.6L-36.4-61.4M-4.6-58.6C-3-56.8-.8-57.2 0-59.4C.8-57.2 3-56.8 4.6-58.6`));
    g.fillStyle = `rgba(${light ? ink.red : [255, 150, 160]},.9)`;
    g.fill(new Path2D("M-2.2-62.6L2.2-62.6L0-60Z"));
    // Its eyes go up with the lift and down again, and now and then it blinks.
    const [up, open] = [Math.sin(turn * TAU * 4), 1 - smooth(1 - Math.abs(((turn * 13 + 0.3) % 1) - 0.5) * 24) * 0.92];
    for (const side of [-1, 1]) {
      g.fillStyle = light ? "#fff" : `rgb(${bright})`;
      g.beginPath();
      g.ellipse(side * 9.6, -70, 5.4, 5.6 * open, 0, 0, TAU);
      g.fill();
      g.fillStyle = light ? "rgb(14,58,72)" : "rgb(6,40,56)";
      g.beginPath();
      g.ellipse(side * 9.6 + 1.7, -70 - up * 1.5 * open, 2, 3.9 * open, 0, 0, TAU);
      g.fill();
    }
    g.restore();
  };
}

/** What the same cat does elsewhere in the city, where only a part of it is to be seen. Everything is the size of the picture, with its feet or its paws at x, y. */
export function catAbout({ light, ink, pens, shine }: Mega) {
  const bright = light ? ink.cyan : [206, 250, 255];
  /** A shape made of the light the cat is made of: `high` from its foot, thin there and strong at its edges. */
  const inLight = (g: Pen, d: string, top: number, foot: number, k = 1) => {
    pens.inside(g, d, () => {
      const body = g.createLinearGradient(0, top, 0, foot);
      for (const [at, alpha] of [[0, 0.62], [0.6, 0.42], [1, 0.2]]) body.addColorStop(at, shine(ink.cyan, alpha * k * (light ? 0.8 : 0.9)));
      g.fillStyle = body;
      g.fillRect(-200, top - 4, 400, foot - top + 8);
      g.fillStyle = shine(bright, light ? 0.3 : 0.2);
      for (let y = foot; y > top - 2; y -= 1.5) g.fillRect(-200, y, 400, 0.5);
      for (const [width, alpha] of [[4, 0.16], [1.8, 0.4]]) pens.draw(g, d, width, shine(bright, alpha * k));
    });
    pens.draw(g, d, 0.45, shine(bright, 0.8 * k));
  };
  /** From behind, looking at the city: 40 high. */
  const behind = (g: Pen, x: number, y: number, s: number) => pens.at(g, x, y, s, () => {
    if (!light) glow(g, 0, -20, 40, ink.cyan, 0.26);
    inLight(g, "M-9 0C-15.4-1-15.6-9-12.4-15C-10.2-19-7-20.6-5.4-23C-8.8-24.8-10-28-9.2-31.6L-9.8-40L-4.6-36.4C-1.6-37.4 1.6-37.4 4.6-36.4L9.8-40L9.2-31.6C10-28 8.8-24.8 5.4-23C7-20.6 10.2-19 12.4-15C15.6-9 15.4-1 9 0Z", -40, 0);
    pens.draw(g, "M0-19C.8-13 .6-8 0-3M-4.6-23C-2-21.8 2-21.8 4.6-23", 0.7, shine(bright, 0.5));
    // Its tail lies round it and lifts its end.
    pens.draw(g, "M5-2C14 1 22-1 23-8C23.6-12 21-15 18.6-14", 3.4, shine(ink.cyan, light ? 0.5 : 0.6));
    pens.draw(g, "M5-2C14 1 22-1 23-8C23.6-12 21-15 18.6-14", 1.2, shine(bright, 0.6));
  });
  /** Asleep on something warm, 26 wide, with its tail over the edge. */
  const asleep = (g: Pen, x: number, y: number, s: number) => pens.at(g, x, y, s, () => {
    if (!light) glow(g, 0, -5, 24, ink.cyan, 0.3);
    inLight(g, "M-13 0C-15-7-8.4-11.6 0-11C8-11 13-7 12.6 0Z", -11, 0, 0.9);
    pens.draw(g, "M-12-1.6C-15.4-1.4-15.4 2-14.4 5C-13.6 7.6-15 9.4-16.8 9", 2.6, shine(ink.cyan, light ? 0.6 : 0.7));
    pens.draw(g, "M-12-1.6C-15.4-1.4-15.4 2-14.4 5C-13.6 7.6-15 9.4-16.8 9", 0.9, shine(bright, 0.7));
    inLight(g, "M3.4 0C1-2.4 1.4-6 3-7.6L2.8-12L6.4-9.6C8-10 9.6-10 11.2-9.6L14.6-12L14.6-7.4C16.4-5.4 16.4-2 14 0Z", -12, 0);
    pens.draw(g, "M4.6-4.4C5.4-3.4 6.8-3.4 7.4-4.4M10-4.4C10.8-3.4 12.2-3.4 12.8-4.4M8-2.4L8.8-1.8L9.6-2.4", 0.6, light ? "rgb(14,58,72)" : "rgb(236,254,255)");
  });
  /** Its face over an edge at y, 20 high, with both paws on it. `blink` is how far its eyes are shut. */
  const peeking = (g: Pen, x: number, y: number, s: number, paws: readonly number[] = [-7, 7], blink = 0) => pens.at(g, x, y, s, () => {
    if (!light) glow(g, 0, -9, 26, ink.cyan, 0.3);
    inLight(g, "M-10 0C-11.6-4-11.4-9-9.6-12.4L-10.4-21L-4.6-17.4C-1.6-18.4 1.6-18.4 4.6-17.4L10.4-21L9.6-12.4C11.4-9 11.6-4 10 0Z", -21, 0);
    const eyes = light ? "#fff" : "rgb(232,253,255)";
    for (const side of [-1, 1]) {
      pens.disc(g, side * 4.4, -8.6, 2.2, eyes, 0, 2.4 * (1 - blink) + 0.2);
      if (blink < 0.6) pens.disc(g, side * 4.4 + 0.5, -8.2, 0.8, light ? "rgb(14,58,72)" : "rgb(6,40,56)", 0, 1.7);
    }
    pens.draw(g, "M-1-5L0-4.2L1-5M-13-6L-8.6-5.4M-12.6-3.4L-8.6-3.8M13-6L8.6-5.4M12.6-3.4L8.6-3.8", 0.5, shine(bright, 0.9));
    for (const paw of paws) {
      inLight(g, `M${paw - 2.8}-1.6C${paw - 2.8}-4 ${paw + 2.8}-4 ${paw + 2.8}-1.6L${paw + 2.6} 2.2C${paw + 2.2} 3.8 ${paw - 2.2} 3.8 ${paw - 2.6} 2.2Z`, -4, 4);
      pens.draw(g, `M${paw - 0.9} 1L${paw - 0.9} 3M${paw + 0.9} 1L${paw + 0.9} 3`, 0.45, eyes);
    }
  });
  return { inLight, behind, asleep, peeking };
}
