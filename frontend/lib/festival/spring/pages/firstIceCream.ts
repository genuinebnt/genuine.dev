import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, people, type Place } from "../../people";
import { blinks } from "../../small";
import { inJapan, type FarTree } from "./japan";
import { mossGarden } from "./mossGarden";

/** Where the child stands, and who sells inside the van; the counter between them. */
const [CHILD, SELLER, COUNTER] = [-30, 20, -33];
/** The middles of the three tubs. */
const TUBS = [37, 50, 63] as const;
/** How high the child lifts its hand for the ice, seen from its feet, so that nobody has to reach down for it. */
const LIFTED: Place = [16, -34];
const BANNER = 116;
/** How long each half of their arms is. */
const ARMS = { seller: 9.4, child: 8.2 };
/** One ice in twenty seconds. It is handed over just before a page opens: `EATS` is when each scoop has gone, and then the cone; `ASKS` is when the next three are chosen. */
const [ROUND, EATS, CONE_EATEN, ASKS, HANDED] = [20, [3, 5.4, 7.8], 9.6, [11.6, 13.2, 14.8], 17.2] as const;
/** The cherry trees on the other bank, and the bridge that goes over to them: its middle, half its length, and how high it swings up. */
const TREES: readonly FarTree[] = [[-292, 0.62], [-238, 0.74], [206, 0.7]];
const BRIDGE = { x: -132, half: 62, high: 27 };
const between = (s: number, from: number, to: number, slow = 0.5) => smooth((s - from) / slow) * (1 - smooth((s - to) / slow));

