import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { skins } from "../../skins";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { RIGHT } from "../../vista";
import { waypoints } from "../../waypoints";
import { faces } from "./faces";
import { quietMeadow } from "./quietMeadow";

/** The candle stands on the far side of the egg, so that no sleeve comes near it; the wax is kept warm in a small pot on this side. */
const [EGG, CANDLE, POT] = [42, -22, 73];
const [HIGH, WIDE] = [82, 31];
/** How high the table is of which one sees the front, where it begins, and how much one sees of its top: what is behind it ends there. */
const TABLE = { high: 12, from: -50, top: 1.8 };
/** So much smaller is the egg in the picture than its signs are written down here, and with it the hand and what that holds. */
const SMALL = 0.7;
/** Where she sits behind the table; her shoulders, seen from there; and either half of her arm. */
const PAINTER = 113;
/** The basket behind the table, between the egg and her, where the finished eggs go and the white ones come from: its middle, half its width, and how far one sees it over the table. */
const BASKET = { x: 70, half: 25, rim: -7.4 };
/** So high the egg is lifted to get over its rim, and so far it goes down in it. */
const [OVER, DOWN] = [10, 76];
const SHOULDERS: readonly [Place, Place] = [[-20, -28], [14, -28]];
const HALF_ARM = 22;
/** From the tip of what the hand holds to the hand itself. */
const TO_HAND: Place = [17.5, 0.8];
/** The tip of the pen in the wax. */
const DIP: Place = [POT + 0.6, -11];
/** Where the hand is for a moment when it fetches something from the drawer or puts it back. */
const OFF: Place = [79, 12.4];
/** So long before a sign the pen goes into the wax and then to the egg, and so long after it back: between two signs there is time for both. */
const WARMS = 1;

/**
 * What happens in the minute, by its seconds: three signs are written with dark wax on a white egg, from the first to the second of each pair, and before each the pen
 * goes into the wax. Then red dye runs over all of it, and a warm cloth wipes the wax away. She lifts the egg over to her, lets it down into the basket beside her, where the
 * others are, and lifts a white one out.
 */
const WRITES = [[3.4, 8.2], [10.2, 16.4], [18.6, 30]] as const;
const [POURS, WIPES] = [[33.4, 37], [41.4, 46.6]] as const;
const [TAKES, LOWERS, LIFTS, PUTS] = [[54.6, 55.6], [55.5, 56.7], [57.4, 58.6], [58.5, 59.3]] as const;
/** In the middle of that nobody sees which egg it is. */
const CHANGES = 57;
/** Then the real one comes out from behind a house and stands there, and it goes on when somebody is back who could see it. By the seconds since the middle of the minute. */
const STAG_AT = waypoints([[19, -186, 0], [22.6, -126, 0], [28.2, -126, 0], [32.4, -52, 0]]);
/** The page opens when half of the lines are white already. */
const FROM = 44;

