import { firs } from "../firs";
import { kit } from "../kit";
import { TAU, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { snowInks } from "../snow";
import type { OnCards, Standing } from "../standing";
import { holly } from "./holly";
import { DAY_LAMP, warmInk } from "./inks";
import { RED, trims } from "./trims";

const OUTLINE: Rgb = [84, 62, 54];
const WOOD: Rgb = [164, 116, 76];
const IRON: Rgb = [70, 78, 98];
const GOLD: Rgb = [214, 160, 60];
const GREEN: Rgb = [84, 138, 108];
const CREAM: Rgb = [244, 230, 200];
/** How deep something small lies in the snow. */
const SUNK = 1;

/**
 * What stands in the snow on a card here and there: parcels that were left at the door, a robin on a spade, a snow globe, firewood with a hot drink
 * on it, a lantern, a potted fir and a nutcracker. Each has its foot at x, 0 and does something of its own when a reader points at the card.
 */
export function keepsakes(look: Look) {
  const { light, tone } = look;
  const { snow, snowEdge } = snowInks(look);
  const { wash, form, draw, disc, plate, at, lamp } = kit(look, light ? OUTLINE : [196, 176, 164]);
  const { fir } = firs(look);
  const { ball, starOn, parcel } = trims(look);
  const { sprig, lyingSprig } = holly(look);
  const warm = warmInk(look);
  const white = light ? "#ffffff" : tone(0.88, snow);
  const rim = light ? tone(0.5, snowEdge) : tone(0.55, [150, 172, 206]);
  const glass = light ? "rgba(206,226,242,.55)" : "rgba(150,184,220,.24)";

  /** Snow on something small: `w` wide with its middle at x, 0. */
  const cap = (g: Pen, x: number, y: number, w: number, deep: number) => {
    const half = w / 2;
    g.fillStyle = white;
    g.strokeStyle = rim;
    g.lineWidth = 0.4;
    g.beginPath();
    g.moveTo(x - half, y + 0.7);
    g.bezierCurveTo(x - half, y - deep * 1.2, x + half, y - deep * 1.3, x + half, y + 0.7);
    g.quadraticCurveTo(x, y + 0.2, x - half, y + 0.7);
    g.fill();
    g.stroke();
  };

  /** Two parcels. The larger one's lid comes up, and it is bright inside. */
  const parcels: Standing = (g, x, on) => {
    parcel(g, x + 2, 0, 11, 9.4, [178, 132, 88], CREAM);
    const lift = on * 3.4;
    if (on) lamp(g, x - 5, -13.4, 2.6 * on, GOLD, on, 12);
    parcel(g, x - 12, 0, 14, 13, GREEN, RED);
    if (lift) {
      g.fillStyle = `rgba(255,226,150,${0.9 * on})`;
      g.fillRect(x - 11.6, -13 - lift, 13.2, lift + 0.4);
    }
    plate(g, x - 12.8, -15 - lift, 15.6, 3.2, 0.8, wash(GREEN, 0.92), 0.4);
    plate(g, x - 6, -15 - lift, 2, 3.2, 0, wash(RED, 0.95), 0);
    at(g, x - 5, -15.2 - lift, 1, () => {
      form(g, "M0 0 C-1.6 -4 -6.2 -4.2 -5.6 -1.6 C-5.2 0 -2 .4 0 0 C2 .4 5.2 0 5.6 -1.6 C6.2 -4.2 1.6 -4 0 0 Z", wash(RED, 0.95), 0.4);
      disc(g, 0, -0.5, 1, wash(RED, 1), 0.35);
    });
  };

  /** A robin, its feet at 0, 0, facing right. 10 high. */
  const robin = (g: Pen, hop: number) =>
    at(g, 0, -hop, 0.96, () => {
      const back = wash([146, 112, 84], light ? 0.92 : 0.8);
      draw(g, "M-.6 -1.6 V0 M1.4 -1.6 V0", 0.6, tone(light ? 0.8 : 0.7, [120, 84, 60]));
      form(g, "M-4.4 -4.6 L-10.4 -4.2 L-10 -2.8 L-4 -2.6 Z", back, 0.35);
      form(g, "M-5.2 -4.4 C-4.8 -7.4 -1.8 -8.2 -.4 -9.6 C1 -12.6 6 -12.4 6.2 -8.6 C6.4 -4.2 3.6 -1.2 0 -1.2 C-3 -1.2 -5.2 -2.4 -5.2 -4.4 Z", back, 0.4);
      form(g, "M5.8 -10.2 C3.4 -10.6 2 -9.6 1.4 -7.6 C.8 -5.2 2 -3.6 3.8 -2.8 C5.8 -4.4 6.6 -7 5.8 -10.2 Z", tone(light ? 0.92 : 0.88, [226, 104, 52]), 0);
      form(g, "M3.8 -2.8 C2 -3.6 .8 -3.8 -.4 -3 C-1 -2.4 -.6 -1.4 .4 -1.2 C1.8 -1.2 3 -1.8 3.8 -2.8 Z", light ? "#fff8ee" : tone(0.8, [236, 228, 214]), 0);
      draw(g, "M-.6 -7.4 C-1 -5 -2.8 -3.6 -5.6 -3.4", 0.5, wash([96, 70, 52], 0.9));
      form(g, hop > 0.4 ? "M6 -9.8 L8.4 -10.4 L6.4 -9 L8.2 -8 L6 -8.4 Z" : "M6 -9.8 L8.6 -8.9 L6.1 -8.2 Z", wash([92, 74, 58], 0.95), 0);
      disc(g, 4.2, -9.8, 0.7, "#241c1a", 0);
      disc(g, 4.4, -10, 0.2, "#fff", 0);
    });
  /** A spade left standing after the path was cleared, and a robin on its handle that hops. */
  const spade: Standing = (g, x, on, since) => {
    at(g, x, 0, 1, () => {
      form(g, "M-4.6 0 V-5.4 Q-4.6 -6.6 -3 -6.6 H3 Q4.6 -6.6 4.6 -5.4 V0 Z", wash(IRON, light ? 0.6 : 0.7), 0.5);
      form(g, "M-1 -5 L-.8 -16.6 H.8 L1 -5 Z", wash(WOOD, 0.85), 0.45);
      draw(g, "M0 -16 C-.4 -17.4 -3 -17.4 -3 -19.8 H3 C3 -17.4 .4 -17.4 0 -16", 2, tone(light ? 0.9 : 0.6, [120, 78, 48]));
      draw(g, "M0 -16 C-.4 -17.4 -3 -17.4 -3 -19.8 H3 C3 -17.4 .4 -17.4 0 -16", 1.2, wash(WOOD, 0.95));
    });
    at(g, x, -20.8, 0.86, () => robin(g, on * Math.abs(Math.sin(since * 7)) * 1.8));
  };

  /** A fir and a hut under glass, on a wooden foot. The snow in it whirls. */
  const globe: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const [y, R] = [-14.6, 9.6];
      disc(g, 0, y, R, glass, 0);
      g.save();
      g.beginPath();
      g.arc(0, y, R, 0, TAU);
      g.clip();
      disc(g, 0, y + 12, 15, white, 0, 8);
      fir(g, seeded(4), -2.8, y + 5.4, 11, light ? 0.95 : 0.8);
      form(g, `M1.6 ${y + 5.6} v-3.4 h5 v3.4 Z`, wash([176, 100, 78], 0.85), 0.3);
      form(g, `M.9 ${y + 2.4} L4.1 ${y - 0.6} L7.3 ${y + 2.4} Z`, white, 0.35);
      g.fillStyle = light ? DAY_LAMP : `rgb(${warm})`;
      g.fillRect(3.3, y + 3.2, 1.6, 1.5);
      const q = seeded(8);
      g.fillStyle = light ? tone(0.55, snowEdge) : white;
      for (let i = 0; i < 22; i++) {
        const [a, r, lies] = [q() * TAU, 2 + q() * 7, q() * 16 - 8];
        const turn = a + since * (1.6 + r * 0.16);
        const flies = smooth(on * 2 - q());
        const [X, Y] = [lies + (Math.cos(turn) * r - lies) * flies, y + 6 + (Math.sin(turn) * r * 0.86 - 6) * flies];
        g.beginPath();
        g.arc(X, Y, 0.55, 0, TAU);
        g.fill();
      }
      g.restore();
      g.strokeStyle = light ? tone(0.6, [120, 146, 176]) : tone(0.6, [170, 192, 222]);
      g.lineWidth = 0.7;
      g.beginPath();
      g.arc(0, y, R, 0, TAU);
      g.stroke();
      g.strokeStyle = light ? "#fff" : "rgba(255,255,255,.6)";
      g.lineWidth = 1.2;
      g.lineCap = "round";
      g.beginPath();
      g.arc(0, y, R - 2.2, 3.5, 4.3);
      g.stroke();
      form(g, "M-8 0 L-6.6 -5.8 H6.6 L8 0 Z", wash([150, 78, 62], 0.9), 0.5);
      draw(g, "M-6.9 -4.2 H6.9", 0.9, wash(GOLD, 0.95));
    });

  /** Three logs, and a mug on them that somebody has just put down. */
  const firewood: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const log = (X: number, Y: number) => {
        disc(g, X, Y, 4.1, wash([112, 78, 54], 0.92), 0.5);
        disc(g, X, Y, 3.1, wash([222, 184, 132], light ? 0.86 : 0.76), 0);
        for (const r of [2.1, 1.1]) {
          g.strokeStyle = wash([160, 112, 70], 0.8);
          g.lineWidth = 0.35;
          g.beginPath();
          g.arc(X + 0.2, Y, r, 0, TAU);
          g.stroke();
        }
      };
      for (const X of [-8.6, 0, 8.6]) log(X, -3.8);
      for (const X of [-4.3, 4.3]) log(X, -10.9);
      cap(g, 5.6, -14.2, 7, 2);
      at(g, -3.8, -14.6, 1, () => {
        draw(g, "M2.6 -4.6 C5.6 -5 5.6 -1.4 2.6 -1.6", 1, wash(RED, 0.95));
        form(g, "M-3 -6.2 H3 L2.6 0 H-2.6 Z", wash(RED, 0.92), 0.45);
        draw(g, "M-2.8 -3 H2.8", 0.7, light ? "#fff4e6" : tone(0.86, CREAM));
        disc(g, 0, -6.2, 3, white, 0.35, 1);
        if (!on) return;
        for (const [i, dx] of [-1.2, 1.2].entries()) {
          const sway = Math.sin(since * 2.4 + i * 2) * 1.2;
          g.globalAlpha = on * 0.7;
          draw(g, `M${dx} -8 q${sway + 1} -2 0 -3.8 q${-sway - 1} -1.8 .4 -3.4`, 0.8, tone(light ? 0.4 : 0.6));
          g.globalAlpha = 1;
        }
      });
    });

  /** A candle lantern with holly at its foot. By day it is lit when a reader comes near. */
  const lantern: Standing = (g, x, on) =>
    at(g, x, 0, 1, () => {
      const lit = light ? on : 0.75 + on * 0.25;
      if (!light) lamp(g, 0, -8.6, 0.5, warm, lit, 20);
      const iron = wash(IRON, light ? 0.86 : 0.8);
      g.fillStyle = lit ? `rgba(${light ? [250, 206, 112] : warm},${0.25 + lit * 0.6})` : glass;
      g.fillRect(-4.6, -14, 9.2, 12);
      form(g, "M-1.5 -2.4 V-7.4 H1.5 V-2.4 Z", light ? "#fffaf0" : tone(0.84, CREAM), 0.35);
      if (lit) form(g, "M0 -7.6 C-1.5 -9 -.7 -10.4 0 -11.8 C.7 -10.4 1.5 -9 0 -7.6 Z", light ? "#f08a24" : "#fff4d6", 0);
      draw(g, "M-4.6 -14 V-2 M4.6 -14 V-2", 0.9, iron);
      form(g, "M-6 0 V-2.6 H6 V0 Z", iron, 0);
      form(g, "M-6 -13.8 L-2.6 -18.4 H2.6 L6 -13.8 Z", iron, 0);
      draw(g, "M-2 -18.6 a2.1 2.3 0 1 1 4 0", 0.8, iron);
      cap(g, 0, -17.8, 7, 2.2);
      sprig(g, 7.4, -3.2, 0.62);
    });

  /** A small fir in a pot, trimmed. Its star shines. */
  const pottedFir: Standing = (g, x, on) => {
    at(g, x, 0, 1, () => {
      form(g, "M-4.6 -6.4 H4.6 L3.5 0 H-3.5 Z", wash([186, 98, 66], 0.86), 0.45);
      form(g, "M-5.4 -7.8 H5.4 V-5.6 H-5.4 Z", wash([186, 98, 66], 0.96), 0.4);
      fir(g, seeded(8), 0, -7, 19.6, light ? 0.95 : 0.76);
      for (const [i, [dx, y]] of [[-1.6, -18.6], [2, -15.8], [-3.4, -12.8], [0.6, -12], [4, -10.6]].entries()) ball(g, dx, y, 1.15, i);
    });
    if (on) lamp(g, x, -26.8, 1, GOLD, on, 13);
    starOn(g, x, -26.8, 2.6 + on * 0.5);
  };

  /** A nutcracker in a red coat. It cracks a nut that is not there. */
  const nutcracker: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const jaw = on * Math.max(0, Math.sin(since * 8)) * 1.3;
      const black = wash([52, 54, 70], light ? 0.94 : 0.86);
      form(g, "M-5.4 0 V-2.6 H5.4 V0 Z", wash(GREEN, 0.86), 0.4);
      form(g, "M-3.6 -2.6 V-7 H-.4 V-2.6 Z M.4 -2.6 V-7 H3.6 V-2.6 Z", black, 0);
      form(g, "M-3.4 -7 V-10.6 H3.4 V-7 Z", light ? "#fff8ec" : tone(0.82, CREAM), 0.4);
      draw(g, "M0 -7 V-10.4", 0.4);
      form(g, "M-6.2 -17 H-4.2 V-9.8 H-6.2 Z M4.2 -17 H6.2 V-9.8 H4.2 Z", wash(RED, 0.8), 0.4);
      form(g, "M-4.4 -9.8 V-17.4 H4.4 V-9.8 Z", wash(RED, 0.94), 0.4);
      draw(g, "M-6.4 -17.2 H-3.8 M3.8 -17.2 H6.4", 1.3, wash(GOLD, 0.95));
      draw(g, "M-4.2 -11.2 H4.2", 1, black);
      for (const y of [-15.6, -13.6]) for (const X of [-1.7, 1.7]) disc(g, X, y, 0.55, wash(GOLD, 1), 0);
      form(g, "M-3.2 -17.4 V-23.4 H3.2 V-17.4 Z", wash([240, 196, 164], light ? 0.9 : 1), 0.4);
      form(g, `M-2.7 ${-19.4 + jaw} H2.7 L1.6 ${-15.8 + jaw} Q0 ${-14.8 + jaw} -1.6 ${-15.8 + jaw} Z`, white, 0.35);
      if (jaw > 0.2) form(g, `M-1.7 -19.4 H1.7 V${-19.4 + jaw} H-1.7 Z`, "#40262a", 0);
      draw(g, "M-2.4 -19.9 Q-1 -21 0 -20.2 Q1 -21 2.4 -19.9", 0.9, white);
      for (const X of [-1.4, 1.4]) disc(g, X, -21.8, 0.5, "#2a2430", 0);
      form(g, "M-3.8 -23.2 V-29 Q0 -30.4 3.8 -29 V-23.2 Z", black, 0.4);
      draw(g, "M-3.7 -23.9 H3.7", 1, wash(GOLD, 0.95));
      disc(g, 0, -26.4, 0.9, wash(GOLD, 1), 0);
    });

  /** Snow gathered round the foot of what stands at x. */
  const settled = (g: Pen, x: number) => {
    g.fillStyle = white;
    g.beginPath();
    g.moveTo(x - 19, 0.8);
    g.bezierCurveTo(x - 12, -3.6, x - 5, -2.4, x, -2);
    g.bezierCurveTo(x + 6, -1.6, x + 12, -4, x + 19, 0.8);
    g.fill();
  };

  /** Two balls or holly lying on snow whose top is at y, and sunk a little into it: on what is too small to hold more. One ball alone looks like a speck. */
  const trifle = (g: Pen, x: number, i: number, { size = 1, y = 0 } = {}) => {
    if (i % 2) {
      return at(g, x, y + SUNK, size, () => {
        ball(g, 3.4, -2.5, 2.5, (i >> 1) + 1);
        ball(g, -2.2, -3.2, 3.2, i >> 1);
      });
    }
    lyingSprig(g, x, y + SUNK, 0.78 * size);
  };
  /** A small red cap for the top of a bar in the footer's timeline, `w` wide. */
  const barCap = (g: Pen, x: number, y: number, w: number) =>
    at(g, x, y, w / 8, () => {
      form(g, "M-4 0 C-3.6 -5 -1.6 -8.4 1.6 -9 C5 -9.4 7.4 -6.6 7.4 -3.4 L6.2 -3.2 C5.8 -5 5 -5.6 3.8 -5.4 C4 -3.6 4 -1.6 4 0 Z", wash(RED, 0.96), 0.4);
      disc(g, 6.9, -2.4, 1.5, white, 0.35);
      plate(g, -5, -1.4, 10, 2.8, 1.4, white, 0.35);
    });

  /** What a card carries. The heap of snow round its foot slides off with the card's own. */
  const onCards: OnCards = {
    things: [parcels, spade, globe, firewood, lantern, pottedFir, nutcracker].map((thing): Standing => (g, x, on, since) => {
      thing(g, x, on, since);
      g.globalAlpha = 1 - on;
      settled(g, x);
    }),
    half: 15,
    tall: 30,
    trifle,
  };
  return { onCards, trifle, barCap };
}
