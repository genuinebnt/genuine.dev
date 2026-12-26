import type { MakeOwnPage } from "../../costume";
import { TAU, glow, smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { quietPark } from "./quietPark";
import { smallTown } from "./smallTown";

/** Where the trunk stands, and its size. */
const [TREE, SIZE] = [6, 0.8];
const HEART = { x: 3, y: -50, s: 19 };
/** Two tufts of moss have grown over its line, one under the other, and each has its place for the bill. */
const BITS = [{ from: [22.2, -57.6], to: [20.2, -51.4], x: 21, y: -54.6 }, { from: [19.4, -49.8], to: [15.8, -43.8], x: 17.4, y: -46.6 }] as const;
/** By night the moon stands low over the hill, and it is the one light. */
const MOON = { x: -56, y: -52, r: 10.5 };
const MOONLIGHT: Rgb = [226, 230, 238];
/**
 * Seconds of the minute at which it pecks: with the first one the upper tuft is off, with the last one the lower, and the heart is whole. In between it looks at it, with its
 * head on one side and then on the other.
 */
const PECKS = [4.4, 11.2, 11.55, 11.9] as const;
const [OTHER_SIDE, GOES_DOWN, PROUD, GOES_UP] = [5.6, 8.6, 13, 24];
/** So much work makes tired. While it sleeps the moss grows again, and when it wakes up there is something to do. */
const [SLEEPS, WAKES, GROWS, GROWN] = [28.6, 51, 31, 49];
/** The cushions of a tuft: how far along the line each sits, how far aside, and its size. */
const TUFTS = [[1, 1.6, 2.7], [0, 2, 2.6], [0.52, 2.2, 2.9], [0.24, -0.9, 2.7], [0.8, -1.2, 2.5], [0.5, -2.2, 2.3], [-0.16, -0.4, 2]] as const;
/** What flies off: from which peck, how far and how high. */
const CHIPS = [[4.4, 9, 7], [4.4, 4, 11], [4.4, -6, 9], [11.2, 8, 9], [11.55, 5, 12], [11.9, 12, 7], [11.9, -5, 9]] as const;
/** So far to the right of its own middle the hill lies. */
const HILL = 36;
const CHIMNEY = [-137, -57] as const;

/** Glossary: what "A + B" means. The woodpecker has nearly finished it, on a morning in February. One peck more, and the heart is whole. */
export const onePeckMore: MakeOwnPage = (look) => {
  const { light } = look;
  const { ground, heart, ink, pick, dark, blush } = quietPark(look);
  const { pale, near, lit, behind, smoke } = smallTown(look);
  const [bark, seam] = [ink(0.8, 0.56, [160, 118, 88]), ink(0.88, 0.44, [124, 84, 62])];
  /** The wood is still light where it was cut. */
  const cut = pick("#fbeed8", "#e2c49c");
  const [green, wing] = [ink(0.94, 0.74, [116, 176, 62]), ink(0.94, 0.6, [72, 134, 48])];
  const [moss, mossLight] = [ink(0.94, 0.7, light ? [92, 122, 74] : [104, 132, 88]), ink(0.94, 0.72, light ? [128, 158, 92] : [138, 164, 106])];
  const [cap, breast] = [ink(0.97, 0.84, [222, 34, 52]), ink(0.92, 0.8, [240, 236, 204])];

  /** Upwards the trunk goes out of the picture, thinner and thinner. */
  const upwards = (g: Pen, colour: string) => {
    const thins = g.createLinearGradient(0, -122, 0, -84);
    for (const [share, alpha] of [[0, 0], [0.5, 0.34], [1, 1]] as const) thins.addColorStop(share, `rgba(${colour.slice(4, -1)},${alpha})`);
    return thins;
  };
  /** An old tree, so near that one sees nothing of it but its trunk, 46 wide, and one twig, that is in bud already. */
  const tree = (g: Pen) => {
    line(g, seam, 4, "M-26 -58Q-38 -62 -48 -72");
    line(g, seam, 1.8, "M-38 -63.4Q-43 -61 -52 -62M-46 -70Q-47 -76 -44 -82");
    for (const [x, y, turn] of [[-53, -62.4, -1.4], [-43.6, -84, 0.3], [-49.8, -74, -0.7], [-37, -66, 0.4]] as const) oval(g, ink(0.94, 0.72, [128, 176, 70]), x, y, 1.9, 3.2, turn);
    fill(g, upwards(g, bark), "M-36 1C-29 -8 -30 -30 -29 -48C-28.4 -70 -27 -100 -28 -124H28C27 -100 29 -70 30 -46C31 -28 30 -9 38 1Z");
    g.strokeStyle = upwards(g, seam);
    g.lineWidth = 1;
    g.stroke(new Path2D("M-24.6 -8C-26 -16 -25 -22 -25.4 -30M-23.6 -50Q-24.6 -58 -23.6 -66M24 -4C22.6 -10 23.6 -16 23.4 -22M-12 -3Q-13 -9 -12 -14M8 -2Q9 -8 8 -12M-12 -78Q-13 -88 -11.6 -98M10 -80C11 -88 9.6 -96 10.4 -106M24 -72Q23 -80 24 -88M-22 -84V-92"));
  };
  const carving = (g: Pen) => {
    heart(g, HEART.x, HEART.y, HEART.s);
    g.strokeStyle = g.fillStyle = cut;
    g.lineWidth = 2.6;
    g.stroke();
    g.font = "800 11.8px ui-rounded, system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const [letter, x] of [["A", -10], ["+", 0], ["B", 10]] as const) g.fillText(letter, HEART.x + x, HEART.y - 2);
  };
  /** 46 high; the tip of its bill is at 0, 0 when it `strikes`. `tilts` is on which side its head is. */
  const woodpecker = (g: Pen, strikes: number, tilts: number, breath: number, open: number) => {
    const back = 3.6 * (1 - strikes);
    fill(g, wing, "M17 8C13 18 9 26 4.6 33L10.6 34L19 22Z");
    line(g, seam, 1.5, "M15 14L8 12.4M8 12.4L5.4 10.4M8 12.4L5.4 14.4M16 20L9 20.6M9 20.6L6.4 18.8M9 20.6L6.6 23");
    fill(g, green, `M13 -4C10 6 10 16 13 24C19 26 ${28 + breath} 14 ${28 + breath} 3C28 -4 22 -8 13 -4Z`);
    fill(g, breast, "M13 -2C10.4 6 10.4 15 13 22C17 18 18 8 17 0Z");
    fill(g, wing, `M20 0C17 10 18 20 13.6 27C22 25 ${29 + breath} 14 ${28.6 + breath} 3C27 -2 23 -3 20 0Z`);
    at(g, 20 + back, -5 - 1.4 * Math.abs(tilts), 0.42 * tilts, 1, () => {
      fill(g, ink(0.86, 0.66, [120, 116, 122]), "M-10 1.6L-20 5L-9.6 6.4Z");
      oval(g, green, -2, 1, 9.6, 9);
      fill(g, cap, "M-11 -2C-9.6 -9.6 -2 -11.6 4 -8.4C8 -6 10 -1 8.4 4C5 -1 0 -4 -11 -2Z");
      oval(g, breast, -4.6, 2, 4.6, 4.2);
      oval(g, blush, 1.4, 5.4, 2, 1.5);
      eyes(g, [[-5, 1.4]], 2.1, open, dark);
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The hill, and the village on it.
          g.translate(HILL, 0);
          fill(g, pale, "M-370 1V-12C-350 -13 -340 -13 -330 -14C-280 -20 -230 -36 -180 -39C-130 -42 -90 -26 -50 -18S10 -4 60 -2V1Z");
          for (const [x, y, w, h, r] of [[-214, -34, 15, 9, 6], [-194, -36, 13, 11, 6], [-146, -40, 15, 10, 6], [-126, -36, 13, 8, 5]] as const) fill(g, near, `M${x} ${y + 3}V${y - h}L${x + w / 2} ${y - h - r}L${x + w} ${y - h}V${y + 3}Z`);
          fill(g, near, `M-176 -36V-60L-170.5 -74L-165 -60V-36ZM-165 -36V-48L-157 -53L-150 -48V-36ZM${CHIMNEY[0] - 1.6} -48V${CHIMNEY[1]}h3.2V-48Z`);
          fill(g, near, "M-205 -47V-52h2.4V-45ZM-118 -40V-48.6h2.4V-40Z");
          for (const [x, y] of [[-209, -40], [-141.4, -46], [-122, -41]] as const) fill(g, lit, `M${x} ${y}h3.4v4h-3.4Z`);
          g.translate(-HILL, 0);
        });
        ground(g);
        if (!light) {
          glow(g, MOON.x, MOON.y, 42, MOONLIGHT, 0.3);
          oval(g, `rgb(${MOONLIGHT})`, MOON.x, MOON.y, MOON.r);
          for (const [x, y, r] of [[-3, -2, 2.6], [3.4, 2.6, 2], [1.4, -5, 1.3]] as const) oval(g, "rgba(150,158,182,.34)", MOON.x + x, MOON.y + y, r);
        }
        at(g, TREE, 0, 0, SIZE, () => {
          tree(g);
          carving(g);
          // What lies there already.
          for (const [x, turn] of [[34, 0.4], [40, -0.3], [44.6, 0.7], [-39, -0.4], [48, 0.1]] as const) at(g, x, -0.8, turn, 1, () => fill(g, cut, "M-2.4 .6L-1.6 -1L2.4 -.6L1.8 .8Z"));
        });
      },
      moves: (g, t) => {
        const sleeps = smooth((t - SLEEPS) / 1.6) * (1 - smooth((t - WAKES) / 0.4));
        const breath = Math.sin((t / 60) * TAU * 20) * (1 + 0.9 * sleeps);
        smoke(g, CHIMNEY[0] + HILL, CHIMNEY[1], t, 26);
        const strikes = Math.max(...PECKS.map((when) => Math.max(0, 1 - Math.abs(t - when) / 0.17)));
        const pecks = momentOf(t, [PECKS[0] - 0.7, PECKS[1] - 0.7], 1.1, 0.35);
        const other = momentOf(t, [OTHER_SIDE, PROUD + 2.4, WAKES + 1.4, WAKES + 5], 2.6, 0.5);
        // It leans back and is proud of itself.
        const proud = momentOf(t, [PROUD], 7, 0.5);
        const lower = smooth((t - GOES_DOWN) / 0.5) * (1 - smooth((t - GOES_UP) / 0.5));
        const bill = { x: BITS[0].x + (BITS[1].x - BITS[0].x) * lower, y: BITS[0].y + (BITS[1].y - BITS[0].y) * lower };
        at(g, TREE, 0, 0, SIZE, () => {
          BITS.forEach(({ from, to }, i) => {
            const off = PECKS[i ? 3 : 0];
            for (let n = 0; n < TUFTS.length; n++) {
              const [along, aside, r] = TUFTS[n];
              // It comes from the edge of the tree, one cushion after the other.
              const much = t < off ? 1 : smooth(((t - GROWS) / (GROWN - GROWS)) * 1.8 - 0.8 * ((n + i) / (TUFTS.length + 1)));
              if (much > 0) oval(g, n % 3 === 1 ? mossLight : moss, from[0] + (to[0] - from[0]) * along + aside, from[1] + (to[1] - from[1]) * along + 0.4 * aside, r * much, r * 0.86 * much);
            }
          });
          for (const [when, far, high] of CHIPS) {
            const flies = t - when;
            if (flies < 0 || flies > 1.5) continue;
            const { x, y: from } = BITS[when > PECKS[0] ? 1 : 0];
            const y = from - high * 4 * flies * (0.8 - flies) + 24 * flies ** 2;
            g.globalAlpha = 1 - smooth((flies - 1.1) / 0.4);
            if (y < 0) at(g, x + far * flies * 1.4, y, flies * 7, 1, () => fill(g, high > 8 ? moss : mossLight, "M-2.4 .8Q-2 -1.6 0 -1.2Q2.6 -1.4 2.2 .8Q0 1.8 -2.4 .8Z"));
            g.globalAlpha = 1;
          }
          at(g, bill.x + 2 * proud, bill.y - 1.6 * Math.sin(lower * Math.PI), 0.1 * proud, 1.36, () => woodpecker(g, strikes, (1 - Math.max(pecks, strikes)) * (1 - 1.8 * other) * (1 - 1.7 * sleeps), 1.2 * breath + 1.4 * proud, Math.min(blinks(t, 9), 1 - sleeps)));
        });
      },
    },
  };
};
