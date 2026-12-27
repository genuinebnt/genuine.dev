import { farAway } from "../../far";
import { GROUND_ENDS, along } from "../../ground";
import { kit } from "../../kit";
import { haze, glow, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { people } from "../../people";
import { at, dayOrNight, fill, line } from "../../pen";
import { RIGHT } from "../../vista";
import { BLUED, BRASS, ENAMEL, IRON, LAMP, ROSE, RUBY, SLATE, STONE, VERDIGRIS, WOOD, clockThings } from "../things";

/** What lies far away has the blue of slate roofs and of steel. */
const FAR: { day: Rgb; night: Rgb } = { day: [98, 118, 158], night: [128, 142, 194] };
const OCHRE: Rgb = [206, 160, 84];
const PLUM: Rgb = [134, 98, 140];
const LINEN: Rgb = [246, 238, 222];

/** A cloth, or a lacquer, and what is in the shade of it. */
export type Cloth = { cloth: string; shade: string };

/** What the quiet pictures of the town have in common: whatever goes has been wound up, and nobody has any time. The page is the sky. What is built or made of metal has a thin dark line round it, by night too, and what is soft has none. */
export function woundUp(look: Look) {
  const { light, tone, ground } = look;
  const pick = dayOrNight(look);
  const things = clockThings(look);
  /** One of the theme's inks, as strong as it is on paper by day and under a lamp by night. */
  const wash = (colour: Rgb, day = 0.9, night = 0.76) => tone(light ? day : night, colour);
  const inShade = (colour: Rgb, much = 0.76) => colour.map((v) => v * much);
  /** The pens for what is made of metal: by night the lines round it are darker than the page. */
  const fine = kit(look, light ? [56, 58, 82] : [0, 2, 8]);
  const cloth = (colour: Rgb, much = 0.76): Cloth => ({ cloth: wash(colour), shade: wash(inShade(colour, much), 0.94, 0.72) });
  const cloths = {
    slate: cloth(SLATE),
    green: cloth([86, 138, 122]),
    rose: cloth(ROSE),
    ochre: cloth(OCHRE),
    plum: cloth(PLUM),
    ruby: cloth(RUBY),
    blue: cloth([84, 112, 172]),
    iron: cloth(IRON),
    linen: cloth(LINEN, 0.86),
  } satisfies Record<string, Cloth>;
  const rim = tone(light ? 0.74 : 0.9, light ? [70, 66, 88] : [4, 6, 12]);
  const [brass, brassDark, brassLight] = [wash(BRASS, 1, 0.86), wash(inShade(BRASS), 1, 0.8), pick("#f0dba8", "#ecd09a")];
  const [steel, steelDark] = [wash([176, 188, 204], 1, 0.78), wash([124, 138, 160], 1, 0.74)];
  const [wood, woodDark] = [wash(WOOD, 0.8, 0.66), wash(inShade(WOOD, 0.72), 0.94, 0.62)];
  const [stone, stoneDark] = [wash(STONE, 0.66, 0.42), wash(STONE, 1, 0.3)];
  const white = pick("#fffefa", "#e4dfd6");
  const { metal } = things;
  const lamps = lamplight(look, LAMP);
  const far = farAway(look, FAR);
  const folk = people(pick);

  /** A part of something built: its colour, and a thin line round it. */
  const plate = (g: Pen, colour: string | CanvasGradient, path: string, width = 0.8) => {
    fill(g, colour, path);
    line(g, rim, width, path);
  };
  const disc = (g: Pen, colour: string | CanvasGradient, x: number, y: number, r: number, width = 0.8) => {
    oval(g, colour, x, y, r);
    g.strokeStyle = rim;
    g.lineWidth = width;
    g.stroke();
  };
  const joints = (g: Pen, lines: string) => {
    g.strokeStyle = along(g, SLATE, light ? 0.6 : 0.5);
    g.lineWidth = 0.7;
    g.stroke(new Path2D(lines));
  };
  /** The street without its stones, as far as the picture goes. */
  const path = (g: Pen) => {
    fill(g, along(g, STONE, light ? 0.62 : 0.3), `M${GROUND_ENDS} 1V-2.2H${RIGHT + 10}V1Z`);
    joints(g, `M${GROUND_ENDS} -2.2H${RIGHT + 10}`);
  };
  /** Its paving stones, flat ones, for somebody who has `gone` so far to the left over them. */
  const stones = (g: Pen, gone = 0) =>
    joints(g, Array.from({ length: 40 }, (_, i) => `M${(-550 + i * 20 + (((i % 6) * 7) % 5) + (gone % 120)).toFixed(2)} -2.2v3.2`).join(""));
  const street = (g: Pen) => {
    path(g);
    stones(g);
  };
  /** The floor of a room: long boards with a skirting behind them. */
  const floor = (g: Pen) => {
    fill(g, along(g, WOOD, light ? 0.4 : 0.36), `M${GROUND_ENDS} 1V-2.4H${RIGHT + 10}V1Z`);
    g.strokeStyle = along(g, inShade(WOOD), light ? 0.8 : 0.6);
    g.lineWidth = 0.7;
    g.stroke(new Path2D(`M${GROUND_ENDS} -2.4H${RIGHT + 10}`));
  };
  /** The shade under whatever stands on the ground. */
  const shade = (g: Pen, x: number, y: number, half: number, much = 1) => haze(g, x, y, half, 1.8, 0, light ? "rgb(72,78,104)" : "rgb(1,3,8)", (light ? 0.34 : 0.8) * much);
  /** Mist in the far layer: it has the colour of the page and takes away what is under it. */
  const veil = (g: Pen, x: number, y: number, half: number, high: number, much = 0.86) => haze(g, x, y, half, high, 0, ground, much);
  /** The one light of a picture by night, and what of it lies on the ground under it. In the light look an open light glows in its own glass or flame, and a lamp with a shade has `falls`. */
  const shine = (g: Pen, x: number, y: number, R: number, much = 1) => {
    if (light || much <= 0) return;
    lamps.shed(g, x, y, R, 0.44 * much, much);
    g.save();
    g.translate(x, -0.8);
    g.scale(1, 0.09);
    glow(g, 0, 0, R * 1.1, LAMP, 0.28 * much);
    g.restore();
  };

  /** The dial of a clock, `r` large, with a bar for every hour. Its hands show the reader's own time and are drawn by `hands`. */
  const dial = (g: Pen, x: number, y: number, r: number, frame = brass) => things.barDial(g, fine, x, y, r, frame);
  const hands = (g: Pen, x: number, y: number, r: number) => things.hands(g, fine, x, y, r, metal.blued);
  /** A wheel with teeth, `m` for each, that turns round x, y. */
  const wheel = (g: Pen, x: number, y: number, size: Parameters<typeof things.wheel>[4]) => things.wheel(g, fine, x, y, { colour: brass, width: 0.5, ...size });
  /** The key that winds everything, its foot at 0, 0 and its bow over it. `turn` is how far it has been turned. */
  const key = (g: Pen, x: number, y: number, lean: number, size: number, turn = 0) => at(g, x, y, lean, 1, () => things.windingKey(g, fine, 0, 0, size, turn));
  /** The head of a rivet. */
  const rivets = (g: Pen, colour: string, r: number, places: readonly (readonly [x: number, y: number])[]) => places.forEach(([x, y]) => oval(g, colour, x, y, r));
  /** Lace or steam, a line that is only there for a while. */
  const faintly = (g: Pen, much: number, draw: () => void) => {
    if (much <= 0.01) return;
    g.save();
    g.globalAlpha *= Math.min(1, much);
    draw();
    g.restore();
  };
  /** A shoe seen from the side, its heel at 0, 0 and `way` its toe points. */
  const shoe = (g: Pen, colour: string, x: number, y: number, way = 1, turn = 0) => at(g, x, y, turn, 1, () => fill(g, colour, `M${way * -3.4} 0V-5H${way * 3}Q${way * 4} -3.6 ${way * 8} -3Q${way * 9.8} -2 ${way * 9.4} 0Z`));

  return { ...lamps, ...far, ...folk, ink: { BLUED, BRASS, ENAMEL, IRON, LAMP, LINEN, OCHRE, PLUM, ROSE, RUBY, SLATE, STONE, VERDIGRIS, WOOD }, light, tone, pick, wash, rim, fine, cloths, brass, brassDark, brassLight, steel, steelDark, wood, woodDark, stone, stoneDark, white, metal, plate, disc, path, stones, street, floor, shade, veil, shine, dial, hands, wheel, key, rivets, faintly, shoe };
}
export type WoundUp = ReturnType<typeof woundUp>;
