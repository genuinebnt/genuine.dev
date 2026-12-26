import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { momentOf } from "../../small";
import { outOfSight } from "./outOfSight";

/** The target with its middle, the beam of its frame on which the monkey sits, the bucket, and the post with straw round it. */
const [TARGET, SEAT, BUCKET, POST] = [{ x: 110, y: -50, r: 36 }, -21, 52, 170];
/** Three times a minute: a star comes, somebody finishes a fruit, and the stone of it goes over a shoulder. */
const [ROUND, TOCK, PEELED, BITES, THROWS, PLOPS, NEXT] = [20, 2.6, 7.6, [9, 11, 12.9], 15, 15.9, 17];
/** Where the stars are in the post. In each round one of them has to go. */
const IN_POST: readonly Place[] = [[POST - 1, -58], [POST + 2, -44], [POST - 2, -32]];

/** One topic: target practice. There is a star in everything but the target, and somebody has long understood that. */
export const theSafestPlace: MakeOwnPage = (look) => {
  const kit = outOfSight(look);
  const { ground } = look;
  const { ink, light, tone, pick, wash, wood, woodDark, red, white, plate, earth, shade, star, hint, pale, near, behind, mist, dark, TAU } = kit;
  const [fur, furDark, furLight] = [pick("#a89684", "#93877e"), pick("#8a7868", "#756a64"), pick("#d6c9b8", "#b8aea4")];
  const [face, faceDark] = [pick("#e08a78", "#c97e70"), pick("#c46a5a", "#a9604f")];
  const [fruit, peel, flesh] = [pick("#ea8434", "#d98042"), pick("#f0983f", "#dd8f48"), pick("#fbc27c", "#e8b074")];
  const [straw, strawDark] = [pick("#dcc58d", "#8f815f"), pick("#b0935a", "#665a44")];

  /** A star that has gone into something: one of its points is not to be seen any more. */
  const stuck = (g: Pen, x: number, y: number, turn: number, r = 7.4) => at(g, x, y, turn, 1, () => {
    g.save();
    g.beginPath();
    g.rect(-12, -12, 12 + r * 0.5, 24);
    g.clip();
    star(g, 0, 0, r, 0);
    g.restore();
    line(g, tone(light ? 0.9 : 0.8, light ? ink.line : [14, 16, 26]), 1.5, `M${r * 0.5} -3.4V3.4`);
  });
  const post = (g: Pen) => {
    plate(g, wood, "M-6 0V-76H6V0Z", 0.8);
    plate(g, straw, "M-9 -24V-68H9V-24Z", 0.8);
    line(g, strawDark, 0.8, Array.from({ length: 10 }, (_, i) => `M-9 ${-27 - i * 4.2}Q0 ${-25.4 - i * 4.2} 9 ${-27 - i * 4.2}`).join(""));
  };
  /** A fruit, 14 wide: how much of its skin is off, and how much of it has been eaten, each from 0 to 1. */
  const persimmon = (g: Pen, bare = 0, eaten = 0) => {
    const round = "M-7 -1C-7 -6 -4 -7 0 -6.4C4 -7 7 -6 7 -1C7 4 4 6 0 6C-4 6 -7 4 -7 -1Z";
    g.save();
    // Each bite takes something of its upper edge.
    if (eaten > 0) {
      const y = -9 + 13 * eaten;
      g.beginPath();
      g.moveTo(-9, 8);
      g.lineTo(-9, y);
      g.quadraticCurveTo(-4, y + 5, -1, y + 1);
      g.quadraticCurveTo(3, y + 5, 9, y);
      g.lineTo(9, 8);
      g.clip();
    }
    fill(g, fruit, round);
    if (bare > 0) {
      g.clip(new Path2D(round));
      // It goes round and round, so its edge is never level.
      at(g, 0, 0, -0.62, 1, () => {
        fill(g, flesh, `M-10 -12H10V${-9 + 18 * bare}Q0 ${-5 + 18 * bare} -10 ${-9 + 18 * bare}Z`);
        line(g, light ? "#ffd2a4" : "#efbd8c", 1, `M-5 -5Q-1 -7.4 3 -6`);
      });
    } else fill(g, wash(ink.moss, 1, 0.8), "M-4 -6.8Q0 -8.6 4 -6.8Q2 -4.4 0 -4.8Q-2 -4.4 -4 -6.8Z");
    g.restore();
  };
  /** The peel, in one piece, `long` from 0 to 1, hanging from where it is still on the fruit: a short curl like a wood shaving, for a long one looked like something else. What of it is turned to us is its outer side. */
  const curl = (g: Pen, long: number, sways: number) => {
    const turns = 13;
    const place = (u: number): Place => [7.4 - 4.4 * Math.sin(u * turns) + sways * 4 * u * u, 1 + 15 * u - 1.8 * Math.cos(u * turns)];
    for (const isOuter of [false, true]) for (let i = 0; i < 30; i++) {
      const [from, to] = [(i / 30) * long, ((i + 1) / 30) * long];
      if (Math.cos(((from + to) / 2) * turns) > 0 !== isOuter) continue;
      line(g, isOuter ? peel : flesh, 3.2, `M${place(from)}L${place(to)}`);
    }
  };
  const bucket = (g: Pen) => {
    fill(g, wash(ink.water, 0.7, 0.6), "M-13 -21Q0 -17 13 -21L12 -18H-12Z");
    plate(g, wood, "M-14 -22L-11 0H11L14 -22Q0 -18 -14 -22Z", 0.8);
    line(g, woodDark, 2, "M-13 -16Q0 -12.6 13 -16M-11.8 -5Q0 -2 11.8 -5");
    line(g, woodDark, 0.7, "M-5 -19.6L-4 0M5 -19.6L4 0");
    line(g, woodDark, 1.8, "M-14 -22C-12 -38 12 -38 14 -22");
  };
  /** Its head, 27 high: a red face in a great deal of fur. `shut` from 0 to 1, `chews` from -1 to 1, `wide` opens the mouth. */
  const monkeyHead = (g: Pen, gaze: Place, shut: number, chews: number, wide: number) => {
    for (const side of [-1, 1]) {
      oval(g, furDark, side * 13, -12, 3.6, 4.4);
      oval(g, face, side * 13, -12, 2, 2.8);
    }
    fill(g, fur, "M-13 -8C-16 -2 -10 3 0 3C10 3 16 -2 13 -8C15 -20 9 -26 0 -26C-9 -26 -15 -20 -13 -8Z");
    fill(g, furDark, "M-6 -25C-4 -29 -1 -26 0 -28.6C1 -26 5 -29 6 -25Q0 -22 -6 -25Z");
    const [x, y] = [2.4 * gaze[0], 1.4 * gaze[1]];
    at(g, x, y, 0, 1, () => {
      fill(g, face, "M-1 -18C-7 -21 -11 -16 -9.4 -11C-8.6 -8 -7.4 -6 -7 -3.6C-6 1.6 6 1.6 7 -3.6C7.4 -6 8.6 -8 9.4 -11C11 -16 7 -21 1 -18Z");
      const jaw = 0.8 * chews;
      oval(g, furLight, jaw * 0.4, -3.6 + 0.4 * Math.abs(jaw), 6, 4.2 + wide);
      for (const side of [-1, 1]) {
        if (shut > 0.7) line(g, dark, 1.2, `M${side * 4.4 - 2.2} -11.6q2.2 -2.2 4.4 0`);
        else {
          oval(g, white, side * 4.4, -11.4, 2.9, 3 * (1 - shut));
          oval(g, dark, side * 4.4 + 1 * gaze[0], -11.2 + 0.9 * gaze[1] * (1 - shut), 1.6, Math.min(1.7, 2.8 * (1 - shut)));
        }
        line(g, faceDark, 1.3, `M${side * 2} -15.6q${side * 2.4} -2 ${side * 5.4} -.4`);
      }
      line(g, faceDark, 1, "M-1.4 -6.6v.9M1.4 -6.6v.9");
      if (wide > 0.1) oval(g, dark, jaw, -2.6, 2.4, 0.5 + 2 * wide);
      else line(g, faceDark, 1.2, `M${-4 + jaw} -4q4 4 8 0`);
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // Ledges with small targets on them, one above the other.
          for (const [colour, d] of [[pale, "M-330 0V-56L-292 -58H-150L-140 -50V0ZM30 0V-62L42 -66H150L166 -60V0Z"], [near, "M-330 0V-34L-226 -36H-60L-46 -29H54L64 -36H230V0Z"]] as const) fill(g, colour, d);
          for (const [x, y, colour] of [[-262, -57, pale], [-222, -57, pale], [-182, -57, pale], [-196, -35, near], [-146, -35, near], [-96, -35, near]] as const) {
            line(g, colour, 2.4, `M${x - 6} ${y}L${x - 2} ${y - 16}M${x + 6} ${y}L${x + 2} ${y - 16}`);
            oval(g, colour, x, y - 15, 8.4);
            oval(g, ground, x, y - 15, 5);
            oval(g, colour, x, y - 15, 2.4);
          }
          line(g, near, 1.6, "M-20 -28V-78");
          mist(g, -150, -14, 130, 10, 0.8);
          mist(g, 60, -20, 110, 8, 0.6);
        });
        earth(g);
        shade(g, TARGET.x, 0, 40);
        shade(g, BUCKET, 0, 18);
        shade(g, POST, 0, 16);
        // The fence has two.
        for (const x of [-46, -30, -14, 2, 18]) plate(g, wood, `M${x - 4} 0V-34L${x} -38L${x + 4} -34V0Z`, 0.7);
        plate(g, wood, "M-54 -28H26V-24H-54ZM-54 -12H26V-8H-54Z", 0.7);
        stuck(g, -30, -21, 0.4);
        stuck(g, 3, -30, 1.1);

        // The frame, and the target, on which there is nothing at all.
        const { x, y, r } = TARGET;
        line(g, woodDark, 5, `M${x - 14} ${y - r - 7}L${x - 34} 0M${x + 14} ${y - r - 7}L${x + 34} 0`);
        for (const [R, colour] of [[r, straw], [r - 5.6, white], [r - 11.4, red], [r - 17.6, white], [r - 27, red]] as const) oval(g, colour, x, y, R);
        g.strokeStyle = strawDark;
        g.lineWidth = 1.3;
        g.setLineDash([3, 2.4]);
        g.beginPath();
        g.arc(x, y, r - 2.8, 0, TAU);
        g.stroke();
        g.setLineDash([]);
        plate(g, wood, `M${x - 35} ${SEAT}H${x + 35}V${SEAT + 5}H${x - 35}Z`, 0.8);

        // The tree the fruit comes from.
        fill(g, woodDark, "M196 0C202 -30 198 -60 206 -140H220C214 -70 216 -30 224 0Z");
        line(g, woodDark, 4, "M205 -84Q186 -86 172 -96");
        line(g, woodDark, 2.4, "M198 -86Q194 -82 194 -76M186 -88V-82");
        // Somebody has shot the teacher's wooden sandal as well, and there it hangs.
        at(g, 207.4, -38, 0.14, 1, () => {
          plate(g, wood, "M-6 -7C-6 -14 6 -14 6 -7L5.4 9C5.4 13.4 -5.4 13.4 -5.4 9Z", 0.8);
          line(g, red, 2.2, "M0 -8.6Q-1 -3 -5 -.6M0 -8.6Q1 -3 5 -.6");
        });
        stuck(g, 207.4, -31, 0.2, 5.4);
        for (const [fx, fy] of [[184, -79], [194, -72]] as const) at(g, fx, fy, 0, 0.9, () => persimmon(g));
        for (const [lx, ly, turn] of [[168, -94, 0.4], [182, -96, -0.5], [198, -92, 0.6], [166, -82, 0.8]] as const) at(g, lx, ly, turn, 1, () => fill(g, wash(ink.moss, 0.96, 0.66), "M-8 0Q0 -7 9 0Q0 6 -8 0Z"));
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => fill(g, hint(ink.red, 0.42), `M-20 -78Q${-30 + 2 * often(24)} ${-80 + 2 * often(24)} -42 ${-74 + 3 * often(24, -1)}L${-42 + 1.5 * often(24)} ${-70 + 3 * often(24, -1)}Q-30 ${-70 + 2 * often(24)} -20 -65Z`));

        // One more star is in the post, and another one is not.
        const [round, since] = [Math.floor(t / ROUND), s - TOCK];
        const shakes = since > 0 ? 0.05 * Math.exp(-3 * since) * Math.sin(since * 40) : 0;
        at(g, POST, 0, shakes, 1, () => post(g));
        for (const [i, [x, y]] of IN_POST.entries()) {
          const isHit = i === round;
          if (!isHit) at(g, 0, 0, 0, 1, () => stuck(g, x, y, 0.5 + i * 0.7));
          else if (since < 0) {
            stuck(g, x, y, 0.5 + i * 0.7);
            // It comes from above, on the side where nobody sits.
            const k = 1 + since / 0.4;
            if (k > 0) star(g, 222 + (x - 222) * k, -112 + (y + 112) * k, 7, 0.5 + i * 0.7 - (1 - k) * 14);
          } else {
            stuck(g, x, y, 0.5 + i * 0.7);
            const strokes = 1 - smooth(since / 0.7);
            if (strokes > 0) line(g, wash(ink.red, 1, 0.96), 1.6, [-2.4, -1.6, -0.8, 0].map((a) => `M${x + 11 * Math.cos(a)} ${y + 11 * Math.sin(a)}L${x + (12 + 5 * strokes) * Math.cos(a)} ${y + (12 + 5 * strokes) * Math.sin(a)}`).join(""));
            const falls = Math.min(1, since / 0.55);
            const lies = 1 - smooth((since - 11) / 2);
            g.save();
            g.globalAlpha = lies;
            star(g, x + 17 * falls, y + (-4 - y) * falls ** 2 - 12 * falls * (1 - falls), 7, 0.5 + i * 0.7 + 5 * falls);
            g.restore();
          }
        }

        const [x, seat] = [TARGET.x, SEAT + 1];
        // The stone of the fruit goes over its shoulder, and it does not look.
        const flies = (s - THROWS) / (PLOPS - THROWS);
        const plop = smooth((s - PLOPS) / 0.18) * Math.exp(-2.4 * Math.max(0, s - PLOPS));
        if (flies > 0 && flies < 1) oval(g, wash(ink.wood, 1, 0.9), x - 21 + (BUCKET - x + 21) * flies, -62.6 + 42.6 * flies ** 2 - 26 * Math.sin(Math.PI * flies), 2.8, 2);
        at(g, BUCKET, 0, 0.07 * plop * Math.sin((s - PLOPS) * 16), 1, () => {
          bucket(g);
          stuck(g, 2, -9, 0.9, 6.4);
        });
        if (s > PLOPS && s < PLOPS + 0.8) for (const way of [-1, -0.3, 0.5, 1.1]) {
          const u = (s - PLOPS) / 0.8;
          oval(g, wash(ink.water, 0.96, 0.9), BUCKET + way * 13 * u, -22 - 30 * u * (1 - u) * (1.4 - Math.abs(way) * 0.4) + 8 * u * u, 1.7 * smooth(u * 6) * (1 - u * 0.6), 2.2 * smooth(u * 6) * (1 - u * 0.6));
        }

        const breath = 0.5 * often(15);
        const [glances, throwing] = [momentOf(s, [TOCK + 0.1], 1.6, 0.25), momentOf(s, [THROWS - 0.5], 0.6, 0.35)];
        const bite = Math.max(...BITES.map((when) => momentOf(s, [when - 0.3], 0.35, 0.3)));
        const chewing = s > BITES[0] && s < THROWS - 0.6 ? 1 - bite : 0;
        const eaten = s < NEXT ? BITES.reduce((sum, when) => sum + 0.33 * smooth((s - when) / 0.2), 0) : 0;
        // It goes on peeling where the round begins again.
        const peeling = s >= NEXT ? Math.max(0, s - NEXT - 1) / (ROUND - NEXT - 1 + PEELED) : s < PEELED ? (s + ROUND - NEXT - 1) / (ROUND - NEXT - 1 + PEELED) : 1;
        const rubs = s < PEELED - 0.2 || s > NEXT + 1.2 ? Math.sin((t / 60) * TAU * 54) : 0;

        // Its legs hang down and swing.
        for (const [i, side] of [-1, 1].entries()) at(g, x + side * 8, seat - 4, 0, 1, () => {
          const swing = 0.32 * often(18, i * 2.4);
          line(g, side < 0 ? fur : furDark, 8, `M0 -1Q${side * 5} -2 ${side * 5} 3`);
          at(g, side * 5, 3, swing, 1, () => {
            line(g, side < 0 ? fur : furDark, 6.8, "M0 0V8");
            fill(g, face, `M-3 7H3Q${side * 2 + 5} 12 ${side * 3 + 2} 13.4H${side * 3 - 5}Q-5 11 -3 7Z`);
          });
        });
        fill(g, fur, `M${x - 13} ${seat}C${x - 18 - breath} ${seat - 12} ${x - 13} ${seat - 27} ${x} ${seat - 29}C${x + 13} ${seat - 27} ${x + 18 + breath} ${seat - 12} ${x + 13} ${seat}Q${x} ${seat + 3} ${x - 13} ${seat}Z`);
        fill(g, furLight, `M${x - 8} ${seat - 1}C${x - 12} ${seat - 10} ${x - 8} ${seat - 21} ${x} ${seat - 22}C${x + 8} ${seat - 21} ${x + 12} ${seat - 10} ${x + 8} ${seat - 1}Z`);

        const mouth: Place = [x + 6, seat - 27];
        const lap: Place = [x + 3, seat - 11];
        const fetches = momentOf(s, [NEXT - 0.5], 0.5, 0.45);
        // The right hand holds the fruit, the other one the peel; and that one throws.
        const holds = mix(mix(lap, mouth, bite), [x + 16, seat - 4], fetches);
        const draws: Place = [x - 4 + 2 * rubs, seat - 11 + 3 * rubs];
        const rest: Place = [x - 17, seat - 3];
        const works = s < PEELED ? 1 : s < NEXT ? 1 - smooth((s - PEELED - 0.2) / 0.5) : smooth((s - NEXT - 0.7) / 0.5);
        // Before it throws, it takes the stone out of the other hand.
        const picks = momentOf(s, [THROWS - 1.4], 0.9, 0.4);
        const tosses = mix(mix(mix(rest, draws, works), [x - 0.2, seat - 11], picks), [x - 21, seat - 40], throwing);
        const gone = s >= THROWS - 0.6 && s < NEXT;
        const head = () => at(g, x + 0.4 * breath, seat - 27 + 0.5 * breath, -0.05 * throwing + 0.02 * often(5), 1, () => {
          // It hears the star. It is not interested.
          const gaze = mix(mix([-0.2, 0.7], [1, -0.1], glances), [0.3, -0.5], Math.max(throwing, plop * 0.6));
          monkeyHead(g, gaze, Math.max(0.9 * throwing, 0.9 * plop, 0.34 * (1 - glances)), chewing * Math.sin((t / 60) * TAU * 90), bite);
        });
        const oneArm = (side: number, hand: Place) => {
          const shoulder: Place = [x + side * 11.6, seat - 21];
          const bent = elbow(shoulder, hand, 11.6, [side, 0.35]);
          // A dark edge parts the upper arm from the body, and the lower arm from the upper one.
          for (const [from, to, wide] of [[shoulder, bent, 6.6], [bent, mix(hand, bent, 0.16), 5.8]] as const) {
            line(g, furDark, wide + 2, `M${from}L${to}`);
            line(g, fur, wide, `M${from}L${to}`);
          }
          line(g, fur, 6.6, `M${mix(shoulder, bent, 0.4)}L${bent}`);
          oval(g, face, ...hand, 3.2, 2.9);
        };
        head();
        oneArm(-1, tosses);
        if (!gone) at(g, ...holds, 0, s < NEXT ? 1 : smooth((s - NEXT) / 0.3), () => {
          if (peeling < 1) curl(g, peeling, 0.5 * often(16));
          if (s > BITES[2] && s < NEXT) oval(g, wash(ink.wood, 1, 0.9), 0.4, 0, 2.8, 2);
          if (eaten < 0.98) persimmon(g, peeling, eaten);
        });
        else if (s < THROWS) oval(g, wash(ink.wood, 1, 0.9), tosses[0] + 3.6 * (1 - throwing), tosses[1] - 2.6 * throwing, 2.8, 2);
        // The peel comes down in one piece, and it is proud of that.
        const drops = (s - PEELED) / 0.6;
        if (drops > 0 && s < PEELED + 7) {
          g.save();
          g.globalAlpha = 1 - smooth((s - PEELED - 5.5) / 1.4);
          const k = Math.min(1, drops);
          at(g, lap[0] + 14 * k, lap[1] + 23 * k * k, 0, 1, () => curl(g, 1 - 0.55 * smooth((drops - 0.8) / 0.6), 0.5 * often(16) * (1 - k)));
          g.restore();
        }
        oneArm(1, [holds[0] + 6 + bite - 1.4 * smooth((eaten - 0.8) / 0.18), holds[1] + 1.6 - 4 * bite]);
      },
    },
  };
};
