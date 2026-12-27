import type { MakeOwnPage } from "../../costume";
import { elbow, reachOf } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix } from "../../people";
import { blinks } from "../../small";
import { workday, type Place } from "./workday";

/** Where one sets out, the dog and the signpost; and where one step ends, seven leagues away, with how large anybody is over there. */
const [HERE, DOG, POST] = [42, 77, 114];
const [THERE, SMALL]: [Place, number] = [[-110, -33.6], 0.5];
/** Seconds of every twenty: she has come down over there; the dog goes back a little and leaps as well; she comes back for it; she is off again, and is on her way when a page opens. */
const [RUN_UP, DOG_LEAPS, RETURNS, LEAVES] = [3, 5.5, 13.4, 19];
/** How long her leap takes and how long that of the dog, how high hers goes, and from where to where the dog's. */
const [LEAP, SMALL_LEAP, HIGH] = [2.2, 0.85, 26];
const [FROM, TO] = [16, -5];
/** So far it comes nearer to be stroked. */
const CLOSER = -4;
/** How long her upper arm is, and as long is the lower one. */
const UPPER = 10;
/** Over a hip, a shoulder and the middle of the head. */
const [HIP, SHOULDER, HEAD] = [-19, -36, -44.6];

/** Glossary: what "seven-league boots" means. On the sign it says seven to the castle, and that is one leap for her. The dog leaps as well, and gets one paw further. */
export const oneStepAhead: MakeOwnPage = (look) => {
  const { wash, edge, soft, dark, white, inked, round, limb, inside, ground, grass, lantern, pale, near, behind, skinOf, hairOf, head, warmEdge } = workday(look);
  const own = skinOf("brown");
  const hair = hairOf([62, 44, 44]);
  const [boot, bootDark, sole] = [wash([204, 62, 52], 0.98), wash([158, 44, 42], 0.98), wash([92, 66, 52], 0.98)];
  const [coat, coatDark, scarf] = [wash([232, 176, 84], 0.96), wash([196, 138, 62], 0.96), wash([92, 134, 142], 0.98)];
  const [ribbon, lips] = [wash([246, 214, 126], 0.98), wash([150, 58, 50], 0.98)];
  const breeches = wash([92, 104, 128], 0.98);
  const [pack, packDark, roll, wood, woodDark, tin] = [wash([150, 108, 78], 0.96), wash([116, 82, 62], 0.96), wash([150, 168, 116], 0.96), wash([190, 148, 104], 0.96), wash([150, 112, 78], 0.96), wash([170, 176, 184], 0.96)];
  const [coatOfDog, patch] = [wash([240, 226, 202], 0.98), wash([176, 118, 76], 0.96)];

  /** A red boot with its sole at 0, 0, its toe to the left (-1) or to the right (1). */
  const redBoot = (g: Pen, toe: number) => {
    const [left, right] = [4 + 5.6 * Math.max(0, -toe), 4 + 5.6 * Math.max(0, toe)];
    const shape = `M-3.7 -11H3.7L3.9 -6Q${right} -5.4 ${right} .2H${-left}Q${-left} -5.4 -3.9 -6Z`;
    inked(g, boot, shape);
    line(g, sole, 1.7, `M${-left + 0.6} .5H${right - 0.6}`);
    inked(g, bootDark, "M-4.9 -13.4Q0 -12 4.9 -13.4L4.3 -9.2Q0 -7.8 -4.3 -9.2Z", 0.8);
    round(g, wash([240, 200, 110], 0.98), 0, -5.6, 1.5, 1.5, 0, 0.6);
  };
  /** One leg in its boot: from the hip to where the boot is, and how that is turned. */
  const leg = (g: Pen, hip: Place, [fx, fy]: Place, turn: number, toe: number) => {
    const top: Place = [fx + 10 * Math.sin(turn), fy - 10 * Math.cos(turn)];
    limb(g, breeches, 6.4, `M${hip.join(" ")}L${top.join(" ")}`);
    at(g, fx, fy, turn, 1, () => redBoot(g, toe));
  };
  /** The dotted line behind her, along the places of `on` from 0 to `until`. */
  const dotted = (g: Pen, on: (k: number) => Place, until: number, alpha: number) => {
    if (alpha < 0.02 || until < 0.02) return;
    g.save();
    g.globalAlpha = alpha;
    g.setLineDash([2.9, 3.9]);
    line(g, boot, 1.3, `M${Array.from({ length: 25 }, (_, i) => on((until * i) / 24).map((n) => n.toFixed(2)).join(" ")).join("L")}`);
    g.restore();
  };
  /** What flies up where somebody comes down. */
  const dust = (g: Pen, x: number, y: number, size: number, age: number) => {
    if (age <= 0 || age >= 1) return;
    g.globalAlpha = 0.8 * (1 - age);
    for (const [dx, dy, wide] of [[-13, -2, 4.4], [-8, -5, 3], [9, -5, 3.2], [14, -2, 4.6]] as const) round(g, white, x + dx * size * (0.7 + 0.9 * age), y + dy * size * (0.6 + 1.2 * age), wide * size * (0.6 + 0.6 * age), wide * size * 0.7 * (0.6 + 0.6 * age), 0, 0.6);
    g.globalAlpha = 1;
  };

  /** The dog, its paws at 0, 0. It looks to the left; `stands` is 0 while it sits, `air` how far it is stretched in a leap, `paw` how far it puts one forward and `down` how far it looks at it. */
  const dog = (g: Pen, { stands, air, walks, paw, down, wags, open, ears, says }: { stands: number; air: number; walks: number; paw: number; down: number; wags: number; open: number; ears: number; says: number }) => {
    const as = (sits: number, up: number) => (sits + (up - sits) * stands).toFixed(2);
    limb(g, patch, 2.6, `M${as(12, 17)} ${as(-3, -14.6)}Q${as(19, 23)} ${as(-3 - 2 * wags, -16 - 2 * wags)} ${as(20.6, 24)} ${as(-9 - 3 * wags, -23 - 3 * wags)}`);
    // The far legs swing against the near ones.
    const step = 3 * walks;
    if (stands > 0.02) {
      limb(g, patch, 3, `M${as(8, 12.6)} ${as(-3, -9)}Q${as(7, 14.6)} ${as(-1.6, -5)} ${as(5, 12 - step + 7 * air)} ${as(-0.8, -0.8 - 1.4 * air)}`);
      limb(g, coatOfDog, 3, `M1 -9L${as(1, 0.6 + step - 6 * air)} ${as(-1, -0.8 - 3 * air)}`);
    }
    const body = `M${as(-3, -4)} ${as(0, -7)}L${as(-3, -4.6)} ${as(-10, -11)}C${as(-4, -5)} ${as(-18, -19)} ${as(2, 1)} ${as(-21, -20.4)} 6 ${as(-18, -18.8)}C13 ${as(-14, -18.8)} ${as(17, 19.4)} ${as(-7, -18)} ${as(15.4, 19.4)} ${as(-1.4, -12)}Q${as(14.6, 19)} ${as(0.6, -7)} ${as(11, 13)} ${as(0.6, -6.4)}L3 ${as(0.6, -6)}Z`;
    inked(g, coatOfDog, body);
    inside(g, body, () => fill(g, patch, `M${as(6, 7)} -21C${as(16, 18)} ${as(-16, -22)} ${as(19, 24)} ${as(-6, -12)} ${as(16, 20)} ${as(-2, -7)}C${as(11, 14)} ${as(-4, -8)} ${as(6, 8)} ${as(-11, -13)} ${as(6, 7)} -21Z`));
    // A hind leg: folded while it sits, and long in a leap.
    if (stands < 0.98) { g.globalAlpha = 1 - stands; line(g, soft, 0.7, "M6 .4C3 -4 6 -9 10.6 -8.6"); g.globalAlpha = 1; }
    if (stands < 0.3) round(g, coatOfDog, 4.4, -0.4, 3.6, 1.7, 0, 0.7);
    else limb(g, coatOfDog, 3.4, `M${as(9, 15.4)} ${as(-2, -10)}Q${as(8, 18.4)} ${as(-1, -5)} ${as(4.4, 15.4 + step + 8 * air)} ${as(-0.6, -0.8 - 0.6 * air)}l-1.8 .2`);
    limb(g, coatOfDog, 3.2, `M1.6 -10L${1.6 - (step + 5 * air) * stands} ${-1 - 3 * air}l-2 .3`);
    // It tries it as well. One step.
    limb(g, coatOfDog, 3.2, `M-1.6 -11Q${-3.4 - 3 * paw - 4 * air} -6 ${-2.6 - 5.4 * paw - 7 * air + step * stands} ${-1 - 5 * air - 3.4 * Math.sin(Math.PI * Math.min(1, paw))}l-1.8 .3`);
    at(g, -2.6 - 3 * stands, -21 + 0.6 * stands, 0.06 - 0.5 * down, 1, () => {
      inked(g, patch, `M2.6 -4.6Q8.6 ${-6 - 2 * ears} 8.6 ${1 - 3 * ears}Q8 ${5 - 4 * ears} 5.4 ${4.4 - 3 * ears}Q2.6 1 1.6 -3Z`, 0.8);
      inked(g, coatOfDog, "M5.4 0C6 -5.6 1.4 -7.6 -2 -6.6C-5 -5.8 -6 -3.4 -6.6 -1.6L-11 -.4Q-13 .6 -12.4 2.6Q-11.6 4.8 -8 4.8C-2 6.4 4.6 5.4 5.4 0Z");
      inked(g, patch, `M-1 -6.4Q-6 ${-9 - 3 * ears} -7 ${-4 - 3 * ears}Q-6.8 ${-0.6 - 3 * ears} -4.8 -1.4Q-3 -3.4 -1 -6.4Z`, 0.8);
      oval(g, dark, -12, 0.6, 1.5, 1.2);
      if (says > 0.05) inked(g, lips, `M-10.6 3Q-8.6 4.2 -6.2 2.6Q-6.4 ${3 + 3.6 * says} -8.4 ${3.4 + 3.6 * says}Q-10.2 ${3 + 3 * says} -10.6 3Z`, 0.6);
      else line(g, dark, 0.7, "M-11 3Q-8.6 4.2 -6.6 2.8");
      if (open > 0.3) { oval(g, dark, -3, -1.6, 1.2, 1.4 * open); oval(g, white, -3.3, -2.1, 0.4); } else line(g, dark, 0.8, "M-4.4 -1.2q1.4 -1.4 2.8 0");
    });
    // Its own luggage.
    at(g, -2 * stands, 0.6 * stands, 0, 1, () => {
      line(g, edge, 3.2, "M-4.6 -14.6Q-1 -11 4.6 -13.6");
      line(g, boot, 1.8, "M-4.6 -14.6Q-1 -11 4.6 -13.6");
      inked(g, boot, "M-3.8 -13.4L-1.6 -6.4L1.6 -12.2Z", 0.7);
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The castle on its hill, seven leagues from here.
          fill(g, pale, "M-330 0V-16Q-250 -20 -200 -30Q-150 -38 -104 -33Q-70 -28 -40 -15Q40 -20 130 -14Q190 -12 230 -16V0Z");
          fill(g, near, "M-176 -33V-46H-173V-44H-170V-46H-167V-43H-162V-58H-164V-61H-160V-59H-157V-61H-154V-59H-151V-61H-147V-58H-149V-45H-143V-48H-140V-46H-137V-48H-134V-34.6Q-156 -37 -176 -33ZM-156 -61V-70L-148 -67.6L-155 -65.4V-61Z");
          fill(g, near, "M-330 0V-6Q-240 -12 -160 -10Q-70 -4 -20 -5Q90 -9 230 -6V0Z");
          // Firs, a farm and a mill lie between.
          for (const [x, high] of [[-86, 13], [-78, 17], [-69, 12], [14, 12], [22, 15]] as const) fill(g, near, `M${x - 4.6} -4L${x} ${-4 - high}L${x + 4.6} -4Z`);
          fill(g, near, "M-6 -4V-11L-9 -10.6L-1 -17L7 -10.6L4 -11V-4Z");
          fill(g, near, "M-41 -4L-39 -15Q-36 -18 -33 -15L-31 -4Z");
        });
        ground(g);
        for (const [x, wide, seed] of [[-60, 12, 5], [26, 10, 3], [176, 13, 8]] as const) grass(g, x, 0.6, wide, seed);
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          for (let i = 0; i < 4; i++) at(g, -36, -15, (t / 60) * TAU * 3 + (i * TAU) / 4, 1, () => fill(g, near, "M-.4 0L-.6 -7.4H1.6L.4 0Z"));
        });

        const goes = (from: number, long: number) => smooth((since - from) / long);
        const during = (from: number, to: number, long = 0.4) => goes(from, long) * (1 - goes(to, long));
        /** Her two leaps, each from 0 to 1. The one to the castle goes on after the second at which everything begins again. */
        const [away, home] = [Math.min(1, ((since + 20 - LEAVES) % 20) / LEAP), Math.max(0, Math.min(1, (since - RETURNS) / LEAP))];
        const isAway = since < RETURNS || since >= LEAVES;
        const self = isAway ? smooth(away) : 1 - smooth(home);
        const leaps = isAway ? away : home;
        const flies = smooth(Math.min(leaps, 1 - leaps) / 0.2);
        /** The place and the size of somebody who has come so far. A leap goes over everything that lies between. */
        const whereIs = (k: number): readonly [x: number, y: number, size: number] => [HERE + (THERE[0] - HERE) * k, THERE[1] * k - 4 * HIGH * k * (1 - k), 1 + (SMALL - 1) * k];
        const behindHer = (k: number): Place => { const [bx, by, small] = whereIs(k); return [bx, by - 7 * small]; };
        /** She looks to where she wants to go, and after that to where she came from. */
        const turned = -1 + 2 * goes(1.9, 0.5) - 2 * goes(LEAVES - 0.7, 0.45);
        const [lands, isBack] = [LEAVES + LEAP - 20, RETURNS + LEAP];
        const bends = Math.max(during(lands - 0.1, lands + 0.12, 0.2), during(RETURNS - 0.4, RETURNS - 0.1, 0.24), during(isBack - 0.1, isBack + 0.12, 0.2), during(LEAVES - 0.4, LEAVES - 0.1, 0.24));
        const waves = during(2.4, 8.6);
        const cheers = during(DOG_LEAPS + 0.3, 8.2);
        const pats = during(16.6, LEAVES - 0.9);

        // The sign: seven, and the castle.
        inked(g, woodDark, `M${POST - 2.4} .8L${POST - 2} -86H${POST + 2}L${POST + 2.4} .8Z`);
        line(g, edge, 2.6, `M${POST + 2} -63.6H${POST + 14}`);
        line(g, woodDark, 1.2, `M${POST + 2} -63.6H${POST + 14}`);
        lantern(g, POST + 12, -44.4, false);
        const board = `M${POST + 8} -83.4L${POST - 40} -82.4L${POST - 49} -74.4L${POST - 40} -66.6L${POST + 8} -67.4Z`;
        inked(g, wood, board);
        line(g, soft, 0.6, `M${POST - 38} -79.4H${POST - 26}M${POST - 4} -70H${POST + 5}M${POST - 6} -80.6H${POST + 6}`);
        line(g, dark, 2.2, `M${POST - 12} -79.4H${POST - 4}L${POST - 9} -70.4`);
        fill(g, dark, `M${POST - 37} -70.4V-77H${POST - 35}V-75.6H${POST - 33.4}V-77H${POST - 31.6}V-75.6H${POST - 30}V-80.6H${POST - 28}V-79.2H${POST - 26.4}V-80.6H${POST - 24.4}V-79.2H${POST - 22.8}V-80.6H${POST - 20.8}V-70.4H${POST - 24}V-73.4Q${POST - 25.4} -75.4 ${POST - 26.8} -73.4V-70.4Z`);

        // The way she has come.
        const fades = (from: number) => 1 - goes(from, 0.9);
        dotted(g, isAway ? behindHer : (k) => behindHer(1 - k), Math.max(0, (isAway ? self : 1 - self) - 0.1 * flies), 0.85 * (isAway ? (since < 10 ? fades(lands + 0.4) : since < LEAVES ? 0 : 1) : fades(isBack + 0.3)));
        const leapsToo = Math.max(0, Math.min(1, (since - DOG_LEAPS) / SMALL_LEAP));
        const dogIs = (k: number): Place => [DOG + FROM + (TO - FROM) * k, -44 * k * (1 - k)];

        // It would come as well. It goes back for a run, and leaps as far as it can.
        const isUp = during(RUN_UP, 8.4, 0.5);
        const dances = during(isBack, isBack + 1.2, 0.25);
        const sad = during(9.4, RETURNS + 0.5, 0.6);
        const glad = during(isBack, LEAVES - 0.2, 0.3);
        // For a hand it comes nearer, and gives the hand its head.
        const comes = during(16.4, LEAVES - 1.1, 0.5);
        const [wayX, wayY] = since < DOG_LEAPS ? [DOG + FROM * goes(RUN_UP + 0.5, 1.4), 0] : since < 10 ? dogIs(leapsToo) : [DOG + TO * (1 - goes(isBack, 0.6)) + CLOSER * comes, 0];
        const air = Math.sin(Math.PI * leapsToo);
        const bounces = 5 * dances * Math.abs(Math.sin((since - isBack) * 7)) + 1.6 * Math.sin(Math.PI * comes) * goes(LEAVES - 1.2, 0.1);
        const wriggles = during(RUN_UP + 1.7, DOG_LEAPS - 0.2, 0.2);
        const walks = since < 6 ? Math.sin(since * 13) * during(RUN_UP + 0.5, RUN_UP + 1.6, 0.3) : 0;
        const theDog = () => at(g, wayX + 0.9 * wriggles * Math.sin(since * 22), 0.4 + wayY - bounces, 0.34 * Math.cos(Math.PI * leapsToo) * smooth(air * 2.4), 1.06, () => dog(g, {
          stands: isUp, air, walks, paw: sad, down: 0.9 * sad - 0.34 * Math.max(during(LEAVES - 20, 2.4), goes(LEAVES, 0.3), glad) * (1 - pats) + 0.62 * pats - 0.2 * air, wags: (0.3 + 0.8 * Math.max(glad, wriggles)) * often(Math.max(glad, wriggles) > 0.2 ? 130 : 26) * (1 - 0.8 * sad),
          open: blinks(t, 5.2) * blinks(t, 14.6) * (1 - 0.9 * pats), ears: Math.max(goes(LEAVES, 0.3), 1 - goes(2, 0.6), air, 0.8 * during(6.6, 8.6), dances), says: Math.max(0.9 * air, 0.7 * during(6.6, 8.6), 0.8 * glad),
        }));
        // As long as a hand is on its head it is behind that.
        const isPatted = since > 16.3 && since < LEAVES - 0.62;

        const [x, y, size] = whereIs(self);
        const lean = 0.24 * turned * flies + 0.13 * pats;
        const breath = 0.4 * often(14);
        /** She stands on her own two feet, but they do not like to stand. */
        const taps = 0.34 * Math.max(0, Math.sin(since * 11)) * during(9.8, RETURNS - 0.8, 0.2);
        // The rucksack is higher than whoever carries it. It is behind them, whichever way they look.
        const sinks = 4 * bends;
        at(g, x, y + sinks * size, lean, size, () => {
          at(g, -turned * (9.4 + 5 * flies), -7 * flies + 2.4 * flies * often(60), -0.34 * turned * flies, 1, () => {
            const bag = `M-9.6 -20C-11 -34 -9.6 -47 -6 -50Q0 -52 6 -50C9.6 -47 11 -34 9.6 -20Q0 -16.6 -9.6 -20Z`;
            limb(g, wash([190, 150, 104], 0.96), 1.2, `M${-turned * 7} -27q${-turned * 4} 1 ${-turned * 3.6} 5`);
            round(g, tin, -turned * 10.8 + 0.6 * often(17), -19, 4.2, 4.4, 0, 0.8);
            inked(g, pack, bag);
            inside(g, bag, () => fill(g, packDark, "M4 -52C8 -40 8 -28 5 -16H12V-52Z"));
            inked(g, pack, "M-8 -44Q0 -40 8 -44L7.4 -37Q0 -33.6 -7.4 -37Z", 0.7);
            line(g, soft, 0.8, "M-3 -36V-31M3 -36V-31");
            round(g, roll, 0, -54, 11, 4.4);
            for (const dx of [-5, 5]) line(g, packDark, 1.4, `M${dx} -58Q${dx + 1.6} -54 ${dx} -50`);
          });
        });

        // One foot before her and one behind, as far as they go.
        at(g, x, y, lean, size, () => {
          const front = turned < 0 ? -1 : 1;
          for (const side of [-front, front]) {
            const isFront = side === front;
            const foot: Place = [side * 4.4 + flies * front * (isFront ? 11 : -11), flies * (isFront ? -9 : -11)];
            leg(g, [side * 3.4, HIP + sinks], foot, flies * front * (isFront ? -0.62 : 1) - (side > 0 ? turned * taps : 0), turned);
          }
        });

        if (isPatted) theDog();
        at(g, x, y + sinks * size, lean, size, () => {
          const arm = (side: number, colour: string) => {
            const strap: Place = [side * 5.2 - turned * 1.6, -23.8 + breath];
            const out: Place = [side * 21, SHOULDER - 4 - 2 * often(50, side)];
            const waved: Place = [19 + 3 * often(75), -50 - often(75)];
            const up: Place = [side * 17, -53 - 1.6 * often(90)];
            // Between its ears, from her shoulder on, however she leans.
            const [dx, dy] = [wayX - 3 + 1.5 * often(54) - x, -29.4 - 0.5 * often(54) - 9 * pats * (1 - pats) * 4 - y];
            const onDog: Place = [dx * Math.cos(lean) + dy * Math.sin(lean), dy * Math.cos(lean) - dx * Math.sin(lean)];
            const isRight = side > 0 ? 1 : 0;
            const wish = mix(mix(mix(mix(strap, waved, isRight * waves), up, cheers), onDog, isRight * pats), out, flies);
            const from: Place = [side * (6.6 + 1.2 * isRight * pats), SHOULDER + 2.6 + 1.2 * isRight * pats + breath];
            const [hx, hy] = reachOf(from, wish, UPPER * 2);
            limb(g, colour, 4.6, `M${from}L${elbow(from, [hx, hy], UPPER, [side * 0.6, 1])}L${hx} ${hy}`);
            round(g, own.skin, hx, hy, 2.6, 2.5);
          };
          arm(-turned > 0 ? 1 : -1, coatDark);
          const jacket = `M-8 ${SHOULDER + 1 + breath}Q0 ${SHOULDER - 3 + breath} 8 ${SHOULDER + 1 + breath}C10 -28 10.4 -22 10.6 -15.6Q5 -13.6 0 -14.4Q-5 -13.6 -10.6 -15.6C-10.4 -22 -10 -28 -8 ${SHOULDER + 1 + breath}Z`;
          inked(g, coat, jacket);
          inside(g, jacket, () => { fill(g, coatDark, "M6 -38C8 -28 7.4 -20 6.4 -12H12V-38Z"); line(g, soft, 0.7, "M0 -32V-14"); });
          for (const side of [-1, 1]) line(g, packDark, 2, `M${side * 5.4 - turned} ${SHOULDER}Q${side * 6.4 - turned * 1.4} -30 ${side * 5 - turned * 3} -24`);
          arm(-turned > 0 ? -1 : 1, coat);
          // A scarf, whose end tells how fast that was.
          limb(g, scarf, 2.8, `M${-turned * 4} ${SHOULDER - 0.6}Q${-turned * (8 + 4 * flies)} ${SHOULDER + 2 - 3 * flies} ${-turned * (8 + 9 * flies)} ${SHOULDER + 8 - 10 * flies + 0.6 * often(16)}`);
          at(g, 0, HEAD + breath, -lean * 0.7 + 0.03 * often(9), 1, () => {
            // Hair like a cloud, one cloud, and a ribbon that keeps it out of the eyes.
            const cloud = "M-9 5C-15.6 4 -16.4 -4 -13.4 -8.6C-11.4 -15.4 -5 -17.6 0 -17.4C5 -17.6 11.4 -15.4 13.4 -8.6C16.4 -4 15.6 4 9 5Z";
            const shifted = -turned * 1.6;
            at(g, shifted, 0, 0, 1, () => { fill(g, look.ground, cloud); inked(g, hair, cloud); });
            const { x: mx, mouth } = head(g, own, hair, { turn: 0.72 * turned, down: 0.3 + 1.2 * pats - 0.2 * flies, open: blinks(t, 8.4) * blinks(t, 16), lift: 0.6 + 0.9 * Math.max(flies, cheers), smile: 1.1 - 0.7 * during(9.6, RETURNS - 0.4), blush: 0.2, r: 1.5 });
            const laughs = Math.max(flies, cheers);
            if (laughs > 0.1) inked(g, lips, `M${mx - 3} ${mouth - 0.8}Q${mx} ${mouth + 0.4} ${mx + 3} ${mouth - 0.8}Q${mx + 2.4} ${mouth - 0.8 + 4.6 * laughs} ${mx} ${mouth - 0.6 + 4.8 * laughs}Q${mx - 2.4} ${mouth - 0.8 + 4.6 * laughs} ${mx - 3} ${mouth - 0.8}Z`, 0.6);
            fill(g, hair, "M-9.4 -2C-10.6 -10 -5 -12.4 0 -12.4C5 -12.4 10.6 -10 9.4 -2Q8 -6.4 4 -7.2Q0 -7.8 -4 -7.2Q-8 -6.4 -9.4 -2Z");
            line(g, edge, 4, "M-9.6 -5.6Q0 -11 9.6 -5.6");
            line(g, ribbon, 2.6, "M-9.6 -5.6Q0 -11 9.6 -5.6");
            warmEdge(g, 1, 13.4, 12.6, -5);
          });
        });

        dust(g, THERE[0], THERE[1], SMALL, (since - lands + 0.1) / 0.9);
        dust(g, HERE, 0, 1, (since - isBack + 0.1) / 0.9);
        if (!isPatted) theDog();
      },
    },
  };
};
