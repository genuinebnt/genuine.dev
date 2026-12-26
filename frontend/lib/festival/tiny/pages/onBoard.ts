import { farAway } from "../../far";
import { GROUND_ENDS, along } from "../../ground";
import { elbow, reachOf } from "../../joints";
import { TAU, seeded, smooth, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, dayOrNight, fill, line } from "../../pen";
import { mix, people, type Head, type Mood, type Place } from "../../people";
import { RIGHT } from "../../vista";
import { tinyInks } from "../things";

/** Where everybody stands: on the board, a little away from its near edge. */
export const FLOOR = -4;
/** What lies far away is in the shade of the machine. */
const FAR: { day: Rgb; night: Rgb } = { day: [92, 122, 128], night: [112, 146, 158] };
/** The daylight that falls in through the slits, and what becomes of it while the sun is low: gold, and much flatter. */
const RAYS: Record<"day" | "low", { ink: Rgb; lean: number }> = { day: { ink: [255, 226, 158], lean: 46 }, low: { ink: [255, 190, 104], lean: 128 } };
/** Half an arm, and half a leg. */
const [ARM, LEG] = [8.2, 6.5];

/** Somebody who lives here: 51 high at size 1, as everybody in the quiet pictures. */
export type Who = { size?: number; head: Head; coat: Rgb; legs: Rgb; shoes?: Rgb; hem?: number };
/**
 * What they do, counted from the ground between their feet: where the hands and the feet are, the hips, and how far the trunk leans. `way` is where the feet point,
 * from -1 to 1. An elbow and a knee go `out` to that side. The first arm may be behind the body.
 */
export type Doing = {
  hands?: readonly [Place, Place];
  feet?: readonly [Place, Place];
  hips?: Place;
  lean?: number;
  tilt?: number;
  way?: number;
  mood?: Mood;
  elbows?: readonly [Place, Place];
  knees?: Place;
  isBehind?: boolean;
};

/** Somebody of this size who has walked so far, to the right or, with `way` -1, to the left: their feet and their hips. */
export const stride = (far: number, size: number, way: 1 | -1 = 1): Required<Pick<Doing, "feet" | "hips" | "way">> => {
  const turn = (far / (17.6 * size)) * TAU;
  const foot = (late: number): Place => [way * 4.4 * Math.cos(turn + late), -2.6 * Math.max(0, -Math.sin(turn + late))];
  return { feet: [foot(0), foot(Math.PI)], hips: [0, -13.9 + 0.7 * Math.abs(Math.sin(turn))], way };
};

/** Somebody who is at `where(t)`: they walk there as fast as that place moves, and stand when it does. In between their feet need a moment. */
export const walk = (where: (t: number) => number, t: number, size: number): ReturnType<typeof stride> => {
  const speed = (where(t + 0.12) - where(t - 0.12)) / 0.24;
  const way = speed < 0 ? -1 : 1;
  const [moves, { feet, hips }] = [smooth((Math.abs(speed) - 0.3) / 6), stride(where(t), size, way)];
  return { feet: [mix([-3.6, 0], feet[0], moves), mix([3.6, 0], feet[1], moves)], hips: mix([0, -14], hips, moves), way: way * moves };
};

