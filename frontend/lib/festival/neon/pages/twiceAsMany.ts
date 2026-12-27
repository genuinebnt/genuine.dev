import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { stillAwake } from "./stillAwake";

/** Where the cook stands, where its shoulders are from there, and where its hands rest when what is between them hangs down. */
const [COOK, SHOULDER, HAND] = [68, [15, -48], [41, -56]] as const;
/** One fold takes this long, and after eight of them it begins again. The first thing one sees are four. */
const [FOLD, ROUNDS, STARTS] = [7.5, 8, 2];
/** In every fold: when one hand gives its end to the other one, when it has the middle, and when it has pulled that out. */
const [GIVES, TAKES, PULLED] = [2.7, 4, 5.6];
/** In the last one: when the lump is there, when it is counted, and when it is pulled out. */
const [LUMP, TAPS, COUNTED, PULLS] = [2.2, 4.3, 4.9, 5.6];
/** How low the middle of a noodle hangs, how low while both its ends are in one hand, how broad the curtain gets, and how much of that is noodle. */
const [SAG, DEEP, BROAD, FULL] = [37, 27, 25, 0.6];
/** Where that hand is then. */
const CLOSED: Place = [-14, -56];
/** Half of an arm. */
const HALF = 16.4;
/** Three narrow windows side by side, and what stands on the roofs behind them. */
const [GLASS, TANKS] = ["M-196 -16V-86H-154V-16ZM-143 -16V-86H-101V-16ZM-90 -16V-86H-48V-16Z", [[-172, 0.9], [-126, 1.2], [-70, 1]]] as const;

type Curve = readonly [Place, Place, Place, Place];
/** The two halves of a curve, each of them a curve again. */
const halved = ([a, b, c, d]: Curve): readonly [Curve, Curve] => {
  const [ab, bc, cd] = [mix(a, b, 0.5), mix(b, c, 0.5), mix(c, d, 0.5)];
  const [abc, bcd] = [mix(ab, bc, 0.5), mix(bc, cd, 0.5)];
  const middle = mix(abc, bcd, 0.5);
  return [[a, ab, abc, middle], [d, cd, bcd, middle]];
};
/** A noodle between two hands, its middle so much lower than they are. */
const hangs = (a: Place, b: Place, sag: number): Curve => {
  const low = (a[1] + b[1]) / 2 + (sag * 4) / 3;
  return [a, [a[0] + (b[0] - a[0]) * 0.06, low], [b[0] + (a[0] - b[0]) * 0.06, low], b];
};

