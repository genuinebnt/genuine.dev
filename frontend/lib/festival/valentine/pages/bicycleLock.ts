import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { quietPark } from "./quietPark";
import { smallTown, type House } from "./smallTown";

/** The bridge: its middle, how far it goes to each side, and how high the way over it is at `x`. */
const [MIDDLE, HALF] = [20, 92];
const deck = (x: number) => -33 + 17 * ((x - MIDDLE) / HALF) ** 2;
const RAIL = 21;
const [LAMP, HEART, OWN, BICYCLE, FISH] = [-24, -2, 21, 62, 20];
/** All the others: where each hangs, how high over the way, its colour, and how it leans. */
const LOCKS = [[-65, 13, 0, 0.2], [-58, 7, 2, -0.1], [-51, 14, 4, 0], [-44, 7.4, 1, 0.24], [-37, 14, 3, -0.2], [-34, 6.4, 0, 0], [-13, 14.4, 5, 0.1], [-11, 6.4, 3, -0.2], [8.4, 14, 0, -0.1], [7, 6, 2, 0.16], [36, 13.6, 4, 0.1], [35, 5.6, 1, -0.2], [90, 13, 2, 0.16], [91, 5.6, 0, -0.1], [98, 9.6, 3, 0], [103, 14, 5, 0.12]] as const;
const COLOURS: readonly Rgb[] = [[206, 166, 92], [146, 154, 170], [112, 146, 184], [126, 162, 134], [216, 152, 146], [160, 140, 184]];
/** The old town a long way up the river, and in which of its houses there is a light. */
const TOWN: readonly House[] = [[-226, 14, 11, 7, 0], [-209, 12, 15, 0, 0], [-194, 16, 12, 8, 0], [-175, 12, 17, 6, 0], [-145, 15, 13, 7, 0], [-127, 12, 10, 0, 0], [158, 15, 12, 7, 0], [176, 12, 16, 0, 0], [191, 15, 11, 7, 0]];
const AT_HOME = [[-220, 7], [-172, 12], [-138, 8], [182, 11]] as const;
/** Seconds of every twenty: the fish comes up, looks at all the locks up there, and goes down again. */
const [UP, LOOKS, DOWN] = [15.6, 1.8, 5];
/** Seconds of the minute in which a boat goes past the town. */
const BOAT = { from: 26, takes: 24 };

