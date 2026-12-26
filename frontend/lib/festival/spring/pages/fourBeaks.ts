import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, smooth, type Pen } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, eyes } from "../../small";
import { inJapan, type FarTree } from "./japan";
import { mossGarden } from "./mossGarden";

/** The fence, the middle of the can that stands on it and its rim, and where the tit sits on the spout. */
const [FENCE, CAN, RIM] = [-31, 54, -60];
const SPOUT = [3, -66] as const;
/** The cherry tree behind, where it finds what they want. */
const TREE = [-128, -52] as const;
const TREES: readonly FarTree[] = [[-128, 1]];
/** The cane of bamboo that fills with water, tips over, and falls back on its stone: where it turns, and when it tips in a round. */
const [CANE, TIPS] = [-206, 9];
/** Four small ones: where each is, how far it comes up out of the can, and how much later than the first it hears something. */
const SMALL = [[-19, 14.6, 0.3], [-6.4, 19.6, 0], [7, 18.2, 0.55], [19, 13.4, 0.9]] as const;
/** One visit in twenty seconds; a page opens when it has just come. Whose turn it is changes, and the fourth one was the first last time. */
const [ROUND, GIVES, LEAVES, GONE, COMES, LANDS] = [20, 2.6, 4.6, 7.4, 13.6, 17.6];
const TURNS = [1, 3, 0] as const;
const between = (s: number, from: number, to: number, slow = 0.4) => smooth((s - from) / slow) * (1 - smooth((s - to) / slow));

/** How the tit holds itself. */
type Bird = { readonly flies: number; readonly flaps: number; readonly bows: number; readonly open: number };
const leans = (bows: number, flies: number) => 0.74 * bows - 0.24 * flies;

