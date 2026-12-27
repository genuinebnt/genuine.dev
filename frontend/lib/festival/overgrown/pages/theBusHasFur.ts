import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { FLOOR, grownOver } from "./grownOver";

/** It runs every 20 s and is never late. The minute begins just after one has come. */
const [ROUND, BEGINS] = [20, 0.7];
/** Where it stops, how fast it goes, and when it moves off again. */
const STOP = { x: 56, pace: 24, leaves: 6.9 };
/** When the hen gets off, when the mouse gets on, when the hare does, and when the next two come to the stop. */
const [HEN, MOUSE, HARE, NEXT] = [1.3, 2.9, 4.2, 14.9] as const;
/** Where they wait: the hare in front, the mouse behind it. */
const WAITS = { hare: 146, mouse: 125 };
/** How large the bus is, and how large those are who ride on it, or there would be no telling who they are. */
const [BUS, RIDER] = [0.92, { owl: 1.32, hen: 1.3, hare: 1.16, mouse: 1.36 }] as const;
/** The seats on its back, counted from its middle: there are only two, and one place to stand, on top. */
const SEAT = { owl: -35.4, free: -10.6, top: 16 };
/** Where the hen comes down, and how fast she walks home. */
const HOME = { x: 6, pace: 27 };
/** How far it walks until every leg has made its step, and for how much of that a hoof stands. */
const [STRIDE, STANDS] = [22, 0.78];

