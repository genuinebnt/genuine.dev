import type { MakeOwnPage } from "../../costume";
import { faces } from "../../faces";
import { elbow } from "../../joints";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, eyes, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { quietPark } from "./quietPark";
import { smallTown, type House } from "./smallTown";

const [STALL, DOG, CHURCH] = [2, 50, 148];
/** The stall, with its awning over it. */
const UNDER_THE_AWNING = "M-31 2V-52L-22 -73H26L35 -52V2Z";
const FLORIST = STALL + 4;
/** The square. */
const HOUSES: readonly House[] = [[-250, 34, 50, 0, 2], [-206, 42, 36, 18, 2], [-122, 30, 28, 12, 1]];
const AT_HOME = [[0, 3], [1], [0]];
/** The glass with the last rose: its foot on the counter. */
const GLASS = { x: 27, y: -25.6 };
/** Where the dog holds something, when its head is up. */
const MOUTH = { x: 36.6, y: -26.6 };
/**
 * Seconds of the minute. A petal falls; the dog asks with one paw, and she looks round, but over its head. It asks again, and there it is.
 * She takes the purse and gives it the rose, looks after it, and puts another last one into the glass.
 */
const [FALLS, ASKS, OVER_IT] = [4, 8, 9.6];
const [ASKS_AGAIN, SEES, PURSE, PAID, TAKES, GIVES, LEAVES, GONE, STOOPS, NEW, BACK, COMES, HERE] = [21, 24.4, 27, 28.4, 29.7, 31, 32.8, 42.6, 44, 48.2, 49.6, 50.6, 59.4];
/** Where her hand is when nobody sees it. */
const AT_REST = [12, -12] as const;
/** How long each half of an arm is, and how far she steps along the counter so that it is long enough for the dog. */
const [ARM, STEPS] = [10.6, 5.8];
/** What one sees of an arm that is over the counter: nothing below its edge. */
const OVER_THE_COUNTER = "M-90 -120H200V10H34V-25.4H-90Z";
/** Her hand: to the dog, to the counter, to the glass, to the dog. And later up from under the counter, with the new one. */
const handAt = waypoints([[SEES + 1.2, ...AT_REST], [SEES + 1.8, 19, -32], [PURSE - 0.2, MOUTH.x + 1, MOUTH.y - 3], [PURSE + 0.2, MOUTH.x + 1, MOUTH.y - 3], [PAID, 23, -28], [PAID + 0.6, 19, -21], [TAKES, GLASS.x, -33], [TAKES + 0.5, GLASS.x, -40], [GIVES, MOUTH.x + 4, MOUTH.y - 1], [GIVES + 0.4, MOUTH.x + 4, MOUTH.y - 1], [GIVES + 0.9, 27, -31], [GIVES + 1.6, ...AT_REST], [STOOPS, ...AT_REST], [STOOPS + 2, 15, -8], [NEW - 0.7, GLASS.x, -39], [NEW, GLASS.x, -33], [NEW + 0.3, GLASS.x, -33], [BACK, ...AT_REST]]);
/** It trots off to the left, past the stall, and comes along again from the right: the next one, please. */
const dogAt = (t: number) => {
  if (t < COMES) return DOG - 390 * Math.max(0, (t - LEAVES) / (GONE - LEAVES)) ** 1.25;
  return DOG + 240 * Math.max(0, (HERE - t) / (HERE - COMES)) ** 1.3;
};

type Dog = { x: number; walks: number; wags: number; up: number; paw: number; worry: number; open: number; brings?: "purse" | "rose" };
type Florist = { ties: number; reveals: number; side: number; round: number; down: number; smile: number; lift: number; open: number; isReaching: boolean };

