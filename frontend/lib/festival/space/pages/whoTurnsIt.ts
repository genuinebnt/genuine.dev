import type { MakeOwnPage } from "../../costume";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { outThere } from "./outThere";

/** The great wheel: its middle, how large it is, and how far inside it one runs. */
const WHEEL = { x: 52, y: -47, R: 40, inside: 32 };
/** A quarter of a minute: it runs until it stops for a seed. Two of them it runs to the right, and two to the left. A page opens in the middle of a run. */
const [ROUND, OPENS, GETS_GOING, STOPS] = [15, 4, 1, 9];
/** How fast the wheel turns while it runs, how fast it swings when nobody runs, and how soon it comes to rest. */
const [SPEED, SWINGS, CALMS] = [0.95, 1.75, 0.62];
/** So far the wheel has turned in one run, `s` seconds after it began. */
const ran = (s: number) => SPEED * (s < GETS_GOING ? s ** 2 / (2 * GETS_GOING) : Math.min(s, STOPS) - GETS_GOING / 2);
/** Whoever stops is carried up a bit and swings back, with the wheel, until that stands still. */
const swing = (since: number) => (since <= 0 ? 0 : (SPEED / SWINGS) * Math.sin(since * SWINGS) * Math.exp(-since * CALMS) * (1 - smooth((since - 3.8) / 2)));
/** Large stones, far off: where each is, how large, and how it lies. */
const STONES = [[-262, -30, 15, 0.4], [-222, -52, 9, 2], [-186, -36, 20, 1], [-140, -54, 11, 0.2], [-104, -34, 14, 2.6], [200, -40, 15, 2.4]] as const;
const TURNS_OVER = 2;

