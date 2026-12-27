import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { stillAwake } from "./stillAwake";

/** The door: its middle, half of its opening, and how high that is. */
const DOOR = { x: 74, half: 31, high: 66 };
const ROUND = 20;
/** Twenty seconds, at the beginning of which the pigeon is just going in. When the door shuts behind it, and opens for it again. */
const [SHUTS, OPENS] = [1.7, 10.6];
/** The way of the pigeon: in, out as far as the threshold, there for a good while, and in again. */
const PIGEON = waypoints([[0, 78, -3.4], [2.2, 128, -7], [10.8, 128, -7], [12.8, 64, -1.4], [18.4, 64, -1.4], [ROUND, 78, -3.4]]);
/** His: too late, to and fro before the glass, and back to where one begins again. */
const HIS = waypoints([[0, -20, 0], [1.9, 14, 0], [5.4, 14, 0], [6.6, -4, 0], [7.6, 14, 0], [9.2, 14, 0], [10.4, -30, 0], [18.8, -30, 0], [ROUND, -20, 0]]);

/** Guestbook: the door welcomes everybody. It opens for the pigeon. */
export const doorLikesPigeons: MakeOwnPage = (look) => {
  const kit = stillAwake(look);
  const { ink, light, tone, pick, wash, rim, shell, steel, steelDark, plate, neonTube, street, shimmer, shade, spill, dot, glass, burns, pale, near, farSign, rain, behind, skins, head } = kit;
  const him: Head = { skin: skins.warm, hair: "short", ink: pick("#c08a4a", "#b98f5e"), beard: pick("#b57f42", "#ab8255") };
  const [coat, coatDark] = [wash(ink.lime, 0.72, 0.62), wash(ink.lime, 1, 0.46)];
  const grey = { body: pick("#9a9fb8", "#8f94b2"), dark: pick("#6d7290", "#6c7192"), neck: wash(ink.cyan, 0.7, 0.62) };
  const { x: middle, half, high } = DOOR;
  const opening = `M${middle - half} -2V${-high}H${middle + half}V-2Z`;

  /** The hall behind it all: an arch, and a moving staircase that nobody is on. */
  const hall = (g: Pen) => {
    fill(g, pale, "M-330 0V-74C-236 -100 -104 -88 -46 0Z");
    line(g, near, 1.4, "M-330 -44C-240 -66 -140 -58 -84 0M-276 0V-84M-206 0V-89M-136 0V-73");
    fill(g, near, "M-250 0L-244 -4H-216L-140 -46H-108V-39H-134L-206 0Z");
    farSign(g, ink.cyan, "M-196 -62H-168M-174 -67.4l6 5.4l-6 5.4");
    farSign(g, ink.pink, "M-154 -66a6 6 0 1 0 12 0a6 6 0 1 0 -12 0");
    farSign(g, ink.amber, "M-122 -30V-12M-117.6 -30V-12");
  };
  const frame = (g: Pen) => {
    plate(g, steel, `M${middle - half - 9} 0V${-high - 11}H${middle + half + 9}V0H${middle + half + 2}V${-high}H${middle - half - 2}V0Z`, 1);
    plate(g, shell, `M${middle - half - 13} ${-high - 9}H${middle + half + 13}V${-high - 15}H${middle - half - 13}Z`, 0.9);
    neonTube(g, ink.violet, `M${middle - half - 9} ${-high - 12}H${middle + half + 9}`, 0.7);
  };
  /** Its two panes. Open, each has gone into the wall on its side. */
  const panes = (g: Pen, open: number) => {
    g.save();
    g.clip(new Path2D(opening));
    for (const side of [-1, 1]) at(g, side * half * 0.97 * open, 0, 0, 1, () => {
      const [a, b] = [middle + (side < 0 ? -half : 0), middle + (side < 0 ? 0 : half)];
      fill(g, light ? "rgba(150,196,226,.34)" : `rgba(${ink.cyan},.13)`, `M${a} -2V${-high}H${b}V-2Z`);
      line(g, light ? "#ffffff" : "rgba(255,255,255,.24)", 1.8, `M${a + 7} -30L${a + 19} -48M${a + 12} -27L${a + 21} -40`);
      line(g, steelDark, 1.6, `M${a + 0.8} -2V${-high + 1}H${b - 0.8}V-2`);
      line(g, steelDark, 2, `M${middle - side * -3.4} -36V-24`);
    });
    g.restore();
  };
  /** The guest, 17 high, its beak to the left. `bobs` is how its head goes when it walks. */
  const pigeon = (g: Pen, facing: number, bobs: number, tilts: number, steps: number) => at(g, 0, 0, 0, 1, () => {
    g.scale(facing, 1);
    for (const side of [-1, 1]) line(g, wash(ink.pink, 0.9, 0.8), 1.2, `M${1 + side * 1.6} -4L${1 + side * 1.6 + side * 2 * steps} ${-0.4 - Math.max(0, side * steps) * 1.4}h-2.4`);
    fill(g, grey.dark, "M4 -9L15 -6.4L14 -3.4L4 -4Z");
    fill(g, grey.body, "M-7.4 -9C-7 -4 -2 -2.6 3 -3.4C8 -4.4 10 -7 11 -9.4C6 -12 0 -14 -3 -15Z");
    fill(g, grey.dark, "M-1 -11C3 -12.4 8 -10.6 12.4 -7.4C8 -5 1 -5 -1 -11Z");
    line(g, pick("#f3f4fa", "#c9cce0"), 1.1, "M2.6 -9.6l2.6 3.6M5.6 -9.6l2.4 3");
    at(g, -4.4 - 1.8 * bobs, -14.6, 0, 1, () => {
      fill(g, grey.neck, `M-3 -2L${-3.6 + 1.8 * bobs} 6L${4.6 + 1.8 * bobs} 5L3 -2Z`);
      at(g, 0, -2, tilts, 1, () => {
        oval(g, grey.dark, 0, 0, 3.7, 3.5);
        fill(g, pick("#e6b45a", "#d8ae62"), "M-3 -.6L-7 .8L-3 1.6Z");
        oval(g, "#ff9d57", -1.2, -0.8, 1.35);
        oval(g, "#241d26", -1.2, -0.8, 0.75);
      });
    });
  });
  type Moves = { waves: number; swing: number; steps: number; gaze: Place; open: number; brows: number; says: number; laughs: number; hopes: number };
  /** The one who would like to come in, 63 high. */
  const he = (g: Pen, { waves, swing, steps, gaze, open, brows, says, laughs, hopes }: Moves) => {
    for (const side of [-1, 1]) {
      const foot: Place = [side * 4 + side * 7 * steps, -Math.max(0, side * steps) * 2];
      line(g, wash(ink.violet, 1, side < 0 ? 0.38 : 0.48), 6.8, `M${side * 3.4} -21L${foot[0]} ${foot[1] - 4}`);
      plate(g, steelDark, `M${foot[0] - 3.4} ${foot[1]}v-3q.4 -2.4 3.4 -2.4t7 5.4Z`, 0.6);
    }
    const limb = (side: 1 | -1) => {
      const from: Place = [side * 8, -39.6];
      const up: Place = [side * 15.4 + 3.6 * swing, -58 + 1.2 * side * swing];
      // Whoever thinks the door is open for him holds out a hand before him, elbow down.
      const holdsOut = side > 0 ? hopes : 0;
      const down: Place = [side * 11.5 + 9.5 * holdsOut, -20 - 15 * holdsOut];
      const hand = mix(down, up, waves);
      const bent = elbow(from, hand, 11.4, mix([side, 0.35], [0, 1], holdsOut * (1 - waves)));
      for (const [colour, wide] of [[rim, 7.2], [side < 0 ? coatDark : coat, 5.8]] as const) line(g, colour, wide, `M${from}L${bent}L${mix(hand, bent, 0.24)}`);
      oval(g, him.skin.skin, ...hand, 2.9);
      // Fingers, all five, so that anybody can see them.
      if (waves > 0) for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.42 + 0.2 * swing;
        line(g, him.skin.skin, 1.7, `M${hand}l${4.8 * waves * Math.cos(a)} ${4.8 * waves * Math.sin(a)}`);
      }
    };
    limb(-1);
    plate(g, coat, "M-10 -15C-11.6 -28 -11 -38 -7 -42Q0 -45 7 -42C11 -38 11.6 -28 10.4 -15Q0 -11.6 -10 -15Z", 0.8);
    line(g, coatDark, 1, "M1.4 -43V-13.4M-7.4 -24h4.6");
    fill(g, wash(ink.pink, 0.84, 0.78), "M-7.4 -44Q0 -39 7.4 -44V-39.6Q0 -35.6 -7.4 -39.6Z");
    limb(1);
    at(g, 0.8, -43.6, 0, 1, () => head(g, him, { gaze, open, brows, says, laughs }));
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => hall(g));
        street(g, 5);
        // Inside it is warm, and one would so like to be there.
        fill(g, glass(tone(0.16, ink.amber), "#f2cd90"), opening);
        fill(g, light ? tone(0.3, ink.amber) : "#cf9f66", `M${middle - half} -2V-9H${middle + half}V-2Z`);
        frame(g);
      },
      moves: (g, t) => {
        const s = t % ROUND;
        behind(g, () => {
          for (let i = 0; i < 9; i++) {
            const p = ((t / 60) * 8 + i / 9) % 1;
            g.save();
            g.globalAlpha = smooth(p / 0.1) * (1 - smooth((p - 0.9) / 0.1));
            line(g, pale, 1.4, `M${-222 + 84 * p} ${-3 - 45 * p}h7`);
            g.restore();
          }
        }, [-330, -40]);

        // On both sides of the doorway it rains; before it, what comes down is caught by its frame.
        rain(g, t, 13, 31, [-160, middle - half - 16], () => -1.4);
        rain(g, t, 5, 37, [middle + half + 16, 226], () => -1.4);

        const open = 1 - smooth((s - SHUTS) / 0.8) * (1 - smooth((s - OPENS) / 0.8));
        spill(g, middle, -40, 54, 0.4 + 0.6 * open);
        shimmer(g, ink.amber, middle, 15 + 13 * open, [-3.6, 1], t, burns ? 0.5 + 0.5 * open : 0.3);

        const [px, py] = PIGEON(s);
        const isInside = px > 77;
        const walks = smooth(s < 3 ? (1.9 - s) / 0.3 : s < 14 ? (s - 11) / 0.3 : (s - 18.6) / 0.3) * (s > 3 && s < 14 ? 1 - smooth((s - 12.5) / 0.3) : 1);
        const comesOut = smooth((s - 5) / 0.4) * (1 - smooth((s - 18.2) / 0.3));
        const looksUp = momentOf(s, [13.6, 16.2], 1.3, 0.25);
        const itself = () => {
          shade(g, px + 1, py + 0.4, 8);
          const turned = 2 * comesOut - 1;
          at(g, px, py, 0, 1.44 - 0.03 * Math.abs(py), () => pigeon(g, Math.abs(turned) < 0.2 ? 0.2 : turned, walks * Math.sin(s * 9), 0.35 * looksUp - 0.1, walks * Math.sin(s * 9)));
        };
        // As long as it is inside one sees it only through the door.
        if (isInside) {
          g.save();
          g.clip(new Path2D(opening));
          itself();
          g.restore();
        }
        panes(g, open);
        // What the door sees them with.
        plate(g, steelDark, `M${middle - 6} ${-high - 1}h12v-4.6h-12Z`, 0.7);
        dot(g, ink.pink, middle + 2.4, -high - 3.4, 1.4, 1 - open);
        dot(g, ink.lime, middle - 2.4, -high - 3.4, 1.4, open);
        if (!isInside) itself();

        const [x] = HIS(s);
        const goes = smooth((HIS(s + 0.12)[0] - HIS(s - 0.12)[0]) / 1.2) + smooth((HIS(s - 0.12)[0] - HIS(s + 0.12)[0]) / 1.2);
        const jumps = [7.9, 8.6].reduce((sum, when) => sum + Math.max(0, 1 - ((s - when) / 0.3) ** 2), 0);
        const waves = smooth((s - 2.9) / 0.6) * (1 - smooth((s - 9.2) / 0.7));
        const meets = smooth((s - 12) / 0.5) * (1 - smooth((s - 17.2) / 0.4));
        const sees = momentOf(s, [18.2], 2.4, 0.25) + (1 - smooth((s - 0.6) / 0.6));
        const bumps = momentOf(s, [2.1], 0.6, 0.15);
        shade(g, x, -1, 13 - 4 * jumps);
        at(g, x, -0.8 - 8 * jumps, 0.04 * bumps, 1, () => he(g, {
          waves, swing: Math.sin(s * 7.4) * waves, steps: goes * Math.sin(s * 9.4),
          gaze: mix(mix([0.85, -0.9 * waves + 0.1], [0.95, 0.85], meets), [0.95, 0.5], Math.min(1, sees)),
          open: blinks(t, 13.4), brows: 1.6 * waves + 2.2 * Math.min(1, sees) + 0.8 * looksUp, says: 0.9 * bumps + 0.7 * Math.min(1, sees), laughs: 0.5 * waves, hopes: Math.min(1, sees),
        }));
      },
    },
  };
};