/** Topics: several kinds, and at eight in the evening of the 14th not much is left of any. The next one knows exactly what he wants. */
export const lastRose: MakeOwnPage = (look) => {
  const kit = quietPark(look);
  const { ground, burns, shed, rose, leaflet, ink, pick, edge, woodDark, dark } = kit;
  const { skinOf, hairOf, face } = faces(look, kit);
  const { pale, near, behind, houses } = smallTown(look);
  const hers = skinOf("tan");
  const [awning, awningDark] = [ink(0.94, 0.68, [28, 132, 88]), ink(0.94, 0.56, [16, 98, 64])];
  const [boards, boardsDark] = [ink(0.7, 0.54, [160, 172, 160]), ink(0.76, 0.46, [120, 136, 124])];
  const blouseDark = ink(0.9, 0.54, [136, 118, 164]);
  const [white, blouse] = [pick("#fffaf2", "#d8cdc6"), ink(0.86, 0.66, [172, 154, 196])];
  const [zinc, zincDark] = [ink(0.6, 0.56, [150, 162, 178]), ink(0.7, 0.46, [120, 132, 150])];
  const [stem, petal] = [ink(0.9, 0.7, [62, 130, 76]), ink(0.96, 0.8, [214, 36, 60])];
  const [fur, furDark, tan] = [ink(0.92, 0.68, [176, 94, 52]), ink(0.94, 0.56, [128, 62, 34]), ink(0.92, 0.74, [226, 158, 98])];
  const brass = pick("#d9a544", "#c9a058");
  const [hair, hairDark] = [hairOf([122, 74, 56]), hairOf([92, 54, 42])];

  const bucket = (g: Pen, x: number, inside?: () => void) => at(g, x, 0, 0, 1, () => {
    oval(g, zincDark, 0, -11, 6, 1.7);
    inside?.();
    fill(g, zinc, "M-6 -11Q0 -8 6 -11L4.8 1H-4.8Z");
    line(g, zincDark, 0.8, "M-6 -11Q0 -8 6 -11M-5.4 -5Q0 -3 5.4 -5");
  });
  /** Yellow balls on thin twigs. */
  const mimosa = (g: Pen) => {
    const q = seeded(5);
    for (const [x, y] of [[-6, -25], [0.4, -29], [6.4, -24]] as const) {
      line(g, stem, 0.9, `M0 -10Q${x * 0.4} -18 ${x} ${y}`);
      for (let i = 0; i < 13; i++) oval(g, ink(0.94, 0.74, i % 3 ? [246, 206, 92] : [232, 184, 66]), x + (q() - 0.5) * 7, y + (q() - 0.4) * 9, 1.4);
    }
  };
  /** The small house, without who is in it: its inside is lit, and that is the one light. */
  const stall = (g: Pen) => {
    fill(g, boardsDark, "M-31 1V-60H31V1Z");
    fill(g, burns ? pick("#ffdf9c", "#c99e68") : "#f3e4cd", "M-27 -24V-57H27V-24Z");
    // A shelf with paper and ribbons.
    line(g, pick("#d8bd96", "#96703f"), 1.4, "M-25 -44H25");
    for (const [x, w, h, colour] of [[-22, 5, 8, [190, 160, 120]], [-15, 5, 8, [128, 168, 176]], [21, 4, 9, [150, 176, 132]]] as const) fill(g, ink(0.7, 0.56, colour), `M${x} -44.6v${-h}h${w}v${h}Z`);
  };
  const front = (g: Pen) => {
    fill(g, boards, "M-31 1V-24H31V1Z");
    for (const x of [-20.6, -10.3, 0, 10.3, 20.6]) line(g, boardsDark, 0.7, `M${x} -20V0`);
    fill(g, woodDark, "M-34 -25.6H34V-22H-34Z");
    fill(g, awning, `M-32 -66H32L37 -53${"a4.625 3.4 0 0 1 -9.25 0".repeat(8)}Z`);
    fill(g, awningDark, "M-35 -65.4L-24 -74H24L35 -65.4Z");
  };
  /**
   * She has her back to us: something still has to be tied up. `reveals` is how much of her face one sees over her shoulder, `side` where it
   * looks, and `round` how far all of her has turned to whoever is there.
   */
  const florist = (g: Pen, { ties, reveals, side, round, down, smile, lift, open, isReaching }: Florist) => {
    for (const s of isReaching ? [-1] : [-1, 1]) line(g, blouse, 5, `M${s * 7} -36Q${s * (14 + ties)} -31 ${s * (8 + 2 * ties)} -25`);
    fill(g, blouse, "M-9.4 -22C-10.6 -32 -9 -38.6 -5 -40.4H5C9 -38.6 10.6 -32 9.4 -22Z");
    // The bow of her apron, or its front.
    line(g, white, 1.2, "M-4.6 -40L-3.4 -30M4.6 -40L3.4 -30");
    if (round < 1) at(g, -10 * round, 0, 0, 1, () => {
      g.scale(1 - round, 1);
      line(g, white, 1.2, "M-9.6 -29H9.6");
      fill(g, white, "M0 -29L-5 -32V-26.4ZM0 -29L5 -32V-26.4ZM-.4 -29L-3 -22.6H-1L.6 -28L1.6 -22.6H3.4L1 -29Z");
    });
    if (round > 0) fill(g, white, `M${9.4 - 15 * round} -33H6.4L9.4 -22H${9.4 - 18.8 * round}Z`);
    at(g, 0, -47 + 0.5 * down, 0.05 * ties, 1, () => {
      oval(g, hair, 0, -1.4, 9.8, 9.4);
      face(g, hers, hair, { turn: side * reveals, down, open, smile, lift });
      // As long as she looks away one sees her ears and her neck under the hair she has put up; it goes to the back when she turns her head.
      const [hidden, to] = [1 - reveals, 9.6 - 18 * reveals];
      if (hidden > 0) {
        g.save();
        g.beginPath();
        g.rect(-14, 0, 14 + to, 14);
        g.clip();
        oval(g, hers.skin, 0, 0, 8.6, 8.9);
        fill(g, hers.skin, "M-4 5H4L5 11H-5Z");
        line(g, hers.shade, 0.7, "M-3.6 8.6Q0 10 3.6 8.6");
        g.restore();
      }
      fill(g, hair, `M0 -11C-6 -11 -10.2 -7 -10 -1C-9.8 3 ${-8 + hidden} ${4 - hidden} ${-7 + 2 * hidden} ${5 - 0.6 * hidden}Q${(to - 7) / 2} ${5 + 2.4 * hidden} ${Math.min(to, 4 + 1 * hidden + 2 * reveals)} ${3 + 1.4 * hidden}Q${to + 1} 1 ${to} -4.4Q2 -7.6 8.8 -4.4C9 -8.4 6 -11 0 -11Z`);
      for (const x of [-9.2, 9.2]) if (hidden > 0.6) oval(g, hers.ear, x, 1, 1.7, 2.4);
      line(g, hairDark, 0.6, reveals < 0.3 ? "M-6.6 -1Q-5.4 -3 -3.6 -3M6.6 -1Q5.4 -3 3.6 -3M-2.4 4.4Q-2.4 2 -1.4 .4M2.4 4.4Q2.4 2 1.4 .4" : "");
      const [bx, by] = [-8.8 * side * reveals * (1 - round), -3 - 8 * round];
      oval(g, hairDark, bx, by, 4.5, 4);
      oval(g, hair, bx, by - 0.5, 3.6, 3.1);
      line(g, hairDark, 0.6, `M${bx - 2} ${by + 0.4}Q${bx - 1} ${by - 2.4} ${bx + 1.4} ${by - 2}M${bx - 0.4} ${by + 1.2}Q${bx + 1.9} ${by + 0.9} ${bx + 2} ${by - 0.8}`);
    });
  };
  const purse = (g: Pen) => {
    line(g, pick("#b98a3c", "#a68340"), 0.9, "M-3 2Q0 -2.4 3 2");
    fill(g, ink(0.9, 0.7, [72, 108, 176]), "M-4 2.4H4C6 6 5 10 0 10C-5 10 -6 6 -4 2.4Z");
    fill(g, brass, "M-4.4 1.4H4.4V3H-4.4Z");
    oval(g, brass, 0, 1.2, 1.1);
  };
  /** The last one of all, the only red here, its stem's end at 0, 0. */
  const last = (g: Pen) => {
    line(g, stem, 1.4, "M0 0V-13");
    leaflet(g, 0, -7, -0.5, 5.4, 1);
    rose(g, 0, -15.6, 5.2, 0.4);
  };
  /** A dachshund, 45 long, its front paws at 0, 0, its nose to the left, and what it has in its mouth. */
  const dachshund = (g: Pen, { x, walks, wags, up, paw, worry, open, brings }: Dog) => {
    const step = (late: number) => 0.62 * walks * Math.sin(x / 4.4 + late);
    const leg = (hip: number, colour: string, late: number, lifted = 0) => at(g, hip, -8, step(late) + 0.9 * lifted, 1, () => {
      line(g, colour, 4.2, "M0 0V6.2");
      oval(g, colour === fur ? tan : furDark, -0.9, 7, 3, 1.6);
    });
    leg(8.6, furDark, 1.6);
    leg(34, furDark, 4.7);
    at(g, 0, -0.8 * walks * Math.abs(Math.sin(x / 4.4)), 0, 1, () => {
      line(g, fur, 2.6, `M37 -13Q43 -15 ${45 + wags} ${-21.4 + Math.abs(wags) * 0.4}`);
      fill(g, fur, "M0 -7C-2 -15 3 -18.4 9 -17.4H30C37 -17.4 40.4 -13 39.4 -7.6C38.8 -4 34 -4.2 30 -5H8C4 -4.4 .8 -4.4 0 -7Z");
      leg(30.8, fur, 3.1);
      leg(4.4, fur, 0, paw);
      line(g, fur, 9, "M5 -13L.4 -23");
      line(g, ink(0.9, 0.62, [72, 108, 176]), 2, "M-3.4 -17.6Q1 -14.4 6 -17.4");
      at(g, 0, -26, 0.36 * up, 1, () => {
        oval(g, fur, 0, 0, 7, 6.4);
        if (brings === "rose") at(g, -5, 6.4, -1.25, 1, () => last(g));
        fill(g, fur, "M-3 -4.6L-13.4 -.6Q-15.4 .6 -14.4 2.6Q-13 4 -8 4L-1 5.6Z");
        fill(g, tan, "M-13.8 1.6Q-13 4 -8 4L-2 5.4Q-5 1.8 -13.8 1.6Z");
        oval(g, dark, -14, -0.2, 1.7, 1.4);
        if (brings === "purse") at(g, -9.4, 3.4, -0.36 * up + 0.04 * wags, 1, () => purse(g));
        eyes(g, [[-3.6, -1.4 + 0.5 * worry]], 1.5, open, dark);
        line(g, furDark, 0.9, `M-5.6 ${-4.2 - 0.4 * worry}L-2.6 ${-4.8 + 0.8 * worry}`);
        at(g, 2.6, -4, 0.1 + 0.14 * worry + 0.03 * wags - 0.16 * walks * Math.abs(Math.sin(x / 4.4)), 1, () => fill(g, furDark, "M-2.4 0C1 -2.6 5 -.6 6 4C6.8 9 5 13 2 13C-1.4 12.6 -2.6 5 -2.4 0Z"));
      });
    });
  };

  return {
    nothingFalls: UNDER_THE_AWNING,
    beside: {
      view: (g) => {
        behind(g, () => {
          houses(g, HOUSES, AT_HOME);
          fill(g, pale, `M${CHURCH - 12} 0V-64H${CHURCH + 12}V0ZM${CHURCH + 12} 0V-28H${CHURCH + 50}V0Z`);
          fill(g, near, `M${CHURCH - 15} -64L${CHURCH} -88L${CHURCH + 15} -64ZM${CHURCH - 3.4} -50a3.4 3.4 0 0 1 6.8 0v7h-6.8ZM${CHURCH + 12} -28L${CHURCH + 18} -40H${CHURCH + 46}L${CHURCH + 54} -28Z`);
        });
        ground(g);
        shed(g, STALL, -42, 53, 0.34);
        at(g, STALL, 0, 0, 1, () => stall(g));
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        // Three jackdaws go round the spire.
        for (let i = 0; i < 3; i++) {
          const a = (t / 60) * TAU * 4 + i * 1.1;
          const [x, y, beats] = [CHURCH + (21 + 3 * i) * Math.cos(a), -76 - 4 * i + 3 * Math.sin(a), 1.4 + 1.4 * Math.sin(t * TAU * 1.5 + i)];
          if (Math.sin(a) > -0.2 || Math.abs(x - CHURCH) > 12) line(g, near, 1.1, `M${x - 3} ${y - beats}Q${x - 1} ${y - 0.6} ${x} ${y}Q${x + 1} ${y - 0.6} ${x + 3} ${y - beats}`);
        }
        const x = dogAt(t);
        const walks = t > LEAVES && t < HERE ? Math.min(smooth((t - LEAVES) / 0.6), smooth((HERE - t) / 0.7)) : 0;
        const [asks, over, again] = [momentOf(t, [ASKS], 5, 0.5), momentOf(t, [OVER_IT], 2.6, 0.7), momentOf(t, [ASKS_AGAIN], 4, 0.5)];
        const round = smooth((t - SEES) / 0.8) * (1 - smooth((t - BACK) / 0.8));
        const stoops = momentOf(t, [STOOPS], NEW - STOOPS - 2.6, 1);
        // She looks after it until it is out of sight.
        const after = smooth((t - LEAVES) / 0.5) * (1 - smooth((t - GONE) / 0.8));
        const follows = t > LEAVES && t < GONE + 0.8 ? Math.max(-1, Math.min(1, (x - 5) / 44)) : 1;
        const side = t > GONE - 0.5 && t < BACK ? -1 + 1.7 * smooth((t - GONE) / 2) : follows;
        const petalFalls = Math.min(1, Math.max(0, (t - FALLS) / 2.4));
        const watches = momentOf(t, [FALLS + 0.3], 2.6, 0.7);
        const happy = momentOf(t, [GIVES - 0.2], COMES - GIVES, 0.4);
        const hand = handAt(t);
        const isReaching = (t > SEES + 1.2 && t < GIVES + 1.6) || (t > STOOPS && t < BACK);
        const steps = STEPS * smooth((t - SEES - 1.2) / 1.1) * (1 - smooth((t - GIVES - 0.4) / 1.2));
        at(g, FLORIST + steps, 4.4 + 13 * stoops, 0, 1, () => florist(g, { ties: (0.5 + 0.5 * often(24)) * (1 - Math.max(over, round)), reveals: Math.max(0.9 * over, round), side, round, down: round * (1 - 0.6 * after), smile: 0.9 + 0.7 * round, lift: 0.8 * over + 1.2 * momentOf(t, [SEES + 0.5], 1.6, 0.3), open: blinks(t, 17), isReaching }));
        /** The arm that is doing something. It comes up from behind the counter and goes down there again. */
        const reaches = () => {
          const shoulder: Place = [FLORIST + steps + 7, -31.6 + 13 * stoops];
          const wrist: Place = [hand[0] - 1.6 * smooth((AT_REST[1] - hand[1]) / 4), hand[1] + 1.4 * smooth((AT_REST[1] - hand[1]) / 4)];
          const sleeve = `M${shoulder}L${elbow(shoulder, wrist, ARM, [0, 1])}L${wrist}`;
          // The elbow stays low, behind the counter, and the sleeve has an edge, for it lies on a blouse of its own colour.
          line(g, blouseDark, 6.2, sleeve);
          line(g, blouse, 5, sleeve);
          oval(g, hers.skin, hand[0], hand[1], 2.6);
        };
        if (t > STOOPS + 1 && t < NEW) at(g, hand[0], hand[1] + 7.4, 0, 1, () => last(g));
        if (isReaching) reaches();
        at(g, STALL, 0, 0, 1, () => {
          front(g);
          bucket(g, -21, () => mimosa(g));
          bucket(g, -6);
        });
        if (t < TAKES || t >= NEW) at(g, GLASS.x, GLASS.y, 0.02 * often(8), 1, () => last(g));
        fill(g, pick("rgba(150,186,210,.5)", "rgba(190,196,206,.3)"), `M${GLASS.x - 3.2} -34H${GLASS.x + 3.2}L${GLASS.x + 2.6} -25.6H${GLASS.x - 2.6}Z`);
        line(g, edge, 0.4, `M${GLASS.x - 3.2} -34L${GLASS.x - 2.6} -25.6H${GLASS.x + 2.6}L${GLASS.x + 3.2} -34`);
        // One petal less.
        if (petalFalls > 0 && petalFalls < 1) at(g, GLASS.x + 2 + 5 * Math.sin(petalFalls * Math.PI) + 1.6 * Math.sin(petalFalls * 9), GLASS.y - 15 + 41 * petalFalls ** 1.3, 0.6 + 1.4 * Math.sin(petalFalls * 7), 1, () => {
          g.globalAlpha = smooth(petalFalls / 0.08) * (1 - smooth((petalFalls - 0.94) / 0.06));
          fill(g, petal, "M-2.8 0C-2.4 -2.8 2.4 -2.8 2.8 0C1.8 2 -1.8 2 -2.8 0Z");
          g.globalAlpha = 1;
        });
        const brings = t < PURSE || t > COMES ? "purse" : t > GIVES ? "rose" : undefined;
        const asked = Math.max(asks, again);
        const dog: Dog = {
          x, walks, brings, open: blinks(t, 15),
          wags: (1 + 1.4 * asked) * often(72) * (1 - happy) + 3 * happy * often(150),
          up: 0.75 - 1.15 * watches * smooth(petalFalls / 0.7) + 0.1 * often(6) - 0.25 * walks,
          paw: asked * (0.85 + 0.15 * Math.sin(t * TAU * 1.2)),
          worry: Math.max(watches, 0.6 * asked) * (1 - happy),
        };
        if (x < 250) at(g, x, 0, 0, 1, () => dachshund(g, dog));
        if (isReaching) {
          g.save();
          g.clip(new Path2D(OVER_THE_COUNTER));
          // The purse she puts away under the counter.
          if (t > PURSE && t < PAID + 0.6) at(g, hand[0], hand[1] + 1, 0, 1, () => purse(g));
          // On its way the rose lies down, so that it fits between the teeth.
          if (t >= TAKES && t < GIVES) {
            const lies = smooth((t - TAKES - 0.6) / (GIVES - TAKES - 0.6));
            at(g, hand[0] + 5 * lies, hand[1] + 7.4 - 6 * lies, -1.1 * lies, 1, () => last(g));
          }
          reaches();
          g.restore();
        }
      },
    },
  };
};