/** The endless line, for a life without an end: it comes from behind the egg, and goes on behind it. */
const LINE: Place[][] = [Array.from({ length: 101 }, (_, i) => [-22 + i * 0.44, -62 - 4.6 * Math.sin((i / 100) * TAU * 3)] as const)];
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
/** A place on the egg, in the picture. */
const onEgg = ([x, y]: Place): Place => [EGG + x * SMALL, y * SMALL - 1.6];
/** The cloth goes to and fro over the egg, from its top down to its foot. */
const wiping = (share: number) => onEgg([18 * Math.sin(share * TAU * 2.5), -HIGH * 0.9 + share * HIGH * 0.86]);
/** Where on the egg she takes hold of it: her arm goes round it. And where that hand lies while she is proud of it. */
const [SIDE, PROUD] = [onEgg([-10, -26]), onEgg([15, -44])];
/** While an egg goes down between them or comes up, her hands lie on the rim of the basket, on both sides of the pot; from the moment on at which the egg is so far down. */
const [RIMS, ON_RIM] = [[[57 - TO_HAND[0], -9.8], [89, -9]], 20] as const;
/** The seconds at which the pen goes back into the wax, the jug into the drawer, and then the cloth. */
const [PEN_BACK, JUG_COMES, JUG_BACK, CLOTH_BACK] = [30 + WARMS, 31.9, 38.3, 47.7] as const;
const HAND = waypoints([
  [0, ...DIP], [PEN_BACK, ...DIP], [JUG_COMES, ...OFF], [33.2, ...onEgg([13, -88])], [POURS[1], ...onEgg([13, -88])], [JUG_BACK, ...OFF], [39.6, POT - 11, -22],
  [40.4, POT - 11, -22], [WIPES[0], ...wiping(0)], [WIPES[1], ...wiping(1)], [CLOTH_BACK, ...OFF], [48.7, ...PROUD], [53.7, ...PROUD], [TAKES[0], ...SIDE], [PUTS[1], ...SIDE], [60, ...DIP],
]);
/** Four fingers, each from the palm over its middle to its tip: round the pen, the thumb last; on the shell; and over the rim. */
type Fingers = readonly (readonly [number, number, number, number, number, number])[];
const ROUND_PEN: Fingers = [[27, -4, 21, -13, 13.6, -8.4], [29, 1, 21, -3, 15.4, -6.6], [29, 3, 21, 0, 16.4, -5.6], [26, 4, 18, 6, 13, -0.6]];
const ON_SHELL: Fingers = [[24, -4, 18, -10, 11, -9], [25, -1, 17, -5.6, 9, -4.4], [25, 2, 17, 0, 9.6, 0.4], [25, 5, 19, 8, 13, 6]];
const OVER_RIM: Fingers = [[20, 0, 18.4, 3, 19, 7], [23.6, 0.6, 22.8, 4.4, 23.2, 8.4], [27.2, 0.6, 27.2, 4.4, 27.2, 8.2], [30.4, 0, 31.4, 3, 31, 6.8]];
const ON_TABLE: Fingers = [[24, -1, 19, -3, 14.6, 0.4], [24, 0.4, 18, -1, 13, 2], [25, 1.6, 19.6, 1.2, 14.4, 3.4], [27, 2, 23, 3, 19.4, 4.2]];
const between = (from: Fingers, to: Fingers, share: number): Fingers => from.map((finger, i) => finger.map((v, k) => v + (to[i][k] - v) * share) as unknown as Fingers[number]);

