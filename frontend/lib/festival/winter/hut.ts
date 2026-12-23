import type { Drawing, Part } from "../costume";
import { TAU, haze, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { at, dayOrNight, fill, line } from "../pen";
import type { lakeIce } from "./ice";
import { winterInks } from "./inks";
import type { shore } from "./shore";

/** Under this width a card has a phone's shape. */
const PHONE = 600;
const HEADROOM = { phone: 26, empty: 46, lost: 116 };
/** Seconds one puff of the stove's smoke takes to be gone. */
const PUFF = 6;
const LAMP: Rgb = [255, 198, 120];

/** An ice fisher's hut, its door open and nobody in: what is there where a page is not. */
export function iceHut(look: Look, moving: boolean, { sheet, hairline, bubbles }: ReturnType<typeof lakeIce>, { birch, reeds }: ReturnType<typeof shore>) {
  const { light, tone } = look;
  const { ice, snow } = winterInks(look);
  const pick = dayOrNight(look);
  const white = light ? "#ffffff" : tone(0.84, snow);
  const rim = light ? tone(0.42, ice) : tone(0.9, snow);

  /** A pair of skates somebody took off, 14 wide. */
  const skates = (g: Pen) => {
    const boot = (leather: string) => {
      fill(g, leather, "M-3.4 -9.6 h4.4 l.5 4.4 q4.4 .2 4.6 3 v1 h-9.7 z");
      line(g, pick("#f4ede2", "#f0ede6"), 0.5, "M-.2 -8.2 l1.3 .3 M0 -6.8 l1.4 .3 M.4 -5.4 l1.6 .2");
      line(g, pick("#7f90a8", "#c9d6ea"), 0.8, "M-2 -1 v1.8 M3.8 -1 v1.8 M-3.6 1 h9.4 q1.2 -.1 1.3 -1.2");
    };
    at(g, 6, -0.8, 0.05, 1, () => boot(pick("#8d4038", "#a8564c")));
    at(g, -3, 0, -0.06, 1, () => boot(pick("#a94c42", "#c46a5e")));
  };
  /** The hut on its runners, 50 wide and 56 high, its foot at 0, 0. */
  const hut = (g: Pen) => {
    const [wall, dark, edge] = [pick("#a9765a", "#7d5a4a"), pick("#8a5c45", "#5e4339"), pick("#6f4837", "#3f2d28")];
    if (!light) haze(g, -4, -20, 44, 23, 0, `rgb(${LAMP})`, 0.26);
    // The stove's pipe, behind the roof.
    fill(g, pick("#56617a", "#66728c"), "M8.6 -52 h4.4 v18 h-4.4 z M7.6 -54 h6.4 v2.4 h-6.4 z");
    line(g, edge, 1.8, "M-25 -.6 q-2.4 -.4 -3.4 -3 M-25 -.6 H25 q2.4 -.4 3.4 -3 M-17 -.8 v-3 M17 -.8 v-3");
    fill(g, wall, "M-21 -3.4 V-30 L0 -43 L21 -30 V-3.4 Z");
    let planks = "";
    for (let x = -16.8; x < 21; x += 4.2) planks += `M${x} -3.4 V${-30 - (21 - Math.abs(x)) * 0.62}`;
    line(g, dark, 0.6, planks);
    // The door stands open on the dark, or on lamplight.
    fill(g, pick("#3c2f33", "#ffdf9c"), "M3.4 -3.4 V-24 h12 v20.6 z");
    fill(g, pick("#b98a68", "#8a6552"), "M15.4 -3.4 V-24 l6.8 1.8 v21.2 z");
    line(g, edge, 0.7, "M3.4 -3.4 V-24 h12 V-3.4 M15.4 -24 l6.8 1.8 v21.2 l-6.8 -2.4 M20.6 -12.4 v2");
    // A window with a cross in it.
    fill(g, pick("#cfe0f0", "#ffdf9c"), "M-15.4 -23.4 h10.6 v9.2 h-10.6 z");
    line(g, pick("#f3ebe0", "#c9ab8c"), 1.1, "M-15.4 -23.4 h10.6 v9.2 h-10.6 z M-10.1 -23.4 v9.2 M-15.4 -18.8 h10.6");
    // Snow on the roof, thicker at its ends.
    const roof = "M-26 -27.4 C-26.6 -31 -23 -32.6 -20 -34.4 L-2 -46 Q0 -47.4 2 -46 L20 -34.4 C23 -32.6 26.6 -31 26 -27.4 C24.6 -25.4 21.4 -26.2 19.6 -28.2 L0 -40 L-19.6 -28.2 C-21.4 -26.2 -24.6 -25.4 -26 -27.4 Z";
    fill(g, white, roof);
    line(g, rim, 0.6, roof);
    fill(g, white, "M7.2 -54 q3.6 -3.6 7.2 0 z");
  };
  /** A hole in the ice with a short rod left over it on a forked stick. */
  const rod = (g: Pen) => {
    fill(g, white, "M-9 .4 a9 2.8 0 1 0 18 0 a9 2.8 0 1 0 -18 0");
    line(g, rim, 0.5, "M-9 .4 a9 2.8 0 1 0 18 0 a9 2.8 0 1 0 -18 0");
    fill(g, pick("#3d6488", "#0c1a2c"), "M-6.4 .3 a6.4 1.7 0 1 0 12.8 0 a6.4 1.7 0 1 0 -12.8 0");
    line(g, pick("#6f4f35", "#b8977a"), 1, "M15 1 V-7.4 M15 -7.4 l-1.6 -2.2 M15 -7.4 l1.6 -2.2 M24 -4.6 L1 -13.4");
    line(g, pick("rgba(70,90,120,.75)", "rgba(210,226,246,.7)"), 0.5, "M1 -13.4 V.2");
    fill(g, pick("#c0453f", "#d9635c"), "M-.4 -4.4 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0");
  };

  const nobodyIn = ({ kind, box, element }: Part): Drawing => {
    const { w, h, r } = box;
    const phone = w < PHONE;
    const s = phone ? 0.92 : 1.5;
    const deep = phone ? 62 : 98;
    const code = element.querySelector<HTMLElement>(".st-code");
    const shoreAt = h - deep;
    const hutAt = { x: phone ? w - 74 : Math.min(w - 190, (code?.offsetLeft ?? w) + 30), y: shoreAt + deep * 0.42 };
    const headroom = HEADROOM[phone ? "phone" : kind === "empty" ? "empty" : "lost"];
    const area = { x: 0, y: shoreAt - headroom, w, h: deep + headroom };
    const clip = (g: Pen) => {
      g.beginPath();
      g.roundRect(1, 1, w - 2, h - 2, Math.max(0, r - 1));
      g.clip();
    };
    const pipe = { x: hutAt.x + 10.8 * s, y: hutAt.y - 57 * s };
    const smoke = (g: Pen, t: number) => {
      for (let i = 0; i < 4; i++) {
        const p = (t / PUFF + i / 4) % 1;
        const R = (2.4 + p * 7) * s * 0.7;
        haze(g, pipe.x + (Math.sin(p * 3 + i) * 3 + p * 16) * s * 0.7, pipe.y - p * 30 * s * 0.8, R, R * 0.8, 0, light ? tone(0.3, [110, 126, 152]) : tone(0.4, snow), 0.7 * Math.sin(p * Math.PI));
      }
    };
    return {
      area,
      movesIn: { x: pipe.x - 14 * s, y: area.y, w: Math.min(w - pipe.x, 50 * s) + 14 * s, h: Math.max(1, pipe.y - area.y + 4) },
      still: (g) => {
        g.save();
        clip(g);
        const q = seeded(15);
        const toRight = (x: number) => 0.35 + 0.65 * smooth(x / (w * 0.7));
        // The far shore: low hills and a wood.
        for (const [high, wave, alpha] of [[phone ? 15 : 27, 0.006, light ? 0.13 : 0.1], [phone ? 9 : 15, 0.011, light ? 0.2 : 0.14]]) {
          g.fillStyle = tone(alpha, ice);
          g.beginPath();
          g.moveTo(0, shoreAt + 1);
          for (let x = 0; x <= w + 6; x += 6) g.lineTo(x, shoreAt - high * (0.55 + 0.45 * Math.sin(x * wave + high)) * toRight(x));
          g.lineTo(w, shoreAt + 1);
          g.fill();
        }
        g.fillStyle = tone(light ? 0.46 : 0.3, light ? [84, 118, 150] : [120, 150, 186]);
        for (let x = -2; x < w; x += 2.6 + q() * 4) {
          const high = (phone ? 3 : 4.6) + q() * (phone ? 6 : 10) * toRight(x);
          g.beginPath();
          g.moveTo(x - high * 0.24, shoreAt + 0.6);
          g.lineTo(x, shoreAt - high);
          g.lineTo(x + high * 0.24, shoreAt + 0.6);
          g.fill();
        }
        const G = g.createLinearGradient(0, shoreAt, 0, h);
        G.addColorStop(0, light ? "#f4f8fc" : tone(0.3, ice));
        G.addColorStop(1, light ? tone(0.2, ice) : tone(0.14, ice));
        g.fillStyle = G;
        g.fillRect(0, shoreAt, w, deep);
        g.fillStyle = light ? "#ffffff" : tone(0.6, snow);
        g.fillRect(0, shoreAt - 0.4, w, 1.3);
        g.save();
        g.beginPath();
        g.rect(0, shoreAt + 1, w, deep);
        g.clip();
        // The lake's own cracks lie flat, so from here they run nearly level.
        g.save();
        g.translate(0, shoreAt);
        g.scale(1, 0.42);
        const floor = deep / 0.42;
        sheet(g, q, [w * 0.02, floor * 0.96], -0.34, w * 0.46, phone ? 16 : 30, 1, 1.5);
        sheet(g, q, [w * 0.99, floor * 0.5], Math.PI - 0.22, w * 0.3, phone ? 12 : 22, 1, 1.3);
        for (const [x, y, turn, long] of [[0.2, 0.28, 0.12, 0.34], [0.4, 0.86, -0.2, 0.3], [0.66, 0.92, -0.42, 0.2], [0.08, 0.5, -0.1, 0.2]]) hairline(g, q, [w * x, floor * y], turn, w * long, light ? 0.5 : 0.42);
        bubbles(g, q, w * 0.34, floor * 0.64, 9);
        bubbles(g, q, w * 0.58, floor * 0.5, 6);
        g.restore();
        // Where somebody skated: in from the left, one loop, and to the door.
        const door = { x: hutAt.x - 34 * s, y: hutAt.y + 5 };
        const start = phone ? 0.1 : 0.26;
        for (const [dy, alpha] of [[0, light ? 0.95 : 0.6], [2.6, light ? 0.7 : 0.36]]) {
          g.globalAlpha = alpha;
          const loop = w * (start + 0.22);
          line(g, light ? "#ffffff" : tone(0.8, snow), 1, `M${-6} ${shoreAt + deep * 0.62 + dy} C${w * start} ${shoreAt + deep * 0.9 + dy} ${loop + w * 0.13} ${shoreAt + deep * 0.8 + dy} ${loop + w * 0.05} ${shoreAt + deep * 0.5 + dy} C${loop - w * 0.02} ${shoreAt + deep * 0.3 + dy} ${loop - w * 0.08} ${shoreAt + deep * 0.62 + dy} ${loop + w * 0.05} ${shoreAt + deep * 0.72 + dy} S${door.x - 30} ${door.y + 14 + dy} ${door.x} ${door.y + dy}`);
        }
        g.globalAlpha = 1;
        if (!light) haze(g, hutAt.x + 10 * s, hutAt.y + 5 * s, 46 * s, 8 * s, 0, `rgb(${LAMP})`, 0.4);
        g.restore();
        if (!phone) {
          birch(g, seeded(5), w - 58, shoreAt + 12, headroom, headroom * 0.07, -0.06);
          birch(g, seeded(9), w - 30, shoreAt + 16, headroom * 0.8, headroom * 0.056, 0.05);
          reeds(g, 24, w - 104, w - 8, () => shoreAt + 15, 16, 22);
          fill(g, white, `M${w - 130} ${shoreAt + 18} C${w - 90} ${shoreAt + 4} ${w - 40} ${shoreAt + 2} ${w} ${shoreAt + 6} V${shoreAt + 22} C${w - 50} ${shoreAt + 24} ${w - 96} ${shoreAt + 24} ${w - 130} ${shoreAt + 18} Z`);
        }
        at(g, hutAt.x, hutAt.y, 0, s, () => {
          g.fillStyle = light ? "rgba(70,100,140,.2)" : "rgba(4,8,18,.4)";
          g.beginPath();
          g.ellipse(0, 0.8, 30, 2.6, 0, 0, TAU);
          g.fill();
          hut(g);
        });
        at(g, hutAt.x - 30 * s, hutAt.y + 4 * s, 0, s * 0.92, () => skates(g));
        at(g, hutAt.x + (phone ? -78 : -98) * s, hutAt.y + (phone ? 9 : 11) * s, 0, s * 0.9, () => rod(g));
        if (!moving) smoke(g, 1);
        g.restore();
      },
      move: moving
        ? (g, t) => {
            g.save();
            clip(g);
            smoke(g, t);
            g.restore();
          }
        : undefined,
    };
  };

  return { nobodyIn, hut, skates, rod };
}
