import { today } from "../../festivals";
import { TAU, type Look, type Pen } from "../look";
import { animalOfTheYear, type Animal } from "./calendar";
import { lunarInks } from "./inks";

type Cut = { body: string; cuts: string[] };
const GOAT: Cut = {
  body: "M-37 -63 C-38.6 -65.4 -36.8 -68 -34.4 -69.4 C-32 -71 -30.4 -74.4 -27 -76 C-25.4 -84.6 -17.4 -92.6 -6 -92 C3.6 -91.4 9.4 -84.4 8 -77 C7 -71.4 .4 -70 -1.6 -74 C-2.8 -76.6 -.4 -79 1.6 -77.6 C4.6 -80.6 1.4 -86 -5.4 -86 C-13 -86 -18.6 -80.6 -20 -74.6 C-16.6 -75 -12 -73.4 -8.6 -70 C-11.4 -67.6 -15 -66.8 -18.4 -67.4 C-18 -60.8 -13.4 -54.6 -5 -53 C6 -51 20 -54.6 30 -51 C34 -52.4 37.4 -56.4 41.6 -57.4 C44 -53.6 42.6 -48.6 38.6 -46.4 C41 -40 40 -33.4 37.4 -28.6 C38.8 -22 38 -18.6 39 -13 L40.4 -1.6 L40 0 H33 L32 -13.4 C30 -17.4 27.6 -20 26.4 -24.4 C24.6 -20 25 -16 24.4 -12.4 L25.6 0 H18.6 L17.6 -14 C16.4 -18 16.6 -22 16 -26.4 C7 -23.6 -4 -23.6 -11.4 -26 C-12.4 -20 -11.6 -15 -12.4 -11 L-11.4 0 H-18.4 L-19 -12 C-20.4 -17 -21 -21.4 -21.4 -26 C-23 -21.6 -23.6 -18 -24.4 -14.6 L-29.6 -5.6 L-34.4 -9 L-30.4 -17 C-29.4 -24 -29 -30 -28.8 -36 C-30 -42.6 -29.4 -49 -26.6 -55 C-28.6 -55.6 -30 -56.6 -31 -57.6 C-31.4 -52.6 -33 -48.4 -36.4 -45.4 C-36.4 -50 -35.8 -54.6 -34.8 -58.6 C-36.2 -59.4 -37.2 -61 -37 -63 Z",
  // What is cut away: the eye, the horn's rings, fleece curls, crescents along the back and legs, saw teeth on the belly.
  cuts: [
    "M-28.6 -68.8 q2.4 -2.4 4.8 -.2 q-2.4 1.8 -4.8 .2 Z",
    "M-14.6 -84.6 l3.6 3 l-1.6 .8 l-3.4 -2.4 Z M-9 -88.8 l2.2 3.4 l-1.8 .2 l-2 -3 Z M-2.4 -90 l.6 3.6 l-1.8 -.4 l-.4 -3.2 Z M3.4 -87 l-2.4 2.6 l-1 -1.4 l2 -2.2 Z",
    "M-23.6 -50 q7 1.4 7.4 9 q-4 -5.4 -9 -4.6 Z M-24.8 -42 q6.4 1 7.4 8 q-4 -4.6 -8.2 -4 Z",
    "M0 -47.4 a5.6 5.6 0 1 1 -5.4 6 q2 3.4 5.6 2.8 a3 3 0 1 0 -2.6 -4.6 q-.6 -2.8 2.4 -4.2 Z",
    "M16 -48.4 a5.6 5.6 0 1 1 -5.4 6 q2 3.4 5.6 2.8 a3 3 0 1 0 -2.6 -4.6 q-.6 -2.8 2.4 -4.2 Z",
    "M31 -46.4 a5 5 0 1 1 -4.8 5.4 q1.8 3 5 2.4 a2.6 2.6 0 1 0 -2.2 -4 q-.6 -2.4 2 -3.8 Z",
    "M-8 -30.4 l2 -3.6 l2 3.6 Z M-2.6 -29.6 l2 -3.6 l2 3.6 Z M2.8 -29.6 l2 -3.6 l2 3.6 Z M8.2 -30 l2 -3.6 l2 3.6 Z",
    "M33.6 -27.6 q-3.4 3.4 -.4 8.4 q-.8 -4.4 2.2 -7.4 Z M-16.6 -22.6 q-1.8 4 .4 8 q-.2 -4 1.6 -7.4 Z M20.4 -22.6 q-1.6 4 .6 8 q-.4 -4 1.4 -7.4 Z",
    "M-14 -71.6 q3 .2 4.6 1.8 q-2.6 .8 -4.8 .2 Z",
  ],
};
/** One petal of five, about the middle of the flower. */
const PETAL = "M0 -4 C-19 -13 -19 -40 -5 -43 L0 -38 L5 -43 C19 -40 19 -13 0 -4 Z";
const PETAL_CUTS = "M0 -13 q-2 -8 0 -15 q2 7 0 15 Z M-7 -20 q-4 -7 -2 -13 q3 6 2 13 Z M7 -20 q4 -7 2 -13 q-3 6 -2 13 Z";
/** The animals drawn so far. The year of any other is welcomed with a cut plum blossom. */
const ANIMALS: Partial<Record<Animal, Cut>> = { goat: GOAT };