/** One series: one noodle, two, four, eight. The cook has a counter on its chest, and folds until that begins at nought. */
export const twiceAsMany: MakeOwnPage = (look) => {
  const kit = stillAwake(look);
  const { ink, light, tone, pick, wash, rim, shell, shellDark, steel, steelDark, screen, plate, letters, floor, shine, falls, glass, pale, near, farSign, behind, dusk, smoke, TAU } = kit;
  const [body, bodyDark] = [wash(ink.cyan, 0.62, 0.62), wash(ink.cyan, 0.86, 0.46)];
  const dough = pick("#e9c98e", "#ecd2a0");
  const [doughShade, doughLine] = [pick("#d3ab68", "#c39c66"), pick("#b98a4a", "#a67c49")];

  /** So many strands, each `thick`, from one place to the other. `spreads` is how broad they hang now, and how broad as soon as they are folded. `folds` goes from 0, one curve whose middle is at `middle`, to 1, two of them side by side. */
  const curtain = (g: Pen, count: number, [thick, spreads, nextSpreads]: readonly [number, number, number], [a, b, middle]: readonly [Place, Place, Place | null], sag: number, folds: number) => {
    const path: string[] = [];
    const put = ([p, q, r, s]: Curve) => path.push(`M${p}C${q} ${r} ${s}`);
    for (let i = 0; i < count; i++) {
      const off = count === 1 ? 0 : (i / (count - 1) - 0.5) * spreads;
      const whole = hangs(a, b, sag + off);
      if (!middle) { put(whole); continue; }
      for (const [side, half] of halved(whole).entries()) {
        const own = ((2 * i + side) / (2 * count - 1) - 0.5) * nextSpreads;
        const next = hangs(a, middle, SAG + own);
        put(half.map((place, k) => mix(place, next[k], folds)) as unknown as Curve);
      }
    }
    const all = path.join("");
    // Between them one sees the cook: it is a curtain, and no bowl.
    if (thick > 1) at(g, 0, 0, 0, 1, () => {
      g.globalAlpha *= smooth((thick - 1) / 0.8);
      line(g, doughLine, thick + 0.9, all);
    });
    line(g, dough, thick, all);
    // From thirty-two on nobody can count them any more, but one still sees that they are many.
    if (count > 16) at(g, 0, 0, 0, 1, () => {
      g.globalAlpha *= 0.7;
      line(g, doughShade, 0.6, path.filter((_, i) => i % (path.length / 16) === 0).join(""));
    });
  };
  const lump = (g: Pen, [x, y]: Place, wide: number, high: number) => {
    oval(g, doughLine, x, y, wide + 0.6, high + 0.6);
    oval(g, dough, x, y, wide, high);
    line(g, doughLine, 0.8, `M${x - wide * 0.5} ${y - high * 0.3}q${wide * 0.3} ${high * 0.5} ${wide * 0.8} ${high * 0.1}`);
  };
  /** Thickness goes down as they get more, and how broad they hang goes up. */
  const looks = (power: number): Place => {
    const spreads = Math.min(BROAD, power * 9);
    return [Math.min(7.4 * 0.72 ** power, power ? (FULL * spreads) / (2 ** power - 1) : 99), spreads];
  };

  /** The cook: a round belly on one wheel, a neck, a flat head with one window for its eyes, and a tall hat. */
  const cook = (g: Pen, gaze: Place, open: number, says: number, leans: number, count: (g: Pen) => void) => {
    oval(g, screen, 0, -5.6, 5.8);
    oval(g, steel, 0, -5.6, 3);
    plate(g, steel, "M-6 -6L-9 -14H9L6 -6Q0 -10 -6 -6Z");
    plate(g, body, "M-18 -30C-19 -46 -12 -54 0 -54C12 -54 19 -46 18 -30C17.4 -18 12 -12.6 0 -12.6C-12 -12.6 -17.4 -18 -18 -30Z", 1);
    line(g, bodyDark, 1.6, "M-16.6 -22.6Q0 -16 16.6 -22.6");
    plate(g, screen, "M-13 -46.6H13Q14.4 -46.6 14.4 -45.2V-33Q14.4 -31.6 13 -31.6H-13Q-14.4 -31.6 -14.4 -33V-45.2Q-14.4 -46.6 -13 -46.6Z", 0.8);
    count(g);
    at(g, 0, -53, 0.05 * leans, 1, () => {
      fill(g, steelDark, "M-4 2V-3H4V2Z");
      plate(g, shell, "M-9 -18.6C-14.6 -20 -15 -28 -9 -29C-8 -34 -1.6 -34.6 0 -32C1.6 -34.6 8 -34 9 -29C15 -28 14.6 -20 9 -18.6Z", 0.8);
      line(g, shellDark, 1, "M-4 -20.6V-27M0 -20.6V-28M4 -20.6V-27");
      plate(g, wash(ink.pink, 0.8, 0.72), "M-9.2 -17V-21Q0 -19.6 9.2 -21V-17Z", 0.7);
      plate(g, shell, "M-13.6 -4Q-14.6 -17.6 -9.6 -17.6H9.6Q14.6 -17.6 13.6 -4Q12 -2 0 -2Q-12 -2 -13.6 -4Z", 0.9);
      fill(g, screen, "M-11 -7.4Q-11.6 -14.6 -8 -14.6H8Q11.6 -14.6 11 -7.4Q9 -6 0 -6Q-9 -6 -11 -7.4Z");
      for (const side of [-1, 1]) at(g, side * 4.4 + 2.2 * gaze[0], -10.3 + 1.6 * gaze[1], 0, 1, () => {
        g.scale(1, Math.max(0.16, open));
        oval(g, light ? tone(0.5, ink.cyan) : wash(ink.cyan, 1, 1), 0, 0, 1.9, 2.4 + 0.4 * says);
      });
    });
  };
  const arm = (g: Pen, side: 1 | -1, hand: Place, shuts: number) => {
    const from: Place = [side * SHOULDER[0], SHOULDER[1]];
    const bent = elbow(from, hand, HALF, [side * 0.7, 1]);
    line(g, rim, 5.4, `M${from}L${bent}L${hand}`);
    line(g, shell, 3.8, `M${from}L${bent}L${hand}`);
    for (const [place, r] of [[from, 4.4], [bent, 3]] as const) { oval(g, rim, ...place, r + 0.7); oval(g, body, ...place, r); }
    // Three fingers, one of them on the other side.
    const turn = Math.atan2(hand[1] - bent[1], hand[0] - bent[0]) + Math.PI / 2;
    at(g, ...hand, turn, 1, () => {
      for (const dx of [-3.4, 3.4]) line(g, rim, 2.4, `M0 0Q${dx * 1.3} -2 ${dx * (1 - 0.5 * shuts)} -6.4`);
      oval(g, rim, 0, 0, 3.4);
      oval(g, bodyDark, 0, 0, 2.7);
    });
  };
  const pot = (g: Pen) => {
    plate(g, steel, "M138 0V-22H186V0Z", 0.9);
    fill(g, screen, "M143 -17H181V-6H143Z");
    line(g, wash(ink.pink, 0.9, 0.8), 1.2, "M148 -6.4q3 -5 6 0M157 -6.4q3 -6 6 0M166 -6.4q3 -5 6 0");
    plate(g, wash(ink.pink, 0.74, 0.62), "M143.6 -23V-40H180.4V-23Q180 -22 178 -22H146Q144 -22 143.6 -23Z", 1);
    line(g, shell, 1.3, "M144 -29H180");
    plate(g, steel, "M141.4 -39.4V-42.6H182.6V-39.4Z", 0.8);
    line(g, rim, 1.6, "M143 -34h-4.4v4.6h4.4M181 -34h4.4v4.6h-4.4");
  };
  /** The lamp over the pot, on an arm that is screwed to the cooker. */
  const lamp = (g: Pen) => {
    line(g, steelDark, 2, "M196 0V-74Q196 -80 190 -80H172");
    line(g, steelDark, 4, "M191 -1H201");
    plate(g, wash(ink.violet, 0.8, 0.62), "M152 -68Q153 -80 165 -80.4Q177 -80 178 -68Z", 0.9);
    fill(g, glass(tone(0.16, ink.wall), "#ffe3ad"), "M154.6 -68H175.4Q174 -63.6 165 -63.6Q156 -63.6 154.6 -68Z");
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          dusk(g, GLASS, [-86, -16]);
          g.save();
          g.clip(new Path2D(GLASS));
          fill(g, pale, "M-196 -16V-34H-150V-28H-140V-44H-98V-30H-90V-38H-48V-16Z");
          for (const [x, size] of TANKS) at(g, x, x === -126 ? -44 : x === -70 ? -38 : -34, 0, size, () => {
            line(g, near, 1.4, "M-6 0V-9M6 0V-9M-6 -1L6 -8M6 -1L-6 -8");
            fill(g, near, "M-8 -9V-21L0 -27L8 -21V-9Z");
          });
          fill(g, near, "M-108 -44V-51H-103V-44Z");
          farSign(g, ink.cyan, "M-188 -31V-19M-183.6 -31V-19");
          farSign(g, ink.pink, "M-134 -39H-117V-28H-134Z", 1.5);
          farSign(g, ink.amber, "M-84 -28h16q-1.6 7 -8 7t-8 -7ZM-78.6 -31q-2 -2 0 -4M-73.4 -31q-2 -2 0 -4", 1.5);
          g.restore();
          line(g, near, 3, GLASS);
        });
        floor(g);
        shine(g, 165, -60, 34);
        falls(g, 165, [-68, 10.4], -2);
        pot(g);
        lamp(g);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          g.save();
          g.clip(new Path2D(GLASS));
          smoke(g, -105.4, -51, t, 32);
          g.restore();
        }, [-330, -46]);
        // The soup is ready whenever they are.
        for (let i = 0; i < 3; i++) {
          const p = ((t / 60) * 14 + i / 3) % 1;
          g.save();
          g.globalAlpha = 0.5 * Math.sin(Math.PI * p);
          line(g, light ? tone(0.4, ink.wall) : tone(0.6, [240, 226, 206]), 2, `M${156 + i * 9} ${-44 - 8 * p}q${3 * often(20, i)} -2.4 0 -4.6t0 -4.6`);
          g.restore();
        }

        const s = t % FOLD;
        const round = (Math.floor(t / FOLD) + STARTS) % ROUNDS;
        const isLast = round === ROUNDS - 1;
        const bob = 1.1 * often(24);
        const rest = (side: 1 | -1): Place => [side * HAND[0], HAND[1] + bob * side * 0.6];
        const giving = smooth((s - 1.2) / (GIVES - 1.2));
        const left = mix(rest(-1), CLOSED, isLast ? 0 : giving * (1 - smooth((s - TAKES) / (PULLED - TAKES))));
        const closed: Place = [CLOSED[0] + 8, CLOSED[1] + 2];
        const [thick, spreads] = looks(round);
        const [nextThick, nextSpreads] = looks(round + 1);
        const digits = (power: number) => String(power === ROUNDS ? 0 : 2 ** power);

        const looksDown = isLast ? smooth((s - LUMP - 0.2) / 0.4) * (1 - smooth((s - PULLS) / 0.5)) : momentOf(s, [5.8], 1.1, 0.3);
        const counts = isLast ? smooth((s - LUMP) / 0.4) : smooth((s - PULLED + 0.4) / 0.4);
        const counted = isLast ? smooth((s - COUNTED) / 0.35) : 0;
        const shows = (says: string, on: number) => { if (on > 0.01) letters(g, says, 0, -38.8, 11.5, ink.pink, on); };

        at(g, COOK, 0, 0, 1, () => {
          let [right, held]: [Place, Place] = [rest(1), left];
          let noodles = () => {};
          if (!isLast) {
            const ends = mix(rest(1), closed, giving);
            const sag = SAG + (DEEP - SAG) * giving;
            const goes = smooth((s - GIVES) / (TAKES - GIVES));
            const pulls = smooth((s - TAKES - 0.1) / (PULLED - TAKES - 0.1));
            const low = halved(hangs(left, ends, sag))[0][3];
            const middle = mix(low, rest(1), pulls);
            const lifted: Place = [middle[0], middle[1] - 10 * Math.sin(Math.PI * pulls) * 0.3];
            right = s < GIVES ? ends : mix(mix(ends, low, goes), lifted, s < TAKES ? 0 : 1);
            const folds = pulls;
            noodles = () => curtain(g, 2 ** round, [thick + (nextThick - thick) * pulls, spreads, nextSpreads], [left, ends, s < TAKES ? null : lifted], sag, folds);
          } else {
            // Twice a hundred and twenty-eight is more than it can count. What is left is one lump.
            const gathers = smooth((s - 0.6) / (LUMP - 0.6));
            const pullsOut = smooth((s - PULLS) / (FOLD - PULLS - 0.3));
            const together = gathers * (1 - pullsOut);
            held = mix(left, [-10, -30], together);
            const both: Place = mix(rest(1), [10, -30], together);
            const taps = momentOf(s, [TAPS - 0.1], 0.5, 0.45);
            right = mix(both, [8, -36 + 2 * Math.sin(s * 12)], taps);
            const mass = smooth((gathers - 0.3) / 0.6) * (1 - smooth(pullsOut / 0.5));
            noodles = () => {
              if (gathers < 1) at(g, 0, 0, 0, 1, () => {
                g.globalAlpha = 1 - smooth((gathers - 0.6) / 0.4);
                curtain(g, 2 ** round, [thick, spreads * (1 - gathers), 0], [held, both, null], SAG * (1 - gathers) + 4 * gathers, 0);
              });
              if (pullsOut > 0) curtain(g, 1, [7.4 + 4 * (1 - pullsOut), 0, 0], [held, both, null], 3 + (SAG - 3) * pullsOut, 0);
              if (mass > 0.02) lump(g, [(held[0] + both[0]) / 2, (held[1] + both[1]) / 2 + 2], 13 * mass, 7.6 * mass);
            };
          }
          const gaze: Place = mix([0.4 * often(3) + 0.8 * giving * (1 - smooth((s - PULLED) / 1)), 0.5 + 0.3 * giving], [0, 1.4], looksDown);
          cook(g, gaze, blinks(t, 6.4), looksDown, 0.5 * often(6), () => {
            // One number goes out before the next is lit: two at once would be a third.
            shows(digits(round), 1 - 2 * counts);
            shows(digits(round + 1), Math.min(2 * counts - 1, 1 - 2 * counted));
            if (isLast) shows("1", 2 * counted - 1);
          });
          noodles();
          arm(g, -1, held, 1);
          arm(g, 1, right, 1);
        });
      },
    },
  };
};