/** Topics: the first ice of the year. There are three kinds, and it is still cold enough for a hat; so it takes all three. */
export const firstIceCream: MakeOwnPage = (look) => {
  const { light } = look;
  const { garden, pick, warm, petals } = mossGarden(look);
  const { shed, glass } = lamplight(look, warm);
  const { skins, head, arm, dark } = people(pick);
  const far = farAway(look, { day: [84, 128, 150], night: [130, 176, 204] });
  const { pale, near, hint, behind } = far;
  const { trunks, crowns } = inJapan(look, far);
  const mitten = { ...skins.warm, skin: pick("#4b9aa0", "#4a868c") };
  const kinds = [pick("#f29bb0", "#dd8ca2"), pick("#f6d579", "#e2c26c"), pick("#a9cf8c", "#94ba7c")] as const;
  const [cream, mint, mintDark] = [pick("#fff3dc", "#cfc4b2"), pick("#8ecbbd", "#578b83"), pick("#6fb3a5", "#47756f")];
  const [blouse, blouseDark] = [pick("#92bddb", "#7fa5bf"), pick("#5f8fb3", "#54789a")];
  const [waffle, waffleDark] = [pick("#dba262", "#c08e59"), pick("#bb8145", "#9d7145")];

  /** The river, the row of cherry trees on its other bank, and the red bridge. */
  const river = (g: Pen) => {
    trunks(g, TREES);
    fill(g, pale, "M-340 0 V-15 H240 V0 Z");
    fill(g, near, "M-340 -13.6 V-17 Q-250 -20 -196 -16 V-13.6 Z M174 -13.6 V-17 Q210 -19 240 -17 V-13.6 Z");
    const { x, half, high } = BRIDGE;
    const red = hint([206, 84, 66], 0.4);
    const deck = (up: number) => `M${x - half} ${-10 - up} Q${x} ${-10 - up - high} ${x + half} ${-10 - up}`;
    line(g, red, 3, deck(0));
    line(g, red, 1.6, deck(10));
    line(g, red, 2, Array.from({ length: 9 }, (_, i) => {
      const k = (i - 4) / 4.4;
      const y = -10 - (high / 2) * (1 - k * k);
      return `M${x + half * k} ${y} v${i % 4 ? -10 : -13.4}`;
    }).join(" "));
    line(g, near, 2, `M${x - 26} 0 V-19 M${x + 26} 0 V-19 M${x - 26} -8 h6 M${x + 20} -8 h6`);
  };
  /** The river goes on for itself: short lines of light that come and go. */
  const glints = (g: Pen, beat: number) => {
    for (let i = 0; i < 15; i++) {
      // Not where the van stands.
      if (i > 7 && i < 12) continue;
      const drifts = ((beat / TAU) * 2 + i * 0.29) % 1;
      g.globalAlpha = Math.sin(drifts * Math.PI);
      const long = 7 + (i % 4) * 3;
      line(g, light ? "#fbfbfd" : near, 1.2, `M${-318 + i * 38 + drifts * 16} ${-10.5 + (i % 3) * 3} h${long}`);
    }
    g.globalAlpha = 1;
  };
  /** The banner beside the van, tall and narrow, that says from afar what there is. */
  const banner = (g: Pen, beat: number) => at(g, BANNER, 0, 0, 1, () => {
    line(g, pick("#e4e6e8", "#9aa0a8"), 1.8, "M0 0 V-86 M-1 -85 H17");
    const b = (k: number) => 1.6 * Math.sin(beat * 11 - k * 2.2) * k;
    fill(g, pick("#7fc0d8", "#5f93a8"), `M1.4 -84 H16 C${16 + b(0.3)} -68 ${16 + b(0.7)} -46 ${16 + b(1)} -26 H1.4 Z`);
    fill(g, pick("#fffaf0", "#ddd3c3"), `M1.4 -39 H${16 + b(0.8)} L${16 + b(0.9)} -34 H1.4 Z`);
    at(g, 8.8 + b(0.5) * 0.5, -50, 0.03 * b(1), 0.86, () => {
      fill(g, waffle, "M0 1 L-5 -9.4 H5 Z");
      fill(g, pick("#fffaf0", "#efe6d6"), "M-6 -9 C-8 -13 -4 -14 -4.6 -15 C-6 -18 -2 -19 -2 -20.4 C-1 -23 1 -24 2 -26 C3 -23 2 -21 3 -19.6 C6 -18 4 -15.4 4.6 -14.6 C8 -13 7 -10 6 -9 Z");
    });
  });

  const scoop = (g: Pen, ink: string, x: number, y: number, r: number) => {
    if (r < 1) return;
    oval(g, ink, x, y, r, r * 0.94);
    line(g, "rgba(255,255,255,.42)", r * 0.3, `M${x - r * 0.5} ${y - r * 0.4} q${r * 0.3} ${-r * 0.3} ${r * 0.6} ${-r * 0.24}`);
  };
  /** An ice cone, the tip of its cone at 0, 0. `there` is how much of each kind is on it, from below, and `cone` how much of the cone is left. */
  const ice = (g: Pen, there: readonly number[], cone = 1) => {
    if (cone < 0.05) return;
    at(g, 0, 0, 0, cone, () => {
      fill(g, waffle, "M0 0 L-4.8 -12 H4.8 Z");
      line(g, waffleDark, 0.6, "M-3.4 -8.4 L1.6 -3.8 M-1 -11.6 L2.8 -6.8 M3.4 -8.4 L-1.6 -3.8 M1 -11.6 L-2.8 -6.8");
    });
    let up = -13.4 * cone;
    kinds.forEach((ink, i) => {
      scoop(g, ink, [0, -0.6, 0.5][i], up, 5.6 * there[i]);
      up -= 6.8 * there[i];
    });
  };
  const wheel = (g: Pen, x: number) => {
    oval(g, dark, x, -8, 9);
    oval(g, pick("#c9cdd2", "#8a919c"), x, -8, 4.6);
    oval(g, dark, x, -8, 1.3);
  };
  const van = (g: Pen) => {
    fill(g, cream, "M-6 -33 V-71 Q-6 -79 2 -79 H72 C84 -79 91 -68 95 -54 L99 -33 Z");
    fill(g, mint, "M-6 -33 H99 Q103 -31 103 -25 V-14 Q103 -9 98 -9 H-2 Q-6 -9 -6 -13 Z");
    fill(g, mintDark, "M-6 -20 H103 V-14 Q103 -9 98 -9 H-2 Q-6 -9 -6 -13 Z");
    fill(g, cream, "M1 -8 a13 12 0 0 1 26 0 Z M69 -8 a13 12 0 0 1 26 0 Z");
    wheel(g, 14);
    wheel(g, 82);
    // The cab: its window, the door, a lamp in front.
    fill(g, pick("#c5dfe6", "#4b606e"), "M78 -38 V-69 C84 -67 87 -61 89.4 -53 L92.6 -38 Z");
    line(g, mintDark, 1, "M76 -73 V-22 M80 -28 h4");
    oval(g, pick("#fbe7b6", "#a8936c"), 100, -24, 2.6, 3.6);
    fill(g, pick("#f2ede4", "#a8a7a4"), "M99 -14 h7 v4.6 h-7 Z M-9 -14 h5 v4.6 h-5 Z");
  };
  const hatch = (g: Pen) => fill(g, glass("#f8e6c2", "#f7c47e"), `M2 ${COUNTER} V-72 H71 V${COUNTER} Z`);
  const counter = (g: Pen) => {
    TUBS.forEach((x, i) => {
      scoop(g, kinds[i], x, COUNTER - 6, 6);
      fill(g, pick("#e4e8ea", "#a3a9b0"), `M${x - 6.4} ${COUNTER - 5.4} h12.8 l-1 5.6 h-10.8 Z`);
    });
    fill(g, pick("#fffaf0", "#e2d8c6"), `M-3 ${COUNTER} H74 v3.4 H-3 Z`);
    // The hatch stands open: a small roof with stripes.
    const strip = 78 / 9;
    for (let i = 0; i < 9; i++) fill(g, i % 2 ? pick("#fffaf0", "#ddd3c3") : pick("#ec8a9c", "#c87886"), `M${2 + i * 7.67} -75 h7.67 L${-2.5 + (i + 1) * strip} -67.6 a${strip / 2} 3.4 0 0 1 ${-strip} 0 Z`);
    // What everybody sees from afar.
    at(g, 84, -74.6, 0.12, 0.8, () => {
      fill(g, waffle, "M0 1 L-6 -11 H6 Z");
      scoop(g, kinds[0], 0, -13.4, 7.4);
    });
  };
  const seller = (g: Pen, reach: Place, gaze: Place, laughs: number, breath: number) => {
    // A blouse of blue, and white only the apron before it, or nobody would see where the arms are.
    fill(g, blouse, `M-10 10.4 C${-11 - breath * 0.4} 3 -9 -1.4 -4 -2.6 H4 C9 -1.4 ${11 + breath * 0.4} 3 10 10.4 Z`);
    fill(g, pick("#ffffff", "#e9e4dc"), "M-4.4 10.4 V3 H5.4 V10.4 Z");
    line(g, pick("#ffffff", "#e9e4dc"), 1.4, "M-3.8 3.4 L-3.4 -2.4 M4.8 3.4 L3.8 -2.4");
    head(g, { skin: skins.fair, hair: "bun", ink: pick("#3a3038", "#4a4250"), glasses: pick("#7a4a44", "#6d4a48") }, { gaze, laughs });
    // A paper cap.
    fill(g, pick("#ffffff", "#efe9df"), `M${-7.6 + gaze[0]} -15 L${-6 + gaze[0]} -21 H${6 + gaze[0]} L${7.6 + gaze[0]} -15 Q${gaze[0]} -17.6 ${-7.6 + gaze[0]} -15 Z`);
    const shoulder: Place = [-6.8, 3.6];
    const bends = elbow(shoulder, reach, ARMS.seller, [-0.3, 1]);
    arm(g, blouseDark, 6.6, skins.fair, shoulder, bends, reach);
    arm(g, blouse, 5.4, skins.fair, shoulder, bends, reach);
  };
  /** The child, 48 high with its hat, and dressed for the winter that was. */
  const child = (g: Pen, hands: readonly [Place, Place], gaze: Place, mood: { laughs?: number; isMerry?: boolean; open?: number }, tongue: number, breath: number) => {
    const [coat, coatDark, coatEdge] = [pick("#d8604c", "#bd5647"), pick("#b84a3a", "#9c473b"), pick("#96382b", "#79352b")];
    fill(g, pick("#4b5f92", "#566798"), "M-6 -12 H6 V-2 H.8 L0 -7 L-.8 -2 H-6 Z");
    fill(g, dark, "M-7 1 v-1.6 q.4 -2.6 3.4 -2.6 q2.8 0 3 2.6 v1.6 Z M.6 1 v-1.6 q.4 -2.6 3 -2.6 q3.6 0 4 2.6 v1.6 Z");
    /** A sleeve with an edge all round, so that one sees it on the coat. */
    const sleeved = (ink: string, shoulder: Place, hand: Place, bends: Place) => {
      const bent = elbow(shoulder, hand, ARMS.child, bends);
      arm(g, coatEdge, 7.4, mitten, shoulder, bent, hand);
      arm(g, ink, 6, mitten, shoulder, bent, hand);
    };
    sleeved(coatDark, [6, -22], hands[1], [0.5, 1]);
    fill(g, coat, `M-10.6 -8.6 C${-12.8 - breath * 0.4} -16 -10 -25 -3.4 -26.4 H3.4 C10 -25 ${12.8 + breath * 0.4} -16 10.6 -8.6 Q0 -5.6 -10.6 -8.6 Z`);
    line(g, coatDark, 1, "M-11.4 -14.4 Q0 -11.6 11.4 -14.4 M-10.6 -20.4 Q0 -17.6 10.6 -20.4");
    at(g, 0, -26.6, 0.05 * gaze[0], 1.04, () => {
      head(g, { skin: skins.warm, hair: "hat", ink: mitten.skin }, { gaze, ...mood });
      if (tongue > 0.1) oval(g, pick("#e2737a", "#cc6a72"), 3 * gaze[0] + 2.4, -2.2 + 1.7 * gaze[1], 1.6, 1.8 * tongue);
    });
    line(g, pick("#fbeed8", "#d9cbb6"), 5, "M-5.8 -25 Q0 -21.8 6 -25");
    sleeved(pick("#ea8069", "#cf6c59"), [-6.4, -21], hands[0], [-0.6, 1]);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => river(g));
        garden(g);
        petals(g, -74, 40, 5);
        van(g);
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        const s = t % ROUND;
        behind(g, () => {
          crowns(g, beat, TREES);
          glints(g, beat);
        });
        banner(g, beat);
        const breath = Math.sin(beat * 15);
        // It points, and the kind it points to is put on top. Then the whole of it comes over the counter.
        const asks = between(s, 10.4, 15.6, 0.7);
        const which = ASKS.reduce((sum, when) => sum + smooth((s - when + 1) / 0.6), 0) - 1;
        const gives = smooth((s - HANDED + 1.6) / 1.5);
        const isHers = s > 10.4 && s < HANDED;
        const licks = Math.max(...EATS.map((when) => between(s, when - 1.1, when - 0.1, 0.4)));
        const eaten = between(s, CONE_EATEN - 1.4, CONE_EATEN - 0.3, 0.3);
        const holds = 1 - smooth((s - CONE_EATEN - 0.2) / 0.6) + smooth((s - HANDED + 0.9) / 0.8);

        // It takes the ice up there, with one hand in the air for joy, and only then has it down before it.
        const lowers = s < 12 ? 1 : smooth((s - HANDED - 0.2) / 0.9);
        const own = mix(LIFTED, [17 - 3.4 * licks - 4 * eaten, -16.6 - 2.4 * licks - 3 * eaten], lowers);
        const over: Place = [CHILD + LIFTED[0] + 1, LIFTED[1] - 2];
        const inside: Place = [SELLER - 16 + 0.6 * asks, COUNTER - 3 - 2.4 * asks];
        const cone: Place = [inside[0] + (over[0] - inside[0]) * gives, inside[1] + (over[1] - inside[1]) * gives - 7 * Math.sin(gives * Math.PI)];

        hatch(g);
        shed(g, 36, -52, 43, 0.42 + 0.02 * breath);
        // The seller fills the cone at arm's length, leans out with it, and then goes back behind the counter.
        const lets = s < HANDED ? 0 : smooth((s - HANDED) / 1.2);
        const isAway = s < 10.4;
        const stands = SELLER + 5 * asks - (isAway ? 0 : 8 * gives * (1 - lets));
        const hand: Place = isAway ? [-15, 8.6] : mix([cone[0] - stands + 1.6, cone[1] - COUNTER + 10.4], [-15, 8.6], lets);
        g.save();
        // What is below the counter is inside the van, the elbow too, until it comes out over the end of the counter.
        g.clip(new Path2D(`M-60 -110H100V${COUNTER + 1}H-6V0H-60Z`));
        at(g, stands, COUNTER - 9.6, 0.02 * breath, 1, () => seller(g, hand, mix([-0.8, 0.5], [0.2 + 0.3 * which, 0.5], asks), 0.5 * between(s, 16, 23, 0.6) + 0.5 * (1 - smooth((s - 4) / 1)), breath));
        g.restore();
        counter(g);

        const points: Place = [16, -27 - 1.4 * which + 0.8 * Math.sin(s * 6) * asks];
        const rest: Place = [11, -13];
        const right = mix(mix(rest, points, asks), own, Math.min(1, holds));
        // The other hand comes down beside the face and not across it.
        const joins = mix([-14, -31], [Math.min(own[0] - 1.4, 8.6), own[1] + 1.4], lowers);
        const left = mix([-9.6, -11], [joins[0], joins[1] + 9 * Math.sin(Math.PI * lowers)], Math.min(1, holds));
        const greets = between(s, HANDED - 0.4, 23, 0.5) + (1 - smooth((s - 1.8) / 0.5));
        const looks = mix([0.55 + 0.3 * between(s, 10, 17, 0.6), 0.4 - 0.3 * Math.min(1, greets) - 0.9 * between(s, 15.6, 16.8, 0.4)], [0.8 + 0.06 * which, -0.8], asks);
        at(g, CHILD, -0.6 * greets * Math.abs(Math.sin(beat * 60)), 0, 1, () => child(g, [left, right], looks, { laughs: Math.max(0.85 * Math.min(1, greets), 0.3 * asks), isMerry: licks > 0.6 || eaten > 0.5, open: blinks(t, 12.4) }, Math.max(licks, 0) * (0.6 + 0.4 * Math.sin(beat * 90)), breath));
        if (isHers) at(g, ...cone, 0, 1, () => ice(g, ASKS.map((when) => smooth((s - when) / 0.5)), smooth((s - 10.4) / 0.6)));
        else if (s < CONE_EATEN + 0.4 || s >= HANDED) at(g, CHILD + own[0] + 1, own[1] - 2, 0.05 * Math.sin(beat * 15), 1, () => ice(g, EATS.map((_, i) => (s >= HANDED ? 1 : 1 - smooth((s - EATS[2 - i] + 0.5) / 0.6))), s >= HANDED ? 1 : 1 - 0.96 * smooth((s - CONE_EATEN + 1.2) / 1.4)));
        // The mitten is in front of what it holds.
        if (holds > 0.5) oval(g, mitten.skin, CHILD + right[0] + 0.4, right[1] - 1.4, 3.3, 2.9);
      },
    },
  };
};
