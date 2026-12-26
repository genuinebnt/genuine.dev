import type { Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place, Skin } from "../../people";
import type { QuietRoom } from "./quietRoom";

type Hair = "plait" | "curly" | "bun" | "bald" | "wild" | "bob" | "parted" | "furHat" | "scarf" | "cap" | "crop" | "afro";
export type Reader = {
  skin: Skin; hair: Hair; ink: string;
  /** The colour of a hat, a cap or a scarf, and of what is on it. */
  hat?: string; band?: string;
  glasses?: "round" | "half"; frame?: string; moustache?: string; beard?: string; brows?: string; freckles?: boolean; isYoung?: boolean;
};
/**
 * What a face does: turned to the left (-1) or to the right (1), where its eyes look, each from -1 to 1, how far they are open, how high the brows are, how much it smiles, how wide it laughs,
 * how round the mouth is, how full the cheeks are and how red. `isMerry` shuts the eyes with laughing, `tears` is how many of them run.
 */
export type Face = { turn?: number; gaze?: Place; open?: number; brows?: number; frown?: number; smile?: number; laughs?: number; says?: number; cheeks?: number; blush?: number; isMerry?: boolean; tears?: number };

/** The people of the library, who are longer in the face than others and have noses one can put glasses on. Their heads are 23 high, the middle of them at 0, 0. */
export function readers(room: QuietRoom) {
  const { inked, inside, round, rim, soft, dark, mouthInk, white, pick } = room;
  const frame = pick("#5b4a4c", "#2c2428");
  const tear = pick("#8cc4e0", "#9cc6dc");

  const lidded = (g: Pen, x: number, y: number, rx: number, ry: number, open: number, [gx, gy]: Place, skin: Skin, isMerry: boolean) => {
    if (isMerry) return line(g, dark, 1.1, `M${x - rx} ${y + 0.8}q${rx} ${-ry * 1.3} ${rx * 2} 0`);
    if (open < 0.16) return line(g, dark, 0.9, `M${x - rx} ${y + 0.2}q${rx} ${ry * 0.7} ${rx * 2} 0`);
    const shape = `M${x - rx} ${y}A${rx} ${ry} 0 0 1 ${x + rx} ${y}A${rx} ${ry} 0 0 1 ${x - rx} ${y}Z`;
    fill(g, white, shape);
    inside(g, shape, () => {
      oval(g, dark, x + gx * rx * 0.5, y + gy * ry * 0.5, rx * 0.62, ry * 0.58);
      oval(g, "#ffffff", x + gx * rx * 0.5 + 0.35, y + gy * ry * 0.5 - 0.5, 0.36);
      if (open < 0.98) { fill(g, skin.skin, `M${x - rx - 1} ${y - ry - 1}H${x + rx + 1}V${y - ry + 2 * ry * (1 - open)}Q${x} ${y - ry + 2 * ry * (1 - open) + 0.7} ${x - rx - 1} ${y - ry + 2 * ry * (1 - open)}Z`); }
    });
    line(g, rim, 0.55, shape);
    if (open < 0.98) line(g, rim, 0.8, `M${x - rx} ${y - ry + 2 * ry * (1 - open)}Q${x} ${y - ry + 2 * ry * (1 - open) + 0.7} ${x + rx} ${y - ry + 2 * ry * (1 - open)}`);
  };

  // ── From the front ──
  const behind: Partial<Record<Hair, (g: Pen, who: Reader, x: number) => void>> = {
    bob: (g, { ink }) => inked(g, ink, "M-8.6 -3C-11 -16 11 -16 8.6 -3L10 7.4Q7 9.6 4 8H-4Q-7 9.6 -10 7.4Z", 0.8),
    bun: (g, { ink }, x) => inked(g, ink, `M${-5 - x * 0.7} -11C${-8 - x * 0.7} -19.6 ${8 - x * 0.7} -19.6 ${5 - x * 0.7} -11Z`, 0.8),
    wild: (g, { ink }) => inked(g, ink, "M-7 6L-12.4 7.4L-10.4 3L-14 .4L-10.8 -2.6L-13.6 -7.4L-9.4 -8.6L-10 -14L-5 -12.6L-2.6 -17L1 -13.4L5.4 -16.6L6.6 -12L11.6 -12.6L10 -7.6L14 -5L10.8 -1.4L13 3L9.6 4L10 7.6L7 6Z", 0.8),
    afro: (g, { ink }) => inked(g, ink, "M-7 5C-12 5 -12.6 0 -11 -2C-14 -5 -12.4 -10 -9 -10.4C-9 -15 -4 -17 -1 -15C2 -17.6 7.4 -15.6 8 -11.4C12 -11 13.6 -6 11 -2.6C13 0 12 5 7 5Z", 0.8),
    scarf: (g, { hat = "" }) => inked(g, hat, "M-9 -2C-11.4 -17 11.4 -17 9 -2C9.6 5 9 9 12 13.6Q0 18 -12 13.6C-9 9 -9.6 5 -9 -2Z", 0.9),
    furHat: (g, { band = "" }) => { for (const side of [-1, 1]) inked(g, band, `M${side * 6.4} -5L${side * 10.4} -4.6Q${side * 11.4} 3 ${side * 9.4} 9.4Q${side * 7} 10.4 ${side * 6.4} 7Z`, 0.8); },
  };
  const upon: Record<Hair, (g: Pen, who: Reader, x: number) => void> = {
    bob: (g, { ink }, x) => inked(g, ink, `M-8.2 2C-10.6 -15.4 10.6 -15.4 8.2 2Q8 -4.4 ${4 + x * 0.4} -7.4Q${-3 + x * 0.4} -5.6 -6.6 -5Q-7.8 -2 -8.2 2Z`, 0.7),
    bun: (g, { ink }, x) => inked(g, ink, `M-8 -1.4C-9.6 -14.6 9.6 -14.6 8 -1.4Q7.2 -7.6 ${x * 0.8} -9.4Q-7.2 -7.6 -8 -1.4Z`, 0.7),
    plait: (g, { ink }, x) => inked(g, ink, `M-8 -1C-9.6 -14.8 9.6 -14.8 8 -1Q7 -7 ${3 + x * 0.6} -8.4Q-4 -6.4 -8 -1Z`, 0.7),
    curly: (g, { ink }, x) => inked(g, ink, `M-8 .6C-10.8 -.4 -10.8 -4.6 -8.6 -5.8C-10.6 -10 -6.4 -13.6 -3.4 -12C-1.4 -15.4 3.4 -14.8 4.4 -12C8.4 -13 10.6 -8.4 8.6 -5.8C10.8 -4.4 10.6 -.4 8 .6Q8.2 -4.6 ${5.6 + x * 0.3} -6.8Q${3 + x * 0.3} -8.6 ${1 + x * 0.3} -7Q${-2 + x * 0.3} -9 ${-4 + x * 0.3} -6.8Q-7.4 -6.6 -8 .6Z`, 0.7),
    crop: (g, { ink }, x) => inked(g, ink, `M-7.9 -2.6C-9.2 -14 9.2 -14 7.9 -2.6Q7.4 -7 ${5 + x * 0.4} -8.4Q${x * 0.6} -9.2 ${-5 + x * 0.4} -8.4Q-7.4 -7 -7.9 -2.6Z`, 0.7),
    parted: (g, { ink }, x) => inked(g, ink, `M-7.9 -1C-10.4 -15 9.8 -15.8 7.9 -1L7 -4.6Q6.4 -7.4 ${-2.6 + x * 0.4} -9.4Q-6.4 -7.4 -7 -4.6Z`, 0.7),
    wild: (g, { ink }, x) => inked(g, ink, `M-8 -.6L-9.8 -5L-7.6 -8.6L-7.8 -12L-4 -11.4L-1.6 -14.4L1.6 -11.8L5 -13.4L6.2 -9.8L9.4 -8.4L7.8 -4.6L8 -.6Q7 -5.4 ${4.4 + x * 0.4} -6.2L${2 + x * 0.4} -8.2L${-0.6 + x * 0.4} -6L${-3 + x * 0.4} -8L${-5 + x * 0.3} -5.6Q-7.4 -4.6 -8 -.6Z`, 0.7),
    afro: (g, { ink }, x) => inked(g, ink, `M-7.8 .6C-10 -5 -8.4 -12.6 0 -12.8C8.4 -12.6 10 -5 7.8 .6Q7.6 -6 ${4.4 + x * 0.4} -7.8Q${x * 0.5} -9 ${-4.4 + x * 0.4} -7.8Q-7.6 -6 -7.8 .6Z`, 0.7),
    bald: (g, { ink }, x) => { for (const side of [-1, 1]) inked(g, ink, `M${side * 7.2 - x * 0.3} -4.4Q${side * 11.6 - x * 0.3} -4.6 ${side * 11 - x * 0.3} .4Q${side * 10.6 - x * 0.3} 4.4 ${side * 7.4 - x * 0.3} 3.4Z`, 0.7); line(g, soft, 0.6, `M${-2.6 + x * 0.4} -10q2.4 -1 4.8 -.2`); },
    scarf: (g, { hat = "", band = "" }, x) => {
      inked(g, hat, `M-8.6 -1C-10.8 -16 10.8 -16 8.6 -1L8.4 6Q6 12 ${x * 0.3} 12.6Q-6 12 -8.4 6ZM${-6.4 + x * 0.3} -1.6C${-6.4 + x * 0.3} 6 ${-3.4 + x * 0.3} 9.8 ${x * 0.3} 9.8C${3.4 + x * 0.3} 9.8 ${6.4 + x * 0.3} 6 ${6.4 + x * 0.3} -1.6C${6 + x * 0.3} -9.4 ${-6 + x * 0.3} -9.4 ${-6.4 + x * 0.3} -1.6Z`, 0);
      line(g, rim, 0.7, `M${-6.4 + x * 0.3} -1.6C${-6.4 + x * 0.3} 6 ${-3.4 + x * 0.3} 9.8 ${x * 0.3} 9.8C${3.4 + x * 0.3} 9.8 ${6.4 + x * 0.3} 6 ${6.4 + x * 0.3} -1.6C${6 + x * 0.3} -9.4 ${-6 + x * 0.3} -9.4 ${-6.4 + x * 0.3} -1.6Z`);
      line(g, band, 0.9, `M-7.4 -5Q-5 -11.4 ${1 + x * 0.3} -11.6`);
    },
    furHat: (g, { hat = "", band = "" }, x) => {
      inked(g, hat, "M-8 -6C-9 -17.4 9 -17.4 8 -6Z", 0.8);
      inked(g, band, `M-9.4 -4.6Q-10.6 -7.4 -9 -10Q${x * 0.4} -13.4 9 -10Q10.6 -7.4 9.4 -4.6Q${x * 0.4} -8 -9.4 -4.6Z`, 0.8);
      line(g, soft, 0.6, "M-6 -8.8l.6 2M-2 -10l.2 2M2.4 -10l-.2 2M6 -8.8l-.6 2");
    },
    cap: (g, { ink, hat = "", band = "" }, x) => {
      for (const side of [-1, 1]) inked(g, ink, `M${side * 6.6 - x * 0.3} -4H${side * 8.4 - x * 0.3}V1.4L${side * 7.4 - x * 0.3} 1.6Z`, 0.5);
      inked(g, hat, "M-8.6 -6.4Q-12.6 -12.4 -8 -14.4Q0 -17.4 8 -14.4Q12.6 -12.4 8.6 -6.4Z", 0.8);
      inked(g, band, "M-8.6 -6V-9.6Q0 -11.4 8.6 -9.6V-6Z", 0.7);
      inked(g, dark, `M${-7.6 + x * 0.6} -6.4Q${x * 0.7} -8.6 ${7.6 + x * 0.6} -6.4Q${x * 1.2} -2.6 ${-7.6 + x * 0.6} -6.4Z`, 0.7);
    },
  };

  const front = (g: Pen, who: Reader, { turn = 0, gaze = [0, 0], open = 1, brows = 0, frown = 0, smile = 1, laughs = 0, says = 0, cheeks = 0, blush = 0.6, isMerry = false, tears = 0 }: Face = {}) => {
    const { skin, hair, ink, isYoung = false } = who;
    const x = turn * 2.6;
    behind[hair]?.(g, who, x);
    if (hair !== "scarf") for (const side of [-1, 1]) inked(g, skin.skin, `M${side * 7.2 - x * 0.3} -2.4Q${side * 10.4 - x * 0.3} -3.4 ${side * 10 - x * 0.3} .6Q${side * 9.2 - x * 0.3} 3.6 ${side * 7 - x * 0.3} 2.6Z`, 0.7);
    const chin = (isYoung ? 9.4 : 11) + 0.9 * laughs;
    const full = 7.7 + 1.5 * cheeks;
    const face = `M-7.7 -2.6C-8 -13 8 -13 7.7 -2.6C${full + 0.4} ${3 + cheeks} ${isYoung ? 5.6 : 5 + cheeks} ${chin} ${x * 0.1} ${chin}C${isYoung ? -5.6 : -5 - cheeks} ${chin} ${-full - 0.4} ${3 + cheeks} -7.7 -2.6Z`;
    inked(g, skin.skin, face, 0.8);
    inside(g, face, () => {
      for (const side of [-1, 1]) oval(g, skin.blush, side * 4.9 + x, 3.4, 1.9 + 1.1 * blush, 1.3 + 0.9 * blush);
      if (who.beard) fill(g, who.beard, `M-9 0Q-6.6 4 ${-3.4 + x} 4.4H${3.4 + x}Q6.6 4 9 0V14H-9Z`);
    });
    if (who.beard) line(g, rim, 0.8, face);
    at(g, x, 0, 0, 1, () => {
      const sights: readonly Place[] = [[-3.1 + x * 0.14, -1.8], [3.1 + x * 0.14, -1.8]];
      for (const [ex, ey] of sights) lidded(g, ex, ey, isYoung ? 2 : 1.8, isYoung ? 2.5 : 2.2, open, gaze, skin, isMerry);
      line(g, who.brows ?? ink, 1.05, sights.map(([ex], i) => `M${ex - 1.9} ${-5.4 - brows + (i ? 0.9 : -0.3) * frown}q1.9 -1.2 3.8 ${(i ? -1.2 : 1.2) * frown}`).join(""));
      if (who.freckles) for (const [fx, fy] of [[-4.6, 2], [-3, 2.8], [-5.4, 3.4], [4.6, 2], [3, 2.8], [5.4, 3.4]] as const) oval(g, skin.shade, fx, fy, 0.42);
      if (who.glasses === "round") line(g, who.frame ?? frame, 0.8, `${sights.map(([ex, ey]) => `M${ex - 2.8} ${ey}a2.8 2.9 0 1 0 5.6 0a2.8 2.9 0 1 0 -5.6 0`).join("")}M${-0.6 + x * 0.14} -2.2q.6 -.6 1.2 0`);
      if (who.glasses === "half") line(g, frame, 0.8, `${sights.map(([ex]) => `M${ex - 2.6} .8h5.2q-.2 3 -2.6 3t-2.6 -3Z`).join("")}M${-0.6 + x * 0.14} 1q.6 -.6 1.2 0`);
      // Its nose goes to the side to which the face turns.
      const to = turn < 0 ? -1 : 1;
      const long = isYoung ? 1.4 : 2.6;
      if (!isYoung) fill(g, skin.skin, `M${-0.6 * to} -.6L${to * (1.2 + Math.abs(turn))} ${long + 0.6}Q${to * 0.8} ${long + 2.4} ${-1.2 * to} ${long + 1}Z`);
      line(g, "rgba(84,46,40,.5)", 0.9, isYoung ? `M-1 ${long}q1 1 2 0` : `M${0.2 * to} -.2L${to * (1.5 + Math.abs(turn))} ${long + 0.5}Q${to * 0.7} ${long + 2.1} ${-1.2 * to} ${long + 1}`);
      const y = isYoung ? 5.4 : 7;
      if (says > 0.05) oval(g, mouthInk, 0, y, 1.1 + 0.6 * says, 0.7 + 1.5 * says);
      else if (laughs > 0.12) {
        const [half, deep] = [2.2 + 1.4 * laughs, 0.8 + 3 * laughs];
        const mouth = `M${-half} ${y - 1}Q0 ${y - 0.2} ${half} ${y - 1}Q${half * 0.9} ${y - 1 + deep} 0 ${y - 1 + deep}Q${-half * 0.9} ${y - 1 + deep} ${-half} ${y - 1}Z`;
        fill(g, mouthInk, mouth);
        inside(g, mouth, () => fill(g, white, `M${-half} ${y - 1.6}H${half}V${y + 0.3}H${-half}Z`));
        line(g, rim, 0.5, mouth);
      } else line(g, dark, 0.9, `M-2.1 ${y - 0.4 * Math.max(0, smile)}q2.1 ${1.9 * smile} 4.2 0`);
      if (who.moustache) inked(g, who.moustache, "M0 4.2Q-2.6 3.6 -5.2 6.6Q-2.4 7.2 0 5.8Q2.4 7.2 5.2 6.6Q2.6 3.6 0 4.2Z", 0.6);
      if (tears > 0) for (const [i, [ex]] of sights.entries()) for (let n = 0; n < 2; n++) {
        const k = (tears + n * 0.5 + i * 0.23) % 1;
        const down = 1 + 8 * k;
        g.globalAlpha = Math.min(1, 4 * (1 - k), 6 * k);
        inked(g, tear, `M${ex + (i ? 2.4 : -2.4)} ${down - 2.6}q3 3.6 0 4.8q-3 -1.2 0 -4.8Z`, 0.45);
        g.globalAlpha = 1;
      }
    });
    upon[hair](g, who, x);
  };

  // ── From the side, looking to the right ──
  const fromSide: Record<Hair, string> = {
    plait: "M6 -9C3.4 -14.6 -9.4 -13.4 -8.8 -2.6C-8.4 1.6 -8 3.6 -5.6 5L-3.6 1.6L-2 -.4Q-1.6 -4 1 -5.4Q5 -6.4 6.8 -6.4Z",
    curly: "M6.4 -7.4C8.4 -10 5 -13.4 2.4 -12C.4 -15 -4 -14.4 -5 -12C-9 -12 -10.6 -7.6 -8.8 -5C-10.8 -2.6 -9.8 1.4 -7.4 2C-7.6 4.6 -5.4 6 -4 4.6L-3 1L-1.8 -.6L-1.4 -4.4Q1 -4.6 2 -6.4Q4.4 -5.6 6.4 -7.4Z",
    bun: "M6.4 -8C3 -14.4 -8.6 -13.4 -8.4 -3C-8.2 1.4 -6.6 4 -4.6 4.6L-3 1L-1.8 -1L-1 -5Q3 -5.6 6.4 -8Z",
    bald: "M-1.6 -5.4C-4 -6.6 -8.4 -5 -8.6 -1C-8.6 2.8 -7 5.6 -4.6 5.4L-3.4 1.4L-1.6 -.8Z",
    wild: "M6.8 -7.8L8.4 -11L4.8 -11.2L4 -15L.4 -12.8L-3 -15.8L-4.8 -12.4L-9.4 -12.6L-8.8 -8.4L-12 -5.4L-9 -2.8L-11 1.2L-7.4 2L-7.6 5.6L-4.4 4.8L-3 1L-1.6 -1L-.8 -4.4L2 -4.2L3.4 -6.6Z",
    bob: "M6.6 -8C3.6 -14.6 -10 -14 -9.6 -2C-9.4 3 -10 6 -10.4 8Q-6 10.4 -2.8 8L-2 2L-.8 -4.2Q3 -5 6.6 -8Z",
    parted: "M6.8 -8.6C5 -14.6 -9 -14 -8.6 -2.4C-8.4 1.6 -7 4.6 -4.8 4.8L-3.4 1L-1.6 -.8L-1.4 -4.8Q3.6 -5.8 6.8 -8.6Z",
    crop: "M6 -9C3.6 -13.4 -8.4 -13 -8.2 -2.6C-8 1 -6.6 3.8 -4.8 4L-3.4 1L-1.8 -.6L-1.6 -5Q3 -5.8 6 -9Z",
    afro: "M7 -7C10 -10 6 -14.6 2.6 -14C0 -17.6 -6 -16.6 -7 -13C-12 -12 -13 -6.4 -10.4 -4C-12.6 -.4 -10 4 -6.6 3.6C-6 5 -4.6 5.2 -4 4.4L-3 1L-1.6 -.6L-1 -4.8Q3 -5 7 -7Z",
    scarf: "M6.6 -8.6C3 -14.8 -10 -14 -9.6 -1C-9.4 6 -10.4 9 -12 13Q-4 17.4 5.4 13.4Q4.6 11.6 3 10.8C-.6 9.4 -2 6 -2 1.6C-2 -3 2 -6 6.6 -8.6Z",
    furHat: "M-8.2 -4.4L-1.4 -5L-1.6 5Q-3 9.6 -6.4 7.6Q-8.6 2 -8.2 -4.4Z",
    cap: "M-1.6 -5L-7.8 -5Q-8.4 1 -6.4 4L-4.4 4L-3.2 .6L-1.6 -.4Z",
  };
  const side = (g: Pen, who: Reader, { gaze = [0, 0], open = 1, brows = 0, smile = 1, says = 0, laughs = 0, blush = 0.6, isMerry = false }: Face = {}) => {
    const { skin, hair, ink, isYoung = false } = who;
    if (hair === "bun") round(g, ink, -9.4, -7.4, 4.2, 4, 0, 0.8);
    const nose = isYoung ? "C6.8 -10 7.2 -7 6.8 -4.4Q6.4 -2.6 7.4 -1.6Q9.8 -1.4 9.4 .8Q8.8 2 7.2 2L7 3.6" : "C6.6 -10 7 -7.4 6.8 -4.8L6.2 -3.4Q8.2 -.8 10.4 2Q10.6 3.8 7.4 3.6L7.1 4.8";
    const jaw = 1.6 * laughs + 1.2 * says;
    const face = `M-7.6 -1.4C-8 -10.8 -1.6 -12.8 3 -11.2${nose}L7.7 ${5.4 + 0.2 * jaw}L6.7 ${6.2 + 0.5 * jaw}L7.3 ${7.2 + jaw}Q7.7 ${10.4 + jaw} 4.4 ${10.9 + jaw}C1.2 ${11 + 0.7 * jaw} -1.4 9.8 -2.8 7.4C-6.4 5.6 -7.6 2.6 -7.6 -1.4Z`;
    inked(g, skin.skin, face, 0.8);
    inside(g, face, () => {
      oval(g, skin.blush, 2.4, 3.2, 1.8 + blush, 1.2 + 0.8 * blush);
      if (who.beard) fill(g, who.beard, "M-8 1L-3 2.4Q0 4.6 4 4.4L12 4.6V16H-8Z");
    });
    if (who.beard) line(g, rim, 0.8, face);
    if (who.freckles) for (const [x, y] of [[4.6, 1.2], [3, 2], [5.4, 2.6]] as const) oval(g, skin.shade, x, y, 0.42);
    lidded(g, 4, -2, 1.55, isYoung ? 2.4 : 2.1, open, [0.3 + 0.7 * gaze[0], gaze[1]], skin, isMerry);
    line(g, who.brows ?? ink, 1.05, `M2.2 ${-5.6 - brows}q2 -1.2 3.8 0`);
    if (who.glasses) line(g, frame, 0.8, who.glasses === "round" ? "M1.6 -1.8a2.7 2.8 0 1 0 5.4 0a2.7 2.8 0 1 0 -5.4 0M1.6 -2.2L-3 -1.6" : "M2.4 .6h5q0 2.8 -2.4 2.8t-2.6 -2.8ZM2.4 .7L-3 -1.6");
    if (laughs + says > 0.12) fill(g, mouthInk, `M7.2 5.4L3 ${4.8}Q3.6 ${6.4 + 1.6 * jaw} 7 ${6.6 + jaw}Z`);
    else line(g, dark, 0.8, `M6.9 6.1Q5 ${6.1 + 1.3 * smile} 3.2 ${6 - 0.4 * smile}`);
    if (who.moustache) {
      // Its end goes up with the corner of the mouth.
      const glad = Math.min(1, Math.max(0, laughs + 0.5 * (smile - 0.6)));
      inked(g, who.moustache, `M8.6 3.7Q5 ${3 + 0.6 * glad} ${2.6 - 0.8 * glad} ${6.8 - 4.2 * glad}Q${4.6 - 0.8 * glad} ${7.2 - 0.8 * glad} 8.2 5.5Z`, 0.6);
    }
    if (who.beard) line(g, rim, 0.6, "M3.6 6q1.6 .6 3 .2");
    if (hair === "scarf") inked(g, who.hat ?? ink, fromSide.scarf, 0.8);
    else {
      if (hair === "furHat") { inked(g, who.hat ?? ink, "M-7.6 -6C-8.4 -17 6 -17.6 7 -7.4Z", 0.8); inked(g, who.band ?? ink, "M-8.8 -4Q-10 -7 -8 -9.8Q0 -13 7 -11.4Q9 -9 7.6 -6.2Q0 -6.4 -8.8 -4Z", 0.8); }
      inked(g, (hair === "furHat" ? who.band : undefined) ?? ink, fromSide[hair], 0.7);
      if (hair === "cap") { inked(g, who.hat ?? ink, "M-8.6 -5Q-11.4 -12.4 -6.4 -13.6Q2 -16.6 7.6 -11.6L7 -6.4Z", 0.8); inked(g, who.band ?? ink, "M-8.6 -4.8L-8.4 -8.4Q0 -10.6 7.4 -9L7.2 -5.8Q0 -6.6 -8.6 -4.8Z", 0.7); inked(g, dark, "M4.6 -7.4Q10 -7.6 12.6 -3.8Q8 -4.6 5 -5.4Z", 0.7); }
      if (hair !== "furHat") inked(g, skin.skin, "M-2.8 -1.4Q-5 -2.6 -5.2 .4Q-4.8 3.4 -2.4 2.6Z", 0.7);
    }
  };

  /** A hand from its wrist at 0, 0, which points to the right, thumb on top. `grips` shuts it. */
  const hand = (g: Pen, { skin }: Skin, grips = 0) => {
    if (grips > 0.5) { inked(g, skin, "M-1.6 -2.2Q4.6 -3.8 5.4 -1Q6 2.8 1.6 3.2Q-1 3 -1.6 2.2Z", 0.75); return; }
    inked(g, skin, "M-1.6 -2Q1 -2.4 2.6 -4.4Q4.4 -4.6 3.8 -2.4L8 -1.8Q9.4 -.8 8 .2Q8.6 1.6 7 2Q3 3.4 -1.6 2.2Z", 0.75);
  };
  /** From near by: one finger out, the rest of them shut. The wrist is at 0, 0, the fingertip at 31, 0, and `bent` is how far that goes down. */
  const pointing = (g: Pen, { skin }: Skin, bent = 0) => {
    const knuckles = "M-3 -5Q6 -8.4 13.6 -6.4Q17.4 -4 17 1.4Q16.6 7 10 7.6Q3 8 -3 5.4Z";
    for (const [tip, y] of [[15.6, 6.4], [17.6, 2.8]] as const) { line(g, rim, 6, `M10 ${y - 2}Q${tip + 3} ${y - 2.4} ${tip} ${y}`); line(g, skin, 4.4, `M10 ${y - 2}Q${tip + 3} ${y - 2.4} ${tip} ${y}`); }
    inked(g, skin, knuckles);
    for (const [ink, wide] of [[rim, 6.2], [skin, 4.6]] as const) line(g, ink, wide, `M11 -3.6Q20 -4.6 29 ${bent - 0.4}`);
    line(g, soft, 0.7, `M20 -6.4q.8 1.6 .4 3.4M17.6 .4q-1.6 1.6 -3.4 1.4M16.4 4.2q-1.6 1.2 -3.4 .8`);
    for (const [ink, wide] of [[rim, 6], [skin, 4.4]] as const) line(g, ink, wide, "M2 1.6Q8 5.6 14.6 1.4");
  };
  return { front, side, hand, pointing };
}
