import type { Drawing, Part } from "../costume";
import { TAU, glow, haze, seeded, type Look, type Pen } from "../look";
import { at, fill, line } from "../pen";
import { lunarInks } from "./inks";
import { lanterns } from "./lantern";
import { dance } from "./dance";
import { landscape } from "./landscape";
import { palace } from "./palace";
import { papercut } from "./papercut";
import { gardenPine } from "./pine";
import { plum } from "./plum";

const PHONE = 600;
/** A row with less room beside its title has no scene. */
const NARROWEST = 340;
/** How deep the quay is, from the water to the foot of the scene. People stand in the middle of it. */
const QUAY = 11;
const STANDS = 5;
/** Seconds in which a boat on the lake drifts out and back. */
const DRIFTS = 24;
type Room = NonNullable<Part["room"]>;

/** Small things for the places beside a title, and the page that is not there: a garden wall with a round gate. */
export function courtyard(look: Look, moving: boolean) {
  const { light, tone, ground } = look;
  const { red, deep, gold, lamp, leaf, bark, wall, tile, stone, jade } = lunarInks(look);
  const { shape } = lanterns(look);
  const { twig, petal, flower } = plum(look);
  const { yearCut } = papercut(look);
  const { mountain, mist, town, lake, boat, lotus } = landscape(look);
  const pine = gardenPine(look);
  const { dragonDance, gate } = dance(look);
  const { roof, brackets, GREY } = palace(look);
  const wood = tone(light ? 0.84 : 0.66, [120, 58, 48]);
  const glaze = tone(light ? 0.7 : 0.6, [92, 128, 176]);
  const white = light ? "#ffffff" : tone(0.8, [226, 232, 244]);

  /** A paper lantern on a red wooden stand, its foot at 0. 46 high. */
  const standing = (g: Pen, lit = 1) => {
    line(g, wood, 1.6, "M0 0 V-46 M-7 0 H7 M-4.6 0 Q-1 -1 0 -6 M4.6 0 Q1 -1 0 -6");
    line(g, wood, 1.3, "M0 -45 C5 -48.6 10 -47 10.6 -43.4");
    g.save();
    g.translate(10.6, -33.6);
    if (!light) glow(g, 0, 0, 40, lamp, 0.3 * lit);
    g.scale(0.86, 0.86);
    shape(g, lit, 0);
    g.restore();
    line(g, wood, 0.6, "M10.6 -43.4 V-41");
  };
  /** A kumquat tree in a blue and white pot, which stands by the door at New Year. 44 high. */
  const kumquat = (g: Pen, seed = 3) => {
    const q = seeded(seed);
    line(g, tone(light ? 0.8 : 0.5, bark), 1.3, "M0 -11 C.6 -16 -.6 -20 0 -26 M0 -18 L-4 -23 M0 -19 L4.4 -24");
    const inside = (): [number, number] => {
      const a = q() * TAU;
      const d = Math.sqrt(q());
      return [Math.cos(a) * d * 11.5, -28.6 + Math.sin(a) * d * 13];
    };
    for (let i = 0; i < 190; i++) {
      const [x, y] = inside();
      const shade = light ? 0.55 + q() * 0.42 : 0.34 + q() * 0.4;
      at(g, x, y, q() * TAU, 1, () => fill(g, tone(shade, leaf), "M-2 0 Q0 -1.5 2.2 0 Q0 1.5 -2 0 Z"));
    }
    for (let i = 0; i < 17; i++) {
      const [x, y] = inside();
      g.fillStyle = tone(light ? 0.95 : 0.88, [240, 146, 48]);
      g.beginPath();
      g.arc(x, y, 1.45, 0, TAU);
      g.fill();
      g.fillStyle = "rgba(255,246,220,.75)";
      g.beginPath();
      g.arc(x - 0.45, y - 0.5, 0.42, 0, TAU);
      g.fill();
    }
    fill(g, white, "M-7.6 -11 H7.6 L5.6 0 H-5.6 Z");
    line(g, glaze, 0.7, "M-7.6 -11 H7.6 L5.6 0 H-5.6 Z M-7.1 -8.8 H7.1 M-6 -1.8 H6");
    line(g, glaze, 0.55, "M-4.6 -5.2 q1.4 -2 2.6 0 q-1.4 1.6 -2.6 0 M-.6 -5.2 q1.4 -2 2.6 0 q-1.4 1.6 -2.6 0 M3 -5.2 q1 -1.6 2 0");
    fill(g, tone(light ? 0.88 : 0.76, red), "M-1.8 -14 l3.6 0 l-.6 5 l-1.2 -1 l-1.2 1 z");
  };
  /** A low lacquer table with tea for two and a dish of mandarins. 40 wide. */
  const teaTable = (g: Pen) => {
    line(g, wood, 1.6, "M-17 0 V-14 M17 0 V-14");
    line(g, wood, 0.7, "M-17 -4 H17 M-15 -13 V-9.6 H-9 V-12.4 M15 -13 V-9.6 H9 V-12.4");
    fill(g, tone(light ? 0.92 : 0.76, [150, 62, 50]), "M-20.6 -17 H20.6 L19.6 -14 H-19.6 Z");
    fill(g, white, "M-14 -23.4 C-14.6 -18.6 -13 -17 -9.4 -17 C-5.6 -17 -4.2 -18.6 -4.8 -23.4 Z");
    line(g, glaze, 0.6, "M-14 -23.4 C-14.6 -18.6 -13 -17 -9.4 -17 C-5.6 -17 -4.2 -18.6 -4.8 -23.4 Z M-4.9 -22 C-1.6 -23.6 -1.4 -19 -4.6 -19 M-13.9 -22 L-17.6 -24.4 M-9.4 -23.6 v-1.4");
    // A flower painted on the pot.
    for (let i = 0; i < 5; i++) at(g, -9.4, -20.2, (i / 5) * TAU, 1, () => fill(g, glaze, "M0 -.5 C-1 -1.2 -.7 -2 0 -2.1 C.7 -2 1 -1.2 0 -.5 Z"));
    for (const x of [0.6, 18]) {
      const cup = `M${x - 2.2} -19.8 h4.4 l-.8 2.8 h-2.8 z`;
      fill(g, white, cup);
      line(g, glaze, 0.5, cup);
    }
    for (const [x, y] of [[7, -18.6], [10.6, -18.6], [8.8, -21.4]]) {
      g.fillStyle = tone(light ? 0.94 : 0.88, [238, 142, 52]);
      g.beginPath();
      g.arc(x, y, 1.9, 0, TAU);
      g.fill();
    }
    fill(g, tone(light ? 0.9 : 0.7, leaf), "M8.8 -23 q2.4 -2.4 4 -1 q-1.8 1.8 -4 1 z");
    line(g, glaze, 0.7, "M4.6 -17.8 h8.6");
  };

  /** A long string of firecrackers on a bamboo pole, and the paper of those that have gone off under it. 62 high. */
  const crackers = (g: Pen) => {
    const bamboo = tone(light ? 0.86 : 0.62, [132, 152, 84]);
    line(g, bamboo, 1.8, "M-12 -4 L4 -60");
    line(g, tone(light ? 0.95 : 0.4, [96, 116, 58]), 0.6, "M-9 -14 l2.2 .6 M-6.2 -24 l2.2 .6 M-3 -36 l2.2 .6 M.2 -48 l2.2 .6");
    // The pole is wedged in a block of stone.
    fill(g, tone(light ? 0.5 : 0.44, stone), "M-20 1 L-18.600 -6.600 Q-18.200 -8 -16.600 -8 H-7.400 Q-5.800 -8 -5.400 -6.600 L-4 1 Z");
    fill(g, tone(light ? 0.28 : 0.56, stone), "M-18.600 -6.600 Q-18.200 -8 -16.600 -8 H-7.400 Q-5.800 -8 -5.400 -6.600 Z");
    line(g, tone(light ? 0.8 : 0.2, stone), 0.5, "M-19 -2.600 h14 M-13 -2.600 V1");
    line(g, tone(0.8, gold), 0.8, "M3.6 -59 Q9 -61 10 -56 V-8");
    fill(g, tone(light ? 0.94 : 0.84, gold), "M7.6 -56 h4.8 v3 h-4.8 z");
    for (let i = 0; i < 13; i++) for (const side of [-1, 1]) at(g, 10 + side * 0.6, -51 + i * 3.1, side * 0.95, 1, () => {
      fill(g, tone(light ? 0.94 : 0.82, i % 4 === 3 ? deep : red), "M-1.1 0 h2.2 v5.6 h-2.2 z");
      fill(g, tone(0.9, gold), "M-1.1 4.4 h2.2 v1.2 h-2.2 z");
    });
    const q = seeded(12);
    for (let i = 0; i < 30; i++) at(g, 9 + (q() + q() - 1) * 26, 0.4 - q() * 1.4, q() * TAU, 0.8 + q() * 0.6, () => fill(g, tone(light ? 0.92 : 0.8, i % 3 ? red : deep), "M-1.4 -.5 h2.8 v1 h-2.8 z"));
  };

  /** The fuse burns at the foot of the string: small sparks, a wisp of smoke and the light of them on the stones. `t` in seconds. */
  const fuse = (g: Pen, t: number) => {
    const q = seeded(8);
    const flicker = 0.86 + 0.14 * Math.sin(t * TAU * 1.5);
    glow(g, 10, -7, light ? 15 : 25, light ? [255, 190, 90] : lamp, (light ? 0.5 : 0.52) * flicker);
    if (!light) haze(g, 8, 0.6, 30, 3.4, 0, `rgb(${lamp})`, 0.5 * flicker);
    line(g, light ? "rgba(120,124,140,.4)" : "rgba(210,216,232,.24)", 1.1, "M12.600 -11 C17 -15 13.600 -19 17.600 -23 C20.600 -26.400 18 -30 21 -33");
    for (let i = 0; i < 15; i++) {
      const p = (q() + t * 0.5) % 1;
      const a = q() * TAU;
      const far = 3 + p * (5 + q() * 6);
      const [x, y] = [10 + Math.cos(a) * far, -7 + Math.sin(a) * far * 0.8 + p * p * 4];
      if (y > 0.5) continue;
      g.globalAlpha = 1 - p * 0.7;
      line(g, light ? (i % 3 ? "#e8902c" : "#d8482e") : i % 3 ? "#ffd98c" : "#ff9a5c", 0.8, `M${x} ${y} l${Math.cos(a) * 2} ${Math.sin(a) * 1.6}`);
    }
    g.globalAlpha = 1;
    fill(g, light ? "#f6b63c" : "#fff1c4", "M8.200 -7 L9.400 -8 L10 -10.400 L10.700 -8 L12.200 -7 L10.700 -6 L10 -3.800 L9.400 -6 Z");
  };

  const [skin, hair, grey] = light ? ["#e6b896", "#3a3038", "#b9bac4"] : ["#dcb294", "#4a4250", "#a9adbc"];
  /** The side of a neck away from the light. */
  const shadow = light ? "#cf9d7c" : "#b98f72";
  const jacket = { red, blue: light ? [70, 104, 150] : [104, 142, 196], plum: light ? [142, 74, 104] : [172, 104, 136], ochre: light ? [206, 150, 62] : [222, 172, 92] } as const;
  type Person = { coat: readonly number[]; look: "bun" | "cap" | "tufts" | "bob"; size?: number };
  /** Somebody at the table, from the chest up: the chest at 0, 21 high at size 1. `turn` is where they look. */
  const guest = (g: Pen, x: number, y: number, { coat, look: head, size = 1 }: Person, turn: number) =>
    at(g, x, y, 0, size, () => {
      const cloth = tone(light ? 0.86 : 0.74, [coat[0], coat[1], coat[2]]);
      const edging = tone(light ? 0.92 : 0.84, gold);
      const old = head === "bun" || head === "cap";
      const top = old ? grey : hair;
      const strand = light ? (old ? "#9596a4" : "#5c4e58") : old ? "#8a8ea0" : "#6b606c";
      const face = turn * 0.5;
      // What is behind the head: a bun with its pin, two tufts with ribbons, long hair.
      if (head === "bun") {
        fill(g, top, "M-3 -20 a3 2.500 0 1 0 6 0 a3 2.500 0 1 0 -6 0");
        line(g, edging, 0.6, "M-4.400 -21.200 L4.400 -19.600");
      }
      if (head === "tufts") {
        fill(g, top, "M-6.400 -18.600 a2.100 2.200 0 1 0 4.200 0 a2.100 2.200 0 1 0 -4.200 0 M2.200 -18.600 a2.100 2.200 0 1 0 4.200 0 a2.100 2.200 0 1 0 -4.200 0");
        line(g, tone(light ? 0.94 : 0.84, red), 0.9, "M-3.800 -17.200 l-1.700 1.300 M3.800 -17.200 l1.700 1.300");
      }
      if (head === "bob") fill(g, top, "M-5 -14.600 C-5.800 -21.800 5.800 -21.800 5 -14.600 L5.200 -9.400 Q0 -8 -5.200 -9.400 Z");
      fill(g, shadow, "M-1.700 -11.400 h3.400 v3 q-1.700 1.400 -3.400 0 Z");
      // The jacket: a stand collar, a slanting front with its edging, knot buttons.
      fill(g, cloth, "M-9.600 1 C-10 -5 -8.400 -8 -4 -9.200 Q0 -7.200 4 -9.200 C8.400 -8 10 -5 9.600 1 Z");
      line(g, light ? "rgba(40,20,30,.22)" : "rgba(0,0,0,.3)", 0.7, "M-6.200 .8 Q-6.400 -3 -5.600 -5 M6.200 .8 Q6.400 -3 5.600 -5");
      line(g, edging, 0.7, "M-3.400 -9.300 Q0 -7.200 3.400 -9.300 M.2 -7.900 Q2.600 -5.600 3.200 -2 V.6");
      line(g, edging, 0.9, "M1.900 -5.800 h.1 M3 -2.600 h.1");
      // The face, a little turned to whoever they talk to.
      g.save();
      g.translate(face, 0);
      fill(g, skin, "M-4.200 -14.800 C-4.200 -19.400 4.200 -19.400 4.200 -14.800 C4.200 -12 2.200 -10.200 0 -10.200 C-2.200 -10.200 -4.200 -12 -4.200 -14.800 Z");
      fill(g, light ? "rgba(222,110,90,.34)" : "rgba(222,110,90,.3)", "M-3.500 -13 a1.050 .8 0 1 0 2.100 0 a1.050 .8 0 1 0 -2.100 0 M1.400 -13 a1.050 .8 0 1 0 2.100 0 a1.050 .8 0 1 0 -2.100 0");
      const ink = light ? "#4a3434" : "#3a2a2a";
      // The old smile with their eyes shut.
      if (old) line(g, ink, 0.5, "M-2.500 -14.200 q.8 -.9 1.600 0 M.9 -14.200 q.8 -.9 1.600 0");
      else line(g, ink, 0.85, "M-1.700 -14.300 v.15 M1.700 -14.300 v.15");
      line(g, old ? grey : ink, 0.36, "M-2.500 -15.700 q.8 -.5 1.600 -.1 M.9 -15.800 q.8 -.4 1.600 .1");
      line(g, light ? "rgba(168,64,54,.85)" : "rgba(150,60,54,.95)", 0.55, "M-1.200 -12 q1.200 1.100 2.400 0");
      if (head === "cap") {
        fill(g, tone(light ? 0.84 : 0.7, deep), "M-4.500 -16.200 C-4.700 -20.900 4.700 -20.900 4.500 -16.200 Q0 -17.500 -4.500 -16.200 Z");
        line(g, edging, 0.6, "M-4.300 -16.500 Q0 -17.800 4.300 -16.500");
        fill(g, edging, "M-.7 -20 a.7 .7 0 1 0 1.400 0 a.7 .7 0 1 0 -1.400 0");
        line(g, grey, 0.8, "M-4.200 -15.600 v1.600 M4.200 -15.600 v1.600");
        line(g, grey, 0.7, "M-1.500 -12.700 q.8 -.5 1.500 0 q.7 -.5 1.500 0 M0 -10.800 v1.200");
      } else {
        fill(g, top, head === "bun" ? "M-4.500 -14.200 C-5.200 -19.700 5.200 -19.700 4.500 -14.200 C4 -16.400 2 -17.300 0 -17.600 C-2 -17.300 -4 -16.400 -4.500 -14.200 Z" : "M-4.500 -14.200 C-5.200 -20 5.200 -20 4.500 -14.200 Q4 -16 3 -16.400 Q0 -15.700 -3 -16.400 Q-4 -16 -4.500 -14.200 Z");
        line(g, strand, 0.35, "M-3 -17.200 Q-1.600 -18.400 0 -18.500 M3.200 -17 Q2 -18.200 1 -18.300");
      }
      g.restore();
    });
  /** The dinner of New Year's Eve: everybody who came home, round a table with a hot pot, a fish and dumplings. 92 wide and 42 high. */
  const reunion = (g: Pen) => {
    guest(g, -30, -18, { coat: jacket.blue, look: "cap" }, 1);
    guest(g, -10.5, -18.6, { coat: jacket.red, look: "tufts", size: 0.8 }, 0.4);
    guest(g, 10, -18.4, { coat: jacket.plum, look: "bob", size: 0.94 }, -0.4);
    guest(g, 30, -18, { coat: jacket.ochre, look: "bun" }, -1);
    line(g, wood, 2.2, "M-24 -6 L-28 1 M24 -6 L28 1");
    const cloth = tone(light ? 0.88 : 0.66, red);
    fill(g, cloth, "M-45 -17 C-45 -22.4 45 -22.4 45 -17 L42 -5.4 Q35 -3 28 -5 Q19 -2.4 10 -4.4 Q0 -2 -10 -4.4 Q-19 -2.4 -28 -5 Q-35 -3 -42 -5.4 Z");
    fill(g, tone(light ? 0.98 : 0.8, light ? [222, 92, 78] : red), "M-45 -17 C-45 -22.4 45 -22.4 45 -17 C45 -12.4 -45 -12.4 -45 -17 Z");
    line(g, tone(0.9, gold), 0.7, "M-42.6 -7.6 Q-35 -5.2 -28 -7.2 Q-19 -4.6 -10 -6.6 Q0 -4.2 10 -6.6 Q19 -4.6 28 -7.2 Q35 -5.2 42.6 -7.6");
    // The hot pot, and its steam.
    fill(g, tone(light ? 0.9 : 0.76, gold), "M-8.6 -21.6 H8.6 C8.6 -17.2 5 -16 0 -16 C-5 -16 -8.6 -17.2 -8.6 -21.6 Z M-2 -26 h4 v4.6 h-4 z");
    line(g, light ? "rgba(120,130,150,.42)" : "rgba(226,232,244,.4)", 0.8, "M-4.6 -23.6 q-1.8 -2.4 0 -4.8 M4.6 -23.6 q1.8 -2.4 0 -4.8");
    const dish = (x: number, y: number, r: number) => fill(g, white, `M${x - r} ${y} a${r} ${r * 0.3} 0 1 0 ${r * 2} 0 a${r} ${r * 0.3} 0 1 0 ${-r * 2} 0`);
    dish(-23, -17.4, 8.4);
    fill(g, tone(light ? 0.86 : 0.74, [216, 122, 62]), "M-29.4 -18 C-26 -21 -20 -20.8 -18 -18.4 L-15.4 -20 L-15.8 -16.8 L-18 -18 C-21 -16.4 -26.6 -16.4 -29.4 -18 Z");
    dish(23, -17.4, 7.6);
    for (const [x, y] of [[19.4, -18], [23, -18.4], [26.6, -18], [21.2, -19.6], [24.8, -19.6]]) fill(g, light ? "#f6ead2" : "#dccdb2", `M${x - 2} ${y} q0 -2.6 2 -2.6 q2 0 2 2.6 z`);
    for (const x of [-37, -10.6, 10.8, 37]) line(g, glaze, 0.6, `M${x - 2} -15.6 h4 l-.8 2 h-2.4 z`);
  };
  /** A child in a padded jacket with both hands over their ears, 27 high. */
  const covering = (g: Pen) => {
    line(g, jacketDark, 2.8, "M-2.2 -7 V-1.4 M2.2 -7 V-1.4");
    fill(g, hair, "M-4.4 .5 v-2.4 h3.8 v2.4 z M.8 .5 v-2.4 h3.8 v2.4 z");
    fill(g, tone(light ? 0.9 : 0.78, red), "M-4 -17 Q0 -18.6 4 -17 L5.6 -6 Q0 -4.4 -5.6 -6 Z");
    line(g, tone(0.9, gold), 0.6, "M0 -17 V-5.4 M-1.4 -13.4 h2.8 M-1.4 -9.8 h2.8");
    fill(g, hair, "M-6 -24.8 a1.8 1.8 0 1 0 3.6 0 a1.8 1.8 0 1 0 -3.6 0 M2.4 -24.8 a1.8 1.8 0 1 0 3.6 0 a1.8 1.8 0 1 0 -3.6 0");
    fill(g, skin, "M-3.9 -21 a3.9 4 0 1 0 7.8 0 a3.9 4 0 1 0 -7.8 0");
    fill(g, hair, "M-4.2 -21.4 C-4.4 -26.6 4.4 -26.6 4.2 -21.4 Q0 -24 -4.2 -21.4 Z");
    fill(g, light ? "rgba(222,110,90,.34)" : "rgba(222,110,90,.3)", "M-3 -19.4 a.9 .7 0 1 0 1.8 0 a.9 .7 0 1 0 -1.8 0 M1.2 -19.4 a.9 .7 0 1 0 1.8 0 a.9 .7 0 1 0 -1.8 0");
    line(g, "#3a2c2c", 0.5, "M-2.3 -20.5 q.75 -.9 1.5 0 M.8 -20.5 q.75 -.9 1.5 0");
    fill(g, light ? "rgba(168,64,54,.9)" : "rgba(150,60,54,.95)", "M-1.1 -18.9 q1.1 -.3 2.200 0 q-.3 1.300 -1.100 1.300 q-.8 0 -1.100 -1.300 Z");
    line(g, tone(light ? 0.98 : 0.7, red), 2.5, "M-3.6 -15.6 L-7.6 -16.8 L-5 -20.4 M3.6 -15.6 L7.6 -16.8 L5 -20.4");
    fill(g, skin, "M-6.2 -20.8 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0 M3.4 -20.8 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0");
  };
  /** Whoever lit the fuse: a grown-up in a long padded coat, one hand on the child's shoulder at their right, a smoking taper in the other. 40 high. */
  const parent = (g: Pen) => {
    const coat = tone(light ? 0.86 : 0.74, [...jacket.blue]);
    const edging = tone(light ? 0.92 : 0.84, gold);
    const crease = light ? "rgba(20,24,50,.22)" : "rgba(0,0,0,.3)";
    line(g, tone(light ? 0.86 : 0.5, [70, 66, 84]), 3.2, "M-2.400 -9 V-1.6 M2.400 -9 V-1.6");
    fill(g, hair, "M-5 .5 v-2.2 q2.600 -1 4.400 0 v2.200 z M.6 .5 v-2.2 q2.600 -1 4.400 0 v2.200 z");
    fill(g, coat, "M-4.800 -28 Q0 -30 4.800 -28 L6.800 -7 Q0 -5.400 -6.800 -7 Z");
    line(g, crease, 0.6, "M-3.400 -8 L-2.800 -18 M3.800 -8 L3.200 -17");
    line(g, edging, 0.7, "M-2.600 -28.800 Q0 -27 2.600 -28.800 M.2 -27.600 Q2.600 -25.600 2.900 -22 V-7");
    line(g, edging, 0.9, "M1.800 -25.600 h.1 M2.800 -21 h.1 M2.800 -16 h.1");
    // The taper, held low and away from the child.
    line(g, wood, 0.6, "M-8.200 -14.600 L-13.600 -19");
    fill(g, light ? "#e8742c" : "#ffb068", "M-14.300 -19.200 a.8 .8 0 1 0 1.6 0 a.8 .8 0 1 0 -1.6 0");
    line(g, light ? "rgba(120,124,140,.36)" : "rgba(210,216,232,.22)", 0.7, "M-13.800 -20.400 q-1.800 -2.400 0 -4.600 q1.400 -1.800 .2 -4");
    line(g, coat, 3.200, "M-4.400 -26 Q-7.800 -21 -7.800 -16.400 M4.200 -26 Q8.600 -23 11 -18.400");
    fill(g, skin, "M-9.300 -15 a1.500 1.500 0 1 0 3 0 a1.500 1.500 0 1 0 -3 0 M10 -17 a1.500 1.500 0 1 0 3 0 a1.500 1.500 0 1 0 -3 0");
    fill(g, shadow, "M-1.500 -31 h3 v2.600 q-1.500 1.200 -3 0 Z");
    g.save();
    g.translate(0.8, 0);
    fill(g, skin, "M-3.900 -34.600 C-3.900 -39 3.900 -39 3.900 -34.600 C3.900 -31.800 2 -30.200 0 -30.200 C-2 -30.200 -3.900 -31.800 -3.900 -34.600 Z");
    line(g, light ? "#4a3434" : "#3a2a2a", 0.8, "M-.9 -34.200 v.15 M2.100 -34.200 v.15");
    line(g, light ? "rgba(168,64,54,.85)" : "rgba(150,60,54,.95)", 0.5, "M-.4 -32 q1.100 .9 2.200 0");
    fill(g, hair, "M-4.300 -33.600 C-5 -40.200 4.800 -40.200 4.200 -34.200 Q3.800 -36.400 1.400 -36.800 Q-1.600 -36.200 -3 -36.400 Q-3.800 -35.600 -4.300 -33.600 Z");
    g.restore();
  };
  const jacketDark = tone(light ? 0.8 : 0.6, jacket.blue as unknown as [number, number, number]);

  const put = (g: Pen, x: number, y: number, size: number, draw: () => void) => at(g, x, y, 0, size, draw);
  /** The stone quay at the near side of the lake, from `x0` to `x1`. Steps go down to the water at its left. */
  const quay = (g: Pen, x0: number, x1: number, floor: number) => {
    const [top, edge] = [floor - QUAY, floor - 3.6];
    const paving = (alpha: number) => {
      const G = g.createLinearGradient(x0, 0, x1, 0);
      const colour = tone(alpha, stone).slice(4, -1);
      for (const [share, a] of [[0, 1], [0.9, 1], [1, 0]]) G.addColorStop(share, `rgba(${colour},${a})`);
      return G;
    };
    for (let i = 1; i <= 3; i++) {
      g.fillStyle = tone(light ? 0.34 + i * 0.07 : 0.36 - i * 0.05, stone);
      g.fillRect(x0 - i * 6, top + i * 2.2, 6.4, floor - top - i * 2.2);
    }
    // Its paved top, seen from a little above, and the course of stone under it.
    g.fillStyle = paving(light ? 0.24 : 0.36);
    g.fillRect(x0, top, x1 - x0, edge - top);
    g.fillStyle = paving(light ? 0.5 : 0.25);
    g.fillRect(x0, edge, x1 - x0, floor - edge);
    g.strokeStyle = paving(light ? 0.62 : 0.56);
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(x0, top);
    g.lineTo(x1, top);
    g.moveTo(x0, edge);
    g.lineTo(x1, edge);
    g.stroke();
    g.strokeStyle = paving(light ? 0.4 : 0.22);
    g.lineWidth = 0.45;
    g.beginPath();
    g.moveTo(x0, (top + edge) / 2);
    g.lineTo(x1, (top + edge) / 2);
    for (let x = x0 + 13; x < x1; x += 26) {
      g.moveTo(x + 2, top);
      g.lineTo(x, (top + edge) / 2);
      g.moveTo(x + 12, (top + edge) / 2);
      g.lineTo(x + 10, edge);
      g.moveTo(x + 4, edge);
      g.lineTo(x + 4, floor);
    }
    g.stroke();
    fill(g, tone(light ? 0.6 : 0.5, stone), `M${x0 + 4} ${top + 2} v-7 q0 -2 2.4 -2 q2.4 0 2.4 2 v7 Z`);
  };
  type Lake = { seed: number; tower: number; open: readonly [number, number]; bank: number };
  /** The lake with the old town on its far side, from where the title ends to where the scene does, and the quay in front from `bank` on. */
  const lakeside = (g: Pen, { x, w, free, floor }: Room, { seed, tower, open, bank }: Lake) => {
    const from = x + w - free;
    const shore = floor - 23;
    town(g, { x: from, w: free, foot: shore, high: 46, seed, tower, open });
    lake(g, from, free, shore, floor - 1, seed + 2);
    // What is spread out over a lake: boats, and paper lights that drift apart, the smaller the further. More of them where the water is open.
    const q = seeded(seed);
    const afloat = Math.round(free / 80);
    for (let i = 0; i < afloat; i++) {
      const near = q();
      const X = i % 3 ? from + (0.1 + q() * 0.84) * free : open[0] + (q() * 1.6 - 0.3) * (open[1] - open[0]);
      const Y = shore + 3 + near * 15;
      if (X < from + 60 || (X > bank - 26 && Y > floor - QUAY - 2)) continue;
      lotus(g, X, Y, 0.34 + near * 0.42);
    }
    quay(g, bank, x + w, floor);
  };
  /** The boats on it, which drift a little way and back in one `turn`. */
  const boats = (g: Pen, { x, w, free, floor }: Room, { open, bank }: Lake, turn: number) => {
    const shore = floor - 23;
    const sail = open[0] + (open[1] - open[0]) * 0.4;
    const size = sail < bank - 40 ? 0.86 : 0.5;
    const rock = Math.sin(turn * 4) * 0.02;
    at(g, sail + Math.sin(turn) * 11, shore + 4.5 + (size - 0.5) * 34 + Math.sin(turn * 3) * 0.4, rock, size, () => boat(g, size + 0.2));
    if (free > 620) at(g, x + w - free * 0.71 - Math.sin(turn) * 7, shore + 6, -rock, 0.44, () => boat(g, 0.7));
  };

  /** An open pavilion on a stone step, with lanterns at its corners: the feast is in it. Its middle at 0, 148 wide and 94 high. */
  const pavilion = (g: Pen, inside: () => void) => {
    const lacquer = tone(light ? 0.86 : 0.56, red);
    const shade = tone(light ? 0.9 : 0.36, deep);
    if (!light) haze(g, 0, -34, 70, 32, 0, `rgb(${lamp})`, 0.3);
    fill(g, tone(light ? 0.34 : 0.3, stone), "M-68 -3.600 h136 V0 h-136 Z");
    line(g, tone(light ? 0.62 : 0.16, stone), 0.4, "M-68 -2 h136 M-50 -3.600 V-2 M-26 -3.600 V-2 M0 -3.600 V-2 M26 -3.600 V-2 M50 -3.600 V-2");
    // The rail at its back, in a fret.
    let rail = "M-54 -17 H54 M-54 -6 H54";
    for (let i = -53; i < 53; i += 10.6) rail += ` M${i} -17 v11 M${i + 2.6} -14.400 h5.400 v5.800 h-5.400 Z`;
    line(g, tone(light ? 0.6 : 0.4, red), 0.8, rail);
    inside();
    for (const x of [-56, 56]) {
      fill(g, lacquer, `M${x - 2.200} -67 h4.400 V-3.600 h-4.400 Z`);
      fill(g, shade, `M${x + 0.800} -67 h1.400 V-3.600 h-1.400 Z`);
      fill(g, tone(light ? 0.56 : 0.5, stone), `M${x - 3.600} -6 h7.200 v2.400 h-7.200 Z`);
    }
    // Under the beam, carved boards that thin out from the posts.
    line(g, tone(light ? 0.8 : 0.52, jade), 1.100, "M-53.600 -58 H-42 V-61.500 H-32 V-65 M53.600 -58 H42 V-61.500 H32 V-65 M-53.600 -61.500 H-42 M53.600 -61.500 H42 M-48 -58 V-65 M48 -58 V-65");
    brackets(g, -60, 60, -70, 4.600);
    roof(g, 0, -69, 74, 34, 20, 7, GREY);
    for (const x of [-40, 40]) at(g, x, -52, 0, 0.72, () => {
      if (!light) glow(g, 0, 0, 36, lamp, 0.36);
      line(g, shade, 0.8, "M0 -9 V-18");
      shape(g, 1, 0);
    });
  };
  /** In the Library everybody who came home sits down to the New Year's dinner, in a pavilion by the lake. */
  const besideLibrary = ({ room }: Part): Drawing | null => {
    if (!room || room.w < NARROWEST) return null;
    const { x, w, floor } = room;
    const y = floor - STANDS;
    return {
      area: { x: x + w - room.free, y: floor - 122, w: room.free, h: 126 },
      still: (g) => {
        const here = x + w * 0.62;
        const view: Lake = { seed: 12, tower: here - 146, open: [here - 310, here - 166], bank: here - 98 };
        lakeside(g, room, view);
        boats(g, room, view, 0);
        put(g, here, y, 1.04, () => pavilion(g, () => at(g, 0, -3.4, 0, 1.02, () => reunion(g))));
        put(g, here + 104, y, 1.06, () => kumquat(g, 3));
      },
    };
  };
  /** Beside the calendar the firecrackers are lit, and a child stands well back with a parent. */
  const besideCalendar = ({ room }: Part): Drawing | null => {
    if (!room || room.w < NARROWEST) return null;
    const { x, w, floor } = room;
    const y = floor - STANDS;
    const here = x + w * 0.6;
    return {
      area: { x: x + w - room.free, y: floor - 122, w: room.free, h: 126 },
      still: (g) => {
        const view: Lake = { seed: 31, tower: here - 262, open: [here - 212, here + 52], bank: here - 132 };
        lakeside(g, room, view);
        boats(g, room, view, 0);
        put(g, here - 90, y, 1.2, () => standing(g));
        put(g, here - 42, y, 1.08, () => parent(g));
        put(g, here - 23, y, 1.04, () => covering(g));
        put(g, here + 62, y, 1.2, () => crackers(g));
      },
      movesIn: { x: here + 12, y: y - 60, w: 124, h: 64 },
      move: (g, t) => put(g, here + 62, y, 1.2, () => fuse(g, t)),
    };
  };

  /** On the Articles page the dragon dance comes through the gate and along the lake. */
  const besideArticles = ({ room }: Part): Drawing | null => {
    if (!room || room.w < 60) return null;
    const { x, w, floor } = room;
    if (w < 300) {
      const apart = Math.min(27, w * 0.17);
      return {
        area: { x: x - 6, y: floor - 78, w: w + 12, h: 82 },
        still: (g) => {
          put(g, x + w / 2 - apart, floor - 1.4, 0.94, () => kumquat(g));
          put(g, x + w / 2 + apart, floor - 1.4, 0.94, () => standing(g));
        },
      };
    }
    const y = floor - STANDS;
    const put0 = (share: number) => x + w * share;
    const size = Math.min(1.08, w / 480);
    const view: Lake = { seed: 7, tower: put0(0.05), open: [put0(0.05) - 170, put0(0.05) - 20], bank: put0(0.42) - 158 * size };
    return {
      area: { x: x + w - room.free, y: floor - 118, w: room.free, h: 122 },
      still: (g) => {
        lakeside(g, room, view);
        put(g, put0(0.83), y, size, () => gate(g));
      },
      move: (g, t) => {
        boats(g, room, view, (t / DRIFTS) * TAU);
        put(g, put0(0.42), y, size, () => dragonDance(g, t));
      },
    };
  };

  /** How far the corners of the wall's roof sweep up. */
  const sweep = (high: number) => high * 0.17;
  /** The top of a wall between x0 and x1, right under its roof. */
  const eaves = (x: number, x0: number, x1: number, foot: number, high: number) => foot - high - sweep(high) * Math.abs((x * 2 - x0 - x1) / (x1 - x0 + high * 0.24)) ** 4.5;
  /** A whitewashed garden wall under a roof of grey tiles, with a round gate in it at `gx`. */
  const gardenWall = (g: Pen, x0: number, x1: number, foot: number, high: number, gx: number, R: number) => {
    const gy = foot - R * 0.86;
    const middle = (x0 + x1) / 2;
    g.save();
    g.beginPath();
    g.rect(x0, 0, x1 - x0, foot);
    g.clip();
    g.beginPath();
    g.moveTo(x0, foot);
    for (let x = x0; x < x1; x += 4) g.lineTo(x, eaves(x, x0, x1, foot, high));
    g.lineTo(x1, eaves(x1, x0, x1, foot, high));
    g.lineTo(x1, foot);
    g.closePath();
    g.moveTo(gx + R, gy);
    g.arc(gx, gy, R, 0, TAU);
    g.fillStyle = light ? tone(0.74, [226, 219, 208]) : tone(0.23, wall);
    g.fill("evenodd");
    g.restore();
    g.save();
    g.beginPath();
    g.rect(gx - R * 1.4, foot - high * 1.2, R * 2.8, high * 1.2);
    g.clip();
    g.strokeStyle = tone(light ? 0.62 : 0.4, tile);
    g.lineWidth = Math.max(1.4, R * 0.09);
    g.beginPath();
    g.arc(gx, gy, R, 0, TAU);
    g.stroke();
    g.strokeStyle = tone(light ? 0.3 : 0.22, tile);
    g.lineWidth = 0.5;
    g.beginPath();
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * TAU;
      g.moveTo(gx + Math.cos(a) * R * 0.955, gy + Math.sin(a) * R * 0.955);
      g.lineTo(gx + Math.cos(a) * R * 1.045, gy + Math.sin(a) * R * 1.045);
    }
    g.stroke();
    g.restore();
    // A stone foot, and a pier at each end that carries the roof.
    g.fillStyle = tone(light ? 0.42 : 0.3, stone);
    for (const [a, b] of [[x0, gx - R * 0.78], [gx + R * 0.78, x1]]) g.fillRect(a, foot - high * 0.07, b - a, high * 0.07);
    for (const x of [x0, x1]) {
      const m = x === x0 ? 1 : -1;
      const top = eaves(x, x0, x1, foot, high);
      g.fillStyle = tone(light ? 0.4 : 0.32, tile);
      g.fillRect(Math.min(x, x + m * high * 0.07), top, high * 0.07, foot - top);
      line(g, tone(light ? 0.62 : 0.2, tile), 0.5, `M${x + m * high * 0.07} ${top} V${foot}`);
    }
    // The shade of the roof on the wall.
    g.save();
    g.beginPath();
    g.rect(x0, 0, x1 - x0, foot);
    g.clip();
    g.strokeStyle = light ? "rgba(60,70,100,.16)" : "rgba(0,0,0,.26)";
    g.lineWidth = high * 0.05;
    g.beginPath();
    for (let x = x0; x <= x1; x += 4) g.lineTo(x, eaves(x, x0, x1, foot, high) + high * 0.025);
    g.stroke();
    g.restore();
    const half = (x1 - x0) / 2 + high * 0.12;
    roof(g, middle, foot - high, half, half - high * 0.26, high * 0.19, sweep(high), GREY);
  };
  /** A lattice window in the wall. */
  const lattice = (g: Pen, x: number, y: number, R: number) => {
    g.save();
    g.beginPath();
    for (let i = 0; i < 6; i++) g.lineTo(x + Math.cos((i * TAU) / 6) * R, y + Math.sin((i * TAU) / 6) * R);
    g.closePath();
    g.fillStyle = light ? tone(0.1, tile) : tone(0.06, tile);
    g.fill();
    g.strokeStyle = tone(light ? 0.6 : 0.42, tile);
    g.lineWidth = 1.3;
    g.stroke();
    g.clip();
    g.lineWidth = 0.6;
    g.beginPath();
    for (let i = -4; i <= 4; i++) {
      g.moveTo(x + i * R * 0.36 - R, y - R);
      g.lineTo(x + i * R * 0.36 + R, y + R);
      g.moveTo(x + i * R * 0.36 + R, y - R);
      g.lineTo(x + i * R * 0.36 - R, y + R);
    }
    g.stroke();
    g.restore();
  };

  /** The page that is not there: a garden wall along the foot of the card. The round gate stands open on nothing but the lake's other side, and the year's animal has got there first. */
  const lost = ({ box, element }: Part): Drawing => {
    const { w, h, r } = box;
    const phone = w < PHONE;
    const code = element.querySelector<HTMLElement>(".st-code");
    const foot = h - (phone ? 26 : 46);
    const high = phone ? 66 : 104;
    const R = phone ? 28 : 46;
    const gx = phone ? w - 96 : Math.min(w - 330, (code?.offsetLeft ?? w) - 40);
    const area = { x: 0, y: h - (phone ? 142 : 236), w, h: phone ? 142 : 236 };
    const clip = (g: Pen) => {
      g.beginPath();
      g.roundRect(1, 1, w - 2, h - 2, Math.max(0, r - 1));
      g.clip();
    };
    /** The wall is no longer than a garden's: it ends on both sides of the gate. */
    const reach = R * (phone ? 2.5 : 3.1);
    const lamps = [gx - R * 1.72, gx + R * 1.72];
    const swing = (t: number, i: number) => Math.sin((t / 6) * TAU + i * 1.4) * 0.045;
    return {
      area,
      still: (g) => {
        g.save();
        clip(g);
        // Mountains, and the town at their foot, seen over the wall and through the gate.
        const country = phone ? w * 0.72 : w * 0.66;
        for (const [side, half, tall, seed, strength] of [[-7.4, 1.7, 1.3, 9, 0.24], [4.9, 2, 1.7, 6, 0.32], [-4.7, 1.9, 2.7, 5, 0.44]]) mountain(g, { x: gx + side * R, foot, half: half * R, high: Math.min(tall * R + high * 0.36, area.h - 30), seed, strength });
        mist(g, gx, foot - high * 0.5, R * 6, high * 0.4, 0.7);
        // A hill of its own for those who look through the gate.
        mountain(g, { x: gx + R * 0.42, foot, half: R * 0.9, high: R * 1.24, seed: 14, strength: 0.4 });
        if (!light) glow(g, gx, foot - R * 0.7, R * 1.05, lamp, 0.34);
        town(g, { x: w + 30 - country, w: country, foot, high: phone ? 34 : 50, seed: 21, tower: phone ? null : gx - R * 6.4, open: [gx - R * 0.9, gx + R * 0.9] });
        // The floor of the court.
        const G = g.createLinearGradient(0, foot, 0, h);
        G.addColorStop(0, tone(light ? 0.34 : 0.22, stone));
        G.addColorStop(1, tone(light ? 0.12 : 0.1, stone));
        g.fillStyle = G;
        g.fillRect(0, foot - 1, w, h - foot + 1);
        g.strokeStyle = tone(light ? 0.44 : 0.28, stone);
        g.lineWidth = 0.6;
        g.beginPath();
        for (let i = 0; i < 4; i++) {
          const y = foot + ((h - foot) * (i + 0.4) ** 1.5) / 7;
          g.moveTo(0, y);
          g.lineTo(w, y);
        }
        for (let i = -16; i < 30; i++) {
          g.moveTo(gx + i * 34, foot);
          g.lineTo(gx + i * 58, h);
        }
        g.stroke();
        g.globalAlpha = 1;
        gardenWall(g, gx - reach, gx + reach, foot, high, gx, R);
        if (!phone) for (const m of [-1, 1]) lattice(g, gx + m * R * 2.5, foot - high * 0.5, 14);
        at(g, gx - reach - (phone ? 26 : 52), foot + 3, 0, phone ? 0.62 : 1, () => pine(g));
        // The threshold, and the animal on it.
        g.fillStyle = tone(light ? 0.5 : 0.36, stone);
        g.fillRect(gx - R * 0.66, foot - 3, R * 1.32, 4);
        if (!light) haze(g, gx, foot + 5, R * 2.6, 9, 0, `rgb(${lamp})`, 0.34);
        yearCut(g, gx + 1, foot - 2, (R * 1.18) / 92, undefined, ground);
        // A plum tree leans over the wall.
        const s = phone ? 0.62 : 1;
        for (const [x, y, a, l, seed] of [[w + 4, foot - high * 0.9, Math.PI + 0.42, 150, 17], [w + 4, foot - high * 1.05, Math.PI + 0.12, 116, 23], [w + 4, foot - high * 0.7, Math.PI + 0.02, 92, 31]]) twig(g, x, y, a, l * s, seed, { R: 4.8 * (phone ? 0.8 : 1), w: 3.4 * s, many: 1.6 });
        const q = seeded(6);
        for (let i = 0; i < (phone ? 14 : 34); i++) petal(g, w - q() ** 1.4 * w * 0.5, foot + 5 + q() * (h - foot - 8), q() - 0.5, 3.6 + q() * 1.6, 0.42);
        flower(g, gx - R * 0.9, foot + 8, 4.2, 0.4, 0.6);
        g.restore();
      },
      move: (g, t) => {
        g.save();
        clip(g);
        lamps.forEach((x, i) => {
          const y = eaves(x, gx - reach, gx + reach, foot, high) + 1;
          const size = phone ? 0.8 : 1.16;
          at(g, x, y, swing(t, i), 1, () => {
            line(g, tone(light ? 0.8 : 0.5, deep), 0.8, `M0 0 V${8 * size}`);
            g.translate(0, 17 * size);
            if (!light) glow(g, 0, 0, 46 * size, lamp, 0.34);
            g.scale(size, size);
            shape(g, 1, swing(t, i));
          });
        });
        if (moving) {
          const q = seeded(9);
          for (let i = 0; i < (phone ? 5 : 11); i++) {
            const p = (q() + t / 12) % 1;
            const x = w - q() * w * 0.12 - p * (60 + q() * w * 0.34);
            const y = foot - high * (1.1 - q() * 0.4) + p * (high * 0.9 + q() * 20);
            g.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 2.6);
            petal(g, x, y, p * 8 + i, 3.6 + q() * 1.6, Math.cos(p * 18 + i));
          }
          g.globalAlpha = 1;
        }
        g.restore();
      },
    };
  };

  /** New Year's Day in the calendar: a lantern on its stand at the foot of the box. */
  const theDay = (part: Part): Drawing | null => {
    const { box } = part;
    const phone = box.w < 60;
    const size = phone ? 0.46 : 1;
    const x = phone ? box.w / 2 - 3 : box.w - 34;
    const area = { x: x - 16, y: box.h - 56 * size - 8, w: 42, h: 56 * size + 6 };
    if (!part.isEmpty(area)) return null;
    return { area, still: (g) => put(g, x, box.h - 6, size, () => standing(g)) };
  };
  return { standing, kumquat, teaTable, besideLibrary, besideCalendar, besideArticles, lost, theDay };
}