export function papercut(look: Look) {
  const { light, tone, ground } = look;
  const { red } = lunarInks(look);
  const paper = tone(light ? 0.92 : 0.84, red);

  const animal = ANIMALS[animalOfTheYear(today())];
  const blossom = (g: Pen, ink: string, through: string) => {
    for (const [paths, colour] of [[PETAL, ink], [PETAL_CUTS, through]] as const) {
      g.fillStyle = colour;
      for (let i = 0; i < 5; i++) {
        g.save();
        g.translate(0, -40);
        g.rotate((i / 5) * TAU);
        g.fill(new Path2D(paths));
        g.restore();
      }
    }
    g.beginPath();
    g.arc(0, -40, 3.4, 0, TAU);
    g.fill();
  };
  /** What stands for the year: its animal with its feet at x, y, `size` 1 being 92 tall. `through` is what shows where the paper is cut. */
  const yearCut = (g: Pen, x: number, y: number, size: number, ink = paper, through = ground) => {
    g.save();
    g.translate(x, y);
    g.scale(size, size);
    if (animal) {
      g.fillStyle = ink;
      g.fill(new Path2D(animal.body));
      g.fillStyle = through;
      for (const cut of animal.cuts) g.fill(new Path2D(cut));
    } else blossom(g, ink, through);
    g.restore();
  };
  /** A round window papercut: a scalloped edge, a ring of small cuts, and the year's animal in the middle. */
  const roundel = (g: Pen, x: number, y: number, R: number, { filled = true, through = ground, ink = paper } = {}) => {
    g.save();
    g.translate(x, y);
    const lobes = Math.max(16, Math.round(R * 0.8));
    g.fillStyle = ink;
    g.beginPath();
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * TAU;
      g.moveTo(Math.cos(a) * R * 0.94 + R * 0.09, Math.sin(a) * R * 0.94);
      g.arc(Math.cos(a) * R * 0.94, Math.sin(a) * R * 0.94, R * 0.09, 0, TAU);
    }
    g.fill();
    g.beginPath();
    g.arc(0, 0, R * 0.94, 0, TAU);
    g.arc(0, 0, R * 0.74, 0, TAU, true);
    g.fill();
    g.fillStyle = through;
    for (let i = 0; i < lobes; i++) {
      g.save();
      g.rotate((i / lobes) * TAU);
      g.beginPath();
      g.ellipse(0, -R * 0.84, R * 0.035, R * 0.065, 0, 0, TAU);
      g.fill();
      g.restore();
    }
    if (filled) {
      yearCut(g, 0, R * 0.6, (R * 1.24) / 92, ink, through);
      g.strokeStyle = ink;
      g.lineWidth = R * 0.05;
      g.beginPath();
      g.arc(0, 0, R * 0.76, Math.PI * 0.2, Math.PI * 0.8);
      g.stroke();
      g.fillStyle = ink;
      g.beginPath();
      g.moveTo(-R * 0.62, R * 0.44);
      for (let i = 0; i <= 8; i++) g.lineTo(-R * 0.62 + (i / 8) * R * 1.24, R * (i % 2 ? 0.52 : 0.6));
      g.lineTo(R * 0.62, R * 0.44);
      g.lineTo(R * 0.44, R * 0.66);
      g.lineTo(-R * 0.44, R * 0.66);
      g.fill();
    }
    g.restore();
  };
  return { yearCut, roundel };
}
