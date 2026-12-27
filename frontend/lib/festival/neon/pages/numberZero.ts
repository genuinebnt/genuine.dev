import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Mood, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { stillAwake } from "./stillAwake";

/** Who waits, where each has a chair, and the door everybody looks at. All of them are a little smaller than elsewhere, or none would get through it. */
const [WHISKERS, GIRL, LADY, DOOR, SMALL] = [-54, 33, 88, { x: 160, half: 23, top: -71 }, 0.8] as const;
/** How high one sits, and how much more that is when one gets up. */
const [SEAT, LEGS] = [-22, 12];
/** Three times a minute the number goes out just when she is on her way, and is there again as soon as she sits. */
const ROUND = 20;
const [GOES_OUT, IS_BACK] = [4.6, 12.6];
/** How far she has got up, and how far she has come. */
const GETS_UP = waypoints([[7, 1, 0], [8.4, 0, 0], [13.2, 0, 0], [14.8, 1, 0]]);
const SETS_OUT = waypoints([[5.4, 17, 0], [7, 0, 0], [15.2, 0, 0], [18.6, 17, 0]]);
/** When the toaster loses its patience, just after it had to sit down again. */
const POPS = 10;

/** Series: the night surgery for broken things. Everybody has a number, and whoever has the 0 is next. */
export const numberZero: MakeOwnPage = (look) => {
  const kit = stillAwake(look);
  const { ink, light, pick, wash, rim, steelDark, plate, floor, farWindows, farSign, shine, burns, pale, near, hint, window: farLamp, behind, skins, head, arm, TAU } = kit;
  const chrome = light ? "#dfe2ec" : pick("#dfe2ec", "#a9acbe");
  const linen = light ? "#ffffff" : "#e6e3ec";
  const [green, greenDark] = [wash(ink.lime, 0.62, 0.62), wash(ink.lime, 0.9, 0.44)];
  const [amber, amberDark] = [wash(ink.amber, 0.72, 0.7), wash(ink.amber, 1, 0.5)];
  const [pink, pinkDark] = [wash(ink.pink, 0.8, 0.72), wash(ink.pink, 1, 0.52)];
  const him: Head = { skin: skins.fair, hair: "crop", ink: pick("#b4623c", "#a0603f"), whiskers: pick("#b4623c", "#a0603f") };
  const girl: Head = { skin: skins.tan, hair: "bob", ink: pick("#4b3140", "#4a3644") };
  const lady: Head = { skin: skins.dark, hair: "crop", ink: pick("#bdb9ca", "#a5a1b4") };
  const plaitDark = pick("#8d899f", "#767388");
  const FIGURES = ["M0 -4.2C3.4 -4.2 3.4 3 0 3S-3.4 -4.2 0 -4.2Z", "M-1.8 -2.6L.8 -4.2V3.2", "M-2.4 -2.4Q-1.6 -4.4 .4 -4.2T2 -1.6L-2.6 3H2.8"];

  const chair = (g: Pen, x: number) => at(g, x, 0, 0, SMALL, () => {
    line(g, steelDark, 2.4, "M-11 -18L-13 -1M11 -18L13 -1");
    plate(g, wash(ink.cyan, 0.42, 0.44), "M-13 -22Q-15 -46 -10 -47H10Q15 -46 13 -22Z", 1.1);
    plate(g, wash(ink.cyan, 0.8, 0.56), "M-15 -20Q-15 -23 -12 -23H12Q15 -23 15 -20V-17.6H-15Z", 1.1);
  });
  /** A ticket, the figure on it, and the thumb that holds it. */
  const ticket = (g: Pen, [x, y]: Place, turned: number, figure: number, { skin: { skin } }: Head) => at(g, x, y, turned, 1, () => {
    plate(g, linen, "M-6.6 -16H6.6V0H-6.6Z", 0.9);
    at(g, 0, -8.6, 0, 1.2, () => line(g, light ? "#4a4560" : "#37334a", 1.7, FIGURES[figure]));
    oval(g, skin, 0, -0.6, 2.5, 2.1);
  });
  /** Her plait, that hangs forward over her shoulder. `swings` when she walks. */
  const plait = (g: Pen, swings: number) => {
    const strands = Array.from({ length: 6 }, (_, i): Place => [-9.4 + 5.6 * Math.min(1, i / 2.4) + swings * i * 0.34, -5.4 + 4.3 * i]);
    for (const [x, y] of strands) oval(g, rim, x, y, 4.1, 3.2);
    for (const [i, [x, y]] of strands.entries()) {
      oval(g, lady.ink, x, y, 3.3, 2.5);
      line(g, plaitDark, 0.8, i % 2 ? `M${x - 2.4} ${y - 1}Q${x} ${y + 0.4} ${x + 1.6} ${y + 2.2}` : `M${x + 2.4} ${y - 1}Q${x} ${y + 0.4} ${x - 1.6} ${y + 2.2}`);
    }
    const [x, y] = strands[strands.length - 1];
    fill(g, lady.ink, `M${x - 1.8} ${y + 2}L${x - 2.6} ${y + 7}Q${x} ${y + 5.4} ${x + 2.4} ${y + 7.4}L${x + 1.8} ${y + 2}Z`);
    line(g, wash(ink.cyan, 1, 0.8), 2.4, `M${x - 1.8} ${y + 2.6}h3.6`);
  };
  /** From the hips down, `up` from sitting to standing. `swings` is for legs that do not reach the ground. */
  const legs = (g: Pen, trousers: string, shoes: string, up = 0, swings: readonly [number, number] = [0, 0], foot = 0) => {
    for (const [i, side] of [-1, 1].entries()) {
      const x = side * 6.2 + swings[i];
      const y = foot - Math.abs(swings[i]) * 0.3;
      line(g, trousers, 7.4, `M${side * 4.6} ${SEAT + 1 - LEGS * up}L${side * 6.2} ${SEAT + 3}L${x} ${y - 5}`);
      plate(g, shoes, `M${x - 4.6} ${y}Q${x - 4.8} ${y - 5.4} ${x} ${y - 5.4}T${x + 4.6} ${y}Z`, 0.9);
    }
  };
  const jacket = (g: Pen, colour: string, hip: number, breath: number) => plate(g, colour, `M-11 ${hip + 2}Q-13.4 ${hip - 20} -6 ${hip - 23.6 - breath}H6Q13.4 ${hip - 20} 11 ${hip + 2}Z`, 1.1);

  return {
    isInside: true,
    beside: {
      view: (g) => {
        floor(g);
        // Through a high strip of glass one sees the other hospital, the one for people.
        behind(g, () => {
          fill(g, pale, "M-190 -48V-78H-132V-48ZM-126 -48V-86H-42V-48ZM-36 -48V-91H-2V-48ZM4 -48V-72H52V-48Z");
          farWindows(g, [-120, -81], [7, 3], [11.2, 10], (row, place) => (row * 5 + place) % 9 === 6);
          farSign(g, ink.pink, "M-184 -74V-54M-179.6 -74V-54");
          farSign(g, ink.cyan, "M-152 -66a6 6 0 1 0 12 0a6 6 0 1 0 -12 0");
          farSign(g, ink.amber, "M14 -64H42M36 -69.4l6 5.4l-6 5.4");
        });
        line(g, near, 2.2, "M-190 -47V-93H56V-47ZM-129 -93V-47M-39 -93V-47");
        for (const x of [WHISKERS, GIRL, LADY]) chair(g, x);

        const { x, half, top } = DOOR;
        plate(g, wash(ink.wall, 0.3, 0.42), `M${x - half - 5} 0V${top - 4}H${x + half + 5}V0Z`, 1.1);
        plate(g, wash(ink.violet, 0.5, 0.52), `M${x - half} 0V${top}H${x + half}V0Z`, 1);
        line(g, wash(ink.violet, 1, 0.36), 1.3, `M${x} 0V${top}`);
        for (const side of [-1, 1]) {
          oval(g, rim, x + side * 11.5, top + 19, 7);
          oval(g, light ? "#eef2fa" : "#34334a", x + side * 11.5, top + 19, 5.8);
          line(g, steelDark, 2.4, `M${x + side * 4} -34v9`);
        }
        // Two plasters, crosswise: what else would be the sign of a surgery for things.
        for (const turned of [-0.72, 0.72]) at(g, x + half + 22, -46, turned, 1, () => {
          plate(g, pick("#f0c8a4", "#c49c7c"), "M-9 -3.6H9Q12.6 -3.6 12.6 0T9 3.6H-9Q-12.6 3.6 -12.6 0T-9 -3.6Z", 0.9);
          for (const dx of [-7.6, 7.6]) oval(g, pick("#c98f64", "#93694a"), dx, 0, 0.8);
        });
        plate(g, steelDark, `M${x - 14} ${top - 4}V${top - 23}Q${x} ${top - 26} ${x + 14} ${top - 23}V${top - 4}Z`, 1.1);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          // Over there a lift goes up with somebody, and comes down again.
          fill(g, near, "M-25 -48V-88H-13V-48Z");
          fill(g, burns ? farLamp(ink.lamp, 0.6) : hint(ink.amber, 0.42), `M-24 ${-72 - 14 * Math.sin((t / 60) * TAU)}h10v11h-10Z`);
        });

        const on = 1 - smooth((s - GOES_OUT) / 0.5) * (1 - smooth((s - IS_BACK) / 0.4));
        const [dx, dy] = [DOOR.x, DOOR.top - 13.4];
        // The strip ends just above the lamp, and so its light goes to the sides more than up.
        at(g, dx, dy, 0, 1, () => { g.scale(1, 0.5); shine(g, 0, 0, 50, on); });
        g.save();
        g.globalAlpha = 0.14 + 0.86 * on;
        line(g, light ? "#ffcf6a" : "#ffe2a0", 3, `M${dx} ${dy - 6.4}C${dx + 6.2} ${dy - 6.4} ${dx + 6.2} ${dy + 6.4} ${dx} ${dy + 6.4}S${dx - 6.2} ${dy - 6.4} ${dx} ${dy - 6.4}Z`);
        g.restore();

        const pop = s - POPS;
        const startled = smooth(pop / 0.14) * (1 - smooth((pop - 1.8) / 0.6));
        const hears = smooth(pop / 0.4) * (1 - smooth((pop - 4.2) / 1.2));
        const doorCalls = smooth((s - IS_BACK - 0.2) / 0.5) * (1 - smooth((s - IS_BACK - 2) / 0.8));

        // A standard lamp with its head in a bandage, and whiskers that have long been asleep over it.
        const sways = 0.03 * often(8, 1) + 0.05 * startled;
        at(g, WHISKERS - 23, 0, sways, 1, () => {
          plate(g, steelDark, "M-8 0Q-8 -4 0 -4T8 0Z", 0.8);
          line(g, rim, 3.2, "M0 -4V-46");
          line(g, chrome, 1.9, "M0 -4V-46");
          plate(g, pink, "M-13 -44L-8 -63H8L13 -44Z", 1);
          fill(g, linen, "M-11.8 -49L-10.4 -54.4L9.2 -58.6L10.4 -54ZM-9.6 -57L-8.4 -61.4L11.8 -49.4L12.8 -45Z");
          line(g, linen, 1.7, "M9.4 -56q7 -5 7.6 .2t-7.6 -.2q5.4 4 5.4 8");
        });
        at(g, WHISKERS, 0, 0, SMALL, () => {
          const breath = 0.9 * often(12);
          const dozes = (1 - startled) * (0.75 + 0.25 * often(12));
          legs(g, wash(ink.wall, 0.8, 0.5), steelDark);
          jacket(g, green, SEAT, breath);
          line(g, greenDark, 1.3, `M0 ${SEAT - 18}V${SEAT + 1}`);
          const pole: Place = [-24, -39 + 0.4 * often(8, 1)];
          arm(g, greenDark, 6.4, him.skin, [-9, SEAT - 18], elbow([-9, SEAT - 18], pole, 10, [0, 1]), pole);
          at(g, 0, SEAT - 26.4 - breath + 2.4 * dozes, -0.12 * dozes, 1, () => head(g, him, { gaze: [mix([-0.2, 0], [1, 0], startled)[0], 0.9 * dozes - 0.2], open: Math.max(0.12, startled), brows: 1.6 * startled }));
          const lap: Place = [6, SEAT - 5 - breath * 0.4];
          arm(g, greenDark, 6.4, him.skin, [9.4, SEAT - 18], elbow([9.4, SEAT - 18], lap, 10.4, [1, 0.4]), lap);
          ticket(g, lap, -0.1 + 0.05 * often(12), 2, him);
        });

        // A girl, and a desk fan that has not the strength to hold up its head.
        at(g, GIRL, 0, 0, SMALL, () => {
          const breath = 0.7 * often(17, 1);
          const swing = 3 * often(20);
          legs(g, wash(ink.violet), pink, 0, [swing, -swing], -4);
          jacket(g, amber, SEAT + 2, breath);
          const looks: Place = mix(mix([-0.55, 0.75], [1, 0.1], Math.max(startled, doorCalls)), [-0.7, 0], hears * (1 - startled));
          at(g, 0.6, SEAT - 23 - breath, 0, 0.96, () => head(g, girl, { gaze: looks, open: blinks(t, 5.4), brows: 1.4 * hears, laughs: hears * (1 - startled) * 0.6 }));
          // Its foot stands on her knee, a little beside her: so one sees the whole arm that holds it.
          const stands = -13.8;
          const looksRound = Math.sin(Math.max(0, Math.min(1, (pop - 0.8) / 3)) * TAU);
          const [turned, wide] = [-2.05 + 2.05 * hears + 0.05 * often(9), 4.4 + 5 * Math.abs(looksRound) * hears];
          plate(g, steelDark, `M${stands - 9} ${SEAT - 1}Q${stands - 9} ${SEAT - 5} ${stands} ${SEAT - 5}T${stands + 9} ${SEAT - 1}Z`, 0.9);
          line(g, rim, 3.8, `M${stands} ${SEAT - 5}V${SEAT - 18}`);
          line(g, chrome, 2.4, `M${stands} ${SEAT - 5}V${SEAT - 18}`);
          at(g, stands, SEAT - 18, turned, 1.22, () => {
            plate(g, wash(ink.cyan, 0.9, 0.66), "M-3 -13H5V-5H-3Z", 0.9);
            at(g, -4 - 1.6 * (1 - Math.abs(looksRound) * hears), -9, 0, 1, () => {
              oval(g, rim, 0, 0, wide + 0.9, 11.4);
              oval(g, light ? "#eef6fb" : "#59607a", 0, 0, wide, 10.4);
              for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3 + 0.5 * often(5) + 4 * looksRound * hears; oval(g, wash(ink.cyan, 0.7, 0.7), wide * 0.5 * Math.cos(a), 5.2 * Math.sin(a), wide * 0.42, 4); }
              oval(g, rim, 0, 0, wide * 0.24, 2.3);
            });
          });
          const [near1, near2]: readonly Place[] = [[stands, SEAT - 8], [17, SEAT - 5 - breath * 0.4]];
          arm(g, amberDark, 5.4, girl.skin, [-8, SEAT - 16], elbow([-8, SEAT - 16], near1, 8, [0.3, 1]), near1);
          arm(g, amberDark, 5.4, girl.skin, [8.4, SEAT - 16], elbow([8.4, SEAT - 16], near2, 8.4, [-0.3, 1]), near2);
          ticket(g, near2, 0.12 + 0.05 * often(17), 1, girl);
        });

        // She has the 0, and an impatient toaster.
        const [up] = GETS_UP(s);
        const [gone] = SETS_OUT(s);
        const speed = (SETS_OUT(s + 0.1)[0] - SETS_OUT(s - 0.1)[0]) / 0.2;
        const steps = Math.min(1, Math.abs(speed) / 4) * Math.sin(s * 9);
        at(g, LADY + gone, 0, 0, SMALL, () => {
          const hip = SEAT - LEGS * up - 0.7 * Math.abs(steps);
          const breath = 0.6 * often(15, 2);
          const compares = momentOf(s, [1.2], 2.2, 0.5);
          const offended = 1 - on;
          legs(g, pick("#735040", "#69493c"), wash(ink.wall, 0.9, 0.42), up, [2 * steps, 2 * steps]);
          plate(g, wash(ink.violet, 0.9, 0.62), `M-10 ${hip - 6}H10L13.6 -13Q0 -10.6 -13.6 -13Z`, 1);
          jacket(g, pink, hip, breath);
          line(g, pinkDark, 1.3, `M0 ${hip - 17}V${hip + 1}`);
          for (let i = 0; i < 3; i++) oval(g, linen, 2.4, hip - 14 + i * 5.4, 0.9);
          at(g, 0, hip - 26 - breath, 0, 1, () => plait(g, 0.5 * steps + 0.8 * startled));
          const mood: Mood = { gaze: mix(mix([0.9, -0.7], [0.75, 0.7], compares * (Math.sin((s - 1.2) * 3) > 0 ? 0.5 + 0.5 * Math.sin((s - 1.2) * 3) : 0)), [-0.9, 0.6], startled), open: blinks(t, 7.2), brows: 1.2 * offended + 1.6 * startled, says: 0.9 * startled, laughs: 0.5 * on * up };
          at(g, 0, hip - 26 - breath, 0.05 * steps, 1, () => {
            head(g, lady, mood);
            // Combed back from a parting, all the way into the plait.
            fill(g, lady.ink, `M-9.6 -7.4C-12.4 -22.6 12.4 -22.6 9.6 -7.4Q8.6 -13 ${2.4 * (mood.gaze?.[0] ?? 0)} -15.6Q-8.6 -13 -9.6 -7.4Z`);
            line(g, plaitDark, 0.8, `M${2.4 * (mood.gaze?.[0] ?? 0)} -15.6Q${1.6 * (mood.gaze?.[0] ?? 0)} -17.4 0 -18.6M-6 -15.2Q-7.6 -13 -8.4 -10M6 -15.2Q7.6 -13 8.4 -10`);
          });
          const flies = pop > 0 && pop < 0.9 ? Math.sin((Math.PI * pop) / 0.9) : 0;
          const jolt = momentOf(s, [POPS], 0.1, 0.12);
          const box: Place = [-21, hip - 4 - 1.6 * jolt];
          at(g, ...box, -0.08 + 0.1 * jolt, 1, () => {
            line(g, steelDark, 1.4, `M-8 -3Q-15 2 -12 ${10 + 1.4 * often(11)}t${1.4 * often(11, 1)} 7`);
            plate(g, steelDark, `M${-14 + 1.4 * often(11, 1)} ${16 + 1.4 * often(11)}h4.4v5h-4.4Z`, 0.6);
            for (const [i, x] of [-3.6, 2.6].entries()) at(g, x, -10 - (15 + 5 * i) * flies, (i ? 0.5 : -0.4) * flies, 1, () => plate(g, pick("#d99a58", "#b98150"), "M-4 5V-2Q-6 -5.6 -2 -6H2.6Q6.4 -5.6 4.4 -2V5Z", 0.9));
            plate(g, chrome, "M-10 0V-10Q-10 -14 -5 -14H5Q10 -14 10 -10V0Z", 1.1);
            line(g, light ? "#ffffff" : "#d2d4e2", 1.5, "M-7 -9.6V-3");
            line(g, rim, 1, "M-6 -11.6H6");
            oval(g, pinkDark, 5.6, -5.4, 1.7);
          });
          const [under, free]: readonly Place[] = [[-19, hip - 1 - 1.6 * jolt], mix([17, hip - 7], [20, hip - 17], Math.max(compares, 0.3 * up))];
          arm(g, pinkDark, 6.2, lady.skin, [-9, hip - 18], elbow([-9, hip - 18], under, 10.4, [1, 0.6]), under);
          arm(g, pinkDark, 6.2, lady.skin, [9.4, hip - 18], elbow([9.4, hip - 18], free, 9.6, [-0.3, 1]), free);
          ticket(g, free, 0.16 + 0.05 * often(15), 0, lady);
        });
      },
    },
  };
};
