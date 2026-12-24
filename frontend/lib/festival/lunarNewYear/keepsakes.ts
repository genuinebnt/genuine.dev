import { kit } from "../kit";
import { TAU, type Look, type Pen, type Rgb } from "../look";
import { steam, type OnCards, type Standing } from "../standing";
import { lunarInks } from "./inks";
import type { plum } from "./plum";

const ORANGE: Rgb = [240, 146, 52];
const BAMBOO: Rgb = [206, 164, 102];
const WOOD: Rgb = [136, 70, 54];
const COBALT: Rgb = [74, 112, 168];
const YOLK: Rgb = [246, 188, 66];
const FACE: Rgb = [40, 34, 44];

/**
 * What stands on a card here and there: a lion dancer's paper head, a rabbit lantern on wheels, dumplings in their steamer, a drum, a dish of
 * mandarins, narcissus in a bowl, and red envelopes by a gold ingot. Each has its foot at x, 0.
 */
export function keepsakes(look: Look, { flower, petal }: Pick<ReturnType<typeof plum>, "flower" | "petal">) {
  const { light, tone } = look;
  const { red, deep, gold, lamp: flame, leaf, jade } = lunarInks(look);
  const { wash, dayNight, form, draw, inside, disc, plate, at, lamp, fall } = kit(look, light ? [92, 48, 48] : [232, 204, 186]);
  const white = dayNight("#ffffff", tone(0.94, [246, 238, 228]));
  const silk = wash(red, 0.94);
  const shade = wash(deep, dayNight(0.9, 1));
  const gilt = wash(gold, 0.96);
  const pale = tone(light ? 0.42 : 0.96, dayNight(gold, [250, 220, 156]));
  const wood = wash(WOOD, 0.92);
  const blue = wash(COBALT, 0.95);
  const shine = dayNight("rgba(255,255,255,.75)", "rgba(255,244,226,.45)");

  /** White fur that goes round from one angle to another, in curls. */
  const fur = (g: Pen, x: number, y: number, rx: number, ry: number, from: number, to: number, curls: number, size: number) => {
    for (let i = 0; i <= curls; i++) {
      const a = from + ((to - from) * i) / curls;
      disc(g, x + Math.cos(a) * rx, y + Math.sin(a) * ry, size, white, 0.35);
    }
  };
  /** The paper head of a lion dance. It lifts its brow, opens its mouth and blinks. */
  const lion: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const open = on * (0.62 + 0.38 * Math.sin(since * 5));
      const blink = on && Math.sin(since * 2.6) > 0.93 ? 0.15 : 1;
      const tip = -open * 3;
      // The jaw stays on the card, and the head opens over it.
      fur(g, 0, -3.4, 9.6, 2.2, 0.1, Math.PI - 0.1, 8, 1.5);
      form(g, "M-8.6 -10 H8.6 L9.2 -5 H-9.2 Z", wash(deep, dayNight(0.98, 0.66)), 0.5);
      form(g, "M-9.4 -6 Q-8.6 -.8 0 -.8 Q8.6 -.8 9.4 -6 Z", shade, 0.5);
      form(g, "M-4.6 -4.4 Q0 -6.8 4.6 -4.4 Q3.4 -1.8 0 -1.8 Q-3.4 -1.8 -4.6 -4.4 Z", tone(light ? 0.5 : 0.7, [230, 110, 104]), 0);
      at(g, 0, tip, 1, () => {
        for (const m of [-1, 1])
          at(g, m * 9.6, -19.6, m, () => {
            form(g, "M-2 1.6 C-1.6 -3.4 2.6 -5.8 5 -4.8 C5.4 -1.4 2.8 2.6 -.6 3.6 Z", silk, 0.45);
            form(g, "M-.6 .8 C0 -1.8 2.2 -3.2 3.6 -3 C3.6 -1 2 1 0 1.8 Z", pale, 0);
          }, m * open * 0.3);
        fur(g, 0, -13.6, 11, 9.6, Math.PI * 0.92, Math.PI * 2.08, 15, 1.7);
        form(g, "M-11 -11.6 C-11.6 -19.6 -6.4 -24 0 -24 C6.4 -24 11.6 -19.6 11 -11.6 C10.8 -8 9.8 -6.6 9 -6 Q0 -9 -9 -6 C-9.8 -6.6 -10.8 -8 -11 -11.6 Z", silk, 0.55);
        // The brow: gold flames, and a mirror that keeps bad luck away.
        form(g, "M0 -21 C2 -22.8 4.4 -21.6 4.6 -19.6 C6.8 -20.8 9 -19 8.6 -17 Q4.6 -18.6 0 -17.4 Q-4.6 -18.6 -8.6 -17 C-9 -19 -6.8 -20.8 -4.6 -19.6 C-4.4 -21.6 -2 -22.8 0 -21 Z", gilt, 0.4);
        disc(g, 0, -20.2, 1.5, white, 0.4);
        form(g, "M-1.2 -23.6 Q-1.4 -26 0 -27.2 Q1.4 -26 1.2 -23.6 Z", gilt, 0.4);
        disc(g, 0, -28, 1.9, wash(jade, 0.95), 0.4);
        for (const m of [-1, 1]) {
          disc(g, m * 5, -14, 3.3, "#fff", 0.5, 3.3 * Math.max(0.3, blink));
          if (blink === 1) {
            disc(g, m * 4.6, -13.8, 2.1, `rgb(${FACE})`, 0);
            disc(g, m * 4.6 + 0.7, -14.6, 0.75, "#fff", 0);
          }
          draw(g, `M${m * 2} -16.8 Q${m * 5} -19 ${m * 8.2} -16`, 0.9, gilt);
          disc(g, m * 7.8, -9.8, 1.5, tone(light ? 0.6 : 0.8, dayNight(gold, [244, 172, 120])), 0);
        }
        form(g, "M-2.6 -10.8 C-2.6 -13 2.6 -13 2.6 -10.8 C2.6 -9.2 -2.6 -9.2 -2.6 -10.8 Z", wash(jade, 0.95), 0.4);
        // Fur along the upper lip.
        for (let i = -4; i <= 4; i++) disc(g, i * 2.15, -7.9 + i * i * 0.1, 1.35, white, 0.35);
      });
    });

  /** A child's rabbit lantern of white paper on four wheels. It is lit at night, and by day when a reader comes near, and rolls a little. */
  const rabbit: Standing = (g, x, on, since) =>
    at(g, x + Math.sin(since * 2.2) * on * 1.8, 0, 1, () => {
      const lit = light ? on : 0.76 + on * 0.24;
      if (lit) lamp(g, -1, -11, 0.4, flame, lit, 25);
      const lantern = (X: number, Y: number, r: number) => {
        const paper = g.createRadialGradient(X, Y + 1, 1, X, Y, r);
        paper.addColorStop(0, lit ? `rgba(255,${light ? 224 : 226},${light ? 160 : 168},${0.4 + lit * 0.6})` : "#ffffff");
        paper.addColorStop(1, light ? "#ffffff" : tone(0.86, [246, 210, 178]));
        return paper;
      };
      const hoop = wash(red, 0.85);
      const body = "M-10.6 -7.4 C-11.2 -13 -6.4 -17 -1 -16.4 C2.4 -16 5 -13.4 5.2 -10 L5 -4 H-9 C-10 -4.8 -10.5 -6 -10.6 -7.4 Z";
      disc(g, -11.4, -9.4, 2.5, white, 0.45);
      for (const [dx, lean] of [[4.2, -0.5], [6.2, -0.22]] as const)
        at(g, dx, -19.6, 1, () => {
          form(g, "M-1.5 1 C-2.6 -3 -2 -7.6 0 -9 C2 -7.6 2.6 -3 1.5 1 Z", white, 0.5);
          form(g, "M-.6 0 C-1.2 -3 -.9 -6 0 -7 C.9 -6 1.2 -3 .6 0 Z", tone(light ? 0.55 : 0.75, [232, 128, 118]), 0);
        }, lean);
      form(g, body, lantern(-2, -10, 12), 0.55);
      inside(g, body, () => draw(g, "M-6.6 -4 Q-9.4 -11 -6 -17 M-2.6 -4 Q-4 -11 -2 -17 M1.6 -4 Q2.2 -11 1.4 -17 M-11 -9.8 Q-3 -8.4 5.6 -9.8", 0.45, hoop));
      const head = "M.8 -16 C.6 -20.6 5 -22.4 8.2 -20.8 C11.6 -19 12.2 -15.6 10.6 -13.6 C8.4 -11.2 1.6 -11.2 .8 -16 Z";
      form(g, head, lantern(6, -16, 9), 0.55);
      inside(g, head, () => draw(g, "M5 -22 Q3 -16.6 5.4 -11", 0.4, hoop));
      disc(g, 8.2, -17.2, 0.95, wash(red, 1), 0);
      disc(g, 11.3, -15.6, 0.6, tone(0.9, [226, 120, 116]), 0);
      form(g, "M.2 -12.6 Q4 -9.8 9 -11.8 L9.4 -10 Q4 -8 -.2 -10.8 Z", silk, 0.35);
      disc(g, 7.4, -9.8, 0.9, gilt, 0.3);
      // The board it stands on, its wheels, and the cord to pull it by, laid down.
      plate(g, -10.4, -4.2, 17.6, 1.5, 0.5, wood, 0.4);
      for (const X of [-7, 4]) {
        disc(g, X, -2, 2, silk, 0.45);
        const a = Math.sin(since * 2.2) * on * 0.9;
        draw(g, `M${X - Math.cos(a) * 1.5} ${-2 - Math.sin(a) * 1.5} L${X + Math.cos(a) * 1.5} ${-2 + Math.sin(a) * 1.5}`, 0.5, pale);
      }
      draw(g, "M7.2 -3.4 Q11 -3 11.6 -.6 Q13 .1 15 -.4", 0.6, silk);
    });

  /** A round dumpling, its dough gathered in a twist at the top. */
  const dumpling = (g: Pen, x: number, y: number) =>
    at(g, x, y, 1, () => {
      form(g, "M-4.4 0 C-5 -3.4 -2.6 -5 -.9 -5.8 Q0 -7.2 .9 -5.8 C2.6 -5 5 -3.4 4.4 0 Z", light ? "#fffaf0" : tone(0.94, [250, 236, 216]), 0.45);
      draw(g, "M0 -5.8 Q.3 -3.8 -.2 -2.4 M-.7 -5.4 Q-1.4 -3.6 -2.6 -2.6 M.7 -5.4 Q1.8 -3.8 2.4 -2.4", 0.4, tone(light ? 0.5 : 0.5, [170, 120, 84]));
    });
  /** Dumplings in a steamer of bamboo, its lid leant against it. */
  const steamer: Standing = (g, x, on, since) =>
    at(g, x - 2, 0, 1, () => {
      steam(g, [-6, 0, 6], -18.6, tone(light ? 0.42 : 0.6), on, since);
      for (const X of [-6.6, 6.6, 0]) dumpling(g, X, -11.6);
      const weave = [tone(light ? 0.78 : 0.96, BAMBOO), tone(light ? 1 : 0.76, dayNight([196, 146, 84], BAMBOO))];
      for (const y of [-5.8, 0]) {
        plate(g, -10.6, y - 5.4, 21.2, 5.2, 0.5, fall(g, y - 5.4, y, weave[0], weave[1]), 0.5);
        for (let X = -8.8; X < 10; X += 2.2) draw(g, `M${X} ${y - 4.2} V${y - 1.4}`, 0.35, tone(light ? 0.62 : 0.4, WOOD));
        plate(g, -11.4, y - 6.4, 22.8, 1.8, 0.8, weave[0], 0.45);
        plate(g, -11.4, y - 1.6, 22.8, 1.6, 0.8, weave[0], 0.45);
      }
      at(g, 13, -7.6, 1, () => {
        disc(g, 0, 0, 2.4, wash(BAMBOO, dayNight(0.9, 1)), 0.5, 7.7);
        draw(g, "M-.8 -7 Q1.6 0 -.8 7 M-2.2 -3 L2 -4.2 M-2.4 0 H2.4 M-2.2 3 L2 4.2", 0.35);
        disc(g, 2.3, 0, 0.8, wood, 0.35, 1.3);
      }, -0.2);
    });

  /** A red drum on its stand, its sticks laid over the rim. Their tips beat it. */
  const drum: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const beat = (i: number) => on * Math.max(0, Math.sin(since * 11 + i * Math.PI));
      draw(g, "M-10.6 0 L-8.4 -9 M10.6 0 L8.4 -9", 1.9, wood);
      draw(g, "M-9.8 -3 H9.8", 1.2, wood);
      const barrel = "M-9 -19 C-12.4 -15 -12.4 -8.6 -9 -4.6 Q0 -2 9 -4.6 C12.4 -8.6 12.4 -15 9 -19 Z";
      form(g, barrel, fall(g, -19, -3, wash(red, 1), wash(deep, dayNight(0.86, 1))), 0.55);
      inside(g, barrel, () => {
        draw(g, "M-7.6 -16 Q-9.6 -11.6 -7.8 -7", 0.9, shine);
        draw(g, "M-13 -7 Q0 -3.8 13 -7", 0.8, gilt);
        for (let i = -4; i <= 4; i++) disc(g, i * 2.25, -15.3 - i * i * 0.09, 0.6, gilt, 0);
      });
      disc(g, 0, -10.8, 2.6, gilt, 0.4);
      disc(g, 0, -10.8, 1.5, silk, 0.35);
      disc(g, 0, -19, 9.2, light ? "#fff6e4" : tone(0.86, [240, 222, 194]), 0.55, 2.9);
      disc(g, 0, -18.9, 6.6, tone(light ? 0.16 : 0.68, dayNight(gold, [226, 196, 156])), 0, 1.9);
      for (const [i, m] of [-1, 1].entries())
        at(g, m * 10.4, -20.6, m, () => {
          draw(g, "M1.6 -.4 L-12 1", 1.3, wash(BAMBOO, dayNight(1, 0.96)));
          disc(g, -12.4, 1, 1.35, silk, 0.35);
        }, m * (beat(i) * 0.5 + i * 0.05));
    });

  const mandarin = (g: Pen, x: number, y: number, r: number, leaves: number, turn = 0) =>
    at(g, x, y, r / 4, () => {
      const skin = g.createLinearGradient(-3, -4, 3, 4);
      skin.addColorStop(0, wash([250, 178, 84], 0.98));
      skin.addColorStop(1, wash(ORANGE, 0.98));
      g.beginPath();
      g.ellipse(0, 0, 4.2, 3.8, 0, 0, TAU);
      g.fillStyle = skin;
      g.fill();
      g.strokeStyle = tone(light ? 0.85 : 0.6, [186, 92, 34]);
      g.lineWidth = 0.55;
      g.stroke();
      draw(g, "M-2.6 -1.2 Q-2.2 -2.4 -1 -2.8", 0.6, "rgba(255,248,226,.8)");
      if (leaves) form(g, "M0 -3.4 C1 -6.6 4.6 -7.4 6.6 -6 C5.4 -3.6 2.6 -2.8 0 -3.4 Z", wash(leaf, 0.95), 0.4);
      if (leaves > 1) form(g, "M0 -3.4 C-1.4 -6 -4.4 -6.4 -6 -5 C-4.8 -3 -2.2 -2.6 0 -3.4 Z", wash(leaf, 0.86), 0.4);
      if (leaves) draw(g, "M0 -3.2 V-5", 0.8, wash(WOOD, 1));
    }, turn);
  /** Mandarins built up on a footed dish. The one on top looks about. */
  const mandarins: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      form(g, "M-3 -4.4 L-4.8 0 H4.8 L3 -4.4 Z", white, 0);
      draw(g, "M-3 -4.4 L-4.8 0 H4.8 L3 -4.4 M-4.3 -1.3 H4.3", 0.55, blue);
      for (const X of [-7.8, 7.8, 0]) mandarin(g, X, -11.4, 4, 0);
      form(g, "M-13 -10 H13 C11.8 -5.4 7.6 -4 0 -4 C-7.6 -4 -11.8 -5.4 -13 -10 Z", white, 0);
      draw(g, "M-13 -10 H13 C11.8 -5.4 7.6 -4 0 -4 C-7.6 -4 -11.8 -5.4 -13 -10 Z M-12 -8.6 H12", 0.55, blue);
      draw(g, "M-6.4 -6.4 q1.6 -1.8 3 0 q-1.5 1.4 -3 0 M-1.5 -6.4 q1.6 -1.8 3 0 q-1.5 1.4 -3 0 M3.4 -6.4 q1.6 -1.8 3 0 q-1.5 1.4 -3 0", 0.45, blue);
      for (const [X, leaves] of [[-3.9, 0], [3.9, 1]]) mandarin(g, X, -17.6, 4, leaves);
      const turn = Math.sin(since * 4) * on * 0.2;
      mandarin(g, turn * 3, -23.8, 4, 2, turn);
    });

  /** Narcissus in a shallow bowl of pebbles, which is grown to open at New Year. It nods. */
  const narcissus: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const nod = (i: number) => Math.sin(since * 2.6 + i) * on * 0.06;
      const green = wash(leaf, 0.95);
      const stems = [[-5, -0.3, 13.4], [-1.4, -0.06, 18.6], [2.6, 0.1, 15.4], [5.6, 0.34, 12.4]] as const;
      for (const [i, [X, lean, long]] of stems.entries()) {
        for (const k of [-0.24, 0.2]) at(g, X, -6, 1, () => form(g, `M-1 0 Q-1.5 ${-long * 0.6} ${k * 6} ${-long * 0.86} Q1.4 ${-long * 0.5} 1 0 Z`, wash(leaf, k > 0 ? 0.9 : 0.72), 0.35), lean + k + nod(i) * 0.6);
      }
      for (const [i, [X, lean, long]] of stems.entries())
        at(g, X, -6, 1, () => {
          draw(g, `M0 0 V${-long}`, 0.9, green);
          at(g, 0, -long - 0.6, 1, () => {
            for (let k = 0; k < 6; k++) at(g, 0, 0, 1, () => form(g, "M0 0 C-2 -1.6 -1.5 -3.8 0 -4.6 C1.5 -3.8 2 -1.6 0 0 Z", white, 0.35), (k / 6) * TAU + i);
            disc(g, 0, 0, 1.5, wash(YOLK, 1), 0.4);
          }, -lean);
        }, lean + nod(i));
      for (const [X, r] of [[-5.4, 2.6], [0, 3], [5.2, 2.6]]) form(g, `M${X - r} -4.6 C${X - r} -8 ${X - 0.8} -8.4 ${X} -10.2 C${X + 0.8} -8.4 ${X + r} -8 ${X + r} -4.6 Z`, tone(light ? 0.36 : 0.76, [206, 168, 120]), 0.4);
      for (const [i, X] of [-9.4, -6.8, -3.2, 2.6, 6.6, 9.2].entries()) disc(g, X, -5.7, 1.7, tone(light ? 0.3 + (i % 3) * 0.16 : 0.6 + (i % 3) * 0.12, [146, 150, 164]), 0.35, 1.2);
      form(g, "M-12.6 -5.6 H12.6 C12 -1.8 9.6 -.8 7 -.8 V0 H-7 V-.8 C-9.6 -.8 -12 -1.8 -12.6 -5.6 Z", white, 0);
      draw(g, "M-12.6 -5.6 H12.6 C12 -1.8 9.6 -.8 7 -.8 V0 H-7 V-.8 C-9.6 -.8 -12 -1.8 -12.6 -5.6 Z M-9 -3.2 q1.5 -1.4 3 0 t3 0 t3 0 t3 0 t3 0 t3 0", 0.55, blue);
    });

  /** A gold ingot shaped like a boat, 14 wide. */
  const ingot = (g: Pen) => {
    disc(g, 0, -4.8, 4, wash([255, 226, 140], 0.98), 0.45, 3);
    form(g, "M-7.4 -6.6 C-5.4 -4 -3.4 -3.2 0 -3.2 C3.4 -3.2 5.4 -4 7.4 -6.6 C7.4 -2.2 5 0 3 0 H-3 C-5 0 -7.4 -2.2 -7.4 -6.6 Z", fall(g, -6.6, 0, wash([248, 208, 104], 0.98), wash(gold, 0.98)), 0.5);
    draw(g, "M-5 -3 Q-4 -1.2 -2 -.9", 0.6, "rgba(255,252,232,.85)");
  };
  const envelope = (g: Pen, w: number, h: number) => {
    plate(g, -w / 2, -h, w, h, 0.8, silk, 0.5);
    draw(g, `M${-w / 2} ${-h + 0.6} Q0 ${-h + 7.4} ${w / 2} ${-h + 0.6}`, 0.6, shade);
    plate(g, -w / 2 + 1.3, -h + 8.6, w - 2.6, h - 10, 0.3, "transparent", 0);
    draw(g, `M${-w / 2 + 1.4} -1.4 h${w - 2.8} M${-w / 2 + 1.4} -2.6 h${w - 2.8}`, 0.4, gilt);
    disc(g, 0, -h + 4.2, 1.7, gilt, 0.35);
  };
  /** Two red envelopes stood against a gold ingot. A coin beside them turns. */
  const envelopes: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      at(g, -5.6, 0, 1, () => {
        envelope(g, 12, 21);
        flower(g, 0, -9.6, 3.4, 0.3);
      }, -0.16);
      at(g, 1.8, 0, 1, () => {
        envelope(g, 12, 19);
        flower(g, 0, -8.6, 3.2, 0.9);
      }, 0.1);
      at(g, -3, 0, 1, () => ingot(g));
      // An old coin with a square hole, stood on its edge in a groove of the wrapping.
      const face = on ? Math.cos(since * 3.4) : 1;
      at(g, 10.4, -4.2, 1, () => {
        disc(g, 0, 0, Math.max(0.5, Math.abs(face) * 4), gilt, 0.5, 4);
        if (Math.abs(face) < 0.3) return;
        g.scale(Math.abs(face), 1);
        disc(g, 0, 0, 2.9, wash([255, 226, 140], 0.9), 0.35);
        plate(g, -1.1, -1.1, 2.2, 2.2, 0, look.ground, 0.4);
      });
    });

  /** On what is too small to hold more: a mandarin, a gold ingot, or a plum flower that came down whole. */
  const trifle = (g: Pen, x: number, i: number, { size = 1, y = 0 } = {}) =>
    at(g, x, y, size, () => {
      if (i % 3 === 0) mandarin(g, 0, -4, 4.2, 2);
      else if (i % 3 === 1) ingot(g);
      else {
        flower(g, 0, -4, 5, 0.3, 0.9);
        petal(g, 8, -0.8, 0.2, 4.4, 0.6);
      }
    });
  const onCards: OnCards = { things: [lion, steamer, rabbit, mandarins, drum, narcissus, envelopes], half: 16, tall: 30, trifle };
  return { onCards, trifle };
}
