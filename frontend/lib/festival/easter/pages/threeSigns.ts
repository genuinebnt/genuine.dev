import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { skins } from "../../skins";
import { momentOf } from "../../small";
import { RIGHT } from "../../vista";
import { waypoints } from "../../waypoints";
import { quietMeadow } from "./quietMeadow";

type Place = readonly [x: number, y: number];
/** The candle stands on the far side of the egg, so that nothing that comes from the right has to pass it. */
const [EGG, CANDLE] = [48, -20];
const [HIGH, WIDE] = [82, 31];
const FLAME: Place = [CANDLE - 2, -35];
/** A cloth gets warm a hand's breadth over it. */
const WARM: Place = [CANDLE - 4, -67];
/** Where the hand is when one does not see it, and where it is when one does not see the egg in it either. */
const OFF: Place = [262, -30];
const GONE = 304;
/** So long before a sign the wax gets warm, and the pen goes to the egg. */
const WARMS = 1;

/**
 * What happens in the minute, by its seconds: three signs are written with dark wax on a white egg, from the first to the second of each pair, and before each the wax
 * is warmed at the candle. Then red dye runs over all of it, a warm cloth wipes the wax away, and the egg goes to the others.
 */
const WRITES = [[2, 7.4], [9.6, 16.4], [18.6, 30]] as const;
const [POURS, WIPES, GOES] = [[33.4, 37], [41.4, 46.6], [55.6, 57.6]] as const;
/** Then the real one comes out from behind a house, stands, and goes on. */
const STAG_AT = waypoints([[47, -186, 0], [50.6, -126, 0], [54.6, -126, 0], [58.6, -52, 0]]);
/** The page opens when half of the lines are white already. */
const FROM = 44;

/** The endless line, for a life without an end: it comes from behind the egg, and goes on behind it. */
const LINE: Place[][] = [Array.from({ length: 101 }, (_, i) => [-36 + i * 0.72, -62 - 4.6 * Math.sin((i / 100) * TAU * 4.5)] as const)];
/** A branch of the spruce, which is green all year: for youth. */
const SPRUCE: Place[][] = [
  [[-21, -13], [23, -14.6]],
  ...Array.from({ length: 9 }, (_, i): Place[] => {
    const [x, long] = [-17 + i * 4.3, 7.6 - i * 0.62];
    return [[x + long * 0.72, -13.1 - i * 0.16 - long], [x, -13.1 - i * 0.16], [x + long * 0.72, -13.1 - i * 0.16 + long * 0.86]];
  }),
];
/** The stag: for strength. */
const STAG: Place[][] = [
  [[-12, -38], [-9, -41], [2, -41], [6, -44], [8, -49], [13, -48], [13, -46], [9.4, -44.4], [8, -38], [5, -35], [-8, -35], [-12, -32], [-12, -38], [-14.6, -36]],
  [[-11, -33], [-10, -25.6]], [[-7.4, -35], [-6, -25.6]], [[4, -35], [4, -25.6]], [[6.6, -36], [9.6, -31], [8.6, -27.6]],
  [[8, -49], [5.4, -56], [6.4, -53], [2, -55], [5.4, -52], [1, -50.6]], [[9.6, -49], [12.4, -55.6], [11.4, -52.6], [15.6, -54]],
];
/** Every sign as the way of the pen: from where to where, and whether it writes or only goes on to the next stroke. */
const SIGNS = [LINE, SPRUCE, STAG].map((strokes) => {
  const places = strokes.flatMap((stroke) => stroke.map((place, i) => ({ place, isWriting: i > 0 })));
  let long = 0;
  const parts = places.slice(1).map(({ place: to, isWriting }, i) => {
    const from = places[i].place;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    long += length;
    return { from, to, length, ends: long, isWriting };
  });
  return { parts, long };
});
const between = ([x, y]: Place, [a, b]: Place, share: number): Place => [x + (a - x) * share, y + (b - y) * share];
/** The cloth goes to and fro over the egg, from its top down to its foot. */
const wiping = (share: number): Place => [18 * Math.sin(share * TAU * 2.5), -HIGH * 0.9 + share * HIGH * 0.86];
const HAND = waypoints([
  [0, ...OFF], [0.9, ...FLAME], [7.4, ...FLAME], [30 + WARMS, ...FLAME], [32, ...OFF], [33.2, EGG + 13, -88], [POURS[1], EGG + 13, -88], [38.4, ...OFF], [39.6, ...WARM],
  [40.4, ...WARM], [WIPES[0], EGG + wiping(0)[0], wiping(0)[1]], [WIPES[1], EGG + wiping(1)[0], wiping(1)[1]], [48.4, ...OFF], [54.2, ...OFF], [GOES[0], EGG + 27, -40],
  [GOES[1], GONE, -40], [58.8, EGG + 27, -40], [59.2, EGG + 27, -40], [60, ...OFF],
]);