/** Graph: what hangs together. Whoever had no other lock with them has taken the one of the bicycle; and the river does not keep a key for anybody. */
export const bicycleLock: MakeOwnPage = (look) => {
  const { light } = look;
  const { ground, shine, lantern, heart, ink, pick, dark } = quietPark(look);
  const { pale, near, lit, behind, houses } = smallTown(look);
  const [stone, stoneDark] = [ink(0.56, 0.5, [176, 164, 172]), ink(0.66, 0.44, [142, 130, 144])];
  const [iron, steel] = [ink(0.66, 0.56, light ? [104, 110, 128] : [140, 148, 170]), ink(0.7, 0.62, light ? [92, 98, 114] : [168, 176, 196])];
  const inks = COLOURS.map((colour) => ink(0.74, 0.56, colour));
  const [paint, paintDark] = [ink(0.96, 0.78, [0, 142, 150]), ink(0.96, 0.62, [0, 104, 114])];
  const [leather, tyre] = [ink(0.88, 0.62, [168, 104, 72]), ink(0.78, 0.6, light ? [78, 80, 96] : [126, 130, 150])];
  const red = ink(0.96, 0.84, [216, 60, 80]);
  const [scales, scalesDark, belly, brass] = [ink(0.96, 0.8, [246, 142, 74]), ink(0.96, 0.7, [214, 98, 44]), ink(0.96, 0.82, [252, 206, 158]), ink(0.96, 0.86, [226, 172, 62])];

  const along = (from: number, to: number, above: number) => Array.from({ length: 33 }, (_, i) => from + ((to - from) * i) / 32).map((x, i) => `${i ? "L" : "M"}${x.toFixed(1)} ${(deck(x) - above).toFixed(1)}`).join("");
  /** One arch of stone, its railing, and what lovers have hung on it. */
  const bridge = (g: Pen) => {
    const [from, to] = [MIDDLE - HALF, MIDDLE + HALF];
    line(g, iron, 1.5, along(from, to, RAIL));
    line(g, iron, 0.9, along(from, to, 3));
    let bars = "";
    for (let x = from + 4; x < to; x += 8) bars += `M${x} ${deck(x) - 3}V${deck(x) - RAIL}`;
    line(g, iron, 0.6, bars);
    for (const [x, up, colour, lean] of LOCKS) at(g, x, deck(x) - up, lean, 1, () => {
      line(g, steel, 0.9, "M-1.5 0V-1.6A1.5 1.6 0 0 1 1.5 -1.6V0");
      fill(g, inks[colour], "M-2.7 -.4H2.7V4H-2.7Z");
    });
    g.fillStyle = stone;
    g.fill(new Path2D(`${along(from, to, 0)}Q${to + 14} -10 ${to + 34} 1H${from - 34}Q${from - 14} -10 ${from} ${deck(from)}ZM-36 1A56 25.6 0 0 1 76 1Z`), "evenodd");
    line(g, stoneDark, 1.4, `M${from - 34} 1Q${from - 14} -10 ${from} ${deck(from)}${along(from, to, 0).replace("M", "L")}Q${to + 14} -10 ${to + 34} 1M-36 1A56 25.6 0 0 1 76 1`);
    for (const x of [from, to]) line(g, iron, 2, `M${x} ${deck(x)}V${deck(x) - RAIL - 1}`);
  };
  /** The post in the railing with the lantern on it: the one light. */
  const post = (g: Pen) => {
    fill(g, stoneDark, `M${LAMP - 3.4} ${deck(LAMP)}V${deck(LAMP) - 25}H${LAMP + 3.4}V${deck(LAMP)}ZM${LAMP - 4.6} ${deck(LAMP) - 25}H${LAMP + 4.6}V${deck(LAMP) - 27}H${LAMP - 4.6}Z`);
    at(g, LAMP, deck(LAMP) - 42, 0, 1, () => lantern(g));
  };
  /** It leans there, 48 long, the ground at 0, 0, and does not have its lock any more. */
  const bicycle = (g: Pen) => {
    for (const x of [-11, 12]) {
      g.strokeStyle = tyre;
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(x, -7.4, 6.8, 0, TAU);
      g.stroke();
      line(g, ink(0.4, 0.4, [120, 126, 146]), 0.4, `M${x - 6.6} -7.4h13.2M${x} -14V-.8M${x - 4.6} -12l9.2 9.2M${x + 4.6} -12l-9.2 9.2`);
    }
    line(g, paintDark, 1.5, "M-11 -7.4L-5.6 -16.4L-1 -7.4ZM-1 -7.4L8.4 -16.6L-5.6 -16.4M12 -7.4L8 -20.6");
    line(g, paint, 1.5, "M-1 -7.4L8.6 -16.8M12 -7.4L8 -20.6");
    line(g, steel, 1, "M-5.6 -16.4L-6.4 -19.4M8 -20.6Q8 -23 4.6 -22.6");
    fill(g, leather, "M-10.6 -20.6Q-6 -22 -2.6 -20Q-5 -18.4 -10 -18.6Z");
    line(g, leather, 1.5, "M4.8 -22.7H2.8");
    // A basket in front.
    fill(g, leather, "M10 -21.6H18.6L17.4 -14.8H11.2Z");
    line(g, pick("rgba(255,240,220,.5)", "rgba(20,16,20,.4)"), 0.5, "M10.4 -19.4H18.2M10.8 -17H17.8M13 -21.6L13.2 -14.8M15.8 -21.6L15.4 -14.8");
    oval(g, steel, -1, -7.4, 1.5);
  };
  /** The lock of the bicycle, three times as large as the others. It hangs from the upper rail at 0, 0. */
  const ownLock = (g: Pen) => {
    line(g, steel, 1.9, "M-3.6 10V2A3.6 3.6 0 0 1 3.6 2V10");
    fill(g, paint, "M-5.8 9.4H5.8V13.4H-5.8Z");
    oval(g, dark, 3.4, 11.4, 0.7);
  };
  const redLock = (g: Pen) => {
    line(g, steel, 1.1, "M-2.4 4.4V1.6A2.4 2.4 0 0 1 2.4 1.6V4.4");
    heart(g, 0, 7.6, 4.6);
    g.fillStyle = red;
    g.fill();
    oval(g, pick("#7a2436", "#4a1622"), 0, 7, 0.9);
    line(g, pick("#7a2436", "#4a1622"), 0.8, "M0 7V9.2");
  };
  /** A carp from the side, 47 long, its middle at 0, 0. By its ring it has in its mouth what it has found down there. `up` is how far it looks up, `beats` what its tail does. */
  const fish = (g: Pen, open: number, up: number, beats: number) => {
    at(g, 15, -4, 0.16 * beats, 1, () => fill(g, scalesDark, "M-2 -3.4C4 -6 8 -12 14 -14.6C12.6 -8 12.4 -3 14.6 3.4C8 2.4 3 1.4 -2 2.6Z"));
    fill(g, scalesDark, "M-8 -13C-5 -20.6 4 -20.4 9.6 -14.6L9 -9Z");
    fill(g, scales, "M-21 -5.4C-18.6 -13.4 -9 -17 0 -15.6C7 -14.6 12 -9.6 16.4 -8V-1C10 1 4 7 -5 7C-13 7 -19 2.6 -21 -5.4Z");
    fill(g, belly, "M-19.4 -1.4C-13 2.6 -2 3 9 .8C4 4.6 0 7 -5 7C-12 7 -17 3.6 -19.4 -1.4Z");
    line(g, scalesDark, 0.9, "M-7.4 -13.4Q-3.4 -6 -7 2.4M-1 -10.6q2 2 0 4.2M4 -9.6q2 2 0 4.2M-1.6 -4q2 2 0 4.2M3.6 -3.4q1.8 1.8 0 3.8M9 -7.4q1.6 1.8 0 3.6");
    fill(g, scalesDark, "M-5 .4C-1 -.4 3 2 4.6 5.4C1 6.6 -3 5 -5 .4Z");
    oval(g, "#ffffff", -13.4, -8.4, 3.4);
    oval(g, dark, -14 + 0.8 * up, -8.2 - 1.1 * up, 1.9, open < 0.4 ? 0.4 : 1.9);
    // The key, straight on before it.
    g.strokeStyle = brass;
    g.lineWidth = 1.9;
    g.beginPath();
    g.arc(-23.4, -3.6, 3.5, 0, TAU);
    g.stroke();
    line(g, brass, 2, "M-27 -3.6H-41M-40 -3.6V.8M-36 -3.6V0");
    line(g, scalesDark, 1.7, "M-21.6 -5.6Q-19 -5 -16.8 -2.8");
    line(g, scales, 2, "M-21.4 -3.4Q-19.6 -1.8 -17.6 -.8");
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          houses(g, TOWN, []);
          fill(g, pale, "M-161 0V-25H-151V0Z");
          fill(g, near, "M-162.4 -25H-149.6L-156 -39ZM-330 1V-3.4H230V1Z");
          for (const [x, up] of AT_HOME) fill(g, lit, `M${x} ${-up}h2.4v3.4h-2.4Z`);
        });
        ground(g, light ? [166, 194, 214] : [70, 92, 128]);
        shine(g, LAMP, deck(LAMP) - 33, 33, 1.4);
        bridge(g);
        post(g);
        at(g, HEART, deck(HEART) - RAIL + 0.6, -0.06, 1.12, () => redLock(g));
        at(g, BICYCLE, deck(BICYCLE), 0.15, 1.42, () => bicycle(g));
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        // Over there a boat goes by, on its way home.
        const sails = (t - BOAT.from) / BOAT.takes;
        if (sails > 0 && sails < 1) at(g, -256 + 150 * sails, -0.4 + 0.4 * often(14), 0, 1, () => {
          g.globalAlpha = smooth(sails / 0.2) * (1 - smooth((sails - 0.8) / 0.2));
          fill(g, near, "M-16 -5H17L13 1H-13ZM-9 -5V-11H4V-5ZM-1 -11H1V-16H-1Z");
          for (const x of [-7, -2]) fill(g, lit, `M${x} -9.6h3v3h-3Z`);
          g.globalAlpha = 1;
        });
        // It has been hung there just now, and it is so heavy that it swings for a long time.
        at(g, OWN, deck(OWN) - RAIL, 0.24 * Math.exp(-since / 6) * Math.sin(since * TAU * 0.62) * smooth(since / 0.2) + 0.05 * often(16), 1.5, () => ownLock(g));
        // The river goes on.
        for (const [i, [x, wide]] of ([[-14, 9], [44, 8], [60, 5], [-104, 8], [142, 9]] as const).entries()) line(g, light ? "rgba(118,156,188,.6)" : "rgba(150,184,226,.45)", 0.9, `M${x + 4 * often(5, i * 2) - wide * (0.7 + 0.3 * often(17, i))} ${-1.6 - (i % 2) * 1.6}h${wide * (1.4 + 0.6 * often(17, i))}`);
        // Rings in the water, whenever the fish has come up or gone down.
        for (const begins of [UP + 0.2, DOWN, DOWN + 0.9]) {
          const ago = (since - begins + 20) % 20;
          if (ago > 5) continue;
          g.strokeStyle = light ? `rgba(118,156,188,${0.9 * (1 - ago / 5)})` : `rgba(150,184,226,${0.7 * (1 - ago / 5)})`;
          g.lineWidth = 0.9;
          g.beginPath();
          g.ellipse(FISH, -2.2, 18 + 5 * ago, 0.8 + 0.4 * ago, 0, 0, TAU);
          g.stroke();
        }
        const out = momentOf(since, [UP, UP - 20], 20 - UP + DOWN - 0.6, 0.7);
        const looksUp = momentOf(since, [LOOKS], DOWN - LOOKS + 1, 0.35);
        if (out > 0) {
          g.save();
          g.clip(new Path2D("M-34 -40H70V-1.4H-34Z"));
          at(g, FISH + 6, -1.4 + 22 * (1 - out) + 0.6 * often(24), 0.05 + 0.13 * looksUp + 0.03 * often(18) - 0.3 * (1 - out), 1, () => fish(g, blinks(t, 18.8), looksUp, often(45)));
          g.restore();
        }
      },
    },
  };
};
