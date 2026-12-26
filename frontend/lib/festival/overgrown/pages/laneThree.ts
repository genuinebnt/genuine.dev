import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { grownOver } from "./grownOver";

/** So fast is the race: the track goes by under them, and after a minute it has been once round and is where it was. */
const PACE = 8;
const LONG = PACE * 60;
/** Every so often there is a dandelion in lane three. In a round: when it is reached, when nothing is left of it, and when the lead is won back. */
const [ROUND, REACHED, EATEN, LEADS] = [20, 0.2, 10.2, 17.8];
/** When it takes a bite. After every one of them it chews with its eyes closed. */
const BITES = [0.7, 3.9, 7.1] as const;
/** The minute begins with the first mouthful. */
const BEGINS = 2;
/** The lines of the track from its near edge to its far one. */
const LINES = [-0.6, -15.2, -29.6, -43];
/** Where the finish is when the minute begins: not three steps in front of the first. */
const FINISH = 201;
/** Who runs in which lane, from the far one to the near one: where, how large, and with what round the head. They keep so far apart that nobody hides a number. */
const RUNNERS = [
  { lane: 1, x: 56, y: -35, size: 0.9, band: [108, 146, 178] },
  { lane: 2, x: 103, y: -21, size: 0.96, band: [160, 116, 160] },
  { lane: 3, x: 157, y: -4.8, size: 1, band: [214, 104, 76] },
] as const satisfies readonly { lane: number; x: number; y: number; size: number; band: Rgb }[];
/** Where its mouth is when its neck is out. */
const MOUTH = 28;

