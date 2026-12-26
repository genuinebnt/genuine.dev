import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { elbow } from "../../joints";
import { people, type Place } from "../../people";
import { quietCourt } from "./quietCourt";

const [CHILD, MOTHER] = [46, 78];
/** So far from the middle of its mother the child stands when it has gone behind her coat, and so much smaller it makes itself. */
const [HIDDEN, DUCKED] = [-18, 5];
/** Pairs of crackers on the string, how far apart they hang, and how long one pair takes. It burns from a little before the page opens. */
const [PAIRS, APART, EACH, BEGINS] = [13, 4.3, 3.7, -3];
const ENDS = BEGINS + PAIRS * EACH;
/** Then the pole goes down to the next string, which lies there, and comes up with it. */
const [DOWN, UP] = [ENDS + 3, ENDS + 6.2];
/** A scrap of paper is thrown up so often, and is in the air so long. */
const [SCRAP, AIR] = [0.31, 1.9];
/** The low houses of the street: where each begins, how wide and how high its wall is. */
const HOUSES = [[-296, 56, 23], [-230, 72, 33], [-84, 58, 26], [158, 66, 31]] as const;
/** Farther down the street hangs another string, from a pole out of a window under the high gable. */
const OTHER: Place = [-93, -62];
const between = (t: number, from: number, to: number, slow = 0.5) => smooth((t - from) / slow) * (1 - smooth((t - to) / slow));

/** Half an arm of the mother, who is 67 high, and of the child, who is 47 without the pompon. */
const HALF = { mother: 13.6, child: 10.4 } as const;

