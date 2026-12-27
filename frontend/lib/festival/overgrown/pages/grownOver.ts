import { farAway } from "../../far";
import { GROUND_ENDS, along } from "../../ground";
import { elbow } from "../../joints";
import { TAU, seeded, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, dayOrNight, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { RIGHT } from "../../vista";
import { overgrownPlants } from "../plants";

/** Where everybody stands: in the grass, a little away from its near edge. */
export const FLOOR = -4;
/** What lies far away is in the green of all that has grown there. */
const FAR: { day: Rgb; night: Rgb } = { day: [84, 128, 112], night: [104, 146, 146] };
/** Half an arm and half a leg of the robot, and how high up its hip is when it stands. */
const [ARM, LEG, HIP] = [9.4, 9.4, -17];

/** What the robot does, counted from the ground under it and as if it looked to the right. A hand that has nothing to do hangs down. */
export type Robot = {
  size?: number;
  way?: 1 | -1;
  hip?: Place;
  tip?: number;
  feet?: readonly [Place, Place, Place];
  knees?: readonly [Place, Place, Place];
  hands?: readonly [Place | null, Place | null];
  elbows?: readonly [Place, Place];
  /** How long half an arm is; it can pull its arms out a little. */
  arm?: number;
  /** Where it looks, from -1 to 1 each way, and how far its lid is down, from 0 to 1. */
  gaze?: Place;
  lid?: number;
  /** How much light falls from its lamp by night. */
  glows?: number;
};

/** What the quiet pictures of the city without people have in common. */
export function grownOver(look: Look) {
  const { light, tone } = look;
  const plants = overgrownPlants(look);
  const { ink, c, tuft } = plants;
  const pick = dayOrNight(look);
  const lamps = lamplight(look, ink.lamp);
  const far = farAway(look, FAR);
  const wash = (colour: Rgb, day = 0.9, night = 0.76) => tone(light ? day : night, colour);
  const rim = tone(light ? 0.74 : 0.62, light ? [62, 76, 78] : ink.line);
  const [white, black] = [pick("#fffdf6", "#cdd3d3"), pick("#2d2f36", "#14171c")];

  /** Something with a thin line round it. */
  const plate = (g: Pen, colour: string | CanvasGradient, path: string, width = 0.7) => {
    fill(g, colour, path);
    if (width) line(g, rim, width, path);
  };
  /** A pole, a wire or a leg, with its line on both sides. */
  const rod = (g: Pen, colour: string, wide: number, path: string, edge = 1.3) => {
    line(g, rim, wide + edge, path);
    line(g, colour, wide, path);
  };
  /** The shade of whatever stands there. */
  const shade = (g: Pen, x: number, wide: number, y = FLOOR + 0.8) => oval(g, pick("rgba(58,76,72,.16)", "rgba(4,7,10,.5)"), x, y, wide, Math.min(2.4, wide * 0.09));

  /** A strip of ground from end to end, its upper edge at `top`. */
  const strip = (g: Pen, colour: Rgb, much: number, top: number, low = 1) => {
    g.fillStyle = along(g, colour, much);
    g.fillRect(GROUND_ENDS, top, RIGHT - GROUND_ENDS, low - top);
  };
  /** Grass in a few places: where, and how high it is there. */
  const grass = (g: Pen, places: readonly (readonly [x: number, high: number, y?: number])[], seed: number, k = 0.92) => {
    const q = seeded(seed);
    for (const [x, high, y = FLOOR + 1] of places) tuft(g, x, y, high, Math.round(4 + high * 0.34), q, k, high * 0.55);
  };
  /** The meadow that all of it stands in, with short grass here and there. */
  const meadow = (g: Pen, seed: number, many = 24, top = FLOOR - 1.6) => {
    strip(g, ink.leaf, light ? 0.5 : 0.44, top);
    const q = seeded(seed);
    grass(g, Array.from({ length: many }, () => [-320 + 540 * q(), 3.4 + 4.6 * q(), top + 1.4 + 3 * q()] as const), seed + 1, 0.8);
  };
  /** A tree far away, `high` from its foot to its top. */
  const farTree = (g: Pen, x: number, y: number, high: number, colour: string, seed = 1) => {
    const q = seeded(Math.round(Math.abs(x) * 3 + high) + seed);
    line(g, colour, Math.max(1.6, high * 0.07), `M${x} ${y}V${y - high * 0.6}`);
    for (const [dx, up, r] of [[-0.2, 0.52, 0.2], [0.2, 0.55, 0.19], [0, 0.72, 0.24], [-0.14, 0.7, 0.18], [0.14, 0.78, 0.17]] as const) {
      const wide = high * (r + 0.05 * q());
      oval(g, colour, x + high * dx, y - high * (up + 0.05 * q()), wide, wide * 0.92);
    }
  };

  /** An eye without white, as most of them have it: how large, how far open, and where the light in it is. */
  const eye = (g: Pen, x: number, y: number, r: number, open = 1, [gx, gy]: Place = [0.3, -0.4]) => {
    if (open < 0.2) return line(g, black, r * 0.62, `M${x - r * 1.1} ${y - r * 0.1}q${r * 1.1} ${r * 0.9} ${r * 2.2} 0`);
    oval(g, black, x, y, r, r * 1.12 * open);
    oval(g, "#ffffff", x + gx * r * 0.7, y + gy * r * 0.9 * open, r * 0.34);
  };
  /** One with white round it, for whoever looks to and fro. */
  const wideEye = (g: Pen, x: number, y: number, r: number, [gx, gy]: Place, open = 1) => {
    if (open < 0.2) return line(g, black, r * 0.4, `M${x - r} ${y}q${r} ${r * 0.7} ${r * 2} 0`);
    oval(g, rim, x, y, r + 0.5, (r + 0.5) * open);
    oval(g, white, x, y, r, r * open);
    g.save();
    g.beginPath();
    g.ellipse(x, y, r, r * open, 0, 0, TAU);
    g.clip();
    oval(g, black, x + gx * r * 0.42, y + gy * r * 0.42, r * 0.56, r * 0.62);
    oval(g, "#ffffff", x + gx * r * 0.42 + r * 0.16, y + gy * r * 0.42 - r * 0.24, r * 0.18);
    g.restore();
  };

  const [steel, steelDark] = [c(ink.steel, 0.8, 0.8), c(ink.steel, 0.56, 0.56)];
  const [enamel, enamelDark, cream] = [c(ink.coral, 0.88, 0.94), c([176, 74, 58], 0.8, 0.8), pick("#fbf1dc", tone(0.76, ink.cream))];
  /**
   * The robot that keeps the garden: a red watering can with a lens, a lamp on a bent wire, three thin legs and two thin arms. It stands with its feet at x, y,
   * and is 48 high. What it holds is drawn by `holds`, told where its hands are, before its near arm is. Where the hands are in the picture comes back.
   */
  const robot = (g: Pen, x: number, y: number, doing: Robot = {}, holds?: (hands: readonly [Place, Place]) => void) => {
    const { size = 1, way = 1, hip = [0, HIP], tip = 0, arm: half = ARM, gaze = [0.3, -0.2], lid = 0, glows = 0.9 } = doing;
    const { feet = [[3.4, -1.6], [-7.6, 0], [9.6, 0]], knees = [[1, 0], [-1, 0], [1, 0]], elbows = [[1, 0.4], [-0.7, 1]] } = doing;
    const inPicture = ([dx, dy]: Place): Place => [hip[0] + dx * Math.cos(tip) - dy * Math.sin(tip), hip[1] + dx * Math.sin(tip) + dy * Math.cos(tip)];
    const roots = [inPicture([6.4, -8.6]), inPicture([-5.4, -8.2])] as const;
    const hands = roots.map((from, i): Place => {
      const to = doing.hands?.[i] ?? [from[0] + (i ? -5 : 4), from[1] + 14];
      return mix(from, to, Math.min(1, (half * 1.98) / (Math.hypot(to[0] - from[0], to[1] - from[1]) || 1)));
    }) as [Place, Place];
    const arm = (i: 0 | 1) => {
      const joint = elbow(roots[i], hands[i], half, elbows[i]);
      rod(g, i ? steel : steelDark, 1.7, `M${roots[i]}L${joint}L${hands[i]}`);
      oval(g, rim, ...joint, 1.8);
      oval(g, i ? cream : steel, ...joint, 1.3);
      oval(g, rim, ...hands[i], 2.7);
      oval(g, i ? steel : steelDark, ...hands[i], 2.1);
    };
    at(g, x, y, 0, size, () => {
      g.scale(way, 1);
      arm(0);
      for (const i of [0, 1, 2] as const) {
        const from = inPicture([[1, 0.6], [-5, 0.6], [6, 0.6]][i] as unknown as Place);
        const ankle: Place = [feet[i][0], feet[i][1] - 1.4];
        const long = Math.hypot(ankle[0] - from[0], ankle[1] - from[1]);
        const knee = elbow(from, ankle, Math.max(LEG, long / 2 + 0.05), knees[i]);
        rod(g, i ? steel : steelDark, 1.9, `M${from}L${knee}L${ankle}`);
        oval(g, rim, ...knee, 2);
        oval(g, i ? cream : steel, ...knee, 1.5);
        at(g, ...feet[i], 0, 1, () => plate(g, i ? steel : steelDark, "M-2.6 .6Q-2.2 -1.8 .2 -1.8Q2.8 -1.8 3.4 .6Z", 0.6));
      }
      at(g, ...hip, tip, 1, () => {
        rod(g, cream, 2.1, "M-5 -18.4C-9 -25 -18 -21 -17.4 -12C-17 -6.6 -13 -3.6 -8.4 -3.4");
        line(g, rim, 1.1, "M8.4 -13L17.6 -13.6");
        plate(g, enamel, "M8 -6.4L21.6 -18.4L23.2 -16.4L8.8 -1.2Z", 0.8);
        plate(g, cream, "M20.2 -19.8L24.6 -15L27 -16.4L21.8 -22Z", 0.8);
        for (const [dx, dy] of [[23, -19.4], [24.2, -18], [25.4, -16.8]]) oval(g, black, dx, dy, 0.5);
        plate(g, steel, "M-6.4 -1.2H6.4V1.4H-6.4Z", 0.6);
        const body = "M-9 -1C-9 .6 9 .6 9 -1L7.4 -18.6C7.4 -20.2 -7.4 -20.2 -7.4 -18.6Z";
        fill(g, enamel, body);
        g.save();
        g.clip(new Path2D(body));
        fill(g, enamelDark, "M5.2 -21H10V2H6.8Z");
        fill(g, tone(light ? 0.36 : 0.16, [255, 255, 255]), "M-6.2 -21h1.7l-1 24h-2.2Z");
        fill(g, cream, "M-10 -4.9H10V-2.9H-10Z");
        g.restore();
        line(g, rim, 0.9, body);
        oval(g, rim, 0, -18.9, 8, 2);
        oval(g, cream, 0, -18.9, 7.4, 1.5);
        oval(g, wash(ink.water, 0.7, 0.4), 0, -18.7, 5.6, 0.9);
        // Its lens, and the lid over it.
        oval(g, rim, 2.4, -12.2, 4.7);
        oval(g, cream, 2.4, -12.2, 4.1);
        oval(g, lamps.glass(pick("#3c4f58", "#3c4f58"), `rgb(${ink.lamp})`), 2.4 + gaze[0] * 0.7, -12.2 + gaze[1] * 0.7, 3);
        oval(g, black, 2.4 + gaze[0] * 1.4, -12.2 + gaze[1] * 1.4, 1.5);
        oval(g, "#ffffff", 3.4 + gaze[0] * 1.2, -13.2 + gaze[1] * 1.2, 0.75);
        if (lid > 0.02) {
          g.save();
          g.beginPath();
          g.ellipse(2.4, -12.2, 4.2, 4.2, 0, 0, TAU);
          g.clip();
          fill(g, enamelDark, `M-3 -18H8V${-16.4 + 8.6 * lid}H-3Z`);
          line(g, rim, 0.8, `M-3 ${-16.4 + 8.6 * lid}H8`);
          g.restore();
        }
        // Its lamp, on a wire that bends over the rim.
        line(g, rim, 1.1, "M-2.6 -19.4C-3 -25 .4 -27.4 4 -26.4");
        lamps.shine(g, 5, -23.4, 24, glows);
        plate(g, cream, "M2 -26.6C2.6 -28.6 6.4 -28.6 7 -26.4L8.2 -24.2L1.4 -24.6Z", 0.7);
        oval(g, lamps.glass(wash(ink.sun, 0.6), "#ffeec4"), 4.7, -24, 1.7, 1.1);
      });
      holds?.(hands);
      arm(1);
    });
    return hands.map(([hx, hy]): Place => [x + way * hx * size, y + hy * size]) as [Place, Place];
  };

  return {
    ...plants, ...lamps, ...far,
    light, tone, pick, wash, rim, white, black, cream, steel, steelDark, enamel, plate, rod, shade, strip, grass, meadow, farTree, eye, wideEye, robot,
    /** A turn of the minute: how far something is that sways so many times in it, from -1 to 1. */
    often: (t: number, times: number, late = 0) => Math.sin((t / 60) * TAU * times + late),
  };
}

/** The feet of the robot when it has walked so far, its three legs one after the other. `moves` from 0, where it stands, to 1. */
export const threeSteps = (far: number, moves: number): NonNullable<Robot["feet"]> => {
  const foot = (x: number, late: number): Place => {
    const turn = (far / 15) * TAU + late * TAU;
    return [x + 3 * Math.cos(turn) * moves, -3 * Math.max(0, -Math.sin(turn)) * moves];
  };
  return [foot(3.4, 0), foot(-7.6, 1 / 3), foot(9.6, 2 / 3)];
};
