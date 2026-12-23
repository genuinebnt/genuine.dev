import { around, type Costume, type Drawing, type Part } from "../costume";
import { firs, pineInk } from "../firs";
import { TAU, glow, haze, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { at, fill, line } from "../pen";
import { snowInks, snowfall } from "../snow";
import { holly } from "./holly";
import { warmInk } from "./inks";

/** A ring narrower than this is the header's, too small for berries. The timer's card has a large one. */
const SMALL_RING = 40;
/** Where berries sit on a finished ring: near the quarters, clear of the bow at the foot. */
const RING_BERRIES = [0.07, 0.36, 0.64, 0.93];
/** Seconds in which the lights of the thinking tree come on, stay, and go out. */
const LIGHTS = 2.4;
/** The welcome's ground, across, and how far from its middle the firs stand with how tall they are. */
const GROUND = 250;
const WELCOME_FIRS = [[-0.38, 26], [-0.29, 40], [0.27, 44], [0.36, 30], [0.43, 20]];
/** The thinking tree's lights, from the lowest branch up. */
const TREE_LIGHTS = [[-3.8, -2.4], [0.6, -2.6], [4, -2.2], [-2.6, -6.6], [2.2, -6.8], [-0.4, -10.4], [1.4, -11.8]];

const dot = (x: number, y: number, R: number) => `M${x - R} ${y} a${R} ${R} 0 1 0 ${R * 2} 0 a${R} ${R} 0 1 0 ${-R * 2} 0`;
/** How far round a timer is, 0 to 1. While the reader rests the wreath stays finished. */
const timeSpent = (ring: HTMLElement) => (ring.hasAttribute("data-rest") ? 1 : (Number(ring.style.getPropertyValue("--p")) || 0) / 100);

/** Christmas on the site's own tools: the focus timer, the assistant, the clock and ⌘K. */
export function tools(look: Look) {
  const { light, tone } = look;
  const { snowEdge } = snowInks(look);
  const { fir } = firs(look);
  const { snowOn } = snowfall(look);
  const { bow, berry } = holly(look);
  const pine = pineInk(look);
  const warm = warmInk(look);
  const wood: Rgb = light ? [118, 84, 58] : [158, 122, 96];

  const growRing = (g: Pen, R: number, p: number) => {
    const small = R < SMALL_RING / 2;
    const q = seeded(12);
    // The bare twig is all there at the start; the green grows round it with the time.
    g.strokeStyle = tone(light ? 0.42 : 0.4, wood);
    g.lineWidth = Math.max(0.8, R * 0.035);
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.stroke();
    const needles = Math.round(R * 5.4);
    const long = small ? 3 : 5.4;
    g.lineWidth = small ? 0.7 : 0.8;
    for (let i = 0; i < needles; i++) {
      const share = i / needles;
      if (share > p) break;
      const a = -Math.PI / 2 + share * TAU;
      const r = R + (q() - 0.5) * (small ? 1.2 : 3.4);
      const lean = q();
      const side = q() < (small ? 0.5 : 0.22) ? -1 : 1;
      const shade = [0.5, 0.66, 0.84][Math.floor(q() * 3)];
      // Inside the ring, at its sides, are the ends of the longest words.
      if (!small && side < 0 && Math.abs(Math.cos(a)) > 0.75) continue;
      const l = long * smooth((p - share) * 14 + 0.25);
      const b = a + Math.PI / 2 - side * (0.35 + lean * 0.6);
      const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
      g.strokeStyle = tone(shade, pine);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l);
      g.stroke();
    }
    if (!small)
      for (const share of RING_BERRIES.filter((place) => p > place))
        for (let i = 0; i < 3; i++) {
          const a = share * TAU - Math.PI / 2 + i * 0.07;
          const r = R + 1 + (i % 2) * 2.4;
          berry(g, Math.cos(a) * r, Math.sin(a) * r, 1.5);
        }
    if (p >= 1) at(g, 0, R + 0.5, 0, small ? 0.55 : 1.2, () => bow(g, 0, 0, 1));
  };
  /** A twig ring that turns into a wreath as the time goes by, and gets its bow at the end. */
  const timerWreath = ({ box, element }: Part): Drawing => ({
    area: around(box, 14),
    replaces: true,
    follows: {
      element,
      read: timeSpent,
      draw: (g, p) => at(g, box.w / 2, box.h / 2, 0, 1, () => growRing(g, box.w / 2 - (box.w < SMALL_RING ? 1.5 : 0.5), p)),
    },
  });

  /** Snow with a few firs on it, its middle at x 0. */
  const clearing = (g: Pen, foot: number) => {
    const q = seeded(44);
    const end = GROUND / 2;
    const top = (x: number) => foot - Math.cos((x / GROUND) * Math.PI) * 4;
    if (!light) haze(g, 0, foot - 2, 74, 9, 0, `rgb(${warm})`, 0.3);
    for (const [share, h] of WELCOME_FIRS) fir(g, q, share * GROUND, top(share * GROUND) + 2, h, light ? 0.6 : 0.4);
    const G = g.createLinearGradient(-end, 0, end, 0);
    const ink = light ? "255,255,255" : "168,190,224";
    for (const [share, alpha] of [[0, 0], [0.16, 0.9], [0.84, 0.9], [1, 0]]) G.addColorStop(share, `rgba(${ink},${alpha})`);
    g.fillStyle = G;
    g.beginPath();
    g.moveTo(-end, foot + 4);
    for (let x = -end; x <= end; x += 3) g.lineTo(x, top(x));
    g.quadraticCurveTo(0, foot + 8, -end, foot + 4);
    g.fill();
    if (light) line(g, tone(0.28, snowEdge), 0.6, `M-110 ${top(110)} Q0 ${foot - 9} 110 ${top(110)}`);
  };
  /** The assistant's sign before a conversation stands in a small snowy clearing. */
  const welcome = ({ box, index }: Part): Drawing => ({
    area: { x: (box.w - GROUND) / 2 - 10, y: -12, w: GROUND + 20, h: box.h + 24 },
    still: (g) => {
      at(g, box.w / 2, 0, 0, 1, () => clearing(g, box.h + 2));
      snowOn(g, box, 3.8, index + 11, { ice: 1 });
    },
  });

  /** A tree 16 high, with the assistant's star on top. `t` is seconds; at 0 every light is on. */
  const tree = (g: Pen, t: number) => {
    for (const [y, r, h] of [[-1.6, 6.2, 6.4], [-5.6, 4.9, 6], [-9.6, 3.4, 5.4]]) fill(g, tone(light ? 0.9 : 0.74, pine), `M${-r} ${y} L0 ${y - h} L${r} ${y} Q0 ${y + 1.4} ${-r} ${y} z`);
    fill(g, tone(0.8, wood), "M-.9 -1.4 h1.8 v2.2 h-1.8 z");
    const inks: Rgb[] = [warm, [226, 84, 84], [120, 180, 226]];
    // The round begins with every light on, which is also how the tree looks without motion.
    const round = (t / LIGHTS + 0.85) % 1;
    TREE_LIGHTS.forEach(([x, y], i) => {
      const on = smooth(round * 9 - i) * (1 - smooth((round - 0.93) / 0.07));
      if (!light && on) glow(g, x, y, 3.4, inks[i % 3], 0.5 * on);
      fill(g, `rgba(${inks[i % 3]},${0.25 + 0.75 * on})`, dot(x, y, 0.85));
    });
    fill(g, light ? "#8a63d2" : "#b69cf4", "M0 -20.6 Q.5 -17.4 3.6 -16.8 Q.5 -16.2 0 -13 Q-.5 -16.2 -3.6 -16.8 Q-.5 -17.4 0 -20.6 Z");
  };
  /** In place of the assistant's star while it works. */
  const thinking = ({ box }: Part): Drawing => ({
    area: { x: box.w / 2 - 14, y: box.h / 2 - 15, w: 28, h: 30 },
    replaces: true,
    isSign: true,
    move: (g, t) => at(g, box.w / 2, box.h / 2 + 11, 0, 1.12, () => tree(g, t)),
  });

  /** A small decorated fir before the date, on the day itself. */
  const christmasDate = ({ box }: Part): Drawing => ({
    area: { x: -22, y: box.h - 32, w: 22, h: 34 },
    still: (g) =>
      at(g, -11, box.h, 0, 1, () => {
        fir(g, seeded(8), 0, 0, 24, light ? 0.95 : 0.74);
        g.fillStyle = light ? "#d99a26" : `rgb(${warm})`;
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const R = i % 2 ? 1 : 2.3;
          g.lineTo(Math.sin((i * Math.PI) / 5) * R, -24.6 - Math.cos((i * Math.PI) / 5) * R);
        }
        g.fill();
        for (const [x, y] of [[-1.8, -14], [2.2, -11], [-3.6, -6.6], [0.8, -5.8], [4, -4.6]]) fill(g, light ? "#b8323c" : "#e25454", dot(x, y, 0.9));
      }),
  });

  /** Snow on a gust from the left, thickest in its middle. */
  const flurry = (g: Pen, w: number, h: number, p: number) => {
    const q = seeded(64);
    g.fillStyle = light ? "#ffffff" : tone(0.95, [235, 242, 250]);
    g.strokeStyle = g.fillStyle;
    for (let i = 0; i < 260; i++) {
      const [a, b, c, d] = [q(), q(), q(), q()];
      const x = (p * 1.9 - 0.45 + (a - 0.5) * 0.7) * w;
      const y = h * (0.08 + b * 0.8) + (x / w - 0.5) * h * 0.16 + Math.sin(x * 0.011 + c * 6) * 16;
      const R = 0.7 + d * d * 2.6;
      g.globalAlpha = (0.3 + d * 0.6) * Math.max(0, 1 - Math.abs(a - 0.5) * 1.6);
      if (R > 2.4) {
        g.lineWidth = 0.7;
        g.beginPath();
        for (let k = 0; k < 6; k++) {
          const t = (k * TAU) / 6 + c * 3;
          g.moveTo(x, y);
          g.lineTo(x + Math.cos(t) * R * 1.7, y + Math.sin(t) * R * 1.7);
          for (const s of [-0.5, 0.5]) {
            g.moveTo(x + Math.cos(t) * R, y + Math.sin(t) * R);
            g.lineTo(x + Math.cos(t) * R + Math.cos(t + s) * R * 0.6, y + Math.sin(t) * R + Math.sin(t + s) * R * 0.6);
          }
        }
        g.stroke();
        continue;
      }
      g.beginPath();
      g.arc(x, y, R * 0.8, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };
  const gust: Costume["gust"] = { words: ["snow", "christmas"], lasts: 2.6, draw: flurry };

  return { timerWreath, welcome, thinking, christmasDate, gust };
}