/** Discover: what is in the old watering can on the fence? Four beaks, and all of them are open. */
export const fourBeaks: MakeOwnPage = (look) => {
  const { garden, pick, warm, stone } = mossGarden(look);
  const { shed: sheds, glass } = lamplight(look, warm);
  const far = farAway(look, { day: [110, 128, 104], night: [164, 184, 154] });
  const { pale, near, behind } = far;
  const { trunks, crowns, wood, woodDark, tiles, tilesLight } = inJapan(look, far);
  const dark = pick("#33282c", "#211a20");
  const [zinc, zincDark, zincLight] = [pick("#a9b6bd", "#7b8992"), pick("#8796a0", "#616e78"), pick("#c8d2d6", "#98a5ad")];
  const [cane, caneDark] = [pick("#d9bd7c", "#93805a"), pick("#b8975a", "#786848")];

  /** The garden: a cherry tree in flower, three stones, and a basin that is always filled up from a pipe of bamboo. */
  const bottom = (g: Pen) => {
    trunks(g, TREES);
    fill(g, near, `M${CANE + 6} 0 C${CANE + 4} -8 ${CANE + 12} -11 ${CANE + 22} -11 H${CANE + 34} C${CANE + 44} -11 ${CANE + 46} -6 ${CANE + 44} 0 Z`);
    fill(g, pale, `M${CANE - 34} 0 C${CANE - 34} -7 ${CANE - 28} -10 ${CANE - 21} -9 C${CANE - 13} -9 ${CANE - 11} -5 ${CANE - 11} 0 Z M${CANE - 84} 0 C${CANE - 86} -14 ${CANE - 74} -22 ${CANE - 62} -20 C${CANE - 48} -19 ${CANE - 42} -10 ${CANE - 44} 0 Z M176 0 C174 -9 182 -14 192 -13 C203 -13 208 -8 208 0 Z`);
    // The pipe, and the two posts between which the cane hangs.
    line(g, near, 3.6, `M${CANE + 30} -36 H${CANE - 4} M${CANE + 26} 0 V-39`);
    line(g, near, 2, `M${CANE - 3} 0 V-23 M${CANE + 4} 0 V-23`);
  };
  /** It fills, and it tips, and it knocks on its stone: that is how one knows that it is spring in there. */
  const knocker = (g: Pen, s: number) => {
    const full = smooth((s - TIPS) / 0.7) * (1 - smooth((s - TIPS - 1.3) / 0.4));
    line(g, near, 1, `M${CANE - 3} -35 Q${CANE + 1} -33 ${CANE + 2} ${-26 + 4 * full}`);
    at(g, CANE, -19, -0.3 + 0.72 * full, 1, () => {
      line(g, near, 5, "M-24 0 H16");
      fill(g, near, "M16 -2.5 L24 2.5 H16 Z");
    });
    if (full > 0.5) line(g, near, 1.6, `M${CANE + 21} -10 v5`);
  };
  /** A fence of bamboo, tied together with black string, and the board on it. */
  const fence = (g: Pen) => {
    for (let x = -40; x < 100; x += 23) {
      line(g, cane, 4.4, `M${x} 1 V${FENCE + 1}`);
      line(g, caneDark, 1, `M${x - 2.2} -14 h4.4 M${x - 2.2} ${FENCE + 7} h4.4`);
      oval(g, caneDark, x, FENCE + 0.6, 2.2, 1);
    }
    line(g, cane, 3.4, "M-47 -7.6 H102 M-47 -21 H102");
    line(g, caneDark, 1, "M-28 -9.2 v3.2 M18 -9.2 v3.2 M64 -9.2 v3.2 M-6 -22.6 v3.2 M40 -22.6 v3.2 M86 -22.6 v3.2");
    for (let x = -40; x < 100; x += 23) line(g, dark, 1.2, `M${x - 2.6} -9.8 l5.2 4.4 M${x + 2.6} -9.8 l-5.2 4.4 M${x - 2.6} -23.2 l5.2 4.4 M${x + 2.6} -23.2 l-5.2 4.4`);
    fill(g, woodDark, `M14 ${FENCE - 3} H95 v4.4 H14 Z`);
  };
  /** The shed next to it. Somebody is still in there with the seedlings, and that is their light too. */
  const shed = (g: Pen) => {
    fill(g, wood, "M103 -3 V-66 L163 -78 V-3 Z");
    line(g, woodDark, 1, "M113 -67 V-3 M123 -69 V-3 M133 -71 V-3 M143 -73 V-3 M153 -75 V-3");
    fill(g, stone, "M101 1 V-4 H165 V1 Z");
    fill(g, tiles, "M94 -63 L172 -80 L173 -74 L95 -57.6 Z");
    line(g, tilesLight, 1, Array.from({ length: 9 }, (_, i) => `M${101 + i * 8.4} ${-64 - i * 1.83} l.6 4.4`).join(" "));
    fill(g, glass("#fdf6e6", "#ffd08a"), "M111.4 -30 V-54 H139.4 V-30 Z");
    fill(g, pick("#c9896a", "#a8683c"), "M116 -30 l-1 -5 h7 l-1 5 Z M128 -30 l-1 -5 h7 l-1 5 Z");
    line(g, pick("#8fb277", "#9a7a3a"), 1.4, "M118.6 -35 v-5 M118.6 -38 l-3 -2.6 M118.6 -38 l3 -2.6 M130.6 -35 v-4 M130.6 -37.4 l-2.6 -2.4 M130.6 -37.4 l2.6 -2.4");
    line(g, woodDark, 0.8, "M118.4 -54 V-30 M125.4 -54 V-30 M132.4 -54 V-30 M111.4 -46 H139.4 M111.4 -38 H139.4");
    line(g, woodDark, 2, "M111 -30 V-54.4 H139.8 V-30 Z M108 -29.4 H143");
  };
  /** The can: what is behind the small ones, and what is before them. */
  const can = (g: Pen, isFront: boolean) => {
    if (!isFront) {
      line(g, zincDark, 3, `M${CAN + 25} ${RIM + 9} C${CAN + 41} ${RIM + 5} ${CAN + 41} ${FENCE - 6} ${CAN + 25} ${FENCE - 8}`);
      oval(g, zincDark, CAN, RIM, 28, 5.6);
      return;
    }
    fill(g, zincDark, `M${CAN - 23} ${FENCE - 7} L${SPOUT[0] + 5} ${SPOUT[1] + 6} l4.4 -3.4 L${CAN - 23} ${FENCE - 18} Z`);
    fill(g, zinc, `M${SPOUT[0] - 5} ${SPOUT[1] + 7} L${SPOUT[0] + 8} ${SPOUT[1] - 0.6} l4 5 L${SPOUT[0] + 1} ${SPOUT[1] + 12} Z`);
    fill(g, zinc, `M${CAN - 28} ${RIM} L${CAN - 25} ${FENCE - 3} H${CAN + 25} L${CAN + 28} ${RIM} Q${CAN} ${RIM + 11} ${CAN - 28} ${RIM} Z`);
    fill(g, zincDark, `M${CAN + 13} ${RIM + 4.4} L${CAN + 12} ${FENCE - 3} H${CAN + 25} L${CAN + 28} ${RIM} Q${CAN + 22} ${RIM + 3} ${CAN + 13} ${RIM + 4.4} Z`);
    line(g, zincLight, 1.7, `M${CAN - 28} ${RIM} Q${CAN} ${RIM + 11} ${CAN + 28} ${RIM} M${CAN - 25.6} ${FENCE - 9} Q${CAN} ${FENCE - 3.6} ${CAN + 25.6} ${FENCE - 9}`);
    // The nest, that does not quite fit in.
    line(g, pick("#b79a62", "#94805a"), 1.2, `M${CAN - 25} ${RIM + 1} l-7 -3 M${CAN - 20} ${RIM + 3} l-6 5 M${CAN - 5} ${RIM + 5} l3 6 M${CAN + 11} ${RIM + 4} l6 5 M${CAN + 25} ${RIM + 1} l6 -4 M${CAN + 21} ${RIM + 2} l7 1`);
  };
  /** One of the small ones, its neck at 0, 0. `cries` is how far the beak is open, `eats` how well it is with it. */
  const small = (g: Pen, i: number, cries: number, eats: number, open: number, looks: number) => {
    const [down, downDark, downLight] = [pick(i % 2 ? "#ab8d71" : "#b89a7c", i % 2 ? "#8d7462" : "#9a806c"), pick("#8c7059", "#6f5b4d"), pick("#d2bb9f", "#b3a08c")];
    fill(g, downDark, "M-6.6 16 C-7.6 4 -5 0 0 0 C5 0 7.6 4 6.6 16 Z");
    oval(g, down, 0, -4.6, 7.8, 7.4);
    line(g, downLight, 0.9, "M-2.4 -11.4 q-1.6 -3 -.6 -5 M.4 -12 q.2 -3 1.6 -4.6 M3 -11 q1.8 -2 3.4 -2.4");
    // Turned to the left, where the wings are heard.
    const x = -2.4 * looks;
    if (cries > 0.5 || eats > 0.4) line(g, dark, 1.1, `M${x - 6} -5.6 q1.6 ${eats > 0.4 ? -2 : 1.6} 3.2 0 M${x + 2.8} -5.6 q1.6 ${eats > 0.4 ? -2 : 1.6} 3.2 0`);
    else eyes(g, [[x - 4, -5.6], [x + 4, -5.6]], 1.5, open, dark);
    const [yellow, red] = [pick("#f4c04a", "#dba845"), pick("#d8584c", "#b84c44")];
    if (cries < 0.12) return fill(g, yellow, `M${x - 3.6} -3 Q${x} -5.6 ${x + 3.6} -3 Q${x} -.6 ${x - 3.6} -3 Z`);
    const [wide, high] = [4 + 1.8 * cries, 1.6 + 5.4 * cries];
    fill(g, yellow, `M${x - wide} -3.6 Q${x - wide * 0.5} ${-4 - high} ${x} ${-4.4 - high} Q${x + wide * 0.5} ${-4 - high} ${x + wide} -3.6 Q${x + wide * 0.6} ${-2 + high * 0.24} ${x} ${-1.4 + high * 0.3} Q${x - wide * 0.6} ${-2 + high * 0.24} ${x - wide} -3.6 Z`);
    fill(g, red, `M${x - wide * 0.68} -3.8 Q${x - wide * 0.3} ${-3.4 - high * 0.76} ${x} ${-3.6 - high * 0.76} Q${x + wide * 0.3} ${-3.4 - high * 0.76} ${x + wide * 0.68} -3.8 Q${x} ${-2.2 + high * 0.16} ${x - wide * 0.68} -3.8 Z`);
  };
  /** What it brings, in the same place as its beak. It is in front of the small ones, and the bird is behind them. */
  const worm = (g: Pen, { flies, bows }: Bird, left: number) => at(g, 0, -8, leans(bows, flies), 1, () => at(g, 15, -9.4, 0, left, () => line(g, pick("#8cc152", "#7eab52"), 2, "M0 0 q3 -3 4 0.4 q.8 3 3.6 1.4")));
  /** The tit with its black cap and white cheeks, 21 high, its feet at 0, 0, that looks to the right. `flaps` from -1 to 1 beats its wings if it `flies`; over the small ones it keeps them behind it. */
  const tit = (g: Pen, { flies, flaps, bows, open }: Bird) => {
    const [back, backDark, white] = [pick("#8fa37a", "#7a8d6c"), pick("#64798e", "#5a6c7f"), pick("#fbf7ee", "#d9d4cb")];
    if (flies < 0.5) line(g, pick("#7a5a48", "#67504a"), 1, "M-2 -6 L-1.6 0 h3 M2 -6 L2.4 0 h3");
    const [wings, beats] = [1.3 * bows, 1 - 0.55 * bows];
    at(g, 0, -8, leans(bows, flies), 1, () => {
      if (flies > 0.3) at(g, -1, -4, -0.4 - wings - 0.9 * beats * flaps, 1, () => fill(g, backDark, "M-3 1 C-9 -6 -12 -14 -10 -20 C-3 -17 3 -9 4 0 Z"));
      fill(g, backDark, "M-7 -1 L-17 3.6 L-15 6 L-5 4 Z");
      fill(g, back, "M-9 1 C-9 -7 -3 -10 2 -14 C8 -17 12.6 -13 11.6 -7 C11 1 5 6.4 -2 6 C-6 5.6 -9 4 -9 1 Z");
      fill(g, white, "M-4 6 C3 6.6 10.4 1.4 11.4 -6 L4 -9 C2 -3 0 2 -4 6 Z");
      // The black of the throat goes down the breast like a tie.
      fill(g, dark, "M1.4 -12.6 C4 -18 12 -17.4 12 -10.4 C11.8 -8 11 -6.6 9.4 -5.8 C8.6 -2 5.6 1.6 1.6 3.8 C4.6 -.4 6 -3.4 6.2 -6.2 C3.6 -7 1.4 -9 1.4 -12.6 Z");
      oval(g, white, 5.6, -8.8, 3, 2.5);
      oval(g, white, 8.2, -12.2, 1.7, 1.7);
      eyes(g, [[8.2, -12.2]], 1.25, open, dark);
      fill(g, pick("#5d5a62", "#4a484f"), "M11.6 -11.6 L16 -9.4 L11.4 -8.2 Z");
      if (flies > 0.3) at(g, 0, -4, -0.2 - wings - 1.1 * beats * flaps, 1, () => fill(g, back, "M-4 1 C-11 -5 -15 -13 -14 -20 C-6 -18 2 -10 4 0 Z"));
      else fill(g, backDark, "M-9 1 C-6 -6 0 -7 3 -4 C2 1 -4 4 -9 1 Z");
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => bottom(g));
        garden(g);
        fence(g);
        shed(g);
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        const s = t % ROUND;
        behind(g, () => {
          crowns(g, beat, TREES);
          knocker(g, s);
        });
        const breath = Math.sin(beat * 15);
        const turn = TURNS[Math.floor(t / ROUND) % TURNS.length];
        // From the spout to the tree and back, smaller and smaller, with nothing in its beak and with something in it.
        const away = s < LEAVES || s > LANDS ? 0 : s < GONE ? smooth((s - LEAVES) / (GONE - LEAVES)) : s < COMES ? 1 : 1 - smooth((s - COMES) / (LANDS - COMES));
        const isBack = s > 10;
        const bows = between(s, GIVES - 0.7, GIVES + 0.3, 0.4);
        const [aimX, up] = SMALL[turn];
        // With its beak over the open one, and above the others.
        const reach = bows * (CAN + aimX - SPOUT[0] - 21.5);
        const [x, y] = [SPOUT[0] + reach + (TREE[0] - SPOUT[0]) * away, SPOUT[1] - 2 * Math.sin(bows * Math.PI) + (TREE[1] - SPOUT[1]) * away - 13 * Math.sin(away * Math.PI) + bows * (Math.min(-71, RIM + 5.6 - up) - SPOUT[1])];
        const flies = Math.max(Math.min(1, Math.min(away, 1 - away) * 9 + (away > 0.5 ? 1 : 0)), bows > 0.1 ? bows : 0);
        const pose: Bird = { flies, flaps: Math.sin(s * 26), bows: bows + 0.04 * breath, open: blinks(t, 3.8) };
        const bird = (draw: () => void) => {
          g.globalAlpha = 1 - smooth((away - 0.86) / 0.12);
          at(g, x, y, 0, 1 - 0.7 * away, () => {
            g.scale(isBack || away < 0.02 ? 1 : -1, 1);
            draw();
          });
          g.globalAlpha = 1;
        };
        const left = isBack ? 1 : 1 - smooth((s - GIVES) / 0.25);

        sheds(g, 125, -42, 47, 0.46 + 0.02 * breath);
        can(g, false);
        bird(() => tit(g, pose));
        for (const i of [1, 2, 0, 3]) {
          const [x, up, late] = SMALL[i];
          const got = i === turn ? between(s, GIVES + 0.1, 11, 0.3) : 0;
          // As long as it is there they cry; then they sink down and wait, and the first one hears it from afar.
          const hears = Math.max(1 - smooth((s - GONE + 1 - late) / 1.2), smooth((s - COMES - 0.7 - late) / 0.5));
          const cries = Math.max(0, hears - got) * (0.8 + 0.2 * Math.sin(beat * 120 + i * 2));
          const y = RIM + 9 - up * (0.42 + 0.58 * Math.max(hears, got * (1 - smooth((s - 9) / 1.4)))) + 0.7 * Math.sin(beat * 15 + i);
          at(g, CAN + x + 1.2 * hears * Math.sin(beat * 60 + i * 1.7), y, 0.04 * Math.sin(beat * 30 + i * 2) * hears - 0.12 * hears, 1, () => small(g, i, cries, got * (1 - smooth((s - 8) / 0.4)), blinks(t + i * 1.3, 11), hears));
        }
        can(g, true);
        if (left > 0.05) bird(() => worm(g, pose, left));
      },
    },
  };
};
