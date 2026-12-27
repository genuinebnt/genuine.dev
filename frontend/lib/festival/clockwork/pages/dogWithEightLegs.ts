import type { MakeOwnPage } from "../../costume";
import { elbow, reachOf } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { tinFolk, type TinPerson } from "./tinFolk";
import { woundUp } from "./woundUp";

/** Three sheets in the minute. A page opens when one is as full as it gets: eight legs. */
const ROUND = 20;
const [MEASURES, SLIDES, IS_NEW] = [2.4, 6.2, 7.8];
/** Every time the dog has scratched itself there is one leg more. The last time takes longer. */
const [ITCHES, STILL_ITCHES] = [[15.2, 16.4, 17.6], 18.8];
/** The sheet on its board, the dog on its box, and the one who draws. */
const SHEET = { x: 112, y: -53, wide: 74, high: 50, size: 1.5 };
const DOG = { x: 39, y: -22 };
const HIM = { x: 184, hips: -26, chin: -60 };
/** The hand wheel beside the board, and how far from its middle the knob is. */
const WHEEL = { x: 161.4, y: -33.6, r: 5.4 };
/** The dog as it is drawn, stroke by stroke, round the middle of the sheet, and when each has been drawn, in the seconds after the new sheet has come. */
type Line = { path: string; from: number; to: number };
const OUTLINE: readonly Line[] = [
  { path: "M-20 -4Q-7 -6.4 5 -5.6Q6 -12.8 12 -12.8Q16.4 -12.6 17 -9L22 -7.4Q21.8 -3.6 16.8 -3.4Q13 -3 12 1", from: 0, to: 1.9 },
  { path: "M12 1Q-4 3.6 -20 1Q-23 -1.6 -20 -4", from: 1.9, to: 2.75 },
  { path: "M7.4 -11.6Q3 -9.6 4.6 -4.2Q8 -6 8.4 -11", from: 3.15, to: 3.5 },
  { path: "M-21 -2.6Q-24 -6 -22 -12", from: 3.85, to: 4.1 },
];
/** Where its legs are: first the four that everybody would draw, and then what the machine has seen. */
const LEGS: readonly (readonly [x: number, from: number])[] = [[-20, 4.5], [10.8, 5.2], [-15.6, 5.9], [6.4, 6.6], [-11.2, 7.8], [2, 9], [-6.8, 10.2], [-2.4, 11.4]];
/** A line of strokes and bends as places close to each other, so that the pen is always where the line ends. */
const placesOf = (path: string) => {
  const places: Place[] = [];
  for (const [, letter, numbers] of path.matchAll(/([A-Z])([^A-Z]*)/g)) {
    const [a, b, c, d] = numbers.trim().split(" ").map(Number);
    const [x, y] = places.at(-1) ?? [a, b];
    if (letter === "Q") for (let i = 1; i <= 12; i++) places.push(mix(mix([x, y], [a, b], i / 12), mix([a, b], [c, d], i / 12), i / 12));
    else places.push(letter === "H" ? [a, y] : letter === "V" ? [x, a] : [a, b]);
  }
  return places;
};
const isApart = ([ax, ay]: Place, [bx, by]: Place) => Math.hypot(bx - ax, by - ay);
const STROKES = [...OUTLINE, ...LEGS.map(([x, from]) => ({ path: `M${x} 2V13.4H${x + 2.2}`, from, to: from + 0.4 }))].map((stroke) => {
  const places = placesOf(stroke.path);
  return { ...stroke, places, long: places.slice(1).reduce((sum, place, i) => sum + isApart(places[i], place), 0) };
});
/** Where a stroke ends that has been drawn `much` of the way. */
const endOf = ({ places, long }: (typeof STROKES)[number], much: number): Place => {
  let rest = long * much;
  for (const [i, place] of places.slice(1).entries()) {
    const far = isApart(places[i], place);
    if (far > 0 && rest <= far) return mix(places[i], place, rest / far);
    rest -= far;
  }
  return places[places.length - 1];
};
/** Where the pen is when the drawing is so far on: at the end of its stroke, or on its way to the next one. */
const penAt = (drawn: number): Place => {
  const next = STROKES.findIndex(({ to }) => drawn < to);
  if (next < 0) return endOf(STROKES[STROKES.length - 1], 1);
  const stroke = STROKES[next];
  if (drawn >= stroke.from || next === 0) return endOf(stroke, Math.max(0, (drawn - stroke.from) / (stroke.to - stroke.from)));
  const last = STROKES[next - 1];
  return mix(endOf(last, 1), stroke.places[0], smooth((drawn - last.to) / (stroke.from - last.to)));
};

