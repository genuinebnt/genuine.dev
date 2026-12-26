import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import { quietWood } from "./quietWood";

/** The ridge of the roof, and the weathercock on its pole. */
const [RIDGE, POLE, COCK] = [-30, 34, -54];
/** How far the storm carries things from the right to the left, and in how many seconds. */
const [COMES, GOES, LASTS] = [262, -350, 8.4];
/** Every twenty seconds something else comes along and is caught by the cock: a hat on its head, a scarf round its neck, a newspaper in its face. */
const CAUGHT = ["hat", "scarf", "paper"] as const;
/** When it is caught, and when a gust turns the cock right round and it is gone again. */
const [KEEPS, FLUNG] = [4, 13.4];
/** What else comes past, when, and how high. The umbrella hops along the street behind the house, below the cock. */
const THINGS = [["leaf", 7.6, -64], ["umbrella", 16.55, -6], ["leaf", 27, -82], ["umbrella", 35.4, -6], ["leaf", 48, -84], ["leaf", 55, -60]] as const;
/** The roof with its chimney, and everything but that. */
const ROOF = `M-46 1L-24 ${RIDGE}H112L134 1Z`;
const BEHIND_IT = `M-480 -140H300V20H-480Z${ROOF}M84 ${RIDGE}V-50H99V${RIDGE}Z`;
/** Where the cock holds each of them, seen from its middle, and how it leans there. */
const HOLDS = { hat: [10.4, -24, 0.12], scarf: [8.6, -11.4, 0], paper: [9, -12, 0.06] } as const;
/** At the beginning the hat is on its head. */
const BEGINS = 6.4;

