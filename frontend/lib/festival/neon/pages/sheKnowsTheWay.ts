import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { stillAwake } from "./stillAwake";

/** Where the traveller stands, the great column and the tiny kiosk. */
const [TRAVELLER, COLUMN, KIOSK] = [-74, -8, 74];
/** Where his hand is on the handle of his suitcase, from the middle between his feet. */
const HANDLE: Place = [-21, -42];
/** The ring of light: how large it is, how long it takes until it has nearly closed, and how far on it is at the first second. */
const [RING, ROUND, BEGUN] = [{ y: -56, r: 12.5 }, 20, 9];
/** With how much of itself it begins, how far it gets, and when it is given up again. */
const [START, NEARLY, GONE] = [0.12, 0.93, 18.4];
/** The two roads in the air behind them: how high each goes at x. */
const upper = (x: number) => -80 + 7 * Math.cos((x + 60) / 120);
const lower = (x: number) => -30 + 6 * Math.sin((x + 10) / 90);

/** Wiki: the great column is thinking. The one in the small kiosk has known it all the time, and shows it, too. */
export const sheKnowsTheWay: MakeOwnPage = (look) => {
  const kit = stillAwake(look);
  const { ink, light, tone, pick, wash, rim, shell, steel, steelDark, screen, plate, neonTube, street, shimmer, shade, spill, glass, burns, pale, near, farSign, rain, hint, window: farLamp, behind, skins, head, arm, TAU } = kit;
  const him: Head = { skin: skins.brown, hair: "short", ink: pick("#3f3238", "#57464e") };
  const her: Head = { skin: skins.fair, hair: "bun", ink: pick("#b9b4bd", "#c9c4cf"), glasses: pick("#6a4a72", "#7c5c84") };
  const [coat, coatDark] = [wash(ink.amber, 0.72, 0.68), wash(ink.amber, 0.96, 0.5)];
  const [knit, knitDark] = [wash(ink.pink, 0.72, 0.68), wash(ink.pink, 0.94, 0.52)];

  const road = (g: Pen, colour: string, y: (x: number) => number, thick: number) => {
    const xs = Array.from({ length: 57 }, (_, i) => -330 + i * 10);
    fill(g, colour, `M${xs.map((x) => `${x} ${y(x)}`).join("L")}L${[...xs].reverse().map((x) => `${x} ${y(x) + thick}`).join("L")}Z`);
  };
  /** The column, 86 high: all of its front is glass. */
  const column = (g: Pen) => {
    plate(g, steel, "M-22 0V-5H22V0Z", 0.9);
    plate(g, shell, "M-18 -5V-80Q-18 -87 -11 -87H11Q18 -87 18 -80V-5Z", 1);
    fill(g, screen, "M-14.6 -14V-78Q-14.6 -83.6 -9 -83.6H9Q14.6 -83.6 14.6 -78V-14Z");
    neonTube(g, ink.violet, "M-14.6 -14V-78Q-14.6 -83.6 -9 -83.6H9Q14.6 -83.6 14.6 -78V-14Z", 0.5);
    // Where one would have to press, if it were not thinking.
    for (let i = 0; i < 6; i++) fill(g, tone(light ? 0.6 : 0.3, ink.wall), `M${-9.4 + (i % 3) * 6.8} ${-34 + (i > 2 ? 7 : 0)}h5v5h-5Z`);
    line(g, rim, 0.7, "M-18 -10.4H18");
  };
  const kiosk = (g: Pen) => {
    plate(g, wash(ink.cyan, 0.66, 0.5), "M-23 0V-58H23V0Z", 1);
    fill(g, glass(tone(0.1, ink.amber), "#f6d9a2"), "M-19 -21V-54H19V-21Z");
    // What she sells: papers on a line, and a jar.
    for (const [x, colour] of [[-15.6, ink.pink], [-8.6, ink.lime], [9, ink.cyan]] as const) plate(g, wash(colour, 0.5, 0.62), `M${x} -52.6h6v7.4h-6Z`, 0.5);
    line(g, rim, 0.6, "M-19 -53H19");
  };
  const front = (g: Pen) => {
    fill(g, wash(ink.cyan, 0.66, 0.5), "M-22.6 -20H22.6V-.4H-22.6Z");
    line(g, rim, 1, "M-23 -27V0H23V-27");
    line(g, wash(ink.cyan, 0.9, 0.36), 1.4, "M-12 -15V-3M0 -15V-3M12 -15V-3");
    plate(g, shell, "M-26 -22H26V-18.4H-26Z", 0.9);
    // A roof of tin, a little too large.
    plate(g, wash(ink.pink, 0.8, 0.62), "M-29 -57L-24 -65H24L29 -57Z", 1);
    for (let i = 0; i < 6; i += 2) fill(g, shell, `M${-29 + i * 9.67} -57.2L${-24 + i * 8} -64.8h8L${-29 + (i + 1) * 9.67} -57.2Z`);
    line(g, rim, 0.9, "M-29 -57L-24 -65H24L29 -57Z");
  };
  /** The one who wants to know it, 64 high, his back a little bent by the wait. */
  const traveller = (g: Pen, shifts: number, bends: number, sinks: number, open: number, breath: number) => {
    const hip = 1.7 * shifts;
    for (const side of [-1, 1]) {
      const up = Math.max(0, -side * shifts) * 1.2;
      line(g, wash(ink.violet, 1, 0.44), 7, `M${side * 4.4 + hip} -22L${side * 5.4 + (up ? 1 : 0)} ${-4 - up}`);
      plate(g, steelDark, `M${side * 5.4 - 3.8} ${-up}V${-3.4 - up}Q${side * 5.4} ${-6 - up} ${side * 5.4 + 3} ${-4 - up}Q${side * 5.4 + 7} ${-3 - up} ${side * 5.4 + 7} ${-up}Z`, 0.6);
    }
    const leans = 0.3 * bends + 0.03 * shifts;
    at(g, hip, -21, leans, 1, () => {
      const far: Place = [13.4 + 2.6 * bends, -5.4 + bends];
      arm(g, coatDark, 6, him.skin, [8, -22], elbow([8, -22], far, 10.6, [1, 0.3]), far);
      plate(g, coat, `M-10 6C${-12 - breath} -8 -11 -22 -7 -26Q0 -29 7 -26C11 -22 ${12 + breath} -8 11 6Q0 9 -10 6Z`, 0.8);
      line(g, coatDark, 1, "M1 -27V7M-8 -5h5");
      // The other hand stays on the handle of the suitcase, however far he leans.
      const [dx, dy] = [HANDLE[0] - hip, HANDLE[1] + 21];
      const holds: Place = [dx * Math.cos(leans) + dy * Math.sin(leans), dy * Math.cos(leans) - dx * Math.sin(leans)];
      const bent = elbow([-7, -21], holds, 10.6, [0.2, 1]);
      line(g, coatDark, 7.4, `M-7 -21L${bent}L${mix(holds, bent, 0.2)}`);
      arm(g, coat, 6, him.skin, [-7, -21], bent, holds);
      at(g, 1 + 2 * bends, -26 + 1.2 * sinks, 0.12 * sinks - 0.1 * bends, 1, () => {
        head(g, him, { gaze: [0.92, -0.12 + 0.7 * sinks], open, brows: 1.8 * bends - 0.6 * sinks, says: 0.6 * bends });
        fill(g, wash(ink.cyan, 0.8, 0.62), "M-9 -1Q0 4 8.6 -1V3Q0 8 -9 3Z");
      });
    });
  };
  const suitcase = (g: Pen) => {
    line(g, steelDark, 1.5, "M-6 -26V-42H6V-26");
    plate(g, wash(ink.lime, 0.72, 0.56), "M-13 -3V-24Q-13 -27 -10 -27H10Q13 -27 13 -24V-3Q13 -.8 10.6 -.8H-10.6Q-13 -.8 -13 -3Z", 0.9);
    line(g, wash(ink.lime, 1, 0.4), 1.2, "M-6 -26V-2M6 -26V-2");
    for (const x of [-9, 9]) oval(g, steelDark, x, -0.6, 1.8);
  };

  return {
    nothingFalls: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const [x, y] of [[-212, lower], [-118, upper], [-30, lower], [44, upper], [150, lower], [196, upper]] as const) fill(g, pale, `M${x - 3} 0V${y(x) + 3}h6V0Z`);
          road(g, pale, lower, 5);
          road(g, near, upper, 5);
          // Between him and her there is no other sign: only hers.
          farSign(g, ink.cyan, "M-196 -58H-170M-176 -63l6 5l-6 5");
          farSign(g, ink.pink, "M-134 -58a6 6 0 1 0 12 0a6 6 0 1 0 -12 0");
          farSign(g, ink.pink, "M168 -60V-42M172.4 -60V-42");
          farSign(g, ink.cyan, "M140 -44V-60M134.6 -54.6l5.4 -5.4l5.4 5.4");
        });
        street(g, 4);
        shade(g, COLUMN, -1, 28);
        shade(g, KIOSK, -1, 30);
        shade(g, TRAVELLER, -1, 26);
        at(g, COLUMN, -1.6, 0, 1, () => column(g));
        at(g, KIOSK, -1.6, 0, 1, () => kiosk(g));
        spill(g, KIOSK, -42, 52);
        at(g, TRAVELLER - 25, -0.6, 0, 1, () => suitcase(g));
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = (t + BEGUN) % ROUND;
        behind(g, () => {
          // They go by behind the column, though that is drawn already.
          g.save();
          g.beginPath();
          g.rect(-440, -100, 440 + COLUMN - 18, 100);
          g.rect(COLUMN + 18, -100, 240, 100);
          g.clip();
          for (let i = 0; i < 8; i++) {
            const x = -330 + 560 * ((t / 60 + i * 0.125 + (i % 3) * 0.03) % 1);
            oval(g, burns ? farLamp(ink.lamp, 0.5) : hint(i % 2 ? ink.pink : ink.wall, 0.42), x, upper(x) - 1, 3, 1);
          }
          g.restore();
        });

        rain(g, t, 7, 41, [-168, COLUMN - 30], (x) => (Math.abs(x - TRAVELLER) < 15 ? -52 : -1.4));
        rain(g, t, 3, 43, [KIOSK + 40, 226], () => -1.4);

        // It is nearly there, and has forgotten what it was looking for.
        const there = smooth(Math.min(1, s / (GONE - 1.4)));
        const lost = smooth((s - GONE) / 1.2);
        const from = (t / 60) * TAU * 6;
        at(g, COLUMN, RING.y - 1.6, 0, 1, () => {
          const arc = (a: number, b: number) => {
            const [x0, y0, x1, y1] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)].map((v) => v * RING.r);
            return `M${x0} ${y0}A${RING.r} ${RING.r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${x1} ${y1}`;
          };
          line(g, tone(light ? 0.62 : 0.24, ink.wall), 2.6, arc(0, TAU * 0.999));
          const grown = TAU * (START + (NEARLY - START) * there * (1 - lost));
          neonTube(g, ink.cyan, arc(from, from + grown), 1.7);
        });
        shimmer(g, ink.cyan, COLUMN + 1, 13, [-0.8, 1], t, 0.5);

        const hopes = smooth((s - 14.6) / 1.4) * (1 - smooth((s - GONE - 0.5) / 0.7));
        const sinks = smooth((s - GONE - 0.6) / 0.7);
        const sad = Math.max(sinks, 1 - smooth((s - 1.6) / 1.2)) * (1 - hopes);
        at(g, TRAVELLER, -0.6, 0, 1, () => traveller(g, Math.sin((t / 60) * TAU * 15) * (1 - hopes), hopes, sad, blinks(t, 7), 0.5 * often(16)));

        // She has long since shown it. The arm may stay where it is.
        const sips = momentOf(t, [4, 13, 24.4, 33, 44, 53], 1.6, 0.6);
        const looks = momentOf(t, [9.4, 29.4, 49.4], 2, 0.4);
        at(g, KIOSK, -1.6, 0, 1, () => {
          g.save();
          g.beginPath();
          g.rect(-19, -54, 38, 33);
          g.clip();
          fill(g, knit, "M-14 -18C-14 -32 -9 -35.4 0 -35.4C9 -35.4 14 -32 14 -18Z");
          at(g, 0, -34.6 + 0.3 * often(13), 0, 0.92, () => head(g, her, { gaze: [-0.8 * looks + 0.3 * (1 - looks), 0.1 - 0.3 * sips], open: blinks(t, 2.2) * (1 - 0.7 * sips), brows: looks }));
          g.restore();
          front(g);
          // One arm rests on its elbow at the corner of the counter and points, the flat of the hand upwards.
          const [bent, hand]: readonly Place[] = [[19.4, -24.8], [27.6, -31.4 + 0.7 * often(8)]];
          for (const [colour, wide] of [[knitDark, 7.4], [knit, 6]] as const) line(g, colour, wide, `M10.6 -30.6L${bent}L${mix(bent, hand, 0.76)}`);
          line(g, wash(ink.pink, 0.4, 0.86), 6.4, `M${mix(bent, hand, 0.72)}L${mix(bent, hand, 0.78)}`);
          oval(g, her.skin.skin, ...hand, 3.2, 2.7, -0.2);
          line(g, her.skin.skin, 2, `M${hand}l6.2 -1.6M${hand[0] + 1} ${hand[1] + 1.2}l5.4 -.4M${hand[0] + 1} ${hand[1] + 2}l4 .8M${hand[0] - 1} ${hand[1] - 1}l2 -3.6`);
          const cup = mix([-10, -23.6], [-4, -36.6], sips);
          const from1: Place = [-10, -30.6];
          const bent1 = elbow(from1, cup, 9, [-1, 0.6]);
          line(g, knitDark, 7.4, `M${from1}L${bent1}L${mix(cup, bent1, 0.2)}`);
          arm(g, knit, 6, her.skin, from1, bent1, cup);
          at(g, ...cup, 0.5 * sips, 1, () => {
            plate(g, shell, "M-3.4 -5.4H3.4L2.8 1.4H-2.8Z", 0.7);
            line(g, wash(ink.cyan, 0.8, 0.7), 1, "M-3 -3H3");
          });
        });
      },
    },
  };
};
