import type { MakeOwnPage } from "../../costume";
import { faces } from "../../faces";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, eyes, momentOf } from "../../small";
import { quietPark } from "./quietPark";
import { smallTown, type House } from "./smallTown";

const [SOMEBODY, DOOR] = [11.6, 60];
/** Where the hand goes: down at the side, to the bell, and to the strand of hair at the temple. */
const [SIDE, BELL, HAIR] = [[12, -17], [25.2, -32], [12.6, -39.4]] as const;
/** How long each half of an arm is. */
const ARM = 9.7;
/**
 * Seconds of every twenty: somebody comes near behind the curtain, the hand flies back, and a strand of hair comes loose. Then
 * both tidy their hair at the same moment, on either side of the door; the hand is at the bell nearly, and at last quite.
 */
const [COMES, GOES, TIDIES, NEARLY, RINGS] = [4.8, 13, 9.2, 13.8, 16.8];
/** The houses of the street, each with its own few steps, and a gap where the park is. */
const HOUSES: readonly House[] = [[-256, 44, 58, 0, 2], [-206, 46, 50, 18, 2], [-116, 46, 48, 16, 2], [138, 40, 54, 16, 2]];
const AT_HOME = [[3], [1], [0], [0, 3]];
/** Behind the third of these doors there is a light, and before it sits a cat. */
const CAT = -84;
/** From 0 to 1 between two of the seconds, as fast as it is told to. */
const between = (since: number, from: number, to: number, comes: number, goes: number) => smooth((since - from) / comes) * (1 - smooth((since - to) / goes));

