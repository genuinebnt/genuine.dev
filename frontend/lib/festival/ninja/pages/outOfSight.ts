import { farAway } from "../../far";
import { GROUND_ENDS, along } from "../../ground";
import { TAU, glow, haze, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, dayOrNight, fill, line } from "../../pen";
import { people, type Place, type Skin } from "../../people";
import { RIGHT } from "../../vista";
import { ninjaThings } from "../things";

/** What lies far away has the blue green of a mountain in summer mist. */
const FAR: { day: Rgb; night: Rgb } = { day: [86, 128, 134], night: [122, 146, 200] };

/** The cloth of somebody who does not want to be seen, and what is in the shade of it. */
export type Cloth = { cloth: string; shade: string };
type Hood = Cloth & { skin: Skin; band?: string };
/** `gaze` is where the eyes go, each from -1 to 1. `wide` makes them round, from 0 to 1, and `brows` go up, or down where they are less than 0. */
type Eyes = { gaze?: Place; open?: number; wide?: number; brows?: number };
/** What is seen of a face when the cloth is pulled down under the chin: `cheeks` are how full they are, `mouth` draws it, or there is a small smile. */
type Bare = { cheeks?: readonly [left: number, right: number]; mouth?: (g: Pen) => void };

/** What the quiet pictures of the village have in common: nobody is to be seen, and something small goes wrong. The page is the sky, and mist. What is built has a thin line round it, and what is soft has none. */
export function outOfSight(look: Look) {
  const { light, tone, ground } = look;
  const { ink } = ninjaThings(look);
  const pick = dayOrNight(look);
  /** One of the theme's inks, as strong as it is on paper by day and under a lamp by night. */
  const wash = (colour: Rgb, day = 0.86, night = 0.74) => tone(light ? day : night, colour);
  const rim = tone(light ? 0.72 : 0.54, ink.line);
  const [wood, woodDark] = [wash(ink.wood, 0.5, 0.56), wash(ink.wood, 0.92, 0.36)];
  const [stone, stoneDark] = [wash(ink.cliff, 0.42, 0.62), wash(ink.cliff, 0.76, 0.4)];
  const [paper, paperDark] = [light ? "#fffdf5" : tone(0.8, [224, 216, 208]), light ? tone(0.5, [232, 220, 196]) : tone(0.6, [206, 196, 190])];
  /** Nobody is all in black: by night one would not see even that they are there. */
  const cloths = {
    indigo: { cloth: pick("#4f5b85", "#5a679d"), shade: pick("#3c4567", "#454f7c") },
    pine: { cloth: pick("#47766f", "#4a7d79"), shade: pick("#345a55", "#38605e") },
    plum: { cloth: pick("#80628b", "#806596"), shade: pick("#634a6d", "#614c74") },
    slate: { cloth: pick("#66788c", "#6a7c98"), shade: pick("#4e5d6e", "#505f78") },
    rust: { cloth: pick("#b5654b", "#a96350"), shade: pick("#8f4b36", "#824a3c") },
  } satisfies Record<string, Cloth>;
  const red = wash(ink.red, 0.92, 0.84);
  const white = pick("#ffffff", "#dfe2ee");
  const steel = tone(light ? 0.7 : 0.78, ink.cliff);
  const lamps = lamplight(look, ink.lamp);
  const far = farAway(look, FAR);
  const folk = people(pick);

  /** A part of something built: its colour, and a thin line round it. */
  const plate = (g: Pen, colour: string, path: string, width = 0.8) => {
    fill(g, colour, path);
    line(g, rim, width, path);
  };
  /** The ground outside: moss, or whatever else it is there. */
  const earth = (g: Pen, colour: Rgb = ink.moss, much = 1) => {
    fill(g, along(g, colour, (light ? 0.6 : 0.42) * much), `M${GROUND_ENDS} 1C-300 -1.6 -200 -.8 -90 -2.4C0 -3.2 90 -3 ${RIGHT} -1.8V1Z`);
  };
  /** The floor of a room or of a veranda: boards, seen from the side. */
  const boards = (g: Pen) => {
    g.fillStyle = along(g, ink.wood, light ? 0.42 : 0.36);
    g.fillRect(GROUND_ENDS, -2.6, RIGHT - GROUND_ENDS, 3.6);
    g.strokeStyle = along(g, ink.wood, light ? 0.95 : 0.66);
    g.lineWidth = 0.7;
    g.stroke(new Path2D(`M${GROUND_ENDS} -2.6H${RIGHT}${Array.from({ length: 16 }, (_, i) => `M${-404 + i * 41} -2.6V1`).join("")}`));
  };
  /** The shade under whatever stands on the ground. */
  const shade = (g: Pen, x: number, y: number, half: number, much = 1) => haze(g, x, y, half, 1.8, 0, light ? "rgb(70,84,92)" : "rgb(2,4,8)", (light ? 0.36 : 0.8) * much);
  /** Mist that lies in the far layer. It has the colour of the page and takes away what is under it. */
  const mist = (g: Pen, x: number, y: number, half: number, high: number, much = 0.9) => haze(g, x, y, half, high, 0, ground, much);
  /** The one light of a picture by night, and what of it lies on the ground under it. In the light look paper and flames glow by themselves, and nothing is round them. */
  const shine = (g: Pen, x: number, y: number, R: number, much = 1) => {
    if (light || much <= 0) return;
    lamps.shed(g, x, y, R, 0.42 * much, much);
    at(g, x, -0.6, 0, 1, () => { g.scale(1, 0.1); glow(g, 0, 0, R, ink.lamp, 0.3 * much); });
  };
  /** A lamp of paper in a frame of thin wood, `wide` and `high`, that stands at 0, 0. */
  const paperLamp = (g: Pen, wide: number, high: number, on = 1) => {
    const w = wide / 2;
    fill(g, lamps.glass(paper, "#ffe0a4"), `M${-w} -2V${-high}H${w}V-2Z`);
    if (on < 1) {
      g.save();
      g.globalAlpha *= 1 - on;
      fill(g, paperDark, `M${-w} -2V${-high}H${w}V-2Z`);
      g.restore();
    }
    line(g, woodDark, 1.1, `M${-w} 0V${-high}H${w}V0M${-w} -2H${w}M${-w} ${-high * 0.52}H${w}M0 -2V${-high}`);
    line(g, woodDark, 1.8, `M${-w - 1.6} ${-high}H${w + 1.6}`);
  };

  /** A star with four points, `r` large. */
  const star = (g: Pen, x: number, y: number, r: number, turn: number) => at(g, x, y, turn, r / 6, () => {
    fill(g, steel, "M0 -7L1.8 -1.8L7 0L1.8 1.8L0 7L-1.8 1.8L-7 0L-1.8 -1.8Z");
    oval(g, light ? "#ffffff" : "#141826", 0, 0, 1.2);
  });

  /** Two eyes of somebody of whom one sees nothing else, their middle at 0, 0. */
  const eyes = (g: Pen, { gaze = [0, 0], open = 1, wide = 0 }: Eyes, apart = 4.1) => {
    const [rx, ry] = [2.8 + 0.4 * wide, 3 + 0.7 * wide];
    for (const side of [-1, 1]) at(g, side * apart, 0, 0, 1, () => {
      if (open < 0.16) return line(g, folk.dark, 1.2, `M${-rx + 0.4} .2q${rx - 0.4} 1.8 ${2 * rx - 0.8} 0`);
      oval(g, white, 0, 0, rx, ry * open);
      const r = 1.75 - 0.25 * wide;
      const [x, y] = [gaze[0] * (rx - r - 0.1), gaze[1] * (ry - r) * open];
      oval(g, folk.dark, x, y, r, Math.min(r * 1.06, ry * open));
      if (open > 0.5) oval(g, "#ffffff", x + 0.5, y - 0.6, 0.5);
    });
  };
  const HOOD = "M-10.8 -8.6C-12 -24 12 -24 10.8 -8.6C10.8 -1.8 6 1.2 0 1.2C-6 1.2 -10.8 -1.8 -10.8 -8.6Z";
  /** A head in its hood, 21 high, its chin at 0, 0. The eyes are all one sees of a face, so they are large; or it is `bare` down to the chin. */
  const hood = (g: Pen, { cloth, shade: folds, skin, band }: Hood, mood: Eyes = {}, bare?: Bare) => {
    const { gaze = [0, 0], brows = 0 } = mood;
    const [x, y] = [2 * gaze[0], 1.2 * gaze[1]];
    fill(g, cloth, HOOD);
    if (band) {
      g.save();
      g.clip(new Path2D(HOOD));
      fill(g, band, `M-13 ${-13.4 + y * 0.6}Q${x} ${-17 + y} 13 ${-13.4 + y * 0.6}V${-17 + y * 0.6}Q${x} ${-20.6 + y} -13 ${-17 + y * 0.6}Z`);
      g.restore();
    }
    at(g, x, y, 0, 1, () => {
      if (bare) {
        fill(g, skin.skin, "M-8.2 -12.6Q0 -15.4 8.2 -12.6C9.2 -4.6 5.4 -.6 0 -.6C-5.4 -.6 -9.2 -4.6 -8.2 -12.6Z");
        const [left, right] = bare.cheeks ?? [0, 0];
        for (const [side, full] of [[-1, left], [1, right]] as const) if (full > 0) oval(g, skin.skin, side * (5.6 + 1.6 * full), -4.6, 2.4 + 2 * full, 2.2 + 1.8 * full);
        for (const side of [-1, 1]) oval(g, skin.blush, side * 5.6, -5.2, 2, 1.4);
        if (bare.mouth) bare.mouth(g);
        else line(g, folk.mouthInk, 1, "M-2 -3.6q2 1.7 4 0");
      } else {
        fill(g, skin.skin, "M-8.4 -12.6Q0 -15.2 8.4 -12.6Q9.6 -9.6 8.2 -5.8Q0 -3.8 -8.2 -5.8Q-9.6 -9.6 -8.4 -12.6Z");
        line(g, folds, 0.9, "M-8.6 -4.8Q0 -2.4 8.6 -4.8");
      }
      at(g, 0, -9, 0, 1, () => eyes(g, mood));
      line(g, folk.dark, 1.1, `M-6 ${-12.7 - brows}q1.9 ${-0.9 - brows * 0.2} 3.6 0M6 ${-12.7 - brows}q-1.9 ${-0.9 - brows * 0.2} -3.6 0`);
    });
  };
  /** The two ends of the cloth that is tied behind a head, blowing to one side. `sways` from -1 to 1. */
  const ends = (g: Pen, colour: string, side: number, sways: number) => {
    fill(g, colour, `M${side * 8} -16Q${side * 15} ${-20 + 2 * sways} ${side * 21} ${-15 + 3 * sways}L${side * 19.6} ${-11.4 + 3 * sways}Q${side * 14} -15 ${side * 8} -12Z`);
    fill(g, colour, `M${side * 8} -14Q${side * 13} ${-13 + sways} ${side * 17} ${-6 + 2 * sways}L${side * 13.8} ${-4.6 + 2 * sways}Q${side * 11} -10 ${side * 7} -11Z`);
  };
  /** A foot in a sock with one toe apart, its heel at 0, 0 and its toes to the right, `up` from 0 to 1 on tiptoe. */
  const sock = (g: Pen, colour: string, up = 0) => {
    at(g, 9, 0, 0.62 * up, 1, () => {
      fill(g, colour, "M-13 -.6C-14.4 -3 -13 -7 -11 -9H-4.6C-4 -6 1 -5 3.6 -3.4Q5 -1.6 4 0H-11.6Z");
      line(g, white, 1.3, "M-11.8 -.6H3.4");
      line(g, white, 0.6, "M4 -2.2L.6 -3");
    });
  };

  return { ...lamps, ...far, ...folk, ink, light, tone, pick, wash, rim, wood, woodDark, stone, stoneDark, paper, paperDark, cloths, red, white, plate, earth, boards, shade, mist, shine, paperLamp, star, eyes, hood, ends, sock, TAU };
}
export type OutOfSight = ReturnType<typeof outOfSight>;