/** Series: the old running track has three lanes, and in each of them runs a tortoise. The race has been on since the morning. The three is far in front, there is the finish, and there is a dandelion. */
export const laneThree: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, white, black, plate, rod, shade, strip, shine, glass, eye, often, tuft, farTree, pale, near, behind, pick } = grownOver(look);
  const track: Rgb = [206, 134, 98];
  const [skin, skinDark, shell, shellDark, belly] = [wash([158, 168, 108], 0.94, 0.72), wash([124, 138, 88], 0.96, 0.6), wash([150, 118, 78], 0.94, 0.72), wash([112, 86, 60], 0.96, 0.6), wash([222, 200, 142], 0.95, 0.74)];
  const [yellow, gold] = [wash([246, 200, 72], 1, 0.86), wash([222, 160, 48], 1, 0.74)];
  const q = seeded(17);
  /** What is on the track: where in its length, in which lane, and what. */
  const marks = Array.from({ length: 24 }, (_, i) => ({ x: (LONG / 24) * (i + 0.7 * q()), lane: i % 3 === 1 ? i % 3 : i % 4, high: 3 + 3.6 * q(), isCrack: i % 3 === 1 }));

  /** A tortoise that goes to the right, its feet at 0, 0. `far` is how far it has gone, and its neck is `out` from 0 to 1 and lifted or lowered. */
  const tortoise = (g: Pen, far: number, { lane, band, size }: (typeof RUNNERS)[number], out: number, lifts: number, open: number, chews: number, gaze: Place) => {
    // As many whole steps in a minute as are nearest to steps of 13.
    const turn = (far / LONG) * Math.round(LONG / size / 13) * TAU;
    const leg = (root: number, late: number, isNear: boolean) => {
      const [dx, dy] = [3.4 * Math.cos(turn + late), -2.4 * Math.max(0, -Math.sin(turn + late))];
      const [colour, from] = [isNear ? skin : skinDark, `M${root} -8L${root + dx + 0.8} ${dy - 2.6}`];
      line(g, rim, 7.4, from);
      line(g, colour, 6, from);
      line(g, white, 0.8, `M${root + dx - 0.4} ${dy - 0.6}h.1M${root + dx + 2} ${dy - 0.6}h.1`);
    };
    leg(-8, Math.PI, false);
    leg(12, 0, false);
    plate(g, skin, "M-17 -8Q-23 -7 -24.4 -3Q-20 -3.4 -16 -5Z", 0.7);
    // Neck and head, which go into the shell as far as they like.
    const [hx, hy]: Place = [mix([9, 0], [22.4, 0], out)[0], -13.4 + lifts];
    line(g, rim, 8, `M8 -10L${hx - 3} ${hy + 1.4}`);
    line(g, skin, 6.7, `M8 -10L${hx - 3} ${hy + 1.4}`);
    at(g, hx, hy, 0.06 * lifts, 1, () => {
      plate(g, skin, "M-5.6 -1C-5.8 -6.6 2 -7.6 5 -4C7.4 -1.4 6.6 2.4 3 3.2C-1.4 4.2 -5.4 3.2 -5.6 -1Z", 0.8);
      plate(g, wash(band, 0.95, 0.8), "M-5.2 -3.8Q-1.4 -7.4 4 -5.4L3.6 -3.6Q-1 -5 -5.6 -1.4Z", 0.5);
      line(g, wash(band, 0.95, 0.8), 1.3, `M-5.2 -2.6q-3 ${0.8 + 0.4 * Math.sin(turn)} -4.6 ${2.4 + Math.sin(turn)}`);
      eye(g, 2.4, -1.7, 1.35, open, gaze);
      line(g, black, 0.75, `M6 ${0.9 + 0.4 * chews}q-1.8 ${1.3 + 0.7 * chews} -4.2 .7`);
      if (chews > 0.05) oval(g, wash([232, 150, 126], 0.7, 0.4), 0.6, 1, 1.3, 1);
    });
    const dome = "M-19 -7C-20 -20 -9 -27.4 .4 -27.4C10 -27.4 18.6 -20 18 -7Q0 -4 -19 -7Z";
    plate(g, shell, dome, 0.9);
    g.save();
    g.clip(new Path2D(dome));
    line(g, shellDark, 1, "M-12.6 -22L-9.6 -14L-15 -7M-9.6 -14H9.6M12.8 -22L9.6 -14L15 -7M-6 -26.4L-9.6 -14M6 -26.4L9.6 -14");
    fill(g, `rgba(255,255,255,${light ? 0.3 : 0.12})`, "M-13 -21Q-6 -27.4 4 -26.2Q-5 -24.4 -11 -18Z");
    fill(g, belly, "M-22 -9.4Q0 -6 22 -9.4V-2H-22Z");
    g.restore();
    line(g, rim, 0.9, dome);
    // The number of its lane, stuck on.
    oval(g, rim, 0, -16.8, 6.6);
    oval(g, white, 0, -16.8, 6);
    [g.font, g.textAlign, g.textBaseline, g.fillStyle] = ["800 10px system-ui, sans-serif", "center", "middle", black];
    g.fillText(String(lane), 0, -16.3);
    leg(-11, 0, true);
    leg(9, Math.PI, true);
  };
  /** A dandelion, as high as a tortoise is. `bites` is how many of the three have been taken from it, always from the left. */
  const dandelion = (g: Pen, x: number, y: number, bites: number) => at(g, x, y, 0, 1, () => {
    for (const side of [-1, 1]) for (const [long, high] of [[13, -3], [9, -7]] as const) plate(g, wash(high < -4 ? ink.leaf : ink.deep, 0.95, 0.84), `M0 0Q${side * long * 0.4} ${high - 2} ${side * long} ${high}L${side * long * 0.8} ${high + 1.6}L${side * long * 0.7} ${high + 0.4}L${side * long * 0.5} ${high + 2.4}L${side * long * 0.4} ${high + 1}Z`, 0.6);
    rod(g, wash(ink.leaf, 1, 0.9), 1.6, `M0 0Q-1 -6 0 ${-13 + 5 * Math.max(0, bites - 2)}`, 1);
    if (bites >= 3) return;
    g.save();
    const bitten = ([[-8.4, 6.6], [-3.4, 8.6], [1, 12]] as const).map(([cx, r], i) => {
      const much = r * Math.max(0.01, Math.min(1, bites - i));
      return `M${cx - much} -18a${much} ${much} 0 1 0 ${2 * much} 0a${much} ${much} 0 1 0 ${-2 * much} 0Z`;
    });
    for (const hole of bitten) g.clip(new Path2D(`M-20 -40H20V4H-20Z${hole}`), "evenodd");
    const petals = (r: number) => Array.from({ length: 44 }, (_, i) => `${i ? "L" : "M"}${((r - (i % 2)) * Math.cos((i / 44) * TAU)).toFixed(2)} ${(-18 + (r - (i % 2)) * 0.9 * Math.sin((i / 44) * TAU)).toFixed(2)}`).join("") + "Z";
    plate(g, gold, petals(8.8), 0.8);
    fill(g, yellow, petals(7.2));
    line(g, gold, 0.9, "M-3 -20.6v.1M0 -22v.1M3 -20.6v.1M-1.6 -17.6v.1M1.8 -17.4v.1M4.4 -18v.1M0 -14.6v.1");
    g.restore();
  });
  /** The judge of the race, on its lamp, with the flag for the first one in its claw. It has been a long race. */
  const judge = (g: Pen, breath: number) => {
    const [feather, sheen] = [pick("#4a5262", "#3c4658"), pick("#6b7588", "#566276")];
    line(g, rim, 1, "M-1.6 0V-3M1.6 0V-3");
    // The flag has sunk, and hangs down over the rail.
    rod(g, wash(ink.wood, 0.95, 0.8), 1.4, "M-3 -4L-21 -.6", 1);
    at(g, -20, -0.6, 0.05 * breath, 1, () => {
      plate(g, white, "M-1 0H14V-2.6L14 13.4Q10 15 6.6 13.4T-1 13.4Z", 0.8);
      for (let i = 0; i < 9; i++) if (i % 2 === 0) fill(g, black, `M${-1 + 5 * (i % 3)} ${4.4 * Math.floor(i / 3)}h5v4.4h-5Z`);
    });
    at(g, 0, -2, 0, 1 + 0.03 * breath, () => {
      plate(g, feather, "M12 1.4L6 -6C6 -12 -1 -14 -5 -10C-9 -5 -6 0 -1 0C5 0 8 0 12 1.4Z", 0.8);
      fill(g, sheen, "M9.4 -.4L4 -6Q0 -7.4 -1.6 -4.4Q2 -1.4 9.4 -.4Z");
    });
    // Its head on its breast, its beak in its feathers.
    at(g, -4.4, -12.6 + 0.5 * breath, -0.5, 1, () => {
      plate(g, wash(ink.straw, 0.96, 0.7), "M-3.4 -2.4Q-9.4 -2.2 -11 1.6Q-6.6 1.4 -3 1.4Z", 0.7);
      plate(g, feather, "M5 1.6C5.6 -5 -3 -6.6 -4.6 -2.2C-5.4 1 -2 4 2 3.4Z", 0.8);
      line(g, white, 1, "M-3.4 -1.2q1.6 1.5 3.2 0");
    });
  };
  /** How far the three is ahead of its place. While it eats it stands, and the race goes on. */
  const lead = (u: number) => (u < REACHED ? 0 : u < EATEN ? -PACE * (u - REACHED) : -PACE * (EATEN - REACHED) * (1 - smooth((u - EATEN) / (LEADS - EATEN))));

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The grandstand: seats in steps under a roof, and trees that have taken theirs.
          fill(g, pale, "M-262 -4V-42H-240V-34H-214V-26H-188V-18H-160V-10H-132V-4Z");
          fill(g, near, "M-270 -86L-150 -74V-69L-270 -80Z");
          for (const x of [-258, -206, -156]) line(g, near, 3, `M${x} -4V${-84 + (x + 258) * 0.1}`);
          for (const [x, y, high] of [[-228, -34, 30], [-198, -26, 40], [-146, -10, 34]] as const) farTree(g, x, y, high, near);
          for (const [x, high] of [[-92, 40], [-64, 54], [-30, 36], [6, 46], [40, 34], [204, 44], [226, 60]] as const) farTree(g, x, -32, high, pale);
        });
        // The track with its lanes.
        strip(g, track, light ? 0.52 : 0.4, LINES[3], LINES[0] + 1.6);
        for (const y of LINES) strip(g, light ? [255, 255, 255] : [206, 210, 206], light ? 1 : 0.62, y - 0.7, y + 0.8);
        rod(g, white, 1.8, "M-330 -54.6H238");
      },
      moves: (g, t) => {
        /** Where in the picture something is that stands at `x` when the minute begins, and draws it there. */
        const goesBy = (x: number, wide: number, draw: (x: number) => void) => {
          const now = (((x - PACE * t + 330) % LONG) + LONG) % LONG - 330;
          for (const px of [now, now + LONG]) if (px < 236 + wide) draw(px);
        };
        // The posts of the rail and the grass at its foot, joints in the track and what grows in them.
        for (let i = 0; i < 10; i++) goesBy(FINISH + 48 * i, 2, (x) => {
          rod(g, white, 2, `M${x} ${LINES[3] + 0.6}V-54.6`);
          tuft(g, x + [16, 30, 22][i % 3], LINES[3] + 0.6, [9, 7, 11][i % 3], 6, seeded(i + 3), 0.9, 6);
        });
        for (const { x, lane, high, isCrack } of marks) goesBy(x, 6, (px) => {
          if (isCrack) line(g, tone(light ? 0.4 : 0.5, light ? [150, 88, 62] : [20, 20, 24]), 0.8, `M${px} ${LINES[lane] - 2}l2 -3l-1.6 -2.4l2.6 -3`);
          else tuft(g, px, LINES[lane] + 1, high, 4, seeded(Math.round(x)), 0.9, high * 0.6);
        });
        // The finish.
        goesBy(FINISH, 6, (x) => {
          for (let i = 0; i < 18; i++) fill(g, (i + Math.floor(i / 2)) % 2 ? white : black, `M${x - 4.6 + 4.6 * (i % 2)} ${LINES[3] + 4.7 * Math.floor(i / 2)}h4.6v4.7h-4.6Z`);
        });
        // Two lamps on the rail, half a round apart, and on one of them somebody who should be awake now.
        for (const [i, x0] of [FINISH, FINISH - LONG / 2].entries()) goesBy(x0, 44, (x) => {
          // Only one of them is bright: the other one is just coming, or has gone by.
          shine(g, x, -63.4, 44, 0.2 + 0.8 * smooth((x + 45) / 60));
          at(g, x, -2.4, 0, 1, () => {
            plate(g, wash(ink.steel, 0.8, 0.8), "M-6 -53.4H6V-56H-6Z", 0.7);
            plate(g, glass(tone(0.2, ink.sun), `rgb(${ink.lamp})`), "M-4.6 -56V-66H4.6V-56Z", 0.8);
            line(g, rim, 0.8, "M0 -56V-66");
            plate(g, wash(ink.steel, 0.8, 0.8), "M-7 -66H7L3 -70H-3Z", 0.7);
          });
          if (i === 0) at(g, x, -72.4, 0, 1.1, () => judge(g, often(t, 14)));
        });

        const u = (t + BEGINS) % ROUND;
        const isEating = smooth((u - REACHED) / 0.4) * (1 - smooth((u - EATEN + 0.6) / 0.3));
        const bites = BITES.reduce((sum, when) => sum + smooth((u - when) / 0.2), 0);
        for (const runner of RUNNERS) {
          const { lane, x, y, size } = runner;
          const isThree = lane === 3;
          const ahead = isThree ? lead(u) : 1.6 * often(t, 5, lane * 2);
          // Every flower comes along with the track, and one after the other ends at the mouth of the three.
          if (isThree) for (const late of [20, 0, -20, -40]) {
            const since = u - REACHED - late;
            const px = x + size * MOUTH + 6 - PACE * since;
            if (px < 250 && px > -330) dandelion(g, px, y + 1, late > 0 ? 0 : late < 0 ? 3 : bites);
          }
          const snaps = isThree ? momentOf(u, BITES.map((when) => when - 0.25), 0.25, 0.2) : 0;
          const tastes = isThree ? isEating * (1 - snaps) * smooth((u - BITES[0] - 0.3) / 0.2) : 0;
          /** Only when nothing is left it looks up: where is everybody? */
          const wonders = isThree ? momentOf(u, [EATEN - 0.5], 0.8, 0.2) : 0;
          const looks = isThree ? 0 : smooth((u - 3) / 0.6) * (1 - smooth((u - 9) / 1));
          shade(g, x + ahead + 1, 23 * size, y + 0.6);
          const far = PACE * (t + BEGINS) + ahead;
          const chews = tastes * (0.5 + 0.5 * often(t, 75));
          at(g, x + ahead, y, 0, size, () => tortoise(g, far, runner, 1 + 0.16 * snaps + 0.1 * wonders, 1.4 * chews - 3.4 * wonders - 1.4 * looks, isThree ? 1 - tastes : blinks(t, 3 + 4 * lane), Math.max(chews, 1.6 * snaps), wonders > 0.1 ? [0.7, -0.6] : [0.3, -0.4]));
        }
      },
    },
  };
};