/** What the quiet pictures of the town inside a computer have in common. */
export function onBoard(look: Look) {
  const { light, tone, hour } = look;
  const ink = tinyInks(look);
  const pick = dayOrNight(look);
  const lamps = lamplight(look, ink.lamp);
  const far = farAway(look, FAR);
  const folk = people(pick);
  const wash = (colour: Rgb, day = 0.88, night = 0.74) => tone(light ? day : night, colour);
  const rim = tone(light ? 0.74 : 0.58, ink.line);

  /** Something with a thin line round it. */
  const plate = (g: Pen, colour: string | CanvasGradient, path: string, width = 0.7) => {
    fill(g, colour, path);
    line(g, rim, width, path);
  };
  /** A rod, a wire or a limb: `wide` without its line. */
  const rod = (g: Pen, colour: string, wide: number, path: string, edge = rim) => {
    line(g, edge, wide + 1.3, path);
    line(g, colour, wide, path);
  };
  /** The board, seen a little from above: its green, and the tracks that run along it and change their mind at an angle. */
  const board = (g: Pen, seed: number) => {
    g.fillStyle = along(g, ink.board, light ? 0.46 : 0.5);
    g.fillRect(GROUND_ENDS, FLOOR - 3, RIGHT - GROUND_ENDS, 5 - FLOOR);
    const q = seeded(seed);
    g.lineWidth = 1;
    g.strokeStyle = along(g, ink.trace, light ? 0.9 : 0.7);
    for (const row of [-5.4, -2.2]) {
      let [path, y] = [`M${GROUND_ENDS} ${row}`, row];
      for (let x = GROUND_ENDS + 40 + 60 * q(); x < RIGHT - 20; x += 46 + 90 * q()) {
        const to = row + (y === row ? 1.7 : 0);
        path += `H${x.toFixed(1)}L${(x + 1.7).toFixed(1)} ${to}`;
        y = to;
      }
      g.stroke(new Path2D(`${path}H${RIGHT}`));
    }
    for (let i = 0; i < 6; i++) {
      const [x, y] = [-230 + 78 * i + 40 * q(), -1.6 - 3 * q()];
      oval(g, wash(ink.gold, 0.7, 0.5), x, y, 2.3, 1.1);
      oval(g, tone(light ? 0.7 : 0.1, ink.slate), x, y, 1.1, 0.5);
    }
  };
  /**
   * Daylight that comes in through a slit high up and lies aslant in the air: where it comes in, and how wide. It belongs to what is far away.
   * While the sun is low it is gold and much flatter, and by night there is none.
   */
  const rays = (g: Pen, slits: readonly (readonly [x: number, wide: number])[], from = -120) => {
    const daylight = light ? 1 : hour.warm;
    if (!daylight) return;
    const k = hour.warm;
    const colour = RAYS.day.ink.map((v, i) => Math.round(v + (RAYS.low.ink[i] - v) * k));
    const lean = (RAYS.day.lean + (RAYS.low.lean - RAYS.day.lean) * k) * (hour.rising ? -1 : 1);
    const down = g.createLinearGradient(0, from, 0, -6);
    for (const [share, much] of [[0, 0], [0.16, 0.9], [0.6, 0.6], [1, 0.12]] as const) down.addColorStop(share, `rgba(${colour},${much * daylight * (light ? 0.34 + 0.2 * k : 0.24)})`);
    for (const [x, wide] of slits) fill(g, down, `M${x} ${from}h${wide}L${x + wide * 1.3 - lean} -6H${x - lean - wide * 0.2}Z`);
  };
  /** One of their street lamps, a light-emitting diode on its two legs, `high` from its feet to its top. */
  const led = (g: Pen, x: number, y: number, high = 60, much = 1) => {
    const s = high / 68;
    lamps.shine(g, x, y - 60 * s, 40, much, y);
    at(g, x, y, 0, s, () => {
      for (const dx of [-3, 3]) rod(g, wash(ink.tin, 0.96, 0.66), 1.5, `M${dx} -50V-.6`);
      plate(g, lamps.glass(tone(light ? 0.34 : 0.3, ink.yellow), tone(0.92, [255, 234, 190])), "M-6.6 -51V-60.6C-6.6 -70.4 6.6 -70.4 6.6 -60.6V-51Z", 0.8);
      line(g, light ? "#ffffff" : "rgba(255,255,255,.75)", 1, "M-4.2 -61.6C-3.8 -65.4 -2 -66.4 -.6 -66.6");
      plate(g, wash(ink.tin, 0.96, 0.7), "M-8 -51.8H8V-48.6H-8Z", 0.8);
    });
  };

  /** Letters or numbers that are printed on something, `size` high. */
  const printed = (g: Pen, words: string, x: number, y: number, size: number, colour: string) => {
    g.font = `700 ${size}px ui-monospace, monospace`;
    [g.textAlign, g.textBaseline, g.fillStyle] = ["center", "middle", colour];
    g.fillText(words, x, y);
  };

  const { skins, head } = folk;
  /** Somebody at x, y. What they hold is drawn by `holds`, told where the two hands are, before the arms are. */
  const person = (g: Pen, x: number, y: number, { size = 1, head: own, coat, legs, shoes = [96, 78, 84], hem = 0 }: Who, doing: Doing = {}, holds?: (hands: readonly [Place, Place]) => void) => {
    const { hips = [0, -14], lean = 0, tilt = 0, way = 0, mood, elbows = [[-1, 0.4], [1, 0.4]], knees = [way || 0.3, 0], isBehind = false } = doing;
    const { feet = [[-3.6, 0], [3.6, 0]] } = doing;
    const [cloth, clothDark] = [wash(coat, 0.84, 0.82), wash(coat, 1, 0.6)];
    const [trousers, trousersDark] = [wash(legs, 0.82, 0.76), wash(legs, 1, 0.58)];
    const turned = ([dx, dy]: Place): Place => [hips[0] + dx * Math.cos(lean) - dy * Math.sin(lean), hips[1] + dx * Math.sin(lean) + dy * Math.cos(lean)];
    const shoulders = [turned([-6.2, -14.8]), turned([6.2, -14.8])] as const;
    const hands = shoulders.map((from, i): Place => {
      const to = doing.hands?.[i] ?? turned([(i ? 1 : -1) * 9.4, -1]);
      const wish = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
      return mix(from, to, Math.min(1, (ARM * 1.98) / wish));
    }) as [Place, Place];
    const arm = (i: 0 | 1) => {
      const [from, to] = [shoulders[i], hands[i]];
      const joint = elbow(from, to, ARM, elbows[i]);
      const cuff = mix(to, joint, 0.24);
      line(g, clothDark, 6, `M${from}L${joint}L${cuff}`);
      line(g, cloth, 4.9, `M${from}L${joint}L${cuff}`);
      oval(g, own.skin.skin, ...to, 2.7);
    };
    at(g, x, y, 0, size, () => {
      if (isBehind) arm(0);
      for (const i of [0, 1] as const) {
        // From the side one hip is nearly behind the other. A foot gets no further than its leg does: then it hangs a little above the ground.
        const from: Place = turned([(i ? 1 : -1) * (3.3 - 2 * Math.abs(way)), 0]);
        const ankle = reachOf(from, [feet[i][0], feet[i][1] - 2.4], 2 * LEG);
        const knee = elbow(from, ankle, LEG, knees);
        line(g, i ? trousers : trousersDark, 5.4, `M${from}L${knee}L${ankle}`);
        at(g, ankle[0], ankle[1] + 2.4, 0, 1, () => fill(g, wash(shoes, 0.94, 0.72), `M-2.8 -3.4H2.8Q${3.4 + 2.6 * Math.max(0, way)} -1.6 ${3 + 2.8 * Math.max(0, way)} .3H${-3 + 2.8 * Math.min(0, way)}Q${-3.4 + 2.6 * Math.min(0, way)} -1.6 -2.8 -3.4Z`));
      }
      at(g, ...hips, lean, 1, () => {
        const body = `M${-7.8 - hem * 0.12} ${1 + hem}C-8.8 -5 -8.8 -15 -4.4 -17.6H4.4C8.8 -15 8.8 -5 ${7.8 + hem * 0.12} ${1 + hem}Q0 ${2.8 + hem} ${-7.8 - hem * 0.12} ${1 + hem}Z`;
        fill(g, cloth, body);
        line(g, clothDark, 0.8, body);
        at(g, 0, -18.2, tilt, 1, () => head(g, own, mood));
      });
      holds?.(hands);
      if (!isBehind) arm(0);
      arm(1);
    });
    return hands.map(([hx, hy]): Place => [x + hx * size, y + hy * size]) as [Place, Place];
  };
  /** Who is seen in these pictures; what they wear is said by each picture. */
  const faces = {
    red: { skin: skins.fair, hair: "short", ink: pick("#b0613a", "#a86a4a") },
    grey: { skin: skins.warm, hair: "bald", ink: pick("#a9a29f", "#a7a09e"), whiskers: pick("#cfc8c4", "#bdb6b4") },
    bun: { skin: skins.brown, hair: "bun", ink: pick("#3c3036", "#54444e") },
    bob: { skin: skins.fair, hair: "bob", ink: pick("#4a4350", "#62586a") },
    crop: { skin: skins.dark, hair: "crop", ink: pick("#2f2a30", "#4a4048") },
    perm: { skin: skins.tan, hair: "perm", ink: pick("#c9c2be", "#b7b0ae"), glasses: rim },
    tail: { skin: skins.warm, hair: "tail", ink: pick("#c98f4a", "#b98a54") },
    child: { skin: skins.tan, hair: "bunches", ink: pick("#54382e", "#6a4c40") },
    beard: { skin: skins.brown, hair: "crop", ink: pick("#6d6664", "#857d7c"), beard: pick("#8a8381", "#9a9392") },
    scarf: { skin: skins.tan, hair: "kerchief", ink: wash(ink.red, 0.94, 0.78) },
    fringe: { skin: skins.warm, hair: "fringe", ink: pick("#2f2a30", "#4c444e") },
  } satisfies Record<string, Head>;

  return {
    ink, light, tone, warm: hour.warm, pick, wash, rim, plate, rod, board, rays, led, printed, person, faces, ...lamps, ...folk,
    ...far,
    white: light ? "#ffffff" : tone(0.8, [226, 230, 232]),
    paper: pick("#fdfaf1", "#cfcbc0"),
    /** A turn of the minute: how far something is that sways so many times in it, from -1 to 1. */
    often: (t: number, times: number, late = 0) => Math.sin((t / 60) * TAU * times + late),
  };
}
export type OnBoard = ReturnType<typeof onBoard>;