/** TIL: the great wheel of the station turns, so that everybody in it has a little weight. And why does it turn? */
export const whoTurnsIt: MakeOwnPage = (look) => {
  const { light, tone, pick, wash, rim, shell, shellDark, steel, steelDark, plate, stars, dayStars, pale, near, behind, shed, glass, sign, TAU, ...ink } = outThere(look);
  const [fur, furDark, cream] = [pick("#d99a5b", "#c08c5a"), pick("#b97a42", "#9c6f47"), pick("#fbefdc", "#e6dac8")];
  const [pink, dark] = [pick("#eba79c", "#cf948c"), pick("#33262a", "#1c161c")];

  const ring = (g: Pen, colour: string, wide: number, r: number) => {
    [g.strokeStyle, g.lineWidth] = [colour, wide];
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.stroke();
  };
  /** The wheel round 0, 0: a station all round, with its windows and doors, and inside it only rungs to run on. */
  const wheel = (g: Pen) => {
    const { R, inside } = WHEEL;
    for (let i = 0; i < 4; i++) at(g, 0, 0, (i / 4) * TAU + 0.5, 1, () => {
      plate(g, i % 2 ? shellDark : steel, `M-5 ${-R + 1}V${-R - 3.6}Q-5 ${-R - 5} -3.6 ${-R - 5}H3.6Q5 ${-R - 5} 5 ${-R - 3.6}V${-R + 1}Z`, 0.7);
      line(g, wash(i % 2 ? ink.coral : ink.teal, 1, 0.8), 1.6, `M-3 ${-R - 2.4}H3`);
    });
    // The spokes, two and two.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      line(g, rim, 0.8, [-0.05, 0.05].map((d) => `M${4 * Math.cos(a + d * 6)} ${4 * Math.sin(a + d * 6)}L${inside * Math.cos(a + d)} ${inside * Math.sin(a + d)}`).join(""));
    }
    for (let i = 0; i < 44; i++) line(g, rim, 1.1, `M${(inside - 2.6) * Math.cos((i / 44) * TAU)} ${(inside - 2.6) * Math.sin((i / 44) * TAU)}L${inside * Math.cos((i / 44) * TAU)} ${inside * Math.sin((i / 44) * TAU)}`);
    ring(g, rim, R - inside + 1.4, (R + inside) / 2);
    ring(g, shell, R - inside, (R + inside) / 2);
    ring(g, shellDark, 1.6, inside + 1);
    for (let i = 0; i < 12; i++) at(g, 0, 0, (i / 12) * TAU, 1, () => {
      line(g, rim, 0.5, `M${inside} 0H${R}`);
      const y = (R + inside) / 2;
      const isDoor = i % 4 === 1;
      at(g, 0, 0, TAU / 24, 1, () => {
        if (isDoor) return fill(g, wash(ink.coral, 0.9, 0.76), `M${y - 2.6} -2.6H${y + 2.6}V2.6H${y - 2.6}Z`);
        for (const d of [-0.07, 0.07]) {
          const [x, z] = [y * Math.cos(d), y * Math.sin(d)];
          oval(g, rim, x, z, 1.9);
          oval(g, glass(tone(0.5, ink.blue), "#ffdf9e"), x, z, 1.4);
        }
      });
    });
    oval(g, rim, 0, 0, 5.4);
    oval(g, shell, 0, 0, 4.6);
    oval(g, steel, 0, 0, 1.8);
  };
  /** What stays where it is: the two wings that give the station its power, on an axle through the middle of the wheel. */
  const wings = (g: Pen) => {
    line(g, rim, 3.4, "M-106 0H106");
    line(g, steel, 2, "M-106 0H106");
    for (const side of [-1, 1]) for (const from of [55, 82]) {
      const [x0, x1] = [side * from, side * (from + 23)];
      plate(g, light ? tone(0.5, ink.blue) : tone(0.42, ink.blue), `M${x0} -17H${x1}V17H${x0}Z`, 0.9);
      line(g, light ? "#ffffff" : tone(0.2, ink.blue), 0.8, `M${x0} -8.5H${x1}M${x0} 0H${x1}M${x0} 8.5H${x1}M${(x0 + x1) / 2} -17V17`);
    }
  };
  /** The hamster, 30 long, its feet at 0, 0 and its nose to the right. `runs` is how fast, `step` where its feet are, and `eats` how much it is with its seed. */
  const hamster = (g: Pen, { runs, step, eats, open, nibbles }: { runs: number; step: number; eats: number; open: number; nibbles: number }) => {
    const paw = (x: number, late: number, colour: string) => {
      const [dx, up] = [6 * Math.sin(step + late) * runs, Math.max(0, 3.4 * Math.cos(step + late)) * runs];
      line(g, colour, 3.6, `M${x} -5L${x + dx * 0.6} ${-2.4 - up}`);
      oval(g, pink, x + dx + 0.8, -1.2 - up, 2.6, 1.5);
    };
    const hops = 1 * Math.abs(Math.sin(step)) * runs;
    paw(-8, 2.4, furDark);
    if (eats < 0.5) paw(7, 0.8, furDark);
    at(g, 0, -hops, -0.5 * eats, 1, () => {
      oval(g, pink, -15.4, -8.4, 2.2, 1.6);
      fill(g, fur, "M-15 -8C-15.6 -17 -7 -21.4 1 -21C11 -20.6 17 -15 17 -9.6C17 -4 10 -2 1 -2C-8 -2 -14.6 -2 -15 -8Z");
      fill(g, cream, "M17 -9C17 -4 10 -2 1 -2C-6 -2 -11 -2 -13.4 -4.4C-6 -7 2 -5.4 8 -9.4C12 -12 16.4 -12 17 -9Z");
      fill(g, furDark, "M-12 -15C-6 -20.6 3 -20.8 8 -19Q2 -16.6 -3 -16.4Q-8 -16 -12 -15Z");
      for (const [x, y, colour] of [[8.6, -19.6, furDark], [3.6, -19.4, fur]] as const) { oval(g, colour, x, y, 3.2, 3.4); oval(g, pink, x + 0.3, y + 0.3, 1.8, 2); }
      oval(g, cream, 11.4, -7.8, 4.4 + 1.3 * eats, 3.6 + 1.2 * eats);
      eyes(g, [[11, -13.6]], 1.9, open, dark);
      oval(g, pink, 17, -10.8, 1.3, 1);
      line(g, dark, 0.7, `M16.2 -9.4q-1.4 ${1.4 + 0.6 * nibbles} -3 .8`);
      line(g, furDark, 0.4, "M14.6 -10L21 -11.6M14.6 -9.2L21 -8.6");
      if (eats > 0.05) at(g, 17.6, -6.8 + 0.6 * nibbles, 0.3, eats, () => {
        fill(g, pick("#4c4654", "#8d879a"), "M0 -5C2.6 -2 2.6 2 0 4C-2.6 2 -2.6 -2 0 -5Z");
        line(g, cream, 0.7, "M0 -3.4V2.6");
      });
      if (eats >= 0.5) for (const y of [-7, -5]) { line(g, fur, 3, `M9 ${y + 1.4}L15 ${y}`); oval(g, pink, 16, y, 1.7, 1.5); }
    });
    paw(-10, 0, fur);
    if (eats < 0.5) paw(9, 3.6, fur);
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        if (!light) stars(g, [-300, -96], [226, -4], 64, 33);
        dayStars(g, [[-152, -84, 2.4], [-82, -80, 3], [-74, -14, 2], [-30, -86, 2.2], [-22, -12, 2.6], [122, -86, 2.8], [150, -10, 2], [178, -78, 2.2], [212, -14, 2.6]]);
        behind(g, () => STONES.forEach(([x, y, r, turn], i) => {
          if (i !== TURNS_OVER) stone(g, x, y, r, turn, i % 2 ? near : pale);
        }));
        if (!light) shed(g, WHEEL.x, WHEEL.y + 14, 58, 0.3);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          const [x, y, r, turn] = STONES[TURNS_OVER];
          stone(g, x + 5 * often(1), y, r, turn + (t / 60) * TAU, pale);
        });
        const now = (t + OPENS) % 60;
        const [round, s] = [Math.floor(now / ROUND), now % ROUND];
        const way = round < 2 ? 1 : -1;
        const before = [0, 1, 2, 1][round] * ran(ROUND);
        const swung = way * swing(s - STOPS);
        const turned = before + way * ran(s) + swung;
        const runs = smooth(s / GETS_GOING) * (1 - smooth((s - STOPS + 0.3) / 0.3));
        const eats = momentOf(s, [STOPS + 0.6], 3.8, 0.4);
        const { x, y, inside } = WHEEL;
        const floats = 1.2 * often(4);
        at(g, x, y + floats, -0.1, 1, () => wings(g));
        at(g, x, y + floats, turned, 1, () => wheel(g));
        // It has turned round when it runs the other way.
        const turns = smooth((s - 14) / 0.9);
        const next = round === 1 || round === 3 ? -way : way;
        const faces = way + (next - way) * turns;
        at(g, x, y + floats, swung + 0.05 * runs * often(23), 1, () => at(g, 0, inside - 2.4, 0, 1.16, () => {
          g.scale(faces < 0 ? Math.min(-0.34, faces) : Math.max(0.34, faces), 1);
          hamster(g, { runs, step: Math.min(s, STOPS) * 11, eats, open: blinks(t, 8.2), nibbles: Math.sin(s * 14) * eats });
        }));
        sign(g, ink.coral, x, y + floats, 1.3, 0.5 + 0.5 * often(30));
      },
    },
  };
};

/** A stone with a few corners. */
function stone(g: Pen, x: number, y: number, r: number, turn: number, colour: string) {
  at(g, x, y, turn, r, () => fill(g, colour, "M-1 .1L-.72 -.62L-.1 -.86L.56 -.66L1 -.08L.78 .52L.2 .8L-.5 .66Z"));
}