/** Glossary: an egg on which every sign means something, written with wax by candlelight. What the last one means, stands outside the window, just when she looks into her basket. */
export const threeSigns: MakeOwnPage = (look) => {
  const { light } = look;
  const { burns, shine, ink, pick, edge, wood, woodDark } = quietMeadow(look);
  const { brown } = skins(look);
  const face = faces(look);
  const { pale, near, hint, window, dusk, behind, smoke } = farAway(look, { day: [150, 112, 128], night: [186, 158, 164] });
  const [red, redDark, redLight] = [ink(0.96, 0.86, [176, 34, 44]), ink(0.96, 0.8, [128, 22, 36]), ink(0.7, 0.6, [232, 116, 106])];
  const [shell, shellDark, shellLight] = [pick("#fbf4e6", "#e2d8c8"), pick("#ebdfca", "#c4b8a8"), pick("#ffffff", "#f6efe4")];
  const [wax, white] = [ink(0.96, 0.9, [112, 70, 40]), pick("#fff8ea", "#f4ead8")];
  const [sleeve, sleeveDark, brass] = [pick("#eef0f4", "#c6c8d2"), ink(0.9, 0.78, [196, 56, 58]), ink(0.92, 0.82, [206, 160, 74])];
  const [vest, vestDark] = [ink(0.88, 0.66, light ? [74, 92, 84] : [98, 122, 112]), ink(0.9, 0.5, light ? [52, 68, 62] : [70, 92, 84])];
  const woodLight = ink(0.56, 0.78, [186, 142, 106]);
  const [scarf, scarfDark] = [ink(0.92, 0.8, [232, 184, 92]), ink(0.92, 0.7, [204, 146, 62])];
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
  const floor = (g: Pen) => {
    const across = g.createLinearGradient(-280, 0, TABLE.from, 0);
    across.addColorStop(0, `rgba(${wood.slice(4, -1)},0)`);
    across.addColorStop(0.6, `rgba(${wood.slice(4, -1)},.6)`);
    fill(g, across, `M-280 1V-1.8H${TABLE.from + 6}V1Z`);
  };
  /** An old table with drawers, closed down to the floor. Its top is at 0. */
  const table = (g: Pen) => {
    const { high, from, top } = TABLE;
    const ends = (colour: string) => {
      const along = g.createLinearGradient(RIGHT - 34, 0, RIGHT, 0);
      along.addColorStop(0, colour);
      along.addColorStop(1, colour.replace(")", ",0)").replace("rgb(", "rgba("));
      return along;
    };
    fill(g, ends(wood), `M${from + 4} 0H${RIGHT}V${high + 1}H${from + 4}Z`);
    for (let x = from + 9; x < RIGHT - 60; x += 58) {
      line(g, woodDark, 0.8, `M${x} 4H${x + 52}V${high - 1.4}H${x}Z`);
      oval(g, woodDark, x + 26, 7.2, 1.5, 1.3);
    }
    fill(g, ends(woodLight), `M${from} ${-top}H${RIGHT}V1.4H${from}Z`);
    fill(g, ends(woodDark), `M${from + 1} 1.4H${RIGHT}V2.1H${from + 1}Z`);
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
      tip = mix(from, to, much);
      way += `${isWriting ? "L" : "M"}${tip.join(" ")}`;
    }
    return { way, tip };
  };
  /** The egg at `clock`. Red runs down from its top, and where the cloth has been the lines are white. */
  const egg = (g: Pen, clock: number) => {
    const runs = smooth((clock - POURS[0] - 0.4) / (POURS[1] - POURS[0]));
    const wiped = smooth((clock - WIPES[0]) / 0.3) * Math.max(0, Math.min(1, (clock - WIPES[0]) / (WIPES[1] - WIPES[0])));
    const isNew = clock > CHANGES;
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

  /** A wide white sleeve from the shoulder to the hand, embroidered above the wrist. */
  const arm = (g: Pen, from: Place, to: Place, side: Place) => {
    const joint = elbow(from, to, HALF_ARM, side);
    const [cuff, above] = [mix(joint, to, 0.76), mix(joint, to, 0.6)];
    line(g, brown.skin, 5, `M${cuff.join(" ")}L${to.join(" ")}`);
    const way = `M${from.join(" ")}L${joint.join(" ")}L${cuff.join(" ")}`;
    line(g, edge, 9.4, way);
    line(g, sleeve, 8.6, way);
    const long = Math.hypot(to[0] - joint[0], to[1] - joint[1]) || 1;
    const [acrossX, acrossY] = [(-(to[1] - joint[1]) / long) * 3.6, ((to[0] - joint[0]) / long) * 3.6];
    for (const [[x, y], wide] of [[cuff, 2.2], [above, 1.1]] as const) line(g, sleeveDark, wide, `M${x - acrossX} ${y - acrossY}L${x + acrossX} ${y + acrossY}`);
    oval(g, brown.skin, ...to, 5.2, 4.4, 0.4);
  };
  /** What she holds, whose tip is at `x`, `y`, with her fingers round it. */
  const holding = (g: Pen, place: Place, fingers: () => void) => at(g, ...place, 0, SMALL, fingers);
  /** The painter from the table up; her chin is over it. `turn` is where she looks, from -1 to 1, and `bends` how far she bends her head to look into the basket. */
  const painter = (g: Pen, turn: number, lean: number, bends: number, { open, smile, brows, breath }: { open: number; smile: number; brows: number; breath: number }) => {
    fill(g, vest, `M-24 14C${-25 - breath * 0.4} -10 -26 -26 -19 -31Q-13 -35 -7 -35.6H8C18 -31 ${21 + breath * 0.4} -14 20 14Z`);
    fill(g, sleeve, "M-7 -36L-1 -19L6 -36Z");
    line(g, sleeveDark, 1.2, "M-6.6 -35L-1 -19.6L5.6 -35");
    line(g, vestDark, 1, "M-1 -19V14");
    for (const y of [-14, -8, -2]) oval(g, brass, 2, y, 1.1);
    line(g, brown.shade, 9, "M-1 -35L-2 -42");
    // However far she leans over, her head stays above her arm.
    at(g, -5 - 20 * lean, -51 + 5 * lean, 0.14 * turn - 0.7 * lean - 0.26 * bends, 1, () => {
      face(g, { ...brown, hair: white }, 15, turn, { open, smile, brows });
      // The kerchief goes round all of the face but its front, and is tied under the chin.
      const lies = Math.sin(turn * 1.25);
      const opening = new Path2D("M-40 -40H40V40H-40Z");
      opening.ellipse(6.6 * lies, 2.6, 11.4 - 0.6 * Math.abs(lies), 13.2, 0, 0, TAU);
      g.save();
      g.clip(opening, "evenodd");
      oval(g, scarf, -3 * lies, -0.6, 16.4, 17);
      for (const [x, y] of [[-9, -11.6], [-1, -14.6], [7, -12.4], [12.6, -6], [13.4, 2.4], [9.6, 9.6], [-13.4, -4], [-13, 5]]) {
        oval(g, sleeveDark, x - 3 * lies, y, 1.5);
        oval(g, sleeve, x - 3 * lies, y, 0.6);
      }
      g.restore();
      const x = 3.4 * lies;
      fill(g, scarf, `M${x} 14.6L${x - 7} 21.6L${x - 1.6} 21ZM${x} 14.6L${x + 6} 22.4L${x + 0.6} 21Z`);
      oval(g, scarfDark, x, 15.4, 2.4, 2);
    });
  };
  /** The wax in its pot, over a small flame that one does not see. */
  const pot = (g: Pen) => {
    line(g, woodDark, 1.4, `M${POT - 6} 0L${POT - 5} -6M${POT + 6} 0L${POT + 5} -6`);
    oval(g, burns ? "#ffb45a" : pick("#e9b469", "#a5794c"), POT, -2.4, 1.6, 2);
    fill(g, brass, `M${POT - 7.6} -12H${POT + 7.6}Q${POT + 6.6} -4.6 ${POT} -4.6T${POT - 7.6} -12Z`);
    oval(g, wax, POT, -12, 7, 1.8);
  };
  /** The side of the basket that is towards us, over the edge of the table. */
  const basket = (g: Pen) => {
    const { x, half, rim } = BASKET;
    const [wicker, wickerDark] = [ink(0.5, 0.62, [206, 172, 128]), ink(0.6, 0.5, [170, 130, 92])];
    line(g, ink(0.6, 0.6, [232, 204, 130]), 0.9, `M${x - 19} ${rim}l-3 -3.4M${x - 9} ${rim}l2 -3M${x + 2} ${rim}l-2.4 -3.6M${x + 14} ${rim}l2.6 -3.2M${x + 19} ${rim}l-1 -3.8`);
    fill(g, wicker, `M${x - half} ${rim}H${x + half}L${x + half - 1.4} 0H${x - half + 1.4}Z`);
    line(g, wickerDark, 0.6, `M${x - half + 1} ${rim + 3.6}q3 -1.6 6 0t6 0t6 0t6 0t6 0t6 0t6 0t6 0M${x - half + 1.4} ${rim + 6}q3 1.6 6 0t6 0t6 0t6 0t6 0t6 0t6 0t5.6 0`);
    line(g, wickerDark, 1.8, `M${x - half} ${rim}H${x + half}`);
  };
  /** The pen is a small funnel of brass on a stick. When nobody writes it stands in the wax. */
  const pen = (g: Pen) => {
    line(g, woodDark, 2.4, "M6 -4.4L33 -20");
    fill(g, brass, "M0 0L4 -6.4L8.6 -5.4L6.4 -.6Z");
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
  const way = ([x, y, midX, midY, tipX, tipY]: Fingers[number]) => `M${x} ${y}Q${midX} ${midY} ${tipX} ${tipY}`;
  const fingers = (g: Pen, those: Fingers) => {
    line(g, brown.skin, 4.4, those.map(way).join(""));
    // A fine line between each two of them.
    for (const [i, one] of those.slice(1).entries()) line(g, brown.shade, 0.6, way(between([one], [those[i]], 0.5)[0]));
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
        floor(g);
        shine(g, CANDLE, -35 - TABLE.high, 60, 1.2);
        at(g, 0, -TABLE.high, 0, 1, () => table(g));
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
          stag(g, STAG_AT((clock + 30) % 60)[0]);
          g.restore();
        });
        const goes = ([from, to]: readonly [number, number]) => smooth((clock - from) / (to - from));
        /** How far the egg has come over to the basket: first it goes up, and then to the side. How far it has gone down in there; and her hands go in no further than her arms do. */
        const near = goes(TAKES) * (1 - goes(PUTS));
        const isOver = near > 0.5;
        const sunk = DOWN * goes(LOWERS) * (1 - goes(LIFTS));
        const bends = Math.min(1, sunk / 40);
        /** How far her hands have left the shell for the rim of the basket. */
        const rests = Math.min(1, sunk / ON_RIM);
        const [eggX, eggY] = [(BASKET.x - EGG) * smooth((near - 0.3) / 0.7), -OVER * smooth(near * 2)];
        let place = HAND(clock);
        for (const [i, [from, to]] of WRITES.entries()) if (clock > from - WARMS && clock < to + WARMS) {
          const { tip } = written(i, Math.max(0, Math.min(1, (clock - from) / (to - from))));
          // First there has to be wax in the pen.
          place = mix(DIP, onEgg(tip), smooth((clock - from + WARMS - 0.1) / 0.9) * (1 - smooth((clock - to - 0.1) / 0.9)));
        }
        if (clock > WIPES[0] && clock < WIPES[1]) place = wiping((clock - WIPES[0]) / (WIPES[1] - WIPES[0]));
        if (clock > TAKES[0] && clock < PUTS[1]) place = mix([place[0] + eggX, place[1] + eggY], RIMS[0], rests);
        // She leans over to what is further away, and moves a little nearer to it.
        const away = Math.max(0, 60 - place[0]) * (1 - near);
        const lean = -0.0135 * away - 0.02 * (1 - 2 * near) + 0.006 * often(13);
        const sits = PAINTER - 0.22 * away;
        const turned = ([x, y]: Place): Place => [sits + x * Math.cos(lean) - y * Math.sin(lean), x * Math.sin(lean) + y * Math.cos(lean)];
        const [writes, helps] = SHOULDERS.map(turned);
        const admires = momentOf(clock, [47.6], 6, 0.7);
        // Her other hand lies on the table, on her other side. Only for the egg she needs both.
        const other = mix([PAINTER + 17, -3.4], mix([EGG + eggX + 21, -22 + eggY], RIMS[1], rests), smooth(near));
        g.save();
        g.translate(0, -TABLE.high);
        candle(g, often(23) + 0.6 * often(37, 1));
        /** What is on the table one sees down to where it stands, and what is behind it only as far as the edge there. */
        const downTo = (y: number, what: () => void) => {
          g.save();
          g.beginPath();
          g.rect(-330, -130, 330 + RIGHT, 130 + y);
          g.clip();
          what();
          g.restore();
        };
        const theEgg = () => at(g, EGG + eggX, eggY + sunk, 0, SMALL, () => {
          if (!near) oval(g, woodDark, 0, -1.4, 14, 3);
          at(g, 0, -2, 0, 1, () => egg(g, clock));
        });
        downTo(-TABLE.top, () => at(g, sits, 0, lean, 1, () => painter(g, -0.8 + 0.72 * admires, lean, bends, { open: blinks(seconds, 9), smile: 0.5 + 0.9 * admires, brows: 0.9 * admires, breath: often(17) })));
        if (isOver) downTo(-TABLE.top, theEgg);
        downTo(-TABLE.top, () => basket(g));
        if (!isOver) downTo(0, theEgg);
        const palm: Place = [place[0] + TO_HAND[0], place[1] + TO_HAND[1]];
        // The basket is behind the table, and so are her arms as long as she reaches for it.
        downTo(-TABLE.top * near, () => {
          arm(g, helps, other, [0.7, 1]);
          arm(g, writes, palm, [0.4, 1]);
        });
        pot(g);
        const isWriting = clock < PEN_BACK;
        if (!isWriting) at(g, ...DIP, 0, SMALL, () => pen(g));
        downTo(0, () => {
          holding(g, [other[0] - TO_HAND[0], other[1] - TO_HAND[1]], () => fingers(g, between(between(ON_TABLE, ON_SHELL, smooth(near)), OVER_RIM, rests)));
          holding(g, place, () => {
            if (isWriting) {
              fingers(g, ROUND_PEN.slice(3));
              pen(g);
              fingers(g, ROUND_PEN.slice(0, 3));
            } else if (clock > JUG_COMES && clock < JUG_BACK) jug(g, momentOf(clock, [POURS[0]], 3.2, 0.5));
            else if (clock > JUG_BACK && clock < CLOTH_BACK) cloth(g);
            else fingers(g, between(between(ON_SHELL, OVER_RIM, rests), ROUND_PEN, clock < JUG_COMES ? 1 : goes([PUTS[1], 60])));
          });
        });
        g.restore();
      },
    },
  };
};
