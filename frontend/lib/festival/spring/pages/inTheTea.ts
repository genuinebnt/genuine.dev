import { cherry } from "../../cherry";
import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { inJapan } from "./japan";
import { mossGarden } from "./mossGarden";

/** On the boards: the sweets, the bowl with its rim, the kettle on its fire, and the vase. */
const [SWEETS, BOWL, RIM, KETTLE, VASE] = [-60, 22, -45, 108, 170];
/** How wide the tea is, in two directions, and how high it stands. */
const TEA = { rx: 31, ry: 7.2, y: -43.6 } as const;
/** The end of the branch, where the petal comes from; where it touches the tea; and where it runs aground. */
const [TIP, LANDS, AGROUND]: readonly Place[] = [[53, -76], [BOWL - 12, TEA.y - 0.6], [BOWL + 10, TEA.y - 1]];
/** One petal in twenty seconds: when it comes down, when it is at the rim, when the one on it climbs out, sets off, when the petal sinks, when the one is back on the branch, and when the next petal gives way. */
const [ROUND, DOWN, THERE, CLIMBS, OFF, SINKS, BACK, GIVES] = [20, 1.9, 8, 8.4, 11.2, 11.8, 14.6, 17.4];
/** Where on the petal somebody sits, and the end of it that is turned up. */
const [STERN, BOW]: readonly Place[] = [[-8, -2.4], [14, -10]];
/** The old cherry tree on the other bank. */
const OLD = -126;
/** The boards of the veranda begin so far to the left. */
const BOARDS_FROM = -400;