/** Topics: all kinds of things are in the air today: leaves, an umbrella, somebody's hat, a scarf, the news. The weathercock keeps each of them for a while. */
export const hatOnTheCock: MakeOwnPage = (look) => {
  const { ground, shed, glass, burns, maple, leafInk, pick, ink, dark, pale, near, hint, behind, wood, woodDark } = quietWood(look);
  const [tiles, tilesDark, brick, brickDark] = [ink(0.8, 0.52, [190, 100, 72]), ink(0.82, 0.42, [150, 74, 56]), ink(0.72, 0.5, [170, 124, 104]), ink(0.76, 0.42, [130, 92, 80])];
  const [gold, goldDark, iron, red] = [ink(0.96, 0.8, [230, 172, 58]), ink(0.94, 0.62, [176, 118, 34]), ink(0.84, 0.6, [92, 84, 92]), ink(0.94, 0.72, [206, 64, 54])];
  const [felt, feltDark, paper, paperShade, print, black] = [ink(0.9, 0.7, [84, 96, 130]), ink(0.92, 0.56, [54, 62, 92]), pick("#fdfaf2", "#cfccc8"), pick("#ebe6da", "#b3b0b0"), pick("#a9a8b2", "#83828e"), pick("#4a4854", "#3c3a46")];
  const [cloth, clothDark] = [ink(0.92, 0.7, [88, 146, 130]), ink(0.92, 0.56, [58, 108, 98])];

  /** A cock cut out of a sheet of brass, that looks to the right. */
  const cock = (g: Pen) => {
    const feathers = [
      "M-7 -7C-10 -16 -14 -24.6 -21.6 -25.4C-27 -25.6 -30.4 -21.4 -29.4 -17C-26.4 -20.8 -22.4 -20.4 -19.8 -16.6C-17 -12 -15 -7 -11 -2Z",
      "M-9 -5C-15 -12 -21 -16 -27 -13.8C-31 -12.2 -32.6 -8.4 -31 -5C-28.6 -8.4 -24.6 -8.4 -21.4 -6C-18 -3.4 -15 -1 -10 1Z",
      "M-10 -1C-16 -3.8 -21.6 -4.6 -25.4 -2C-28.4 .2 -28.6 3.6 -26.6 6C-25 3.2 -22 2.6 -19 3.6C-15 5 -11 4.6 -7 5Z",
    ];
    fill(g, red, "M6 -21C2 -25 4 -29 7 -27C6.4 -31.6 11.2 -32.2 11.4 -28C13.4 -31.6 17.6 -29.4 15.8 -25.2C18 -25.2 18 -21.6 14.6 -20.2Q10 -23.6 6 -21ZM14.8 -15.8Q19.4 -12.6 16.6 -8.6Q12.4 -9.8 13.6 -15.4Z");
    const body = "M20 -17.4L14.6 -20.6C13 -25 6.6 -24.6 5.8 -19C5.2 -13.6 1.6 -10.6 -3 -9C-8 -7.4 -11.4 -5.4 -12 -2.4C-11 3.6 -6 8.2 1 8.8C9.4 9.2 14.8 3 14.2 -4.6C13.8 -9 13.6 -12 14.6 -15Z";
    for (const shape of [...feathers, body]) { fill(g, gold, shape); line(g, goldDark, 1.1, shape); }
    line(g, goldDark, 1.1, "M-6 -4C-3 4.4 5 5 9 -1.6M-4 -5.6C-1 .6 4 1.4 7.4 -3M7.4 -13.4Q10 -11 13 -11.6M6 -10Q9.4 -7.4 13 -8");
    oval(g, dark, 11, -18.8, 1.4);
    line(g, iron, 1.8, "M0 9V13M-19 13H20");
    fill(g, iron, "M19 9.6L26 13L19 16.4ZM-19 13L-25 9.6H-20L-15 13L-20 16.4H-25Z");
  };
  const things = {
    hat: (g: Pen) => {
      fill(g, felt, "M-7.6 -1C-8.6 -11 8.6 -11 7.6 -1Z");
      fill(g, feltDark, "M-7.8 -3.6Q0 -1.6 7.8 -3.6V-.6H-7.8Z");
      fill(g, felt, "M-13 -1.6Q0 1.4 13 -1.6Q12.6 2 0 2Q-12.6 2 -13 -1.6Z");
    },
    leaf: (g: Pen, t: number) => maple(g, 0, 0, t * 5, 16, leafInk(() => 0.3), 0.4 + 0.6 * Math.abs(Math.cos(t * 3.4))),
    /** The front page of today, with a headline and a picture. It flaps; when it is `caught`, one edge is held and the rest of it is blown back. */
    paper: (g: Pen, t: number, caught = 0) => {
      const bends = (u: number, v: number) => {
        const free = 1 + caught * 0.7 * (1 - u) - caught * 0.7;
        const y = 15 * v + 3.6 * free * Math.sin(u * 2.4 + t * 7) - 3 * (1 - u * u);
        return `${(17 * u * (1 - 0.24 * caught) + 1.6 * Math.sin(v * 2 + t * 5) * free - 3 * caught * v * v).toFixed(1)} ${y.toFixed(1)}`;
      };
      const row = (v: number, from: number, to: number) => Array.from({ length: 9 }, (_, i) => bends(from + ((to - from) * i) / 8, v)).join("L");
      const part = (from: number, to: number, top: number, low: number) => `M${row(top, from, to)}L${row(low, to, from)}Z`;
      fill(g, paper, part(-1, 1, -1, 1));
      fill(g, paperShade, part(0.42, 1, -1, 1));
      line(g, print, 0.7, part(-1, 1, -1, 1));
      line(g, black, 2.6, `M${row(-0.74, -0.82, 0.82)}M${row(-0.47, -0.82, 0.3)}`);
      fill(g, print, part(-0.84, 0.06, -0.24, 0.46));
      fill(g, black, `M${row(0.46, -0.84, 0.06)}L${bends(-0.1, 0.16)}L${bends(-0.32, 0.26)}L${bends(-0.56, 0)}Z`);
      line(g, print, 1, [-0.2, -0.02, 0.16, 0.34].map((v) => `M${row(v, 0.24, 0.84)}`).join("") + `M${row(0.64, -0.84, 0.84)}M${row(0.82, -0.84, 0.6)}`);
    },
    // The wind has turned it inside out.
    umbrella: (g: Pen, t: number) => {
      g.scale(0.9, 0.9);
      line(g, woodDark, 1.8, "M0 -4V20Q0 25 4 24.4T6.4 20.6");
      fill(g, red, "M0 2C-9 0 -18 -6 -21 -17Q-15 -15.6 -12 -18.6Q-6 -16 0 -19Q6 -16 12 -18.6Q15 -15.6 21 -17C18 -6 9 0 0 2Z");
      line(g, ink(0.94, 0.56, [150, 40, 38]), 0.9, `M0 2Q-8 -5 -12 -18.6M0 2V-19M0 2Q8 -5 12 -18.6M-21 -17l-2 ${-2 + Math.sin(t * 9)}M21 -17l2 ${-2 + Math.sin(t * 9 + 1)}`);
    },
    /** `caught` from 0 to 1: it is once round the cock's neck then, and both ends fly behind it. */
    scarf: (g: Pen, t: number, caught = 0) => {
      const along = Array.from({ length: 25 }, (_, i) => (i - 12) / 12).map((s) => {
        const out = Math.abs(s);
        const wave = Math.sin(out * 5 - t * 6 + (s < 0 ? 0.9 : 0)) * Math.min(1, out * 2);
        return mix([27 * s, 4 * Math.sin(s * 4.6 + t * 6)], [5.6 - 38 * out ** 1.3, 2 - 3 * out + 8 * s * out + 3.4 * wave], caught);
      });
      const path = along.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L");
      line(g, clothDark, 4.8, `M${path}`);
      line(g, cloth, 3.6, `M${path}`);
      for (const [end, next] of [[0, 1], [24, 23]] as const) {
        const [[x, y], [nx, ny]] = [along[end], along[next]];
        for (const dy of [-1.5, 0, 1.5]) line(g, clothDark, 0.9, `M${x} ${y + dy}l${(x - nx) * 1.6} ${(y - ny) * 1.6 + dy * 0.6}`);
      }
    },
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The roofs of the town.
          fill(g, pale, "M-330 0V-26L-306 -40L-282 -26V-34H-250V-22L-226 -46L-202 -22V-30L-180 -44H-150L-134 -28V-16H-100V-24L-82 -36L-64 -24V0ZM-116 -16V-50L-108 -66L-100 -50V-16Z");
          fill(g, near, "M-300 0V-14L-276 -28L-252 -14V-18H-212L-196 -30L-180 -18V-8H-152L-126 -24L-100 -8V-12H-66V0ZM-240 -18V-28H-234V-18ZM-92 -12V-22H-86V-12Z");
          fill(g, near, "M150 0V-16L172 -30L194 -16V-20H230V0ZM204 -20V-30H210V-20Z");
          for (const [x, y] of [[-280, -13], [-222, -12], [-130, -13], [168, -15]] as const) fill(g, hint([255, 204, 126], burns ? 0.42 : 0.2), `M${x} ${y}h5v6h-5Z`);
        });
        ground(g);
        // The roof, with a chimney and a window in it.
        fill(g, brick, "M84 -20V-50H99V-20Z");
        line(g, brickDark, 0.8, "M84 -42H92M91 -35H99M84 -28H90");
        fill(g, brickDark, "M82 -48.6H101V-52.4H82ZM87.6 -52H95.4L94.6 -58.4H88.4Z");
        fill(g, tiles, ROOF);
        line(g, tilesDark, 2.6, `M-24.6 ${RIDGE}H112.6`);
        line(g, tilesDark, 0.9, "M-26 -21q4 3 8 0t8 0t8 0M92 -21q4 3 8 0t8 0M66 -11q4 3 8 0t8 0t8 0t8 0M-36 -9q4 3 8 0t8 0");
        shed(g, 21, -15, 44, 0.34);
        fill(g, wood, "M8 1V-16.6H34V1Z");
        fill(g, tilesDark, "M3 -14.6L21 -27.6L39 -14.6L36.6 -12L21 -23L5.4 -12Z");
        fill(g, glass("#f1e6cf", "#ffdc98"), "M12 -1.6V-14.4H30V-1.6Z");
        line(g, woodDark, 1.2, "M12 -1.6V-14.4H30V-1.6ZM21 -14.4V-1.6M12 -8H30");
      },
      moves: (g, seconds) => {
        const t = (seconds + BEGINS) % 60;
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        behind(g, () => {
          // Clouds that the storm has torn.
          for (const [from, y, size] of [[0, -77, 1], [240, -80, 0.8], [430, -66, 0.7]] as const) {
            const x = 310 - ((from + (seconds / 60) * 680) % 680);
            at(g, x, y, 0, size, () => fill(g, pale, "M-46 2Q-34 -3 -28 -8Q-18 -15 -6 -9Q6 -16 16 -7Q30 -9 52 -5Q34 -1 26 3Q38 4 44 8Q14 9 4 5Q-10 11 -30 6Q-24 3 -46 2Z"));
          }
        });
        // The storm lays the smoke flat as soon as it comes out of the chimney.
        const drawn = Array.from({ length: 25 }, (_, i) => [90 - i * 5, -60 - 3 * smooth(i / 8) + 0.16 * i * Math.sin(i * 0.5 - (seconds / 60) * TAU * 50)] as const);
        const thins = g.createLinearGradient(90, 0, -30, 0);
        for (const [share, much] of [[0, 1], [0.4, 0.7], [1, 0]] as const) thins.addColorStop(share, `rgba(${near.slice(4, -1)},${much})`);
        const lower = drawn.map(([x, y], i) => [x, y + 4.6 - i * 0.12] as const).reverse();
        fill(g, thins, `M${[...drawn, ...lower].map((place) => place.join(" ")).join("L")}Z`);
        const fly = (when: number, y: number, draw: (since: number) => void, lean = 0) => {
          const k = ((t - when + 60) % 60) / LASTS;
          if (k >= 1) return;
          const x = COMES + (GOES - COMES) * k;
          at(g, x, y + 8 * Math.sin(k * 11 + when), lean + 0.3 * Math.sin(k * 14 + when), 1, () => draw(k * LASTS));
        };
        g.save();
        g.clip(new Path2D(BEHIND_IT), "evenodd");
        for (const [what, when, y] of THINGS) fly(when, y, (since) => things[what](g, since), what === "umbrella" ? -0.9 : 0);
        g.restore();
        const [since, caught] = [t % 20, CAUGHT[Math.floor(t / 20)]];
        /** Which way the cock looks: into the wind, but for a gust that turns it round. */
        const turned = TAU * smooth((since - FLUNG + 0.3) / 1.7) + 0.34 * often(23) + 0.26 * often(37, 1);
        const faces = Math.cos(turned);
        const wide = Math.sign(faces || 1) * Math.max(0.12, Math.abs(faces));
        line(g, iron, 2.2, `M${POLE} ${RIDGE}V${COCK + 12}`);
        oval(g, iron, POLE, RIDGE - 4, 2.8);
        at(g, POLE, COCK, 0.02 * often(41), 1, () => { g.scale(wide, 1); cock(g); });
        // It comes, it is caught, and it goes on.
        const k = Math.min(1, since / KEEPS);
        const goes = Math.max(0, (since - FLUNG) / (LASTS * 0.72));
        if (goes < 1) {
          const [hx, hy, lean] = HOLDS[caught];
          const [holdX, holdY] = [POLE + hx * wide, COCK + hy];
          const lands = smooth((k - 0.72) / 0.28);
          const [x, y] = goes > 0
            ? mix([holdX, holdY], [POLE - 4 - 380 * goes ** 1.2, holdY - 6 - 10 * Math.sin(goes * 5)], smooth(goes / 0.12))
            : mix([COMES + (POLE + hx - COMES) * k, holdY + 14 * Math.sin(k * 7) * (1 - k)], [holdX, holdY], lands);
          const holds = lands * (1 - smooth(goes / 0.1));
          const spins = caught === "hat" ? (goes > 0 ? -7 * goes : -5 * (1 - k)) : 0.3 * Math.sin(goes * 14 - k * 9) * (1 - holds);
          at(g, x, y, spins + lean * holds + 0.05 * often(43) * holds, 1, () => {
            g.scale(1 - holds + holds * wide, 1);
            things[caught](g, seconds, holds);
          });
        }
      },
    },
  };
};