/** Follow: at the stop wait a hare and a mouse. And there it is, on time as always: a bison, with an owl on its back, a frog on the owl, and a hen. The hen gets off first, and then the two get on. */
export const theBusHasFur: MakeOwnPage = (look) => {
  const { light, tone, wash, rim, white, black, plate, rod, shade, meadow, grass, fern, farTree, fireflies, eye, often, near, pale, behind } = grownOver(look);
  const [coat, coatDark, wool, woolLight] = [wash([168, 118, 80], 0.95, 0.74), wash([132, 90, 62], 0.95, 0.66), wash([104, 72, 54], 0.95, 0.66), wash([130, 92, 68], 0.95, 0.7)];
  const [horn, muzzle, hoof] = [wash([238, 226, 200], 0.97, 0.84), wash([86, 64, 56], 0.95, 0.56), wash([66, 56, 56], 0.95, 0.52)];
  const [yellow, post] = [wash([250, 206, 84], 0.97, 0.86), wash([120, 134, 140], 0.95, 0.66)];
  const [sand, sandDark, cream] = [wash([206, 172, 130], 0.95, 0.8), wash([168, 132, 96], 0.95, 0.72), wash([250, 238, 218], 0.97, 0.84)];
  const [red, beak] = [wash([222, 82, 66], 0.95, 0.82), wash([240, 176, 70], 0.96, 0.84)];
  const [grey, pink] = [wash([164, 164, 174], 0.95, 0.76), wash([240, 176, 170], 0.95, 0.74)];

  /** A bus with horns, as it stands on the sign. */
  const sign = (g: Pen) => {
    rod(g, post, 2.6, `M166 ${FLOOR + 1}V-68`);
    oval(g, rim, 166, -72, 13.6);
    oval(g, yellow, 166, -72, 12.8);
    fill(g, black, "M159.6 -64V-75Q159.6 -78 162.6 -78H169.4Q172.4 -78 172.4 -75V-64H169.6V-62.4H167.4V-64H164.6V-62.4H162.4V-64Z");
    fill(g, yellow, "M161.4 -75.6H170.6V-70.4H161.4Z");
    for (const side of [-1, 1]) {
      oval(g, yellow, 166 + side * 3.4, -67.2, 1.2);
      fill(g, black, `M${166 + side * 5.4} -77.4C${166 + side * 10} -77 ${166 + side * 11} -80 ${166 + side * 9.4} -83C${166 + side * 8.6} -80.4 ${166 + side * 7} -79.8 ${166 + side * 4} -79.8Z`);
    }
  };

  /** How high its back is so far from its middle. */
  const back = (x: number) => -45 - 17 * smooth((x + 22) / 32);
  const shaggy = "M-3 -55C6 -64 24 -66 34 -54C41 -45 41 -31 35 -20L32 -11L28.6 -15L25 -7L20.6 -13L16 -6L12.4 -13L7 -9L6 -18L0 -21L1.4 -29L-5 -34L-1.6 -41L-7 -47L-1.6 -50Z";
  /** The bison. It has come so far, and all it carries is drawn by `carries` before its head is. */
  const bison = (g: Pen, far: number, { open, ear, chews, tail }: { open: number; ear: number; chews: number; tail: number }, carries: (sinks: number) => void) => {
    const phase = ((far / STRIDE) % 1 + 1) % 1;
    const sinks = 0.8 * Math.sin(phase * TAU * 2) * 0.8;
    const leg = (x: number, late: number, isNear: boolean, isFront: boolean) => {
      const k = (phase + late) % 1;
      const reach = (STANDS * STRIDE) / 2;
      const swings = Math.max(0, (k - STANDS) / (1 - STANDS));
      const foot: Place = [x + (swings ? -reach + 2 * reach * smooth(swings) : reach - 2 * reach * (k / STANDS)), -4.4 * Math.sin(Math.PI * swings)];
      const hip: Place = [x, -21 + sinks];
      const knee = elbow(hip, [foot[0], foot[1] - 2], Math.max(10, Math.hypot(foot[0] - hip[0], foot[1] - 2 - hip[1]) / 2 + 0.1), isFront ? [1, 0] : [-1, 0]);
      const [wide, narrow] = isFront ? [5, 3] : [6, 3.2];
      const colour = isNear ? (isFront ? wool : coat) : coatDark;
      plate(g, colour, `M${hip[0] - wide} ${hip[1]}L${knee[0] - narrow - 0.6} ${knee[1]}L${foot[0] - 2.6} ${foot[1] - 2}H${foot[0] + 2.6}L${knee[0] + narrow + 0.6} ${knee[1]}L${hip[0] + wide} ${hip[1]}Z`, 0.9);
      plate(g, hoof, `M${foot[0] - 3} ${foot[1] - 3.4}H${foot[0] + 2.8}L${foot[0] + 4.4} ${foot[1] + 0.4}H${foot[0] - 3.4}Z`, 0.7);
    };
    leg(-25, 0, false, false);
    leg(23, 0.25, false, true);
    // Its tail with a tassel.
    line(g, rim, 3, `M-43 -38Q-50 -34 ${-49 + 3 * tail} -23`);
    line(g, coatDark, 1.8, `M-43 -38Q-50 -34 ${-49 + 3 * tail} -23`);
    at(g, -49 + 3 * tail, -24, 0.3 * tail, 1, () => plate(g, wool, "M-1.4 0C-3.6 4 -3 8 -.4 10C2.4 8 3 4 1.4 0Z", 0.7));
    leg(-32, 0.5, true, false);
    at(g, 0, sinks, 0, 1, () => {
      plate(g, coat, "M-44 -31C-46 -42 -37 -45 -26 -45C-12 -46 -6 -57 8 -61.4C20 -65 32 -56 36 -44C38 -32 32 -18 18 -15C4 -13 -14 -16 -26 -16C-38 -16 -43 -21 -44 -31Z", 1);
      line(g, coatDark, 1, "M-36 -30q3 -3 6 0M-24 -36q3 -3 6 0M-28 -24q3 -3 6 0M-14 -26q3 -3 6 0M-12 -40q3 -3 6 0");
    });
    leg(16, 0.75, true, true);
    at(g, 0, sinks, 0, 1, () => {
      plate(g, wool, shaggy, 1);
      line(g, woolLight, 1.1, "M8 -52q-3 5 0 9M17 -56q-3 5 0 9M12 -38q-3 5 0 9M22 -42q-3 5 0 9M4 -40q-2 4 0 7M18 -26q-3 5 0 8M27 -30q-2 4 0 7");
      // The number of its line hangs at its side.
      line(g, rim, 1, "M-24 -45L-17.4 -39M-11 -48L-17.4 -39");
      plate(g, yellow, "M-25 -39H-10V-26H-25Z", 0.9);
      g.fillStyle = black;
      g.font = "800 11px ui-sans-serif, system-ui, sans-serif";
      g.textAlign = "center";
      g.fillText("7", -17.5, -28.6);
    });
    carries(sinks);
    at(g, 38, -38 + sinks * 1.4, 0.05 * sinks, 1, () => {
      at(g, -5, -7, 0.4 * ear, 1, () => plate(g, wool, "M1 -3C-5 -6 -11 -4 -12.4 -.6C-8 3 -2 3 1 2Z", 0.8));
      plate(g, horn, "M4 -12C6 -19 12 -21 14 -25C16.6 -20 15 -12 9 -9.4Z", 0.8);
      plate(g, wool, "M-9 -12C-2 -18 8 -16 12 -8C16 0 20 6 20 11C19 17 11 17.6 6 15C-4 14 -13 4 -9 -12Z", 0.9);
      plate(g, wool, `M0 13L-1.6 21L3 18.4L4 ${25 + chews}L8 19L11 ${22.4 + chews}L12.4 15Z`, 0.8);
      plate(g, muzzle, "M10.6 5C14.6 3 18.6 4.6 20 9.4C20.4 14.4 17 17 12.6 16C8 14.6 7.6 8 10.6 5Z", 0.7);
      oval(g, black, 17.4, 8.6, 1.2, 1.5);
      line(g, tone(light ? 0.7 : 0.5, [232, 200, 170]), 0.9, `M11 ${12.6 + chews * 0.5}Q14.6 ${15 + chews * 0.6} 18.4 13`);
      plate(g, horn, "M-5 -12.4C-7 -20 -2 -25 4 -27C4 -22 2 -17 2.6 -12Z", 0.8);
      plate(g, woolLight, "M-7 -11C-5 -16 6 -17 10 -10L6 -7.4L4 -10L1 -6.4L-1.6 -10L-4.6 -6.6Z", 0.7);
      oval(g, cream, 7.6, -1.8, 2.3, 2 * Math.max(0.3, open));
      eye(g, 7.9, -1.8, 1.7, open, [0.3, -0.4]);
      line(g, woolLight, 1.7, "M4.4 -3.4Q7.4 -5.4 10.8 -3");
    });
  };

  /** The hen, looking to the right. `flaps` is how high her wing is, from 0 to 1, and `far` how far she has walked; without it she sits. */
  const hen = (g: Pen, { nods, open, flaps = 0, far }: { nods: number; open: number; flaps?: number; far?: number }) => {
    const [colour, shadeOf] = [white, tone(light ? 0.6 : 0.5, [190, 184, 176])];
    if (far !== undefined) for (const late of [Math.PI, 0]) {
      const turn = far / 3 + late;
      const [step, lift] = [3 * Math.cos(turn), 2.2 * Math.max(0, Math.sin(turn))];
      line(g, beak, 1.2, `M0 -1L${step} ${4.4 - lift}M${step - 1.6} ${4.6 - lift}H${step + 2.4}`);
    }
    plate(g, shadeOf, "M-6 -8C-11 -9 -12 -14 -10 -16C-7 -15 -5 -12 -3 -10Z", 0.8);
    plate(g, colour, "M-7.6 -4C-9 -9 -4 -11 0 -10.4C3 -11 4 -13 4.6 -15L8.4 -13C9 -7 7 .8 0 .8C-4 .8 -7 -1 -7.6 -4Z", 0.8);
    if (flaps > 0.05) at(g, -1.4, -8, -1.1 * flaps, 1, () => plate(g, colour, "M2.6 1.6C2 -3 -3 -4.4 -10 -3.4C-9.4 -1.4 -8 -.6 -6.6 -.2C-5.6 1.6 -3.6 2 -2 2.4C-.6 4 1.8 3.8 2.6 1.6Z", 0.8));
    else line(g, shadeOf, 1.1, "M-4.4 -5.4Q-1 -1.4 3 -5");
    at(g, 6 + 1.2 * nods, -15 + 0.6 * nods, 0, 1, () => {
      for (const [cx, cy] of [[-1.6, -3.8], [0.4, -4.4], [2, -3.6]]) oval(g, red, cx, cy, 1.3);
      oval(g, rim, 0, 0, 3.8);
      oval(g, colour, 0, 0, 3.2);
      plate(g, beak, "M2.6 -1.2L6.4 .4L2.6 1.6Z", 0.6);
      oval(g, red, 2.6, 2.7, 1, 1.4);
      eye(g, 0.9, -0.6, 0.9, open, [0.2, -0.4]);
    });
  };
  const owl = (g: Pen, x: number, y: number, looks: number, open: number) => at(g, x, y, 0, 1, () => {
    plate(g, sandDark, "M-6.6 -4C-7.6 -13 -5 -16 0 -16C5 -16 7.6 -13 6.6 -4C6 0 -6 0 -6.6 -4Z", 0.8);
    fill(g, cream, "M-3.8 -3.6C-4.4 -8 -2 -9.4 0 -9.4C2 -9.4 4.4 -8 3.8 -3.6C3 -1.4 -3 -1.4 -3.8 -3.6Z");
    line(g, sandDark, 0.8, "M-2.4 -6.4l1 1.2l1 -1.2M.6 -6.4l1 1.2l1 -1.2M-1 -3.8l1 1.2l1 -1.2");
    at(g, 1.6 * looks, -15, 0, 1, () => {
      plate(g, sandDark, "M-7 0C-8 -4 -7 -8.4 -6 -9.4L-3 -6.8H3L6 -9.4C7 -8.4 8 -4 7 0C6 4.6 -6 4.6 -7 0Z", 0.8);
      for (const side of [-1, 1]) {
        oval(g, cream, side * 3, -1, 3.3);
        eye(g, side * 3 + 0.5 * looks, -1, 1.9, open, [0.3, -0.4]);
      }
      fill(g, beak, "M-1.2 .6H1.2L0 3.2Z");
    });
  });
  const frog = (g: Pen, x: number, y: number, breath: number, open: number) => at(g, x, y, 0, 1, () => {
    const [skin, skinDark] = [wash([126, 188, 88], 0.95, 0.82), wash([88, 146, 70], 0.95, 0.74)];
    plate(g, skin, "M-7 -1C-7 -6 -2 -9 2 -9.6L8 -7.4C9.6 -5 8 -2.4 5 -2L4 .6H-6Z", 0.8);
    plate(g, skinDark, "M-6 .6C-8 -3 -5 -6 -2 -4.6C0 -3 0 -.6 -1 .6Z", 0.7);
    oval(g, cream, 6, -3.6, 2.4, 1.6 + 0.6 * breath);
    line(g, rim, 0.8, "M3 -5.4Q6 -4 8.6 -6");
    for (const ex of [2.6, 6]) {
      oval(g, rim, ex, -9.4, 2.6);
      oval(g, skin, ex, -9.4, 2);
      eye(g, ex + 0.3, -9.6, 1.1, open, [0.3, -0.5]);
    }
  });
  /** The hare, looking to the right: sitting, or stretched out in a leap. */
  const hare = (g: Pen, leaps: number, { ears, open, begs }: { ears: number; open: number; begs: number }) => {
    oval(g, cream, -8 - 2 * leaps, -5 - 2 * leaps, 2.8);
    for (const colour of [sandDark, sand]) {
      const dx = colour === sand ? 0 : 2;
      const hind: Place = mix([1 + dx, -1.4], [-12 + dx, -1], leaps);
      line(g, rim, 5, `M${-4 + dx} -4.4L${hind}`);
      line(g, colour, 3.6, `M${-4 + dx} -4.4L${hind}`);
      const paw = mix(mix([5 + dx, -1.4], [11 + dx, -10 - dx], begs), [13 + dx, -6], leaps);
      line(g, rim, 4, `M${3 + dx * 0.6} -10L${paw}`);
      line(g, colour, 2.7, `M${3 + dx * 0.6} -10L${paw}`);
    }
    at(g, 0, 0, 0.7 * leaps, 1, () => {
      plate(g, sand, "M-8 -4C-9.6 -10 -4 -15 1.6 -16C6 -16 7.4 -11 6 -6C5 -1 0 0 -3 0C-6 0 -7.6 -1 -8 -4Z", 0.9);
      fill(g, cream, "M3 -14.6C6 -14 6.6 -10 5.4 -6C4.6 -4 2.6 -4 2 -6C1.4 -9 1.6 -12 3 -14.6Z");
    });
    at(g, 4 + 5 * leaps, -19 + 4 * leaps, 0.1 * leaps, 1, () => {
      for (const [x, turn, colour] of [[-0.6, -0.1, sandDark], [-2.6, -0.4, sand]] as const) at(g, x, -4, turn - 0.9 * leaps + 0.16 * ears * (colour === sand ? 1 : -0.6), 1, () => {
        plate(g, colour, "M-2 1C-3.6 -6 -2.4 -13 0 -14.4C2.4 -13 3.4 -6 2 1Z", 0.8);
        fill(g, pink, "M-.8 -1C-1.8 -6 -1 -10.6 0 -11.6C1 -10.6 1.6 -6 .8 -1Z");
      });
      plate(g, sand, "M-6 0C-6 -5 -2 -6.4 1 -6C5 -5.6 8 -2 8 1C7.6 4.4 3 5.4 0 5C-4 4.8 -6 3 -6 0Z", 0.8);
      oval(g, cream, 5, 2, 2.9, 2.3);
      oval(g, black, 7.6, 0.4, 1, 0.8);
      line(g, black, 0.7, "M4 3Q5.6 4 7 2.8");
      eye(g, 1.8, -1.6, 1.4, open, [0.3, -0.4]);
    });
  };
  const mouse = (g: Pen, runs: number, open: number) => {
    line(g, pink, 1.1, `M-5 -2Q-10 -1 -13 ${-4 - 2 * runs}`);
    plate(g, grey, "M-6 -.4C-7 -6 -2 -8 2 -7.4C6 -7 10 -3.4 10.6 -1.6C9 .4 -5 .6 -6 -.4Z", 0.8);
    for (const [x, y] of [[4.6, -7.6], [1, -7.8]] as const) {
      oval(g, rim, x, y, 2.9);
      oval(g, grey, x, y, 2.3);
      oval(g, pink, x, y, 1.3);
    }
    oval(g, pink, 10.6, -1.8, 1);
    eye(g, 6.6, -3.8, 1, open, [0.3, -0.4]);
    for (const x of [-3, 3]) oval(g, pink, x + 1.4 * runs, 0, 1.6, 0.8);
  };
  /** Turned to where it goes, 1 to the right and -1 to the left. */
  const turned = (g: Pen, way: number, draw: () => void) => {
    g.save();
    g.scale(Math.abs(way) < 0.5 ? 0.5 * (way < 0 ? -1 : 1) : way, 1);
    draw();
    g.restore();
  };

  /** How far a bus has come, `u` seconds after it has stopped; it brakes before that, and takes a while to get going. */
  const comes = (u: number) => {
    if (u < 0) return STOP.x + (u > -1.6 ? (-STOP.pace * u * u) / 3.2 : STOP.pace * (u + 0.8));
    const gone = u - STOP.leaves;
    if (gone < 0) return STOP.x;
    return STOP.x + (gone < 1.6 ? (STOP.pace * gone * gone) / 3.2 : STOP.pace * (gone - 0.8));
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The avenue: trees, and between them the traffic lights that have been dark for so long.
          for (const [x, high, isNear] of [[-318, 74, true], [-262, 62, false], [-204, 72, true], [-146, 60, false], [-88, 74, true], [-30, 62, false], [30, 72, true], [92, 60, false], [208, 72, true]] as const) farTree(g, x, -4, high, isNear ? near : pale, 9);
          for (const x of [-234, -117, 0]) {
            line(g, near, 2.2, `M${x} -4V-34`);
            fill(g, near, `M${x - 4.6} -33V-55Q${x - 4.6} -57 ${x - 2.6} -57H${x + 2.6}Q${x + 4.6} -57 ${x + 4.6} -55V-33Z`);
            for (const y of [-51.6, -45, -38.4]) oval(g, pale, x, y, 2.4);
          }
        });
        meadow(g, 19, 22);
        grass(g, [[-70, 10], [-20, 8], [182, 13], [204, 9], [158, 8]], 25);
        fern(g, 194, FLOOR + 1, 15, 0.9);
        sign(g);
      },
      moves: (g, t) => {
        behind(g, () => {
          // Mist lies between the trees and drifts by.
          for (let i = 0; i < 5; i++) {
            const x = -330 + (((i * 0.2 + t / 60) % 1) * 460);
            g.globalAlpha = 0.5 * smooth((x + 330) / 60) * smooth((130 - x) / 60);
            oval(g, pale, x, -13 - 4 * ((i * 3) % 3), 46, 3.4);
            g.globalAlpha = 1;
          }
        });
        const u = (t + BEGINS) % ROUND;
        const open = blinks(t, 5.2);
        /** One of those who wait gets on: with one leap to its head, with the next one up to its place. */
        const boards = (since: number, from: number, seat: number, long: number) => {
          const x = STOP.x;
          const [first, second] = [Math.min(1, Math.max(0, since / long)), Math.min(1, Math.max(0, (since - long - 0.12) / (long * 0.8)))];
          const [ground, head, place]: Place[] = [[from, FLOOR], [x + 40 * BUS, FLOOR - 53 * BUS], [x + seat * BUS, FLOOR + (back(seat) + 1) * BUS]];
          const spot = second > 0 ? mix(head, place, second) : mix(ground, head, first);
          const leaps = second > 0 ? Math.sin(Math.PI * second) : Math.sin(Math.PI * first);
          return { x: spot[0], y: spot[1] - (second > 0 ? 7 : 12) * leaps, leaps, on: second >= 1 };
        };
        const little = boards(u - MOUSE, WAITS.mouse, SEAT.top, 0.5);
        const long = boards(u - HARE, WAITS.hare, SEAT.free, 0.55);

        // One bus behind the other, as far apart as the timetable says.
        for (const late of [20, 0]) {
          const own = u - late;
          const x = comes(own);
          if (x > 290) continue;
          const isHere = late === 0;
          const stands = smooth((own + 0.2) / 0.5) * (1 - smooth((own - STOP.leaves) / 0.5));
          shade(g, x - 2, 41);
          at(g, x, FLOOR, 0, BUS, () => bison(g, (x - STOP.x) / BUS, {
            open: blinks(t + late, 8.3), ear: momentOf(u, [0.9, 5.4, 12], 0.24, 0.12), chews: 0.8 * stands * often(t, 30), tail: often(t, 19, late),
          }, (sinks) => {
            const seat = (own: number) => back(own) + sinks + 1;
            const looks = often(t, 6, late);
            at(g, SEAT.owl, seat(SEAT.owl), 0, RIDER.owl / BUS, () => {
              owl(g, 0, 0, looks, light ? 0.1 : blinks(t, 15));
              // Both seats are taken. The frog stands, and holds on to nothing.
              frog(g, 1.6 * looks - 1, -21, often(t, 24), blinks(t + late, 12.7));
            });
            if (own < HEN) at(g, SEAT.free, seat(SEAT.free), 0, RIDER.hen / BUS, () => hen(g, { nods: Math.max(0, Math.sin(x / 3.5)), open: blinks(t + late, 17) }));
            if (isHere && little.on) at(g, SEAT.top, seat(SEAT.top) + 0.6, 0, RIDER.mouse / BUS, () => mouse(g, 0, open));
            if (isHere && long.on) at(g, SEAT.free, seat(SEAT.free), 0, RIDER.hare / BUS, () => turned(g, -1 + 2 * smooth((u - HARE - 1.3) / 0.4), () => hare(g, 0, { ears: momentOf(u, [6.2], 0.6, 0.3), open, begs: 0 })));
          }));
          // Its breath, while it stands.
          if (stands > 0.02) for (let i = 0; i < 3; i++) {
            const k = (t * 0.5 + i * 0.12) % 1;
            if (k > 0.7) continue;
            g.globalAlpha = stands * 0.75 * Math.sin((Math.PI * k) / 0.7);
            oval(g, tone(light ? 0.34 : 0.4, light ? [126, 158, 168] : [150, 176, 186]), x + 55 + 17 * k, FLOOR - 26 + 7 * k, 1.6 + 5 * k, 1.3 + 3.6 * k);
            g.globalAlpha = 1;
          }
        }

        // First everybody gets off, and only then does anybody get on. The hen is at home here, and walks off the way she came.
        const off = u - HEN;
        const drops = Math.min(1, off / 0.75);
        const far = Math.max(0, off - 1.1) * HOME.pace;
        if (off > 0 && far < 260) {
          const [sits, lands]: Place[] = [[STOP.x + SEAT.free * BUS, FLOOR + (back(SEAT.free) + 1) * BUS], [HOME.x, FLOOR - 3]];
          const [x, y] = mix(sits, lands, drops);
          if (drops > 0.7) shade(g, x - far, 9, FLOOR + 2.6);
          at(g, x - far, y - 15 * Math.sin(Math.PI * drops), 0, RIDER.hen, () => turned(g, 1 - 2 * smooth(off / 0.3), () => hen(g, {
            nods: Math.max(0, Math.sin(far / 3)), open: blinks(t, 17), far, flaps: drops < 1 ? 0.5 + 0.5 * Math.sin(off * 30) : 0,
          })));
        }

        // Those who wait. The hare lets the mouse go first.
        const hops = (since: number, from: number, to: number, pace: number, one: number) => {
          const far = Math.min(from - to, Math.max(0, since * pace));
          const k = (far / one) % 1;
          return { x: from - far, up: far < from - to && far > 0 ? Math.sin(Math.PI * k) : 0 };
        };
        const afterYou = momentOf(u, [1.6, 2.6], 0.9, 0.25);
        if (!long.on || u > NEXT) {
          const new1 = hops(u - NEXT - 0.7, 246, WAITS.hare, 34, 17);
          const [x, y, leaps] = u > NEXT ? [new1.x, FLOOR - 7 * new1.up, new1.up] : [long.x, long.y, long.leaps];
          if (y > FLOOR - 8) shade(g, x, 11);
          at(g, x, y, 0, RIDER.hare, () => turned(g, -1, () => hare(g, leaps, { ears: often(t, 17) * 0.4 + momentOf(u, [18.6], 0.7, 0.3), open, begs: afterYou })));
        }
        if (!little.on || u > NEXT) {
          const new2 = hops(u - NEXT, 246, WAITS.mouse, 35, 7);
          const [x, y, runs] = u > NEXT ? [new2.x, FLOOR - 1.4 * new2.up, new2.up] : [little.x, little.y, little.leaps];
          if (y > FLOOR - 4) shade(g, x, 10);
          at(g, x, y + 0.4, 0, RIDER.mouse, () => turned(g, -1, () => mouse(g, runs, blinks(t, 13))));
        }
        if (!light) fireflies(g, [[-40, -52, 1], [190, -40, 0.9]], t / 60);
      },
    },
  };
};