/** One series: the drawing machine draws exactly what it sees, line by line. Whoever turns its wheel has an arm like anybody; the pen runs on two rails. The dog before it cannot sit still, and enjoys that. On the sheet it has eight legs. */
export const dogWithEightLegs: MakeOwnPage = (look) => {
  const kit = woundUp(look);
  const { ink, pick, wash, cloths, plate, disc, street, shade, shine, falls, wheel, rivets, glass, pale, near, behind, veil, faintly, wood, woodDark, brass, brassDark, steel, white, metal, skins } = kit;
  const { tinHead, limb, mitten, buttons } = tinFolk(kit);
  const draughtsman: TinPerson = { skin: skins.warm, hair: pick("#a99a94", "#8f8683"), lacquer: cloths.plum, hat: "wig" };
  const [fur, furDark, furLight] = [pick("#c08a5a", "#a87a54"), pick("#96643e", "#80593f"), pick("#e6c49a", "#cdae8a")];
  const [paper, pencil] = [pick("#fffdf6", "#e9e2d2"), pick("#4a4f6a", "#3a3d54")];

  /** Rough hair along an edge: short strokes from each of these places. */
  const tufts = (g: Pen, colour: string, width: number, places: readonly (readonly [x: number, y: number, dx: number, dy: number])[]) => line(g, colour, width, places.map(([x, y, dx, dy]) => `M${x} ${y}l${dx} ${dy}`).join(""));
  /** A piece of a leg, that gets thinner from `a` to `b`. */
  const tapers = (g: Pen, colour: string, a: Place, b: Place, wideA: number, wideB: number) => {
    const turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const [ax, ay] = [-Math.sin(turn), Math.cos(turn)];
    oval(g, colour, a[0], a[1], wideA, wideA);
    oval(g, colour, b[0], b[1], wideB, wideB);
    fill(g, colour, `M${a[0] + ax * wideA} ${a[1] + ay * wideA}L${b[0] + ax * wideB} ${b[1] + ay * wideB}L${b[0] - ax * wideB} ${b[1] - ay * wideB}L${a[0] - ax * wideA} ${a[1] - ay * wideA}Z`);
  };
  /** The dog, 38 high, sitting on the box with its nose to the right. `scratches` is how far a hind leg has gone up behind its ear, `wags` where the tail is, `looks` where the head turns, from -1 to 1. */
  const dog = (g: Pen, { scratches, wags, looks, still, open, t }: { scratches: number; wags: number; looks: number; still: number; open: number; t: number }) => {
    const quick = Math.sin((t / 60) * TAU * 285) * scratches;
    at(g, -14, -5, -0.7 + 0.5 * wags, 1, () => {
      fill(g, fur, "M2 3C-8 3 -15 -2 -16 -10Q-12 -7 -9 -7Q-9 -10 -10 -12Q-3 -8 3 -3Z");
    });
    // Sitting, from the side: the back, the chest, the haunch.
    fill(g, fur, "M-15 0C-19 -8 -13 -19 -4 -24L8 -26C12 -20 12 -10 10 0Z");
    fill(g, furLight, "M4 -22C10 -20 12 -10 9.6 -4L5 -6Q7 -14 4 -22Z");
    tufts(g, furDark, 1.1, [[-14, -10, -2.6, 1], [-11, -15.4, -2.6, 0], [-7, -19.6, -2.6, -0.6], [1, -18, -2, 2.4], [-5, -8, -1.8, 2.4]]);
    line(g, fur, 4.6, `M8 -14L${9.4 + 0.6 * quick} -1.6`);
    line(g, furDark, 4.4, "M4.6 -12L4.4 -1.6");
    for (const x of [4.8, 10]) fill(g, furLight, `M${x - 2.6} 0Q${x - 2.6} -3 ${x} -3Q${x + 4} -3 ${x + 4} 0Z`);
    // The hind leg: folded on the box, or up: from the haunch to the knee, back to the heel, and from there the paw goes up behind the ear. A leg is short: it is the head that comes down to it.
    const hip = mix([-8.4, -6.6], [-7.4, -7], scratches);
    const heel = mix([-3, -1.4], [-17.4 + 0.5 * quick, -18.4 + 0.5 * quick], scratches);
    const toes: Place = [heel[0] + 4 + 1.6 * scratches + 0.9 * quick, heel[1] - 10.4 * scratches + 1.4 * quick];
    const knee = elbow(hip, heel, 10.4, mix([0.4, -1], [1, -0.4], scratches));
    // As long as it sits one sees no more than the round of the haunch; the leg gets its outline when it goes up.
    const edge = smooth(3 * scratches) - 0.5;
    for (const [colour, more] of [[furDark, edge], [fur, 0]] as const) {
      oval(g, colour, hip[0], hip[1], 7.4 + more, 6.6 + more);
      tapers(g, colour, hip, knee, 6.9 + more, 3.7 + more);
      tapers(g, colour, knee, heel, 3.5 + more, 2.3 + more);
    }
    if (scratches < 1) faintly(g, 1 - smooth(3 * scratches), () => line(g, furDark, 1.1, "M-11.6 -12.4C-5 -15.4 .4 -11.6 .2 -7Q0 -4.6 -2 -3.8"));
    at(g, 6 + 1.4 * looks - 3.4 * scratches, -28 + 3.4 * scratches, -0.5 * scratches + 0.05 * looks - 0.05 * still, 1, () => {
      // The ear behind, the head, the snout, the ear before it.
      fill(g, furDark, `M4 -11Q10 ${-19 - 2 * still} 12 ${-10 + quick}Q10 -7 6 -7Z`);
      fill(g, fur, "M-9 -2C-11 -14 0 -18 7 -14C13 -10 12 1 5 3C-1 5 -8 4 -9 -2Z");
      tufts(g, fur, 2, [[-7, -9, -3, -2], [-3, -13.4, -2, -3], [1, -14.6, -0.4, -3.4], [-8.4, -3, -3, 0.6], [-6, 2, -2.4, 2], [-1, 3.6, -1.4, 2.4], [4, 3, 0, 2.6]]);
      oval(g, furLight, 9 + 1.4 * looks, -2.4, 6.2, 4.6);
      tufts(g, furLight, 1.7, [[6, 0.8, -0.6, 2.8], [9, 1.6, 0.4, 2.8], [12, 1, 1.2, 2.2]]);
      oval(g, pick("#3a2c30", "#1d1719"), 14 + 1.4 * looks, -4.4, 2.2, 1.8);
      // It is content, all of the time.
      fill(g, pick("#e58f8a", "#c67a78"), `M${8.6 + 1.4 * looks} .2h3.6v${2.4 + 1.4 * scratches}q-1.8 2.2 -3.6 0Z`);
      line(g, furDark, 1, `M${14 + 1.4 * looks} -1.2q-2 2.2 -4 1.2q-2.2 1.2 -4.4 -.8`);
      for (const x of [0.6, 6.8]) {
        const eye = x + 1.2 * looks;
        if (scratches > 0.5) line(g, pick("#3a2c30", "#1d1719"), 1.2, `M${eye - 1.9} -6.8q1.9 -2.4 3.8 0`);
        else if (open < 0.3) line(g, pick("#3a2c30", "#1d1719"), 1.1, `M${eye - 1.6} -7.4q1.6 1.4 3.2 0`);
        else {
          oval(g, pick("#3a2c30", "#1d1719"), eye, -7.6, 1.7, 1.9 * open);
          oval(g, "#ffffff", eye + 0.5, -8.3, 0.55);
        }
        tufts(g, furLight, 1.5, [[eye - 1.6, -10.6, 1.4, -1.4]]);
      }
      at(g, -4.6, -11, 0.2 * quick - 0.4 * still, 1, () => fill(g, furDark, "M0 -3C-5 -3 -8 2 -7.4 9Q-4 11 -1.4 8Q3 4 3 -1Z"));
    });
    // The foot from the heel on, with the paw behind the ear.
    for (const [colour, more] of [[furDark, edge], [furLight, 0]] as const) {
      tapers(g, colour, heel, toes, 2.2 + more, 2.2 + more);
      at(g, toes[0], toes[1], 0.5 * scratches, 1, () => oval(g, colour, 0.6 * scratches, 0, 2.2 + 1.3 * scratches + more, 2.2 + 0.5 * scratches + more));
    }
    if (scratches > 0.5) faintly(g, smooth(2 * scratches - 1), () => at(g, toes[0], toes[1], 0.5, 1, () => line(g, furDark, 0.8, "M1.8 -1L3.8 -.8M1.6 .9L3.6 1.1")));
  };
  /** The sheet with what is on it; `up` is how far it still has to come. */
  const sheet = (g: Pen, down: number, drawn: number) => at(g, SHEET.x, SHEET.y + down, 0, 1, () => {
    const [w, h] = [SHEET.wide / 2, SHEET.high / 2];
    fill(g, paper, `M${-w} ${-h}H${w}V${h}H${-w}Z`);
    line(g, pick("#c9c1ae", "#8d877b"), 0.6, `M${-w} ${-h}H${w}V${h}H${-w}Z`);
    at(g, 1.4, -0.6, 0, SHEET.size, () => {
      for (const { path, long, from, to } of STROKES) {
        const much = Math.min(1, (drawn - from) / (to - from));
        if (much <= 0) continue;
        g.save();
        g.setLineDash([long * much, long * 2]);
        line(g, pencil, 1.5, path);
        g.restore();
      }
      if (drawn > 1.5) faintly(g, smooth((drawn - 1.5) / 0.3), () => {
        oval(g, pencil, 12, -8.8, 1);
        oval(g, pencil, 21.6, -7.2, 1.5);
      });
    });
  });
  const tent = (g: Pen, x: number, wide: number, high: number) => {
    fill(g, pale, `M${x - wide / 2} 0L${x - wide * 0.56} ${-high * 0.52}Q${x - wide * 0.2} ${-high * 0.66} ${x} ${-high}Q${x + wide * 0.2} ${-high * 0.66} ${x + wide * 0.56} ${-high * 0.52}L${x + wide / 2} 0Z`);
    fill(g, near, `M${x - wide * 0.56} ${-high * 0.52}Q${x - wide * 0.42} ${-high * 0.38} ${x - wide * 0.28} ${-high * 0.52}Q${x - wide * 0.14} ${-high * 0.38} ${x} ${-high * 0.52}Q${x + wide * 0.14} ${-high * 0.38} ${x + wide * 0.28} ${-high * 0.52}Q${x + wide * 0.42} ${-high * 0.38} ${x + wide * 0.56} ${-high * 0.52}Z`);
    line(g, near, 1, `M${x} ${-high}v-8`);
    fill(g, near, `M${x} ${-high - 8}l8 2.4l-8 2.4Z`);
  };
  /** Over there a merry-go-round turns: its middle, how far the horses are from it, and how high its roof begins. */
  const [ROUNDABOUT, OUT, EAVES] = [-112, 27, -45];
  const horse = "M-7 -1.4C-8 -6 -5 -7.6 -1 -7L3 -7.6L5 -12.8L8 -14.6L11.6 -10.4L9.8 -8.4L7.6 -9.4L6 -3L9.4 1L7.4 2.6L3.4 -1L-4 -.8L-7.4 4L-9.4 3L-6.8 -1Z";

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          tent(g, -276, 60, 44);
          tent(g, -196, 46, 36);
          tent(g, -34, 50, 40);
          fill(g, pale, `M${ROUNDABOUT - 38} 0V-5H${ROUNDABOUT + 38}V0ZM${ROUNDABOUT - 7} -5V${EAVES}H${ROUNDABOUT + 7}V-5Z`);
          fill(g, pale, `M${ROUNDABOUT - 41} ${EAVES}Q${ROUNDABOUT - 12} ${EAVES - 12} ${ROUNDABOUT} ${EAVES - 28}Q${ROUNDABOUT + 12} ${EAVES - 12} ${ROUNDABOUT + 41} ${EAVES}Z`);
          let hem = `M${ROUNDABOUT - 41} ${EAVES}`;
          for (let i = 1; i <= 8; i++) hem += `Q${ROUNDABOUT - 41 + (i - 0.5) * 10.25} ${EAVES + 9} ${ROUNDABOUT - 41 + i * 10.25} ${EAVES}`;
          fill(g, near, `${hem}Z`);
          line(g, near, 1, `M${ROUNDABOUT} ${EAVES - 28}v-8`);
          fill(g, near, `M${ROUNDABOUT} ${EAVES - 36}l8 2.4l-8 2.4Z`);
        });
        veil(g, -120, -1, 200, 6, 0.8);
        street(g);
        shade(g, 116, -0.6, 96);
        // The box the dog sits on, with a cushion that has seen better days.
        plate(g, wood, `M${DOG.x - 21} 0V${DOG.y + 5}H${DOG.x + 20}V0Z`);
        line(g, woodDark, 1, `M${DOG.x - 21} -7H${DOG.x + 20}M${DOG.x - 6} ${DOG.y + 5}V0`);
        plate(g, cloths.green.cloth, `M${DOG.x - 20} ${DOG.y + 5}Q${DOG.x - 24} ${DOG.y + 1} ${DOG.x - 19} ${DOG.y - 1}H${DOG.x + 18}Q${DOG.x + 23} ${DOG.y + 1} ${DOG.x + 19} ${DOG.y + 5}Z`, 0.7);
        // The machine itself: a chest with its works, and the board above it.
        plate(g, wood, "M80 0V-24H214V0Z", 0.9);
        plate(g, pick("#efe6d6", "#2c2a33"), "M94 -4.4V-19.6H178V-4.4Z", 0.7);
        plate(g, wood, `M${SHEET.x - 41} -24V-82H${SHEET.x + 41}V-24Z`, 0.9);
        rivets(g, brass, 1.3, [[SHEET.x - 39, -80], [SHEET.x + 39, -80], [SHEET.x - 39, -26], [SHEET.x + 39, -26]]);
        fill(g, pick("#d8cbb2", "#4a453f"), `M${SHEET.x - 37} -78V-28H${SHEET.x + 37}V-78Z`);
        // Two rails, on which the pen goes to and fro, and the bearing of the hand wheel.
        for (const y of [-80, -26]) line(g, brassDark, 2.4, `M${SHEET.x - 36} ${y}H${SHEET.x + 36}`);
        for (const y of [-80.4, -26.4]) line(g, brass, 1.2, `M${SHEET.x - 36} ${y}H${SHEET.x + 36}`);
        plate(g, brass, `M${WHEEL.x - 4} -24L${WHEEL.x - 1.4} ${WHEEL.y}H${WHEEL.x + 1.4}L${WHEEL.x + 4} -24Z`, 0.7);
        shine(g, SHEET.x + 8, -85, 66);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          // The horses on the far side are behind the pillar, go the other way, and are paler.
          const horses = [0, 1, 2, 3, 4].map((i) => ({ i, a: (t / 60) * TAU * 3 + (i / 5) * TAU })).sort((a, b) => Math.cos(a.a) - Math.cos(b.a));
          for (const { i, a } of horses) at(g, ROUNDABOUT + OUT * Math.sin(a), 1.4 * Math.cos(a), 0, 1, () => {
            line(g, Math.cos(a) > 0 ? near : pale, 1.1, `M0 -6V${EAVES + 3}`);
            g.translate(0, -17 + 2.4 * Math.sin((t / 60) * TAU * 20 + i * 2.5));
            g.scale(Math.cos(a), 1);
            fill(g, Math.cos(a) > 0 ? near : pale, horse);
          });
        });

        /** How far the drawing is, in its own seconds. */
        const since = (s - IS_NEW + ROUND) % ROUND;
        const drawn = s < SLIDES + 0.9 ? 99 : since;
        const slides = smooth((s - SLIDES) / (IS_NEW - SLIDES));
        const measures = momentOf(s, [MEASURES], 2.8, 0.5);
        const isBetween = momentOf(s, [SLIDES - 0.7], IS_NEW - SLIDES + 0.3, 0.4);

        // The dog holds still until there are four legs.
        const itches = Math.max(momentOf(s, ITCHES, 0.8, 0.2), momentOf(s, [STILL_ITCHES, STILL_ITCHES - ROUND], 2.6, 0.25));
        const still = measures;
        const turns = waypoints([[0, 0.2, 0], [1.6, 0.2, 0], [2.2, 1, 0], [6, 1, 0], [6.8, -0.6, 0], [10.4, -0.6, 0], [11, 0.9, 0], [14.6, 0.9, 0], [15.2, 0.2, 0], [ROUND, 0.2, 0]])(s)[0];
        shade(g, DOG.x, DOG.y - 0.6, 15, 0.7);
        at(g, DOG.x + 0.5 * often(228) * itches, DOG.y, 0, 1.24, () => dog(g, { scratches: itches, wags: (1 - still) * often(96), looks: turns, still, open: blinks(t, 11), t }));

        // The new sheet comes up from below and takes the place of the old one.
        g.save();
        g.clip(new Path2D(`M${SHEET.x - 37.4} -78.4V-27.6H${SHEET.x + 37.4}V-78.4Z`));
        if (slides > 0 && slides < 1) {
          sheet(g, -SHEET.high * 1.06 * slides, 99);
          sheet(g, SHEET.high * 1.06 * (1 - slides), 0);
        } else sheet(g, 0, drawn);
        g.restore();

        // The pen, in a slide on a bar of brass that runs on the two rails: from line to line, or aside while the next sheet comes.
        const onPaper = penAt(drawn);
        const tip = mix([SHEET.x + 1.4 + onPaper[0] * SHEET.size, SHEET.y - 0.6 + onPaper[1] * SHEET.size], [SHEET.x + 33, -50], isBetween);
        const bar = tip[0] + 6;
        for (const y of [-80, -26]) plate(g, brassDark, `M${bar - 3.4} ${y - 2}h6.8v4h-6.8Z`, 0.6);
        plate(g, brass, `M${bar - 1.1} -80H${bar + 1.1}V-26H${bar - 1.1}Z`, 0.6);
        line(g, wash(ink.RUBY, 1, 0.84), 2, `M${tip}l12.6 4.6`);
        plate(g, brass, `M${bar - 3.2} ${tip[1] - 1.4}h6.4v7.4h-6.4Z`, 0.6);
        oval(g, brassDark, bar, tip[1] + 2.3, 1.3);
        // The lamp of the machine leans over the upper edge.
        falls(g, SHEET.x + 8.5, [-87, 10.5], -27.6);
        line(g, brassDark, 1.7, `M${SHEET.x + 30} -82Q${SHEET.x + 30} -95 ${SHEET.x + 17} -95`);
        plate(g, cloths.green.cloth, `M${SHEET.x - 2} -87L${SHEET.x + 5} -95H${SHEET.x + 13}L${SHEET.x + 19} -87Z`, 0.7);
        fill(g, glass(pick("#f2ecdd", "#ccc"), "#ffeab8"), `M${SHEET.x + 3} -87h11q-5.5 4.6 -11 0Z`);

        // The works in the chest go as long as the pen does.
        const turn = (t / 60) * TAU * 8;
        g.save();
        g.clip(new Path2D("M94 -4.4V-19.6H178V-4.4Z"));
        wheel(g, 108, -8, { teeth: 24, m: 1, turn });
        wheel(g, 126, -12, { teeth: 12, m: 1, turn: -turn * 2, colour: steel });
        wheel(g, 143, -9, { teeth: 22, m: 1, turn: turn * (12 / 11) + 0.1 });
        wheel(g, 164, -12, { teeth: 16, m: 1, turn: -turn * 1.5, colour: steel });
        g.restore();
        for (const [x, y] of [[108, -8], [126, -12], [143, -9], [164, -12]] as const) disc(g, metal.ruby, x, y, 1.5, 0.5);

        // He sits on the chest, his eye on the dog.
        const nods = 0.4 * often(20);
        plate(g, cloths.plum.shade, `M${HIM.x - 17} -24C${HIM.x - 17} -33 ${HIM.x - 6} -33 ${HIM.x} -33H${HIM.x + 14}V-24Z`, 0.9);
        plate(g, cloths.plum.cloth, `M${HIM.x - 12} -24C${HIM.x - 14.6} -40 ${HIM.x - 13} -54 ${HIM.x - 8} -58H${HIM.x + 8}C${HIM.x + 13} -54 ${HIM.x + 15} -40 ${HIM.x + 14} -24Z`, 0.9);
        fill(g, white, `M${HIM.x - 7} -57H${HIM.x + 5}L${HIM.x - 1} -36Z`);
        buttons(g, [[HIM.x + 4, -46], [HIM.x + 5, -39], [HIM.x + 5.6, -32]]);
        const left: Place = [HIM.x + 6, -30];
        limb(g, cloths.plum.shade, 5, [HIM.x + 9, -52], elbow([HIM.x + 9, -52], left, 13.6, [1, 0.4]), left);
        mitten(g, draughtsman.skin, left[0], left[1], Math.PI - 0.2);
        const [hx, hy] = [HIM.x, HIM.chin + nods];
        at(g, hx - 1.6 * measures, hy, -0.05 - 0.08 * measures, 1.28, () => {
          // The lace collar, as large as a plate.
          fill(g, white, "M-11 1.6Q-13 5 -10 6.6Q-9 9.4 -6 8.6Q-3.6 11 0 9.6Q3.6 11 6 8.6Q9 9.4 10 6.6Q13 5 11 1.6Q0 -1 -11 1.6Z");
          line(g, cloths.linen.shade, 0.7, "M-8 4.6q2 2 4 .6q2 2.2 4 .6q2 1.6 4 -.6q2 1 4 -.6");
          tinHead(g, draughtsman, { gaze: [-1, 0.15 + 0.5 * (1 - measures)], open: blinks(t, 14), brows: 0.8 * measures, laughs: 0.6 * momentOf(s, [5], 1.4, 0.3) });
        });

        // One hand turns the wheel for as long as something is drawn or comes up. When he measures, his thumb is before his eye.
        const turned = TAU * 12 * Math.min(1, Math.max(0, (s - MEASURES - 3.3) / (ROUND - MEASURES - 3.3)));
        const knob: Place = [WHEEL.x + WHEEL.r * Math.cos(turned - 0.6), WHEEL.y + WHEEL.r * Math.sin(turned - 0.6)];
        for (const [colour, wide] of [[kit.rim, 3.2], [brass, 2]] as const) line(g, colour, wide, `M${WHEEL.x - WHEEL.r} ${WHEEL.y}a${WHEEL.r} ${WHEEL.r} 0 1 0 ${2 * WHEEL.r} 0a${WHEEL.r} ${WHEEL.r} 0 1 0 ${-2 * WHEEL.r} 0`);
        for (const i of [0, 1, 2]) line(g, brassDark, 1.3, `M${WHEEL.x} ${WHEEL.y}l${WHEEL.r * Math.cos(turned - 0.6 + (i / 3) * TAU)} ${WHEEL.r * Math.sin(turned - 0.6 + (i / 3) * TAU)}`);
        disc(g, metal.ruby, WHEEL.x, WHEEL.y, 1.5, 0.5);
        const shoulder: Place = [HIM.x - 8, -52];
        const hand = reachOf(shoulder, mix(knob, [HIM.x - 23, -71], measures), 27.2);
        limb(g, cloths.plum.shade, 5.4, shoulder, elbow(shoulder, hand, 13.6, [0.7, 1]), hand);
        line(g, draughtsman.skin.skin, 2.6, `M${hand}l${-0.6 * measures} ${-7 * measures}`);
        mitten(g, draughtsman.skin, ...hand, Math.PI - 0.2, 1.1);
      },
    },
  };
};