/** Glossary: an egg on which every sign means something, written with wax by candlelight. What the last one means, one can see through the window. */
export const threeSigns: MakeOwnPage = (look) => {
  const { light } = look;
  const { burns, shine, ink, pick, edge, wood, woodDark } = quietMeadow(look);
  const { brown } = skins(look);
  const { pale, near, hint, window, dusk, behind, smoke } = farAway(look, { day: [150, 112, 128], night: [186, 158, 164] });
  const [red, redDark, redLight] = [ink(0.96, 0.86, [176, 34, 44]), ink(0.96, 0.8, [128, 22, 36]), ink(0.7, 0.6, [232, 116, 106])];
  const [shell, shellDark, shellLight] = [pick("#fbf4e6", "#e2d8c8"), pick("#ebdfca", "#c4b8a8"), pick("#ffffff", "#f6efe4")];
  const [wax, white] = [ink(0.96, 0.9, [112, 70, 40]), pick("#fff8ea", "#f4ead8")];
  const [sleeve, sleeveDark, brass] = [pick("#eef0f4", "#c6c8d2"), ink(0.9, 0.78, [196, 56, 58]), ink(0.92, 0.82, [206, 160, 74])];
  const outline = `M0 0C-17 0 ${-WIDE} ${-HIGH * 0.17} ${-WIDE} ${-HIGH * 0.42}C${-WIDE} ${-HIGH * 0.72} -15 ${-HIGH} 0 ${-HIGH}S${WIDE} ${-HIGH * 0.72} ${WIDE} ${-HIGH * 0.42}C${WIDE} ${-HIGH * 0.17} 17 0 0 0Z`;

  /** Through the window: houses with roofs of straw, and a well with its long pole. */
  const village = (g: Pen) => {
    fill(g, pale, "M-330 -14V-22Q-240 -30 -150 -25T-74 -23V-14Z");
    for (const [x, w] of [[-262, 40], [-204, 42]] as const) {
      fill(g, pale, `M${x} -15V-33H${x + w}V-15Z`);
      fill(g, near, `M${x - 6} -30Q${x - 2} -36 ${x + 7} -49Q${x + w / 2} -53 ${x + w - 7} -49Q${x + w + 2} -36 ${x + w + 6} -30Q${x + w / 2} -34 ${x - 6} -30Z`);
      for (const share of [0.24, 0.7]) fill(g, burns ? window([255, 196, 112], 0.5) : near, `M${x + w * share} -20v-6.4h5v6.4Z`);
    }
    fill(g, near, "M-185 -49V-57H-178V-49Z");
  };
  /** One post and a sill: this is a window, and all the rest is inside. */
  const frame = (g: Pen) => fill(g, near, "M-330 -14H-66V-9.6H-330ZM-78 -96H-73.4V-14H-78Z");
  const stag = (g: Pen, x: number) => at(g, x, -16.6, 0, 0.62, () => {
    const steps = 1.4 * Math.sin((x + 126) * 0.5);
    const colour = hint(light ? [120, 84, 70] : [206, 180, 160], 0.62);
    fill(g, colour, "M-13 -14Q-14 -22 -6 -22H6Q9 -25 10 -30L13 -31.4L18 -28.6Q18 -26.6 14.4 -26L12 -18Q10 -13 6 -13H-8Z");
    line(g, colour, 1.9, `M-11 -15L${-11 - 1.6 * steps} 0M-7 -14L${-7 + 1.6 * steps} 0M5 -14L${5 - 1.6 * steps} 0M8.4 -15L${8.4 + 1.6 * steps} 0`);
    line(g, colour, 1.2, "M12 -31Q8 -36 9 -43M9.6 -36L5 -39.4M9 -40L5.4 -44M14 -31Q16 -36 20 -41M16 -35.6L20.6 -36M18.4 -39L23 -40");
  });
  const table = (g: Pen) => {
    const across = g.createLinearGradient(-280, 0, RIGHT, 0);
    for (const [share, much] of [[0, 0], [0.4, 1], [0.86, 1], [1, 0.3]] as const) across.addColorStop(share, `rgba(${wood.slice(4, -1)},${much * 0.6})`);
    fill(g, across, `M-280 1V-1.8H${RIGHT}V1Z`);
  };
  const candle = (g: Pen, flickers: number) => {
    const [x, y] = [CANDLE, -29];
    fill(g, brass, `M${x - 13} 1Q${x - 12} -4 ${x} -4T${x + 13} 1Z`);
    fill(g, brass, `M${x - 6} -9H${x + 6}V-4H${x - 6}Z`);
    fill(g, pick("#f6e6b8", "#f4dda4"), `M${x - 4} -8V${y}Q${x} ${y + 2} ${x + 4} ${y}V-8Z`);
    fill(g, pick("#fff6da", "#fdeec4"), `M${x + 4} ${y}V${y + 9}Q${x + 6.4} ${y + 11} ${x + 6} ${y + 6}Z`);
    line(g, woodDark, 0.8, `M${x} ${y + 1}V${y - 2}`);
    at(g, x, y - 1, 0.09 * flickers, 1, () => {
      fill(g, pick("#f6a94a", "#ffb250"), "M0 0C-4 -1 -4 -6 0 -13C4 -6 4 -1 0 0Z");
      fill(g, "#fff2c0", "M0 -1C-1.8 -1.6 -1.8 -4 0 -7.6C1.8 -4 1.8 -1.6 0 -1Z");
    });
  };
  /** The way of a sign up to `share` of it, and how far the pen has got. */
  const written = (sign: number, share: number): { way: string; tip: Place } => {
    const { parts, long } = SIGNS[sign];
    let tip = parts[0].from;
    let way = `M${tip.join(" ")}`;
    for (const { from, to, length, ends, isWriting } of parts) {
      const much = Math.min(1, 1 - (ends - long * share) / length);
      if (much <= 0) break;
      tip = between(from, to, much);
      way += `${isWriting ? "L" : "M"}${tip.join(" ")}`;
    }
    return { way, tip };
  };
  /** The egg at `clock`. Red runs down from its top, and where the cloth has been the lines are white. */
  const egg = (g: Pen, clock: number) => {
    const runs = smooth((clock - POURS[0] - 0.4) / (POURS[1] - POURS[0]));
    const wiped = smooth((clock - WIPES[0]) / 0.3) * Math.max(0, Math.min(1, (clock - WIPES[0]) / (WIPES[1] - WIPES[0])));
    const isNew = clock > GOES[1];
    const drops = Array.from({ length: 73 }, (_, i) => `${-36 + i} ${-HIGH - 14 + runs * (HIGH + 34) + 6 * Math.sin(i * 0.36) + 4 * Math.sin(i * 0.83 + 1)}`).join("L");
    const [dyed, clean] = [`M-36 -99L${drops}L36 -99Z`, `M-36 -99H36V${-HIGH * 0.98 + 14 + wiped * HIGH}L-36 ${-HIGH * 0.98 + 4 + wiped * HIGH}Z`];
    const colours = (own: string, dark: string, shiny: string) => {
      fill(g, own, outline);
      fill(g, dark, `M${WIDE + 3} 2V-60Q${WIDE - 6} -14 -4 1Z`);
      line(g, shiny, 2.6, "M-20 -52Q-17 -64 -10 -71");
    };
    g.save();
    g.clip(new Path2D(outline));
    colours(shell, shellDark, shellLight);
    if (runs > 0 && !isNew) {
      g.save();
      g.clip(new Path2D(dyed));
      colours(red, redDark, redLight);
      g.restore();
    }
    if (!isNew) {
      const ways = WRITES.map(([from, to], i) => written(i, Math.max(0, Math.min(1, (clock - from) / (to - from)))).way);
      for (const way of ways) line(g, wax, 1.8, way);
      if (wiped > 0) {
        g.clip(new Path2D(clean));
        colours(red, redDark, redLight);
        for (const way of ways) line(g, white, 1.8, way);
      }
    }
    g.restore();
    if (runs < 1 || isNew) line(g, edge, 0.6, outline);
  };

  /** A hand from the right with whatever it is holding, whose tip is at 0, 0. */
  const arm = (g: Pen, [x, y]: Place, fingers: () => void) => {
    const [fromX, fromY] = [x + 20, y - 1];
    // It goes down to the right until it is out of the picture, and does not go through the flame but behind it.
    at(g, fromX + 5, fromY + 3, 0.56, 1, () => {
      const long = Math.max(60, (14 - fromY) / 0.52);
      line(g, brown.skin, 8, "M0 0H26");
      fill(g, sleeve, `M22 -6.6Q${long * 0.5} -8 ${long} -8V9Q${long * 0.5} 8 22 6.6Z`);
      line(g, edge, 0.5, `M${long} -8Q${long * 0.5} -8 22 -6.6V6.6Q${long * 0.5} 8 ${long} 9`);
      // The cuff is embroidered.
      fill(g, sleeveDark, "M22 -6.6H25V6.6H22ZM28 -6.8H29.4V6.9H28ZM37.6 -7H39V7.2H37.6ZM33.4 -3L36 0L33.4 3L30.8 0Z");
    });
    oval(g, brown.skin, fromX + 5, fromY + 2, 7.6, 6.2, 0.5);
    at(g, x, y, 0, 1, fingers);
  };
  /** The pen is a small funnel of brass on a stick, held like any other pen. */
  const pen = (g: Pen) => {
    line(g, brown.skin, 4.2, "M26 4Q18 6 13 -.6");
    line(g, woodDark, 2.4, "M6 -4.4L33 -20");
    fill(g, brass, "M0 0L4 -6.4L8.6 -5.4L6.4 -.6Z");
    line(g, brown.skin, 4.4, "M27 -4Q21 -13 13.6 -8.4");
    line(g, brown.skin, 4.2, "M29 3Q21 0 16.4 -5.6");
    line(g, brown.shade, 0.6, "M26.4 0Q21.4 -2.6 18 -6.6");
  };
  /** A small jug, tipped as far as `pours` says, and what runs out of it. */
  const jug = (g: Pen, pours: number) => {
    if (pours > 0.4) line(g, red, 3 * pours, "M-9 1.4Q-12.4 3 -12.6 8");
    at(g, 6, 2, -0.95 * pours, 1, () => {
      fill(g, ink(0.7, 0.6, [150, 166, 176]), "M-13 -8.6L-9 -7H8.6V7Q8.6 9.6 5 9.6H-5Q-8.6 9.6 -8.6 7V-3Z");
      line(g, red, 1.8, "M-9.6 -7H8");
      line(g, ink(0.8, 0.5, [112, 128, 142]), 2, "M8.6 -4Q14.6 -3 13 2Q12 5.6 8.6 5");
    });
    line(g, brown.skin, 4.4, "M27 4Q22 8.6 17 5.4M28 0Q21 1.6 18 0");
  };
  const cloth = (g: Pen) => {
    fill(g, shellLight, "M-9 -4Q-4 -9 6 -7L22 -5Q24 4 16 8L10 14L6 7Q-6 9 -9 -4Z");
    line(g, edge, 0.6, "M-9 -4Q-4 -9 6 -7L22 -5Q24 4 16 8L10 14L6 7Q-6 9 -9 -4M-2 -4Q6 -2 12 3");
    for (const [y, long] of [[-5.6, 2], [-1.6, 0], [2.4, 2]]) line(g, brown.skin, 4.2, `M26 ${y * 0.6 + 1}Q18 ${y - 3} ${10 + long} ${y}`);
    for (const y of [-3.6, 0.4]) line(g, brown.shade, 0.5, `M23 ${y * 0.7}Q17 ${y - 2.4} 12.6 ${y}`);
  };
  /** Finger and thumb round the side of the egg. */
  const grip = (g: Pen) => {
    line(g, brown.skin, 4.6, "M26 -4Q14 -14 0 -9M27 0Q16 -6 1 -2M27 6Q16 12 2 7");
    line(g, brown.shade, 0.5, "M22 -4.4Q14 -9.4 4 -5.8");
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          dusk(g, "M-330 -96H-78V-14H-330Z", [-96, -14]);
          village(g);
          frame(g);
        });
        table(g);
        shine(g, CANDLE, -35, 60, 1.2);
      },
      moves: (g, seconds) => {
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        const clock = (seconds + FROM) % 60;
        behind(g, () => {
          smoke(g, -181, -57, seconds, 30);
          g.save();
          g.beginPath();
          g.rect(-162, -60, 84, 46);
          g.clip();
          stag(g, STAG_AT(clock)[0]);
          g.restore();
        });
        /** The finished egg goes away to the right, and the next one comes from there. */
        const leaves = clock > GOES[0] && clock < 59 ? HAND(clock)[0] - EGG - 27 : 0;
        at(g, EGG + Math.max(0, leaves), 0, 0, 1, () => {
          oval(g, woodDark, 0, -1.4, 14, 3);
          at(g, 0, -2, 0, 1, () => egg(g, clock));
        });
        let place = HAND(clock);
        for (const [i, [from, to]] of WRITES.entries()) if (clock > from - WARMS && clock < to + WARMS) {
          const { tip } = written(i, Math.max(0, Math.min(1, (clock - from) / (to - from))));
          // First the wax gets warm.
          place = between(FLAME, [EGG + tip[0], tip[1] - 2], smooth((clock - from + WARMS - 0.1) / 0.9) * (1 - smooth((clock - to - 0.1) / 0.9)));
        }
        if (clock > WIPES[0] && clock < WIPES[1]) {
          const [x, y] = wiping((clock - WIPES[0]) / (WIPES[1] - WIPES[0]));
          place = [EGG + x, y];
        }
        arm(g, place, () => {
          if (clock < 32) pen(g);
          else if (clock < 38.4) jug(g, momentOf(clock, [POURS[0]], 3.2, 0.5));
          else if (clock < 50) cloth(g);
          else grip(g);
        });
        candle(g, often(23) + 0.6 * often(37, 1));
      },
    },
  };
};