/** One topic: a petal comes down, and of all places it lands in the cup of tea. For one of us that is a voyage. */
export const inTheTea: MakeOwnPage = (look) => {
  const { light } = look;
  const { pick, warm } = mossGarden(look);
  const { twig, pinks } = cherry(look);
  const { shed, glass, burns } = lamplight(look, warm);
  const far = farAway(look, { day: [96, 126, 122], night: [146, 178, 174] });
  const { pale, near, hint, window, behind, smoke } = far;
  const { roof } = inJapan(look, far);
  const dark = pick("#33282c", "#5a525e");
  const [glaze, glazeLight, clay] = [pick("#3f6f86", "#3f6679"), pick("#5f93a8", "#567f91"), pick("#c9a27c", "#9d8068")];

  /** The tea house on the other side of the pond, half in the water on its posts, with a round window. */
  const pond = (g: Pen) => {
    fill(g, pale, "M-340 0 V-9 H240 V0 Z");
    at(g, -222, 0, 0, 1, () => {
      fill(g, pale, "M-35 -12 V-42 H35 V-12 Z");
      roof(g, near, 0, -41, 50, 24, 0.3);
      fill(g, near, "M-45 -13 H49 v3 H-45 Z M-37 -10 h3 v10 h-3 Z M-1 -10 h3 v10 h-3 Z M34 -10 h3 v10 h-3 Z M-45 -20 h3 v8 h-3 Z M46 -20 h3 v8 h-3 Z M-45 -21 h20 v1.8 h-20 Z M29 -21 h20 v1.8 h-20 Z");
      oval(g, burns ? window(warm, 0.42) : near, 0, -27, 9);
      line(g, pale, 1, "M0 -36 V-18 M-9 -27 H9 M-6 -33.6 V-20.4 M6 -33.6 V-20.4");
    });
    fill(g, near, `M${OLD - 30} 0 C${OLD - 26} -8 ${OLD - 16} -10 ${OLD} -10 C${OLD + 14} -10 ${OLD + 22} -7 ${OLD + 27} 0 Z`);
    line(g, near, 4.4, `M${OLD + 3} -8 C${OLD - 6} -24 ${OLD + 7} -36 ${OLD} -54`);
    line(g, near, 2.4, `M${OLD + 1} -36 Q${OLD + 14} -48 ${OLD + 24} -52 M${OLD} -42 Q${OLD - 10} -52 ${OLD - 22} -52`);
  };
  const q = seeded(23);
  /** Every branch that hangs down: how far from the middle, and how long it is. The outer ones begin lower. */
  const strands = Array.from({ length: 21 }, (_, i) => [-42 + i * 4.2 + (q() - 0.5) * 2, 18 + q() * 13 + 10 * Math.sin(i * 0.9) ** 2] as const);
  /** The old cherry tree on the bank, whose branches hang down almost to the water, and the light on the pond. */
  const willowy = (g: Pen, beat: number) => {
    const [ink, flower] = [hint(pinks.b, light ? 0.46 : 0.28), hint(pinks.a, light ? 0.8 : 0.36)];
    g.fillStyle = ink;
    g.beginPath();
    for (const [x, long] of strands) {
      const [from, to, blows] = [OLD + x, OLD + x * 1.12, 3.4 * Math.sin(beat * 8 - x * 0.04)];
      const top = -71 + x * x * 0.0105 + 2 * Math.sin(x * 0.4);
      // Together they are the crown, and each for itself hangs down from it.
      g.moveTo(from - 3.4, top + 4);
      g.quadraticCurveTo(from, top - 5, from + 3.4, top + 4);
      g.quadraticCurveTo(to + 2.6, top + long * 0.6, to + blows, top + long + 6);
      g.quadraticCurveTo(to - 2.6, top + long * 0.6, from - 3.4, top + 4);
    }
    g.fill();
    for (const [i, [x, long]] of strands.entries()) if (i % 2) for (const k of [0.16, 0.5, 0.8]) oval(g, flower, OLD + x * (1 + 0.12 * k) + 3.4 * k * k * Math.sin(beat * 8 - x * 0.04), -71 + x * x * 0.0105 + long * k + (i % 4) * 2, 1.7);
    for (let i = 0; i < 8; i++) {
      const drifts = ((beat / TAU) * 2 + i * 0.29) % 1;
      g.globalAlpha = Math.sin(drifts * Math.PI);
      line(g, light ? "#fbfbfd" : near, 1.2, `M${-296 + i * 34 + drifts * 16} ${-6.6 + (i % 3) * 1.6} h${7 + (i % 4) * 3}`);
    }
    g.globalAlpha = 1;
  };

  /** The boards of a veranda, from the picture to where nothing is any more. */
  const boards = (g: Pen) => {
    const across = g.createLinearGradient(BOARDS_FROM, 0, 230, 0);
    for (const [share, much] of [[0, 0], [0.4, 0.7], [0.85, 1], [1, 0.6]] as const) across.addColorStop(share, `rgba(${light ? "190,146,116" : "126,98,82"},${much * 0.85})`);
    fill(g, across, `M${BOARDS_FROM} 1 V-3 H230 V1 Z`);
    line(g, pick("rgba(122,83,66,.5)", "rgba(20,16,18,.6)"), 0.8, "M-214 -3 V1 M-92 -3 V1 M66 -3 V1 M196 -3 V1");
  };
  /** Three kinds of dumplings on a stick, as one has them under the cherry trees, on a little tray with feet. */
  const sweets = (g: Pen) => at(g, SWEETS, 0, 0, 1, () => {
    fill(g, pick("#a93f3a", "#8c3a37"), "M-25 -8.6 H25 L23.6 -4.6 H18 L17 -1.6 H12 L11 -4.6 H-11 L-12 -1.6 H-17 L-18 -4.6 H-23.6 Z");
    const kinds = [pick("#f4a9c0", "#d993a9"), pick("#fffaf0", "#e6dfd3"), pick("#a9cf8c", "#92b67a")];
    for (const [x, y] of [[-2, -12.4], [2, -19]] as const) {
      line(g, pick("#c9a063", "#9c7f55"), 1.4, `M${x - 21} ${y} H${x + 17}`);
      kinds.forEach((ink, i) => {
        oval(g, ink, x - 4 + i * 9, y, 5, 4.7);
        line(g, "rgba(255,255,255,.4)", 1.1, `M${x - 6 + i * 9} ${y - 2} q1 -1.2 2.4 -1.2`);
      });
    }
  });
  /** A bowl of dark blue glaze, that did not run down as far everywhere. */
  const bowl = (g: Pen) => at(g, BOWL, 0, 0, 1, () => {
    fill(g, clay, "M-13 -10 H13 L11.4 -2.6 H-11.4 Z");
    fill(g, clay, `M-36 ${RIM} C-36 -22 -25 -8 -12 -7.4 H12 C25 -8 36 -22 36 ${RIM} Z`);
    fill(g, glaze, `M-36 ${RIM} C-36 -31 -32 -21 -26 -15 C-22 -11 -19 -17 -14 -15 C-9 -13 -8 -9 -3 -11 C2 -13 3 -17 8 -16 C13 -15 14 -11 19 -13 C28 -17 36 -30 36 ${RIM} Z`);
    line(g, glazeLight, 2, "M-31 -33 C-29 -27 -26 -22 -22 -19");
    oval(g, glazeLight, 0, RIM, 36, 9.4);
    oval(g, pick("#2f576b", "#2c4c5c"), 0, RIM + 0.6, 33.6, 8);
    oval(g, pick("#b9cf74", "#93a862"), 0, TEA.y + 0.2, TEA.rx, TEA.ry);
    oval(g, pick("#cadd8c", "#a5b973"), -3, TEA.y - 0.4, TEA.rx * 0.8, TEA.ry * 0.72);
  });
  /** The near side of the rim hides what lies right behind it. */
  const kettle = (g: Pen) => at(g, KETTLE, 0, 0, 1, () => {
    const [iron, ironLight] = [pick("#4a444c", "#3d3a44"), pick("#676069", "#56525e")];
    // The fire has a bowl of clay for itself.
    fill(g, clay, "M-19 -25 H19 C20 -14 17 -6 12 -2.6 H-12 C-17 -6 -20 -14 -19 -25 Z");
    fill(g, pick("#a9805c", "#7f6654"), "M-21 -28 H21 V-23.6 H-21 Z");
    fill(g, glass("#a5614e", "#ffb469"), "M-8 -8.6 C-9 -18 9 -18 8 -8.6 Z");
    line(g, pick("#7f4a3c", "#c8623a"), 1.4, "M-5 -9.4 l3 -2.6 l2.6 2.6 l2.6 -3 l2 2.6");
    line(g, ironLight, 2.2, "M-13 -46 C-13 -72 13 -72 13 -46");
    fill(g, iron, "M-18 -36 C-19 -46 -10 -50 0 -50 C10 -50 19 -46 18 -36 C17 -30 12 -28 8 -28 H-8 C-12 -28 -17 -30 -18 -36 Z M-15 -40 L-26 -48 L-24 -51 L-11 -46 Z M-7 -50 C-6 -54 6 -54 7 -50 Z");
    oval(g, ironLight, 0, -55, 2, 1.8);
    line(g, ironLight, 1.6, "M-14 -39 h.1 M-9.4 -39 h.1 M-4.8 -39 h.1 M-.2 -39 h.1 M4.4 -39 h.1 M9 -39 h.1 M13.4 -39 h.1 M-11.7 -35 h.1 M-7.1 -35 h.1 M-2.5 -35 h.1 M2.1 -35 h.1 M6.7 -35 h.1 M11.3 -35 h.1");
  });
  /** The branch in its vase leans over all this. */
  const branch = (g: Pen) => {
    twig(g, VASE - 1, -36, -2.12, 66, 41, { R: 6, w: 3, den: 1.4, bend: -0.028 });
    twig(g, VASE - 24, -70, -2.9, 74, 12, { R: 5.6, w: 2.2, den: 1.3, bend: -0.006 });
    at(g, VASE, 0, 0, 1, () => {
      fill(g, pick("#e9e2d4", "#a9a39a"), "M-4.6 -42 H4.6 L4 -33 C13 -28 15 -16 9 -2.6 H-9 C-15 -16 -13 -28 -4 -33 Z");
      fill(g, pick("#8fb3b8", "#6f9094"), "M-12.6 -19 Q0 -14.6 12.6 -19 L12.2 -13 Q0 -8.6 -12.2 -13 Z");
    });
  };

  /** A petal as large as a boat, 31 long: narrow where it has grown, and at the other end broad, turned up, and with the small notch that a cherry petal has. */
  const boat = (g: Pen) => {
    const edge = pick("#e58aa9", "#b96f8b");
    const petal = "M-14.6 -3C-12 3.4 -2 5 5 2.6C11 .6 15.6 -4 17.4 -9.4L14.4 -9.6L13 -13C8.6 -12 7 -8.4 3 -7C-3 -5.4 -10 -7 -14.6 -3Z";
    fill(g, pick("#fbd3df", "#e2b3c4"), petal);
    // What one sees of its underside.
    fill(g, pick("#f3aec4", "#cb8ea6"), "M-14.6 -3C-12 3.4 -2 5 5 2.6C11 .6 15.6 -4 17.4 -9.4C14 -4.6 9.6 -1.6 4 -.6C-2 .4 -10 .6 -14.6 -3Z");
    line(g, edge, 0.8, petal);
    line(g, edge, 0.6, "M-11 -3.2Q-3 -2.4 3 -3.6M-9 -4.6Q-3 -4.4 2.4 -5.4M6.4 -5.4Q9.4 -7 11.6 -9.8");
  };
  /** Red with black dots, 9 long, looking to the right. `opens` is how far its wing cases are up, `holds` how much it holds on. */
  const ladybird = (g: Pen, opens: number, flaps: number, walks: number, holds: number) => {
    line(g, dark, 0.9, [-2.4, 0.4, 3].map((x, i) => `M${x} -1 l${1.2 * Math.sin(walks + i * 2) + (i - 1) * holds} 2.4`).join(" "));
    line(g, dark, 0.7, "M5 -4 Q6 -7 8.4 -7 M5.4 -3.6 Q8 -5.4 9.6 -4.4");
    oval(g, dark, 4.8, -2.8, 2.7, 2.6);
    oval(g, "#fffaf0", 5.8, -3.6, 0.95);
    if (opens > 0.05) for (const turn of [-0.5, 0.1]) at(g, 0, -4, turn - 0.7 * flaps * opens, opens, () => fill(g, pick("rgba(178,200,216,.8)", "rgba(172,192,210,.7)"), "M0 1 C-6 -3 -12 -7 -10 -11 C-5 -13 2 -6 2 0 Z"));
    at(g, 3, -3, 0.9 * opens, 1, () => {
      fill(g, pick("#d9483c", "#c1463c"), "M.8 2.4 H-9 C-9.4 -3 -5.6 -5.6 -3 -5.6 C-.6 -5.4 1 -2.4 .8 2.4 Z");
      line(g, dark, 1.7, "M-3 -2.8 h.1 M-6.4 -1 h.1 M-2 .6 h.1");
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => pond(g));
        boards(g);
        sweets(g);
        bowl(g);
        kettle(g);
        branch(g);
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        const s = t % ROUND;
        behind(g, () => willowy(g, beat));
        shed(g, KETTLE, -13, 40, 0.52 + 0.03 * Math.sin(beat * 41));
        smoke(g, KETTLE - 25, -51, t, 26);

        // The way down: from one side to the other, and flat at every turn.
        const down = s < DOWN ? (s + ROUND - GIVES) / (ROUND - GIVES + DOWN) : s > GIVES ? (s - GIVES) / (ROUND - GIVES + DOWN) : 1;
        const swing = Math.sin(down * Math.PI * 3) * 17 * (1 - down * 0.6);
        const falling: Place = [TIP[0] + (LANDS[0] - TIP[0]) * down - swing, TIP[1] + (LANDS[1] - TIP[1]) * down ** 1.3];
        const isFalling = s < DOWN || s > GIVES;
        const sails = smooth((s - DOWN - 0.6) / (THERE - DOWN - 0.6));
        const rocks = Math.exp(-Math.max(0, s - DOWN) * 0.9);
        const afloat: Place = [LANDS[0] + (AGROUND[0] - LANDS[0]) * sails, LANDS[1] + (AGROUND[1] - LANDS[1]) * sails + 2 * Math.sin(sails * Math.PI) + 0.5 * Math.sin(beat * 33)];

        // The rings on the tea, wider and wider: where it has come down, and where it goes under.
        const sunk = smooth((s - SINKS) / 3.2);
        g.save();
        g.beginPath();
        g.ellipse(BOWL, TEA.y, TEA.rx, TEA.ry, 0, 0, TAU);
        g.clip();
        for (const [x, when] of [[LANDS[0], DOWN], [LANDS[0], DOWN + 0.7], [LANDS[0], DOWN + 1.5], [AGROUND[0] + 5, SINKS + 1.6], [AGROUND[0] + 5, SINKS + 2.6]] as const) {
          const age = (s - when) / 3.4;
          if (age <= 0 || age >= 1) continue;
          g.globalAlpha = 0.8 * (1 - age);
          line(g, pick("#f4fbdc", "#dbe8b4"), 1.1, `M${x - 36 * age} ${LANDS[1]} a${36 * age} ${8.4 * age} 0 1 0 ${72 * age} 0 a${36 * age} ${8.4 * age} 0 1 0 ${-72 * age} 0`);
        }
        g.restore();
        g.globalAlpha = 1;
        const rocking = 0.14 * rocks * Math.sin(s * 5) + 0.05 * Math.sin(beat * 33);
        // It has done its work, and goes down as a ship does, the bow last.
        if (s > DOWN && sunk < 1) {
          g.save();
          g.beginPath();
          g.rect(BOWL - 60, -120, 120, 120 + afloat[1] + 4.6 - 2 * smooth((s - SINKS) / 0.8));
          g.clip();
          at(g, afloat[0] + 5 * sunk, afloat[1] + 21 * sunk ** 1.5, rocking - 0.62 * smooth((s - SINKS) / 2), 1, () => boat(g));
          g.restore();
        }

        // The next one opens at the end of the branch, long before it is needed.
        const opens = smooth((s - THERE) / 4);
        const lean = -0.5 * Math.sin(down * Math.PI * 3 + 0.5) * smooth(down * 5) * (1 - smooth(down * 4 - 3));
        const grown = 0.06 * Math.sin(beat * 15) * smooth((GIVES - s) / 0.7);
        if (isFalling) at(g, ...falling, lean, 1, () => {
          g.scale(1, 0.86 + 0.14 * Math.cos(down * Math.PI * 6));
          boat(g);
        });
        // It opens from where it is held.
        else if (opens > 0) at(g, TIP[0] + BOW[0], TIP[1] + BOW[1], grown, opens, () => at(g, -BOW[0], -BOW[1], 0, 1, () => boat(g)));

        /** Where the one on it sits, or how far along it that one has come. */
        const onBoat = ([x, y]: Place, turn: number, [sx, sy]: Place): Place => [x + sx * Math.cos(turn) - sy * Math.sin(turn), y + sx * Math.sin(turn) + sy * Math.cos(turn)];
        const rim: Place = [BOWL + 34, RIM - 1.4];
        const [walks, climbs] = [smooth((s - CLIMBS) / 1.3), smooth((s - CLIMBS - 1.3) / 0.9)];
        const flies = smooth((s - OFF) / (BACK - OFF));
        const isUp = s > OFF && s < GIVES;
        const along: Place = [STERN[0] + (BOW[0] - 1 - STERN[0]) * walks, STERN[1] + (BOW[1] - STERN[1]) * walks ** 2.4];
        const seat = isFalling ? onBoat(falling, lean, STERN) : isUp ? mix(rim, onBoat(TIP, grown, STERN), flies) : mix(onBoat(afloat, rocking, along), rim, climbs);
        const flight = Math.sin(flies * Math.PI);
        const hops = 2.4 * Math.sin(climbs * Math.PI) * (isUp ? 0 : 1);
        at(g, seat[0] - 20 * flight, seat[1] - 5 * flight - hops, isFalling ? lean : isUp ? grown * flies - 0.5 * flight : rocking - 0.5 * Math.sin(walks * Math.PI) * walks * (1 - climbs), 0.76, () => {
          const wings = smooth((s - OFF + 0.7) / 0.6) * (1 - smooth((s - BACK) / 0.4));
          ladybird(g, wings, Math.sin(s * 44), (walks > 0 && climbs < 1) ? s * 14 : 0, isFalling ? 1 : 0);
        });
      },
    },
  };
};
