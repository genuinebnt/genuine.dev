import { smooth, type Pen } from "./look";
import { oval } from "./oval";
import { at, fill, line } from "./pen";
import { eyes } from "./small";

export type Place = readonly [x: number, y: number];
/** From one place to another, `k` of the way. */
export const mix = (a: Place, b: Place, k: number): Place => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
/** Five skins, each with its shade and what is a little redder on it. */
export type Skin = { skin: string; shade: string; blush: string };
type Hair = "fringe" | "bunches" | "short" | "crop" | "bald" | "bob" | "bun" | "perm" | "tail" | "hat" | "kerchief";
/** `hangs` is the shoulder over which a tail lies as long as the face is to the front: the left one in the picture, -1, unless somebody mostly looks to the left. */
export type Head = { skin: Skin; hair: Hair; ink: string; glasses?: string; whiskers?: string; beard?: string; hangs?: 1 | -1 };
/** `gaze` is where the face turns to, each from -1 to 1. `laughs` goes from a small smile, 0, to a mouth wide open, 1; `says` makes it round. */
export type Mood = { gaze?: Place; open?: number; laughs?: number; says?: number; brows?: number; isMerry?: boolean; fullCheek?: number };

/** The people of the quiet pictures: heads with few strokes, about 19 high, their chin at 0, 0, and sleeves with a hand. */
export function people(pick: (day: string, night: string) => string) {
  const [dark, mouthInk] = [pick("#3a2c30", "#211a20"), pick("#b2544a", "#93453f")];
  const skins = {
    fair: { skin: pick("#f2cbad", "#dfb99b"), shade: pick("#dfae8e", "#bd977e"), blush: pick("rgba(230,110,96,.36)", "rgba(218,100,90,.34)") },
    warm: { skin: pick("#ecc09f", "#d9ad8f"), shade: pick("#d9a583", "#b98f76"), blush: pick("rgba(226,104,90,.36)", "rgba(214,96,86,.34)") },
    tan: { skin: pick("#dba883", "#c4926f"), shade: pick("#c48d68", "#a57759"), blush: pick("rgba(206,88,70,.36)", "rgba(196,80,66,.34)") },
    brown: { skin: pick("#b07c58", "#9c6f51"), shade: pick("#966545", "#835a41"), blush: pick("rgba(178,70,56,.34)", "rgba(172,68,56,.34)") },
    dark: { skin: pick("#8a5c42", "#7c5440"), shade: pick("#734a34", "#674535"), blush: pick("rgba(168,60,56,.34)", "rgba(164,60,56,.32)") },
  } satisfies Record<string, Skin>;

  /** The whole crown under what is combed over it: without it the page looks through at the temple as soon as a head turns. */
  const crown: Partial<Record<Hair, string>> = {
    fringe: "M-9.2 -9.6 C-10.6 -21 10.6 -21 9.2 -9.6 Z",
    bunches: "M-9.2 -9.6 C-10.6 -21 10.6 -21 9.2 -9.6 Z",
    short: "M-9.3 -8.4 C-11.4 -21.8 11.4 -22 9.3 -8.4 Z",
    crop: "M-9 -9.6 C-9.8 -20 9.8 -20 9 -9.6 Z",
    bun: "M-9.2 -8 C-11 -21.4 11 -21.4 9.2 -8 Z",
    tail: "M-9.3 -8 C-11 -21.4 11 -21.4 9.3 -8 Z",
  };
  const curls = (g: Pen, ink: string, places: readonly Place[], r: number) => places.forEach(([x, y]) => oval(g, ink, x, y, r));
  /** What of the hair is behind the head, and what lies on it. `x` is how far the face has turned. */
  const behind: Partial<Record<Hair, (g: Pen, ink: string, x: number, hangs: 1 | -1) => void>> = {
    bunches: (g, ink, x) => {
      for (const side of [-1, 1]) {
        oval(g, ink, side * 9.6 - x * 0.5, -17.4, 3.8, 4);
        line(g, pick("#d8402f", "#c4473a"), 2, `M${side * 7.4 - x * 0.5 - 1.2} -16.4 l${side * 1.6 + 1.2} 2.2`);
      }
    },
    bob: (g, ink) => fill(g, ink, "M-10.4 -9 C-12 -22.4 12 -22.4 10.4 -9 L11 -1.4 Q8 1.4 5.6 .4 L-5.6 .4 Q-8 1.4 -11 -1.4 Z"),
    bun: (g, ink, x) => oval(g, ink, -x * 2.4, -19.6 + Math.abs(x) * 0.9, 4.6, 4.3),
    perm: (g, ink) => curls(g, ink, [[-9.6, -7], [-10.8, -11.6], [-8.8, -16.4], [9.6, -7], [10.8, -11.6], [8.8, -16.4], [-4.4, -19.4], [4.4, -19.4]], 3.9),
    tail: (g, ink, x, hangs) => {
      // Tied at the back, it sticks out behind a head that is turned; as the face comes to the front it lies down over its shoulder, and behind the neck it gets to the other side.
      const away = -x * hangs;
      const sticksOut = away > 0 ? smooth(away / 1.8) : smooth((-away - 0.9) / 0.9);
      const far = Math.max(Math.abs(x), 1.8) * (x < 0 ? 1 : -1);
      const between = (lies: Place, out: Place) => mix([hangs * lies[0], lies[1]], out, sticksOut);
      fill(g, ink, `M${between([4, -14], [far * 2, -17])} C${between([9, -15], [far * 5 - 3, -20])} ${between([12, -6], [far * 5.4, -10])} ${between([11, 1], [far * 4.6, -1])} C${between([10, 5.4], [far * 3.6, 1])} ${between([7.4, 6.2], [far * 2.6, -1])} ${between([5, -2], [far * 2.4, -6])} Z`);
    },
  };
  const upon: Partial<Record<Hair, (g: Pen, ink: string, x: number) => void>> = {
    fringe: (g, ink, x) => fill(g, ink, `M-9.2 -9.6 C-10.6 -21 10.6 -21 9.2 -9.6 Q8.6 -13 ${6 + x * 0.4} -13.6 Q${x * 0.5} -11.8 ${-6 + x * 0.4} -13.6 Q-8.6 -13 -9.2 -9.6 Z M-1 -17.4 Q0 -21.4 3 -21 Q1.6 -19.4 2 -17.4 Z`),
    bunches: (g, ink, x) => fill(g, ink, `M-9.2 -9.6 C-10.6 -21 10.6 -21 9.2 -9.6 Q8.6 -13 ${6 + x * 0.4} -13.8 Q${x * 0.5} -12.4 ${-6 + x * 0.4} -13.8 Q-8.6 -13 -9.2 -9.6 Z`),
    short: (g, ink, x) => fill(g, ink, `M-9.3 -8.4 C-11.4 -21.8 11.4 -22 9.3 -8.4 L8.2 -10 Q8.4 -13.6 ${5 + x * 0.4} -14.8 Q${1 + x * 0.4} -13.6 ${-5 + x * 0.4} -15.6 Q-8.2 -13.6 -8.2 -10 Z`),
    crop: (g, ink, x) => fill(g, ink, `M-9 -9.4 C-9.8 -20 9.8 -20 9 -9.4 Q8.4 -13.4 ${5.6 + x * 0.4} -15 Q${x * 0.5} -15.8 ${-5.6 + x * 0.4} -15 Q-8.4 -13.4 -9 -9.4 Z`),
    bald: (g, ink, x) => {
      for (const side of [-1, 1]) oval(g, ink, side * 9 - x * 0.45, -10.4, 2.2, 3.8, side * 0.16);
      line(g, ink, 0.9, `M${-5.6 - x * 0.4} -15.6 q4 -2.4 8.4 -1.4 M${-6 - x * 0.4} -13.4 q3 -2 6 -1.6`);
    },
    bob: (g, ink, x) => fill(g, ink, `M-9.6 -5.4 C-11.4 -21.6 11.4 -21.6 9.6 -5.4 Q9.6 -12 ${5 + x * 0.5} -14.6 Q${-1 + x * 0.5} -11.8 ${-6 + x * 0.5} -12.4 Q-9.2 -11 -9.6 -5.4 Z`),
    bun: (g, ink, x) => fill(g, ink, `M-9.2 -8 C-11 -21.4 11 -21.4 9.2 -8 Q8.6 -13.4 ${x * 0.9} -15.8 Q-8.6 -13.4 -9.2 -8 Z`),
    perm: (g, ink, x) => curls(g, ink, [[-7.2 + x * 0.3, -14.6], [-2.6 + x * 0.4, -16.4], [2.6 + x * 0.4, -16.4], [7.2 + x * 0.3, -14.6]], 3.4),
    tail: (g, ink, x) => fill(g, ink, `M-9.3 -8 C-11 -21.4 11 -21.4 9.3 -8 Q8.8 -13 ${4 + x * 0.6} -14.8 Q${x * 0.6 - 2} -13.6 ${-5 + x * 0.5} -12.4 Q-8.6 -11.6 -9.3 -8 Z`),
  };

  /** A knitted hat, its `ink` the wool; what looks out under it is dark. */
  upon.hat = (g, ink, x) => {
    fill(g, pick("#3a3038", "#4a4250"), `M-8.9 -9.4 L-8.6 -14 H8.6 L8.9 -9.4 Q8 -12 ${5 + x * 0.5} -12.4 H${-5 + x * 0.5} Q-8 -12 -8.9 -9.4 Z`);
    oval(g, pick("#f3e4c8", "#d6cbbb"), -x * 0.5, -23.4, 3.4, 3.2);
    fill(g, ink, "M-9.4 -13 C-10 -24.6 10 -24.6 9.4 -13 Z");
    line(g, pick("#f3e4c8", "#d6cbbb"), 3.2, "M-8.4 -13.4 Q0 -14.8 8.4 -13.4");
  };

  /** A cloth round the hair, knotted on the top of the head; its `ink` is the cloth. */
  upon.kerchief = (g, ink, x) => {
    fill(g, pick("#5a3d34", "#5f463e"), `M-9 -8.6 L-8.4 -14 H8.4 L9 -8.6 Q8 -12.6 ${3 + x * 0.6} -13.8 Q-6 -13 -9 -8.6 Z`);
    fill(g, ink, "M-9.4 -12.4 C-10.4 -22.6 10.4 -22.6 9.4 -12.4 Q0 -16.6 -9.4 -12.4 Z");
    fill(g, ink, `M${-x * 0.5} -19 C-6 -26 -7 -20 ${-x * 0.5} -18.6 C6 -20 7 -26 ${-x * 0.5} -19 Z`);
  };

  const head = (g: Pen, { skin: { skin, shade, blush }, hair, ink, glasses, whiskers, beard, hangs = -1 }: Head, { gaze = [0, 0], open = 1, laughs = 0, says = 0, brows = 0, isMerry = false, fullCheek = 0 }: Mood = {}) => {
    const [x, y] = [3 * gaze[0], 1.7 * gaze[1]];
    behind[hair]?.(g, ink, x, hangs);
    fill(g, shade, "M-3 -3 h6 v5 q-3 2 -6 0 Z");
    if (crown[hair]) fill(g, ink, crown[hair]);
    for (const side of [-1, 1]) oval(g, skin, side * 8.8 - x * 0.34, -8.4 - y * 0.3, 1.8, 2.3);
    const face = `M-8.8 -9 C-9 ${hair === "bald" ? "-21.4 9 -21.4" : "-18.6 9 -18.6"} 8.8 -9 C8.8 -2.8 4.6 .4 0 .4 C-4.6 .4 -8.8 -2.8 -8.8 -9 Z`;
    fill(g, skin, face);
    if (fullCheek) oval(g, skin, x * 0.6 + 5.4, -4, 3.4 + fullCheek, 3 + fullCheek * 0.6);
    if (beard) fill(g, beard, `M-9.2 -9 Q-7.6 -6.6 ${-4.6 + x * 0.8} -6 Q${x} -7.6 ${4.6 + x * 0.8} -6 Q7.6 -6.6 9.2 -9 C10 1 5 4.6 ${x * 0.5} 4.6 C-5 4.6 -10 1 -9.2 -9 Z`);
    upon[hair]?.(g, ink, x);
    // The red of the cheek that is turned away ends where the face ends.
    g.save();
    g.clip(new Path2D(face));
    for (const side of [-1, 1]) oval(g, blush, side * 5.2 + x * 0.4, y - 4.6, 2, 1.4);
    g.restore();
    at(g, x, y, 0, 1, () => {
      const sights = [-3.6 + x * 0.12, 3.6 - x * 0.12] as const;
      if (isMerry) line(g, dark, 1.15, sights.map((eye) => `M${eye - 1.7} -7.4 q1.7 -2.2 3.4 0`).join(" "));
      else {
        // On dark skin one sees what is white in them.
        if (skin === skins.dark.skin) for (const eye of sights) oval(g, "#f3ebe2", eye, -7.8, 2.3, 2.4 * open);
        eyes(g, sights.map((eye) => [eye, -7.8] as const), 1.5, open, dark);
      }
      if (glasses) line(g, glasses, 0.7, `${sights.map((eye) => `M${eye - 2.7} -7.8 a2.7 2.6 0 1 0 5.4 0 a2.7 2.6 0 1 0 -5.4 0`).join(" ")} M${sights[0] + 2.7} -8.2 H${sights[1] - 2.7}`);
      line(g, whiskers ?? (hair === "hat" || hair === "kerchief" ? dark : ink), whiskers ? 1.3 : 0.8, `M${sights[0] - 1.5} ${-11 - brows} q1.4 -.8 2.8 -.2 M${sights[1] + 1.5} ${-11 - brows} q-1.4 -.8 -2.8 -.2`);
      if (says > 0.05) oval(g, mouthInk, 0, -2.8, 1.5 + 0.4 * says, 0.7 + 1.6 * says);
      else if (laughs > 0.1) fill(g, mouthInk, `M-3 -4 Q0 -3.4 3 -4 Q2.6 ${-3.6 + 3.4 * laughs} 0 ${-3.6 + 3.4 * laughs} Q-2.6 ${-3.6 + 3.4 * laughs} -3 -4 Z`);
      else line(g, mouthInk, 1, "M-2.2 -3.6 q2.2 2 4.4 0");
      if (whiskers) line(g, whiskers, 1.9, "M-.6 -5 Q-2.4 -5.2 -4 -3.4 M.6 -5 Q2.4 -5.2 4 -3.4");
    });
  };
  /** A sleeve over an elbow to a hand. */
  const arm = (g: Pen, ink: string, wide: number, { skin }: Skin, [sx, sy]: Place, [ex, ey]: Place, [hx, hy]: Place) => {
    const far = Math.hypot(hx - ex, hy - ey) || 1;
    line(g, ink, wide, `M${sx} ${sy} L${ex} ${ey} L${hx - ((hx - ex) / far) * 4} ${hy - ((hy - ey) / far) * 4}`);
    oval(g, skin, hx, hy, 2.7);
  };
  return { skins, head, arm, dark, mouthInk };
}
