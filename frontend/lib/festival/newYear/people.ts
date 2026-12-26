import { folk } from "../folk";
import { glow, seeded, type Look, type Pen, type Rgb } from "../look";
import { paints } from "../paint";
import { at, dayOrNight, fill, line } from "../pen";
import { streetLamp } from "../streetLamp";
import { partyInks } from "./inks";
import { partyPaper } from "./paper";

/** Who is out on New Year's Eve, and what stands about for them. Each is drawn with its foot at 0, 0. */
export function people(look: Look) {
  const { light, tone } = look;
  const { gold, rose, blue, lamp, paper } = partyInks(look);
  const { balloon } = partyPaper(look);
  const pick = dayOrNight(look);
  const lampPost = streetLamp(look, lamp);
  const iron = pick(tone(0.78, [58, 66, 84]), tone(0.5, [150, 160, 184]));
  const wood = pick("#a5805f", "#8d705a");
  const woodDark = pick("#7d5d44", "#5d4a3e");

  /** The burning end of a sparkler. `beat` picks how its sparks lie; with `away` they only fly to that side, in radians. `shine` is how far its light reaches in the dark. */
  const sparks = (g: Pen, x: number, y: number, R: number, beat: number, { away, shine = R * 2.4 }: { away?: number; shine?: number } = {}) => {
    const q = seeded(beat * 7 + 3);
    if (!light) glow(g, x, y, shine, [250, 214, 140], 0.42);
    for (let i = 0; i < 16; i++) {
      const share = (i + q() * 0.7) / 16;
      const a = away === undefined ? share * Math.PI * 2 : away + (share - 0.5) * 3.4;
      const reach = R * (0.5 + q() * 0.55);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      line(g, `rgba(${light ? [190, 132, 24] : [255, 224, 156]},${0.5 + q() * 0.5})`, 0.7, `M${x + c * 1.4} ${y + s * 1.4} L${x + c * reach} ${y + s * reach}`);
      if (i % 3 === 0) fill(g, pick("#c98a1c", "#fff0c8"), `M${x + c * (reach + 1.4) - 0.6} ${y + s * (reach + 1.4)} a.6 .6 0 1 0 1.2 0 a.6 .6 0 1 0 -1.2 0`);
    }
    fill(g, pick("#e0a93a", "#fff6dc"), `M${x - 1.3} ${y} a1.3 1.3 0 1 0 2.6 0 a1.3 1.3 0 1 0 -2.6 0`);
  };

  /** Two people on a bench, seen from behind: they are looking where the reader is. */
  const pair = (g: Pen) => {
    const [his, hers] = [pick("#3f5f86", "#5b7fae"), pick("#a94f5b", "#b9626e")];
    // Coats, shoulders, and one head leaning on the other.
    fill(g, his, "M-16.6 -8 V-19 C-16.6 -25.4 -13.4 -27.6 -9.4 -27.6 C-5.2 -27.6 -2.2 -25.4 -2.2 -19 V-8 Z");
    fill(g, hers, "M-.4 -8 V-17.6 C-.4 -23.4 2 -25.2 5.8 -25.2 C9.8 -25.2 12.6 -23.2 12.6 -17.6 V-8 Z");
    line(g, pick("rgba(24,38,60,.35)", "rgba(12,20,36,.5)"), 0.7, "M-9.4 -26.6 V-9 M5.8 -24.2 V-9");
    line(g, pick("#e0b45a", "#e8be6a"), 2.6, "M-12.6 -27.4 Q-9.4 -25.8 -6.2 -27.4");
    line(g, pick("#f0ece2", "#dfe4ec"), 2.4, "M2.8 -25 Q5.6 -23.6 8.4 -25");
    fill(g, pick("#5a4032", "#6e5344"), "M-13.2 -31.8 a3.9 4.2 0 1 0 7.8 0 a3.9 4.2 0 1 0 -7.8 0");
    fill(g, pick("#7a5236", "#94694a"), "M-.2 -29.4 C-.6 -34.4 7.8 -35.2 8 -29.8 C8.2 -27 7.8 -24.6 7.2 -22.8 Q4 -21.6 .8 -23 C.2 -25 0 -27.2 -.2 -29.4 Z");
    // A paper hat, held by nothing but luck.
    at(g, -9.6, -35, -0.16, 1, () => {
      fill(g, tone(light ? 0.86 : 0.8, gold), "M-3.8 .6 L0 -9.4 L3.8 .6 Q0 1.9 -3.8 .6 Z");
      line(g, tone(light ? 0.8 : 0.72, rose), 1, "M-2.9 -1.6 L2.7 -2.9 M-1.9 -4.4 L1.6 -5.4");
      fill(g, tone(0.9, rose), "M-1.3 -9.8 a1.3 1.3 0 1 0 2.6 0 a1.3 1.3 0 1 0 -2.6 0");
    });
    // The bench over them.
    line(g, iron, 1.4, "M-19 1 V-20 M17 1 V-20 M-19 -8 h-1.6 M17 -8 h1.6");
    for (const slat of [-20.2, -16.4, -8.8]) {
      g.fillStyle = slat === -8.8 ? woodDark : wood;
      g.beginPath();
      g.roundRect(-21, slat, 40, slat === -8.8 ? 2 : 2.7, 0.8);
      g.fill();
    }
    // Shoes under the seat.
    fill(g, pick("#3a3f52", "#77809a"), "M-13.4 1 q-.4 -2.4 1.8 -2.4 q2 0 1.8 2.4 z M-8.6 1 q-.4 -2.4 1.8 -2.4 q2 0 1.8 2.4 z M2.6 1 q-.4 -2.2 1.6 -2.2 q1.9 0 1.7 2.2 z M7 1 q-.4 -2.2 1.6 -2.2 q1.9 0 1.7 2.2 z");
  };

  /** A child with an arm up: at night with a sparkler, by day with a balloon. Faces right. `beat` is the sparkler's. */
  const child = (g: Pen, beat: number) => {
    const coat = pick("#d09a34", "#dcae58");
    const skin = pick("#dfae8b", "#e6bd9e");
    line(g, pick("#3f4a66", "#8693b4"), 2.6, "M-2 -6.6 V-1.4 M2 -6.6 V-1.4");
    fill(g, pick("#7a3f3a", "#a8605a"), "M-3.8 .4 v-2.6 h3.4 v2.6 z M.6 .4 v-2.6 h2.8 q1.6 .8 1.6 2.6 z");
    fill(g, coat, "M-3.2 -16.4 Q0 -18.2 3.2 -16.4 L5 -5.6 Q0 -4.2 -5 -5.6 Z");
    line(g, tone(light ? 0.98 : 0.5, gold), 0.6, "M.6 -16 L1 -5.6");
    line(g, coat, 2.5, "M-2.8 -14.6 L-5.2 -9.4 M2.6 -15 L7.4 -19.4");
    fill(g, skin, "M6.8 -20.4 a1.3 1.3 0 1 0 2.6 0 a1.3 1.3 0 1 0 -2.6 0 M-3.3 -20.4 a3.4 3.5 0 1 0 6.8 0 a3.4 3.5 0 1 0 -6.8 0");
    line(g, pick("#b8434f", "#c9606c"), 1.9, "M-2.8 -17.2 Q0 -15.8 2.8 -17.2 M-2.4 -16.8 L-4.4 -12.8");
    fill(g, tone(light ? 0.86 : 0.76, blue), "M-3.8 -21.2 C-4 -26.4 4 -26.6 3.8 -21.4 Q0 -22.8 -3.8 -21.2 Z");
    fill(g, pick("#f4efe4", "#dfe4ec"), "M-1.6 -26 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0");
    line(g, pick("#4a3a34", "#4a3a34"), 0.7, "M1.9 -20.6 h.1");
    if (light) {
      balloon(g, 8, -45.6, 0.78, rose, 0.03);
      return;
    }
    line(g, "#cfc6b4", 0.6, "M8.2 -20.6 L12.4 -28");
    sparks(g, 12.8, -28.8, 7.4, beat);
  };

  /** Small flags on a line between two points. */
  const bunting = (g: Pen, x0: number, y0: number, x1: number, y1: number, sag: number, seed: number) => {
    const point = (u: number) => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + 4 * sag * u * (1 - u)] as const;
    g.strokeStyle = tone(0.5);
    g.lineWidth = 0.6;
    g.beginPath();
    for (let i = 0; i <= 24; i++) g.lineTo(...point(i / 24));
    g.stroke();
    const n = Math.max(3, Math.round(Math.abs(x1 - x0) / 11));
    for (let i = 0; i < n; i++) {
      const [x, y] = point((i + 0.5) / n);
      const [ink, low] = [paper[(i + seed) % 3], 5.6];
      fill(g, tone(light ? 0.8 : 0.62, ink), `M${x - 2.9} ${y - 0.2} h5.8 L${x} ${y + low} Z`);
      fill(g, tone(light ? 0.56 : 0.42, ink), `M${x + 1} ${y - 0.2} h1.9 L${x} ${y + low} Z`);
    }
  };

  /** A party table on the quay, laid with a paper cloth, a bottle and two glasses. 46 wide, its top 21 high. */
  const table = (g: Pen) => {
    line(g, woodDark, 1.5, "M-17 1 V-19 M17 1 V-19");
    fill(g, pick("#4c7a5c", "#5f9674"), "M-6.4 -21 V-28.4 Q-6.4 -30.4 -5 -31.6 V-36 h2.6 V-31.6 Q-1 -30.4 -1 -28.4 V-21 z");
    fill(g, tone(light ? 0.9 : 0.8, gold), "M-5.2 -36.4 h3 v3.2 h-3 z M-6.4 -27.6 h5.4 v3.4 h-5.4 z");
    for (const x of [3.4, 8.8]) {
      line(g, pick("rgba(86,106,138,.8)", "rgba(206,220,242,.75)"), 0.6, `M${x} -21.4 V-25.4 M${x - 1.5} -21.2 h3 M${x - 1.5} -30.6 L${x - 1.1} -26.6 Q${x} -25 ${x + 1.1} -26.6 L${x + 1.5} -30.6 z`);
      fill(g, tone(light ? 0.76 : 0.7, gold), `M${x - 1.35} -29.2 L${x - 1.1} -26.6 Q${x} -25 ${x + 1.1} -26.6 L${x + 1.35} -29.2 z`);
    }
    const cloth = light ? "#fffdf8" : tone(0.78, [226, 230, 242]);
    fill(g, cloth, "M-23 -21 H23 L24 -10 Q21 -7.4 18 -10 Q15 -7.4 12 -10 Q9 -7.4 6 -10 Q3 -7.4 0 -10 Q-3 -7.4 -6 -10 Q-9 -7.4 -12 -10 Q-15 -7.4 -18 -10 Q-21 -7.4 -24 -10 Z");
    line(g, light ? tone(0.5, blue) : tone(0.4, blue), 0.6, "M-23 -21 H23 L24 -10 Q21 -7.4 18 -10 Q15 -7.4 12 -10 Q9 -7.4 6 -10 Q3 -7.4 0 -10 Q-3 -7.4 -6 -10 Q-9 -7.4 -12 -10 Q-15 -7.4 -18 -10 Q-21 -7.4 -24 -10 Z");
    for (const [i, x] of [-18, -9, 0, 9, 18].entries()) fill(g, tone(light ? 0.8 : 0.66, paper[i % 3]), `M${x - 1.6} -15.6 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0`);
  };
  /** A street clock, 54 high, five minutes before midnight. */
  const clock = (g: Pen) => {
    if (!light) glow(g, 0, -44, 34, [250, 224, 160], 0.3);
    line(g, iron, 2, "M0 0 V-34");
    fill(g, iron, "M-4.6 1 Q-3.8 -4 -1.4 -6 h2.8 Q3.8 -4 4.6 1 z M-3 -33 h6 l-1.4 -2.4 h-3.2 z M-1.2 -54.4 h2.4 v2.4 h-2.4 z");
    fill(g, iron, "M-9.4 -44 a9.4 9.4 0 1 0 18.8 0 a9.4 9.4 0 1 0 -18.8 0");
    fill(g, pick("#fffdf6", "#fff0cc"), "M-7.7 -44 a7.7 7.7 0 1 0 15.4 0 a7.7 7.7 0 1 0 -15.4 0");
    const ink = "#33405a";
    for (let i = 0; i < 12; i++) {
      const [c, s] = [Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6)];
      line(g, ink, i % 3 ? 0.4 : 0.9, `M${c * 6.9} ${-44 + s * 6.9} L${c * 5.9} ${-44 + s * 5.9}`);
    }
    line(g, ink, 1.1, "M0 -44 L-.2 -48");
    line(g, ink, 0.8, "M0 -44 L-2.9 -49.2");
  };

  /** A crate of rockets with their sticks in it. */
  const rockets = (g: Pen) => {
    const rocket = (x: number, turn: number, ink: readonly number[], high: number) =>
      at(g, x, -7, turn, 1, () => {
        line(g, pick("#b39a78", "#a8937a"), 0.8, `M0 2 V${-high}`);
        fill(g, tone(light ? 0.84 : 0.74, ink), `M-2.1 ${-high + 9} V${-high} h4.2 v9 z`);
        fill(g, tone(light ? 0.5 : 0.92, light ? [255, 244, 226] : [240, 232, 214]), `M-2.1 ${-high + 3} h4.2 v1.5 h-4.2 z`);
        fill(g, tone(light ? 0.98 : 0.56, ink), `M-2.9 ${-high} L0 ${-high - 5.4} L2.9 ${-high} z`);
      });
    rocket(-6.4, -0.16, blue, 19);
    rocket(5.6, 0.14, gold, 20);
    rocket(-0.4, 0, rose, 24);
    fill(g, wood, "M-11 -10 h22 l-1 11 h-20 z");
    line(g, woodDark, 0.7, "M-11 -10 h22 M-10.6 -6.2 h21.2 M-10.2 -2.6 h20.4 M-7.6 -10 l.5 11 M7.6 -10 l-.5 11");
  };
  /** A paper cone that has been pulled, its mouth up. `ink` is its paper. */
  const popper = (g: Pen, ink: readonly number[]) => {
    fill(g, tone(light ? 0.86 : 0.78, ink), "M-1.4 0 L-4.8 -14 Q0 -16.4 4.8 -14 L1.4 0 Q0 .9 -1.4 0 Z");
    line(g, light ? tone(0.98, [255, 246, 230]) : tone(0.86, [240, 232, 214]), 1.2, "M-2 -3 Q0 -2.2 2.1 -3.4 M-3 -7 Q0 -6 3.2 -7.6 M-4 -11 Q0 -10 4.2 -11.6");
    fill(g, tone(light ? 0.98 : 0.5, ink), "M-4.8 -14 a4.8 1.5 0 1 0 9.6 0 a4.8 1.5 0 1 0 -9.6 0");
    line(g, tone(0.6), 0.6, "M0 .4 q1.6 2 .2 3.6");
  };
  /** A paper hat standing on its brim, `tall` high. */
  const hat = (g: Pen, tall: number) => {
    const half = tall * 0.36;
    g.save();
    g.beginPath();
    g.moveTo(-half, 0);
    g.quadraticCurveTo(0, half * 0.34, half, 0);
    g.lineTo(0, -tall);
    g.closePath();
    g.fillStyle = tone(light ? 0.86 : 0.8, rose);
    g.fill();
    g.clip();
    g.strokeStyle = light ? tone(1, [255, 244, 226]) : tone(0.86, [240, 232, 214]);
    g.lineWidth = tall * 0.07;
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.moveTo(-half, -tall * (0.04 + i * 0.2));
      g.lineTo(half, -tall * (0.2 + i * 0.2));
      g.stroke();
    }
    g.fillStyle = light ? "rgba(120,30,50,.16)" : "rgba(10,14,28,.24)";
    g.fillRect(half * 0.3, -tall, half, tall * 1.2);
    g.restore();
    const R = tall * 0.075;
    g.fillStyle = tone(0.92, gold);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      g.beginPath();
      g.arc(Math.cos(a) * R, -tall + Math.sin(a) * R, R * 0.62, 0, Math.PI * 2);
      g.fill();
    }
  };

  const [outline, skin, trousers]: Rgb[] = [light ? [54, 58, 82] : [34, 38, 70], light ? [226, 174, 142] : [206, 160, 134], [70, 78, 116]];
  const { somebody } = folk(paints(look, outline), { line: outline, skin, glass: lamp });
  /** A telescope for a coin. A child on a box has it, somebody shows them where to look, and somebody waits for their turn. */
  const telescope = (g: Pen) => {
    line(g, iron, 1.8, "M0 0 V-19");
    fill(g, iron, "M-4 1 Q-3 -2.6 -1 -3 h2 Q3 -2.6 4 1 z M-2.6 -19 h5.2 v-3 h-5.2 z");
    at(g, 0, -24.4, -0.26, 1, () => {
      fill(g, tone(light ? 0.86 : 0.78, gold), "M-8.6 -1.9 H6 V1.9 H-8.6 z M6 -2.8 H12.4 V2.8 H6 z");
      line(g, pick("rgba(90,60,20,.5)", "rgba(40,30,20,.6)"), 0.7, "M-4 -1.9 V1.9 M2 -1.9 V1.9 M6 -2.8 V2.8");
    });
    fill(g, wood, "M-19 -7.4 h11.6 V1 h-11.6 z");
    line(g, woodDark, 0.7, "M-19 -7.4 h11.6 M-19 -3.4 h11.6");
    somebody(g, -13, -7.4, 19, { coat: rose, legs: trousers, hat: "bobble", hatInk: gold, scarf: blue }, { near: 0.92, far: 0.9, lean: 0.02 });
    somebody(g, -29, 0, 30, { coat: blue, legs: trousers, hat: "top", hatInk: [72, 78, 108], scarf: gold }, { near: 1.34, far: 1.34 });
    somebody(g, -46, 0, 28, { coat: gold, hair: [120, 74, 44], hat: "bun", skirt: true, scarf: rose }, { near: 0.2, far: 0.1 });
  };
  /** A gull on a bollard that has found a paper hat. */
  const gull = (g: Pen) => {
    fill(g, iron, "M-3.2 1 V-8 h6.4 V1 z M-4.8 -7.6 q0 -4 4.8 -4 q4.8 0 4.8 4 z");
    line(g, pick("#b79a72", "#9a8468"), 1.2, "M-3.6 -4.8 h7.2 M-3.6 -3.2 h7.2");
    line(g, pick("#d98a3a", "#e6a458"), 0.7, "M-.8 -11.4 V-14 M1 -11.4 V-14");
    const [white, wing] = [pick("#fbfaf6", "#d5dbe8"), pick("#8f9cb4", "#7f8cab")];
    fill(g, white, "M7.6 -17.4 C4 -13.2 -3.6 -12.6 -5.2 -16.4 C-6 -18.4 -5.6 -20 -5.4 -21.6 C-5.2 -25.6 .4 -25.8 .4 -21.8 C.6 -19.8 4 -19 7.6 -17.4 Z");
    fill(g, wing, "M10.4 -16.8 C5 -14.2 .4 -14.6 -1.2 -17.4 C.6 -19.8 6 -18.8 10.4 -16.8 Z");
    fill(g, pick("#e0a040", "#ecb45c"), "M-5 -22.6 L-9 -21.4 L-5 -20.8 Z");
    line(g, "#2c3044", 0.9, "M-3.6 -22.6 h.1");
    at(g, -2.4, -24.6, -0.14, 1, () => hat(g, 7.4));
  };
  /** Somebody plays the accordion on a crate, and it is not quite the right tune. */
  const player = (g: Pen) => {
    fill(g, wood, "M-9 -9 h12 V1 h-12 z");
    line(g, woodDark, 0.7, "M-9 -9 h12 M-9 -4 h12");
    somebody(g, -2, 0, 30, { coat: [88, 128, 118], legs: trousers, hat: "cap", hatInk: rose, scarf: gold }, { sits: true, near: 0.72, far: 0.62 });
    at(g, 5.6, -16.6, 0.12, 1, () => {
      fill(g, tone(light ? 0.88 : 0.8, rose), "M-3.6 -4.6 h3 v9 h-3 z M5 -4.6 h3 v9 h-3 z");
      fill(g, pick("#f3ead8", "#d8d2c4"), "M-.6 -4 L.4 -3.4 L1.4 -4 L2.4 -3.4 L3.4 -4 L5 -3.6 V3.6 L3.4 4 L2.4 3.4 L1.4 4 L.4 3.4 L-.6 4 Z");
      line(g, "rgba(60,40,50,.6)", 0.5, "M.4 -3.4 V3.4 M1.4 -4 V4 M2.4 -3.4 V3.4 M3.4 -4 V4");
    });
  };

  return { sparks, telescope, gull, player, pair, child, lampPost, bunting, rockets, popper, hat, iron, wood, woodDark, table, clock };
}