/** Follow: the evening of the 14th of February, five to seven. Whoever opens next will be a surprise, and so will the flowers. */
export const atTheDoor: MakeOwnPage = (look) => {
  const kit = quietPark(look);
  const { ground, shine, glass, lantern, tulipHead, ink, pick, edge, dark, blush } = kit;
  const { hairOf, warmEdge } = faces(look, kit);
  const { near, lit, hint, behind, houses } = smallTown(look);
  const skin = ink(0.92, 0.8, [198, 142, 104]);
  const [hair, hairLight] = [hairOf([70, 48, 50]), hairOf([96, 66, 64])];
  const [coat, coatDark] = [ink(0.9, 0.66, [66, 136, 148]), ink(0.92, 0.54, [42, 104, 118])];
  const jeans = ink(0.78, 0.46, [88, 96, 126]);
  const green = ink(0.84, 0.66, [98, 142, 102]);
  const white = pick("#ffffff", "#dcd6d8");

  /** A door by itself, 62 high with its frame, on one step. */
  const door = (g: Pen) => {
    fill(g, ink(0.4, 0.4, [176, 160, 160]), "M-26 1V-3.4H26V1Z");
    fill(g, white, "M-21 -3.4V-64H21V-3.4Z");
    line(g, edge, 0.6, "M-21 -3.4V-64H21V-3.4");
    fill(g, ink(0.96, 0.72, [178, 22, 56]), "M-15 -3.4V-58H15V-3.4Z");
    oval(g, pick("#e2b25c", "#c9a058"), 11.4, -30.6, 1.6);
    line(g, pick("#e8c27c", "#d8b06c"), 1, "M-4.4 -29.4L-2.8 -30.8V-25.4M2.4 -30.8L-.2 -27.2H3.8M2.4 -28.6V-25.4");
    // The bell, in the frame.
    fill(g, ink(0.5, 0.5, [170, 150, 140]), "M-20 -37H-16.4V-28.6H-20Z");
    oval(g, pick("#e2b25c", "#e0b466"), -18.2, -32.6, 1.3);
  };
  /** Its small window. There is light in it, and `comes` is how near somebody with a bun is behind the curtain, who `tidies` it, with a hand that goes `along` it. */
  const smallWindow = (g: Pen, comes: number, tidies: number, along: number) => {
    const pane = "M-8 -34V-46A8 7.4 0 0 1 8 -46V-34Z";
    fill(g, glass("#ffe6b0", "#f0bf76"), pane);
    if (comes > 0) {
      g.save();
      g.clip(new Path2D(pane));
      g.globalAlpha = 0.25 + 0.75 * comes;
      at(g, 13 - 12.4 * comes, -36, 0, 0.7 + 0.3 * comes, () => {
        const shadow = pick("#cf9a6c", "#93592f");
        fill(g, shadow, "M-7 4C-7 -1 -4 -2.4 -1.6 -3C-4.4 -4.4 -4.6 -9.6 -1.8 -11C-3 -14 2.6 -15 2.2 -11.2C4.8 -9.6 4.4 -4.4 1.6 -3C4 -2.4 7 -1 7 4Z");
        if (tidies > 0) line(g, shadow, 2.6, `M4 2Q${4 + 7 * tidies} ${2 - tidies} ${4 - 0.4 * tidies - 1.6 * along} ${2 - 9 * tidies - 2 * along}`);
      });
      g.restore();
    }
    // A short curtain.
    fill(g, pick("rgba(255,255,255,.75)", "rgba(230,220,222,.5)"), "M-8 -34V-39.4Q-4 -37.4 0 -39.4Q4 -37.4 8 -39.4V-34Z");
    line(g, white, 1.1, `${pane}M0 -53V-34`);
  };

  /** Three tulips in paper, held behind the back, its stems at 0, 0. */
  const bouquet = (g: Pen) => {
    for (const [x, y, turn] of [[-7, -19, -0.36], [7, -19, 0.36], [0, -23, 0]] as const) {
      line(g, green, 1.4, `M0 0L${x} ${y}`);
      at(g, x, y, turn, 0.74, () => tulipHead(g, 0.25));
    }
    fill(g, green, "M-3 -10C-9 -14 -11 -20 -10.4 -26C-6 -22 -2 -16 -1 -10ZM3 -10C9 -14 11 -20 10.4 -26C6 -22 2 -16 1 -10Z");
    const paper = "M-2.6 5L-10 -15Q-5 -12 0 -15Q5 -12 10 -15L2.6 5Z";
    fill(g, pick("#fff4ea", "#d2c2bd"), paper);
    line(g, edge, 0.5, paper);
  };
  /** 54 high, turned to the door. `up` is how much air is in the chest, `smiles` how sure she is, and `strand` how much of her hair has come loose. */
  const somebody = (g: Pen, up: number, down: number, open: number, smiles: number, lift: number, strand: number) => {
    line(g, jeans, 4.8, "M-3.2 -16L-3.6 -4M3.4 -16L4.2 -4");
    for (const x of [-2.4, 5.8]) fill(g, ink(0.88, 0.42, [122, 78, 66]), `M${x - 3.8} 1V-6.6H${x + 1.2}V-3.8Q${x + 4.8} -3.2 ${x + 4.8} 1Z`);
    at(g, 1, -43.8 - up * 1.4 + down * 0.8, 0.1 * down, 1, () => {
      // The hair that hangs down behind.
      fill(g, hair, "M2 -10.4C-9 -13 -13 -5 -11.8 2C-13.8 6 -13.4 11 -11.4 13.6Q-9.4 12.6 -8.4 13.8Q-6 12.4 -4 13.4L3 4Z");
    });
    at(g, 0, -up * 1.1, 0, 1, () => {
      line(g, coatDark, 5, "M-5.4 -32.4Q-12.4 -28 -10.4 -20.6");
      fill(g, coat, `M-9.4 -11.4C${-9.4 - up * 0.6} -20 -9.4 -33 -4.8 -35.6Q0 -37.4 4.8 -35.6C9 -33 ${8.4 + up * 0.6} -24 10 -11.4Q0 -9.4 -9.4 -11.4Z`);
      line(g, coatDark, 0.8, "M4.4 -33Q5.6 -22 5.8 -10.8");
      for (const y of [-27, -21]) oval(g, white, 7, y, 0.9);
    });
    at(g, 1, -43.8 - up * 1.4 + down * 0.8, 0.1 * down, 1, () => {
      oval(g, skin, 0.6, 0, 8.4, 8.8);
      // A scarf up to the chin.
      fill(g, ink(0.9, 0.66, [226, 160, 82]), "M-6.4 6.4Q2 10.4 7.8 4Q9.8 8.4 7.8 11.6Q1 14.4 -6 11.4Q-8 9 -6.4 6.4Z");
      fill(g, hair, "M7.6 -5.6C5 -5 1 -5.8 -1 -7.4C-2.4 -4 -4 -2 -5 .6Q-6.4 5 -5.6 9.4Q-8.6 12 -10.4 9C-12.4 0 -11 -9.6 -3 -11.4C3 -12.6 7.4 -10 7.6 -5.6Z");
      line(g, hairLight, 0.7, "M-1.6 -9Q-7 -6 -8 2M-9.4 -4Q-10.6 2 -9 7");
      oval(g, skin, -5.2, 1.4, 1.7, 2.3);
      oval(g, pick("#e2b25c", "#e0b466"), -5.2, 4.6, 0.8);
      eyes(g, [[1.4, -0.8 + down], [6.4, -0.8 + down]], 1.4, open, dark);
      line(g, hair, 0.7, `M-.2 ${-3.6 - lift}Q1.4 ${-4.8 - lift} 2.8 ${-4 - lift}M5.4 ${-4 - lift}Q6.4 ${-4.8 - lift} 7.4 ${-3.8 - lift}`);
      // A mouth that does not know yet.
      if (smiles > 0.5) line(g, dark, 0.8, `M2.6 4.2Q5 ${4.2 + 2.6 * smiles} 6.8 4`);
      else line(g, dark, 0.8, `M3 4.6q.9 ${-0.6 - up * 0.3} 1.8 0q.9 .6 1.8 -.3`);
      oval(g, "rgba(216,84,84,.4)", 0.8, 2.8, 2, 1.4);
      oval(g, blush, 7.2, 2.8, 0.9, 1.2);
      warmEdge(g, 1, 9, 9.6, -0.6);
      if (strand > 0) line(g, hair, 1.2, `M4.6 -7.4Q${6.6 + strand} -7 ${6.8 + 0.6 * strand} ${-6 + 6.6 * strand}Q${6.8 + 0.4 * strand} ${-5 + 8 * strand} ${6.4 - strand} ${-5 + 8.6 * strand}`);
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          houses(g, HOUSES, AT_HOME);
          for (const [x] of HOUSES) fill(g, near, `M${x + 26} 0V-3H${x + 29}V-6H${x + 32}V-24H${x + 40}V-6H${x + 42}V0Z`);
          fill(g, lit, "M-88.6 -6.4V-22.4H-83.4V-6.4Z");
        });
        ground(g);
        shine(g, DOOR - 28, -54, 41, 1.3);
        at(g, DOOR, 0, 0, 1, () => {
          door(g);
          // The lantern hangs from the wall beside the door.
          line(g, pick("#5f6779", "#6a7286"), 1.2, "M-21 -57V-66M-21 -65H-28M-21 -59Q-26 -60 -27 -65");
          at(g, -28, -65, 0, 1, () => lantern(g));
        });
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number) => Math.sin((t / 60) * TAU * times);
        // Before the third door the cat gets up, looks, and lies down again.
        const sits = momentOf(t, [31], 11, 1.4);
        const cat = hint(look.light ? [98, 90, 128] : [150, 154, 214], 0.44);
        at(g, CAT, -6, 0, 1, () => {
          for (let twice = 0; twice < 2; twice++) oval(g, cat, 0, -2.4 - 2 * sits, 4.8 - 1.8 * sits, 2.6 + 2 * sits);
          fill(g, cat, `M${2.4 - 2 * sits} ${-4 - 5.6 * sits}a2.7 2.6 0 1 0 5.4 0L${7.6 - 2 * sits} ${-8.4 - 5.6 * sits}L${5.8 - 2 * sits} ${-6.6 - 5.6 * sits}H${4.4 - 2 * sits}L${2.6 - 2 * sits} ${-8.4 - 5.6 * sits}Z`);
          line(g, cat, 1.4, `M-3 -1Q-7 0 ${-7 - 1 * sits} ${-1.4 - 3 * sits}`);
        });
        const comes = between(since, COMES - 0.7, GOES, 0.9, 1.2);
        const atBell = Math.max(between(since, NEARLY, 15.4, 0.9, 0.7) * 0.8, 1 - smooth((since - COMES) / 0.22), smooth((since - RINGS) / 1));
        const atHair = between(since, TIDIES, TIDIES + 2.6, 0.8, 0.8);
        const breathes = 0.5 + 0.5 * often(15);
        const startles = between(since, COMES, COMES + 2, 0.2, 0.8);
        // The fingers go up beside the cheek, and take the strand with them.
        const along = smooth((since - TIDIES - 0.9) / 1.4);
        at(g, DOOR, 0, 0, 1, () => smallWindow(g, comes, atHair, along));
        at(g, SOMEBODY, 0, 0, 1, () => {
          at(g, -13, -19, -0.62 + 0.03 * often(15), 1, () => bouquet(g));
          somebody(g, Math.max(breathes, startles), 0.7 * (1 - atBell) * (1 - startles), blinks(t, 7.6), between(since, TIDIES, TIDIES + 3.4, 0.6, 0.6), 1.4 * startles, smooth((since - COMES) / 0.3) * (1 - smooth((since - TIDIES - 1.2) / 1.2)));
          oval(g, skin, -11, -19.4, 2.7);
          // The finger is almost at the bell, and trembles.
          const near = [BELL[0] + 0.5 * often(150) * atBell, BELL[1]];
          const tidying = [HAIR[0] - 0.8 * along, HAIR[1] - 2.8 * along];
          const [x, y] = mix(mix(SIDE, near, atBell), tidying, atHair);
          const wrist: Place = [x - 1.4 + 2 * atHair, y + 3.4 * atHair];
          const bends = elbow([5.6, -32.6], wrist, ARM, [-0.5, 1]);
          for (const [colour, wide] of [[coatDark, 5.8], [coat, 4.6]] as const) line(g, colour, wide, `M5.6 -32.6L${bends}L${wrist}`);
          oval(g, skin, x, y, 2.6);
          line(g, skin, 1.6, `M${x} ${y - 0.8}l${2.8 * atBell} -.4`);
          if (atHair > 0.4) line(g, skin, 1.5, `M${x + 1} ${y - 1.4}q.4 -3 -2.4 -3.4M${x - 0.6} ${y - 1.4}q-.2 -1.8 -2.4 -1.6`);
        });
      },
    },
  };
};
