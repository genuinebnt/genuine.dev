import { type Look, type Pen } from "../../look";
import { at, dayOrNight, fill, line } from "../../pen";
import { eyes } from "../../small";

/** The face of a bird, 20 wide round 0, 0: how far its eyes are open, and where it is turned to, each from -1 to 1. */
export type BirdFace = (g: Pen, open: number, to?: readonly [x: number, y: number]) => void;

/** Four birds that stay for the winter, each seen from the front as a round face. */
export function birdFaces(look: Look) {
  const pick = dayOrNight(look);
  const [ink, beak, white] = [pick("#1f2433", "#0f131c"), pick("#5a6074", "#4a5066"), pick("#fdfbf4", "#dcdfe8")];
  const cap = pick("#4a5470", "#4a5370");
  const round = "M-10 0 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0";
  const whole = new Path2D(round);

  /** What is at the front of a face goes further to the side than the colours round it, and so the head turns. */
  const face = (ground: string, colours: (g: Pen) => void, [x, y]: readonly [number, number], front: (g: Pen) => void) => (g: Pen) => {
    fill(g, ground, round);
    g.save();
    g.clip(whole);
    g.translate(x * 1.6, y * 1.2);
    colours(g);
    g.restore();
    at(g, x * 3, y * 2, 0, 1, () => front(g));
  };
  const twoEyes = (g: Pen, open: number, y = -1.4, x = 4.6) => eyes(g, [[-x, y], [x, y]], 1.7, open, ink);

  const blueTit: BirdFace = (g, open, to = [0, 0]) => face(pick("#ecca55", "#d6b856"), () => {
    fill(g, white, "M-10 5 V-12 H10 V5 Q0 10 -10 5 Z");
    fill(g, pick("#4a86c5", "#6a9ad2"), "M-12 -5 V-14 H12 V-5 C5 -7 -5 -7 -12 -5 Z");
    line(g, pick("#3f5a88", "#40598a"), 2, "M-13 -.4 Q-4.6 -1.8 0 -.4 Q4.6 -1.8 13 -.4");
  }, to, () => {
    twoEyes(g, open);
    fill(g, beak, "M-1.8 .4 H1.8 L0 4.2 Z");
  })(g);
  const bullfinch: BirdFace = (g, open, to = [0, 0]) => face(pick("#df7a6c", "#cc7468"), () => {
    fill(g, cap, "M-13 -2 V-14 H13 V-2 C7 .4 4.4 -.6 3.6 3 Q0 6.4 -3.6 3 C-4.4 -.6 -7 .4 -13 -2 Z");
  }, to, () => {
    eyes(g, [[-4.6, -2.6], [4.6, -2.6]], 1.6, open, "#10131c", pick("#aab4cc", "#98a2bc"));
    fill(g, pick("#7a839c", "#7f88a2"), "M-2.8 .2 Q0 -1.6 2.8 .2 Q2 3.8 0 4.4 Q-2 3.8 -2.8 .2 Z");
  })(g);
  const goldfinch: BirdFace = (g, open, to = [0, 0]) => face(white, () => {
    fill(g, pick("#c8414a", "#bb4a52"), "M-6.8 -1.4 C-7 -8 7 -8 6.8 -1.4 C6.4 3.4 3.4 6.4 0 6.4 C-3.4 6.4 -6.4 3.4 -6.8 -1.4 Z");
    fill(g, cap, "M-12 -6 V-14 H12 V-6 Q0 -4.4 -12 -6 Z");
  }, to, () => {
    twoEyes(g, open, -1.8, 4);
    fill(g, pick("#ecd2b0", "#d2bc9e"), "M-2 -.2 H2 L0 5.4 Z");
  })(g);
  /** Nothing but white fluff, with eyebrows. */
  const longTail: BirdFace = (g, open, to = [0, 0]) => face(white, () => {
    fill(g, pick("#d9a6a2", "#a97c7c"), "M-9 7 Q0 9.4 9 7 V13 H-9 Z");
  }, to, () => {
    line(g, cap, 2.2, "M-8 -4.4 Q-5.6 -7.4 -3.2 -7.8 M8 -4.4 Q5.6 -7.4 3.2 -7.8");
    twoEyes(g, open, -0.6, 4.2);
    fill(g, beak, "M-1.4 1 H1.4 L0 3.6 Z");
  })(g);
  return { blueTit, bullfinch, goldfinch, longTail };
}