/** Series: a string of firecrackers bursts from the bottom up, one pair after the other. Somebody would rather be behind the coat, but does not want to miss any of it. */
export const behindHerCoat: MakeOwnPage = (look) => {
  const { court, redPaper, pick, dark, dye, red, deep, gold, lamp, burns, shed } = quietCourt(look);
  const { skins, head, arm } = people(pick);
  const { pale, near, hint, window, behind } = farAway(look, { day: [128, 112, 118], night: [172, 164, 190] });
  const q = seeded(77);
  const thrown = Array.from({ length: 40 }, () => [q(), q(), q()] as const);

  const fallen = Array.from({ length: 110 }, (_, i) => {
    const near = q();
    return [2 + (i / 110) * 41, 122 - 96 * near * near * q() + 40 * (q() - 0.4), q() * (0.8 + i * 0.022), (q() - 0.5) * 1.6, 0.9 + q() * 0.5] as const;
  });

  /** The street behind: long low roofs of tiles, and one house whose gable goes up in steps. */
  const street = (g: Pen) => {
    for (const [x, w, h] of HOUSES) {
      fill(g, pale, `M${x} 0 V${-h} h${w} V0 Z`);
      fill(g, near, `M${x - 5} ${-h + 2} Q${x + 1} ${-h - 3} ${x + 5} ${-h - 11} H${x + w - 5} Q${x + w - 1} ${-h - 3} ${x + w + 5} ${-h + 2} Z M${x + 3} ${-h - 12.6} h${w - 6} v2.4 h${w * -1 + 6} Z M${x + w * 0.3} 0 v${-h * 0.66} h11 V0 Z`);
      fill(g, burns ? window(lamp, 0.3) : near, `M${x + w * 0.64} ${-h * 0.72} h9 v8 h-9 Z`);
    }
    at(g, -127, 0, 0, 1, () => {
      fill(g, pale, "M-24 0 V-54 h8 v-8 h9 v-8 h14 v8 h9 v8 h8 V0 Z");
      fill(g, near, "M-26 -54 h12 v3 h-12 Z M-17 -62 h12 v3 h-12 Z M-9 -70 h18 v3 h-18 Z M5 -62 h12 v3 h-12 Z M14 -54 h12 v3 h-12 Z M-5 -46 h10 v11 h-10 Z M-6 0 v-20 h12 V0 Z");
    });
    line(g, near, 1.4, `M-122 -40 L${OTHER.join(" ")}`);
  };
  /** It burns as well, and is over a little earlier; then they hang out the next one. `t` is the second of the minute. */
  const otherString = (g: Pen, beat: number, t: number) => {
    const sway = 1.2 * Math.sin(beat * 13);
    const long = 32 * (1 - Math.min(1, t / 41) + smooth((t - 51) / 5));
    if (long > 0.5) line(g, hint(red, 0.42), 3.4, `M${OTHER[0]} ${OTHER[1] + 2} Q${OTHER[0]} ${OTHER[1] + 2 + long * 0.5} ${OTHER[0] + (sway * long) / 32} ${OTHER[1] + 2 + long}`);
    // Its paper goes up like a small cloud, and comes down again slowly.
    const flies = smooth(t / 2) * (1 - smooth((t - 41) / 2));
    if (flies > 0) for (let i = 0; i < 14; i++) {
      const [a, b, c] = thrown[i];
      const age = (beat / TAU) * 14 + i / 14;
      const k = age - Math.floor(age);
      g.globalAlpha = flies * Math.min(1, 5 * k, 5 * (1 - k));
      oval(g, hint(red, 0.42), OTHER[0] + (a - 0.5) * 60 * k + 4 * Math.sin(k * 5 + c * 6), OTHER[1] + 4 + long - (18 + 22 * b) * Math.sin(k * Math.PI) - (OTHER[1] + 4 + long) * k * k, 1.1);
    }
    g.globalAlpha = 1;
  };
  /** What lies on the ground: some scraps at first, and at the end one stands in it. Then the wind takes it, before the next string is up. */
  const carpet = (g: Pen, now: number) => {
    const goes = smooth((now - 50) / 6);
    for (const [when, x, up, turn, wide] of fallen) {
      const lies = smooth((now - when) / 0.3);
      if (!lies || goes === 1) continue;
      g.globalAlpha = lies * (1 - goes);
      at(g, x - goes * 14, -0.4 - up, turn, wide, () => fill(g, dye(turn > 0.62 ? gold : red), "M-1.8 -.8 L1.6 -1 L1.8 .7 L-1.5 .8 Z"));
    }
    g.globalAlpha = 1;
  };

  const cracker = (g: Pen, side: number) => at(g, 0, 0, side * -0.62, 1, () => {
    line(g, dye(red), 3, `M${side * 1.6} .2 H${side * 5.4}`);
    line(g, dye(gold), 3, `M${side * 1.9} .2 h.1`);
  });
  /** The string from the tip of the pole down, `left` pairs of it. What still lies on the ground is not to be seen. */
  const string = (g: Pen, [x, y]: Place, left: number, sway: number) => {
    const point = (i: number): Place => [x + sway * i * i * 0.05, y + 4 + i * APART];
    const shown = Math.min(left, (-1 - y - 4) / APART);
    if (shown <= 0) return point(0);
    const [ex, ey] = point(shown);
    line(g, dye(deep), 1.1, `M${x} ${y} Q${x} ${(y + ey) / 2} ${ex} ${ey}`);
    for (let i = 0; i < Math.floor(shown + 0.001); i++) for (const side of [-1, 1]) at(g, ...point(i + 0.5), sway * -0.05, 1, () => cracker(g, side));
    return point(shown);
  };
  /** The mother, 67 high, who holds the pole far away from her and turns her head the other way. `points` is how the pole lies, and her hands on it. */
  const mother = (g: Pen, hands: readonly [Place, Place], gaze: Place, isMerry: boolean, laughs: number, breath: number) => {
    fill(g, pick("#4a4656", "#5a5870"), "M-6 -18 H6 L5.6 -2 H.8 L0 -12 L-.8 -2 H-5.6 Z");
    fill(g, dark, "M-7 1 v-1.6 q.4 -2.6 3.4 -2.6 h1.4 q2 .2 2.2 4.2 Z M.4 1 v-1.6 q.4 -2.6 3 -2.6 h1.6 q3 .2 3.4 4.2 Z");
    arm(g, coatDark, 6.4, skins.warm, [6, -43], elbow([6, -43], hands[1], HALF.mother, [0.4, 1]), hands[1]);
    fill(g, coat, `M-10.4 -14 C${-11.4 - breath * 0.4} -28 -10.6 -42 -4 -45.8 Q0 -47.4 4 -45.8 C10.6 -42 ${11.4 + breath * 0.4} -28 10.4 -14 Q0 -11.6 -10.4 -14 Z`);
    line(g, coatDark, 1, "M.6 -44 V-13");
    at(g, 0, -47.4, 0.03, 1, () => head(g, { skin: skins.fair, hair: "bob", ink: pick("#4a3630", "#5a4742") }, { gaze, laughs, isMerry }));
    line(g, dye(red), 4.6, "M-5.6 -46 Q0 -42.8 5.8 -46");
    line(g, dye(deep), 4.2, "M-3 -43.4 Q-4.6 -38 -3.6 -32.6");
    arm(g, pick("#d6a970", "#b98f62"), 6.6, skins.fair, [-5, -41], elbow([-5, -41], hands[0], HALF.mother, [-0.4, 1]), hands[0]);
  };
  const [coat, coatDark] = [pick("#c89a63", "#ad8658"), pick("#a87d49", "#8f6d48")];
  /** The wide coat of the mother, which one can draw round oneself, seen from her middle: `much` of it is pulled out. */
  const wing = (g: Pen, much: number) => {
    const out = (x: number) => -8 + (x + 8) * much;
    // While it hangs down at her side, it is no longer than the rest of her coat.
    const low = (y: number) => -14 + (y + 14) * much;
    // It sags between the two hands that hold it, falls softly from the outer one, and its hem goes in waves.
    const edge = `${out(-14)} -29.4 Q${out(-20)} -25 ${out(-26.4)} -29.6 C${out(-31.6)} -28.6 ${out(-28)} ${low(-17)} ${out(-34)} ${low(-7.6)}`;
    fill(g, coat, `M-4 -45 C${out(-9)} -42 ${out(-9)} -31 ${edge} C${out(-32)} ${low(-2.4)} ${out(-26.6)} ${low(-2.6)} ${out(-23.6)} ${low(-6.4)} C${out(-21)} ${low(-2)} ${out(-15)} ${low(-2.2)} ${out(-12)} ${low(-7)} C${out(-9.6)} ${low(-4.6)} ${out(-4)} ${low(-6)} 0 ${low(-10)} Z`);
    fill(g, coatDark, `M${out(-26.2)} -26.4 C${out(-26.4)} -18 ${out(-27.6)} ${low(-11)} ${out(-23.6)} ${low(-6.4)} C${out(-23.4)} ${low(-13)} ${out(-24.6)} -20 ${out(-26.2)} -26.4 Z M${out(-14)} -26.4 C${out(-15)} -18 ${out(-15.6)} ${low(-12)} ${out(-12)} ${low(-7)} C${out(-11.4)} ${low(-14)} ${out(-12.4)} -21 ${out(-14)} -26.4 Z`);
    line(g, coatDark, 1.1, `M${out(-9.4)} -34 Q${out(-10.6)} -30.6 ${edge}`);
  };
  /** The child, 50 high with its hat. `hides` is how close it holds its arms, `up` how high they are, and `ducks` how far it goes down with all that is above its feet. */
  const child = (g: Pen, hides: number, up: number, squeeze: boolean, gaze: Place, laughs: number, hop: number, breath: number, ducks: number) => {
    const [down, downDark] = [pick("#3f8f8c", "#40807f"), pick("#2f7371", "#336968")];
    at(g, 0, -hop, 0, 1, () => {
      fill(g, pick("#46598a", "#566798"), `M-6 ${-13 + ducks} H6 V-2 H.8 L0 ${Math.min(-2.6, -8 + ducks)} L-.8 -2 H-6 Z`);
      fill(g, dark, "M-7.4 1 v-1.6 q.4 -2.6 3.4 -2.6 q3 0 3.4 2.6 v1.6 Z M.6 1 v-1.6 q.4 -2.6 3.4 -2.6 q3 0 3.4 2.6 v1.6 Z");
      g.translate(0, ducks);
      fill(g, down, `M-9.6 -9 C${-11.6 - breath * 0.4} -17 -9 -26 -3 -27.4 H3 C9 -26 ${11.6 + breath * 0.4} -17 9.6 -9 Q0 -6.2 -9.6 -9 Z`);
      line(g, downDark, 0.9, "M-10.2 -20.4 Q0 -17.8 10.2 -20.4 M-10.6 -14.4 Q0 -11.8 10.6 -14.4");
      at(g, 0, -27.6, 0, 1.04, () => head(g, { skin: skins.tan, hair: "hat", ink: pick("#ecb24a", "#d9a551") }, { gaze, laughs, isMerry: squeeze }));
      for (const side of [-1, 1]) {
        const [shoulder, hand] = [[side * 6.6, -24], [side * (12 + 4 * up - 6 * hides), -13 - 26 * up - 7 * hides]] as const;
        // Its elbows point to the front, more than to the side.
        arm(g, pick("#54a19d", "#4f9290"), 5.8, skins.tan, shoulder, elbow(shoulder, hand, HALF.child, [side * (0.16 - 0.1 * hides), 0.05 * up]), hand);
      }
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => street(g));
        court(g, { end: "open" });
        redPaper(g, 126, 58, 14);
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        behind(g, () => otherString(g, beat, t));
        const breath = Math.sin(beat * 15);
        const now = t >= 59 + BEGINS ? t - 60 : t;
        const left = now < ENDS ? PAIRS - Math.max(0, (now - BEGINS) / EACH) : now < DOWN + 1.6 ? 0 : PAIRS;
        const burning = between(now, BEGINS - 0.8, ENDS + 0.2, 0.8);
        const low = between(now, DOWN - 1.6, UP - 1.4, 2);
        // The pole turns about her hands.
        const turn = -0.9 + 1.32 * low + 0.012 * Math.sin(beat * 24);
        const held: Place = [MOTHER + 13, -36 + 7 * low];
        const along = (far: number): Place => [held[0] + Math.cos(turn) * far, held[1] + Math.sin(turn) * far];
        const tip = along(57 - 9 * low);
        const sway = 0.7 * Math.sin(beat * 19) * (0.4 + 0.6 * burning) + 1.6 * between(now, UP - 1, UP + 1.6, 0.9) * Math.sin(now * 3);
        const hides = 1 - between(now, ENDS + 0.8, 53.4, 0.9);
        const cheers = between(now, ENDS + 1.8, ENDS + 4.6, 0.5);

        const [bx, by] = [tip[0] + sway * left * left * 0.05, tip[1] + 4 + left * APART];
        shed(g, bx, by, 19 + 1.5 * left, 0.62 * burning, burning);
        const pole = pick("#b99a4c", "#a48c56");
        line(g, pole, 2.4, `M${along(-9).join(" ")} L${tip.join(" ")}`);
        line(g, pick("#94783a", "#7f6b42"), 0.8, [10, 24, 40].map((far) => `M${along(far).join(" ")} l1 1.4`).join(" "));
        // With every bang it is a little less to be seen, and then a little more again.
        const bang = burning * Math.exp(-(((now - BEGINS) % EACH) / EACH) * 5);
        const [childAt, ducks] = [CHILD + (MOTHER + HIDDEN - CHILD) * hides, hides * (DUCKED + 2.6 * bang + 0.6 * Math.sin(beat * 11))];
        const hop = 2.6 * cheers * Math.abs(Math.sin((now - ENDS) * 4.4)) + 1.4 * Math.abs(Math.sin(hides * Math.PI * 3));
        at(g, childAt, 0, 0, 1, () => child(g, hides, cheers, bang > 0.45, [0.8, -0.5 + 0.9 * low], 0.75 * cheers, hop, breath, ducks));
        at(g, MOTHER, 0, 0, 1, () => {
          wing(g, hides);
          // Its fingers over the edge.
          if (hides > 0.6) for (const x of [-26.4, -14]) oval(g, skins.tan.skin, x, -28.4 + 0.3 * ducks, 2.9 * smooth((hides - 0.6) / 0.3), 2.3 * smooth((hides - 0.6) / 0.3));
        });
        at(g, MOTHER, 0, 0.02, 1, () => mother(g, [[along(-8)[0] - MOTHER, along(-8)[1]], [along(3)[0] - MOTHER, along(3)[1]]], [-0.8 + 1.5 * low, 0.2], burning > 0.5, 0.5 * burning + 0.5 * cheers, breath));
        string(g, tip, left, sway);
        carpet(g, now);
        // One has come down on the bobble of its hat, and stays there until it jumps.
        if (now > 23 && now < ENDS + 2.2) at(g, childAt + 1.2 - 2 * smooth((now - ENDS - 1.8) / 0.4), -54 + ducks - 9 * (1 - smooth((now - 23) / 0.8)) + 40 * smooth((now - ENDS - 1.8) / 0.4) ** 2, 0.3, 1.3, () => fill(g, dye(red), "M-1.8 -.8 L1.6 -1 L1.8 .7 L-1.5 .8 Z"));

        // Where it burns: a star that breathes, a little smoke, and red paper all about.
        if (burning > 0) at(g, bx, by, beat * 6, burning * (1 + 0.14 * Math.sin(beat * 47)), () => {
          fill(g, pick("#f2a63a", "#ffc268"), Array.from({ length: 8 }, (_, i) => `${i ? "L" : "M"}${Math.cos((i / 4) * Math.PI) * (i % 2 ? 2.6 : 8)} ${Math.sin((i / 4) * Math.PI) * (i % 2 ? 2.6 : 8)}`).join(" ") + "Z");
          oval(g, "#fff6dc", 0, 0, 2.6);
        });
        for (let n = Math.floor((now - AIR) / SCRAP); n <= now / SCRAP; n++) {
          const born = n * SCRAP;
          const age = now - born;
          if (born < BEGINS || born > ENDS || age < 0 || age > AIR) continue;
          const [a, b, c] = thrown[((n % 40) + 40) % 40];
          const rest = PAIRS - (born - BEGINS) / EACH;
          const y = tip[1] + 4 + rest * APART - (22 + 20 * b) * age + 26 * age * age;
          at(g, tip[0] + (a - 0.5) * 44 * age, Math.min(0, y), (c - 0.5) * 9 * age, 1.1 + 0.5 * c, () => {
            g.globalAlpha = smooth((AIR - age) / 0.4);
            fill(g, dye(n % 6 === 0 ? gold : red), "M-1.8 -.8 L1.6 -1 L1.8 .7 L-1.5 .8 Z");
          });
        }
      },
    },
  };
};
