import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { quietRoom } from "./quietRoom";
import { lineByLine, volumes } from "./volumes";

/** The fold of the largest book of the house, how wide each of its pages is, how high they lie, and how its far edge lies to its near one. */
const [FOLD, PAGE, HIGH, DEPTH] = [106, 84, -9, [16, -17] as Place];
/** Second by second of every twenty: where the badger is, how far it has sat down, and the way it looks, from -1, to the left, to 1. */
const badger = waypoints([[2.1, 166, 0], [3, 170, 0], [3.5, 170, 0], [4.3, 163, 0], [5, 162, 1], [10.6, 162, 1], [11.1, 160, 0], [13.7, 40, 0], [14.5, 38, 0], [15.3, 46, 0], [20, 152, 0], [22.1, 166, 0]]);
const looks = waypoints([[3.35, 1, 0], [3.6, -1, 0], [14.6, -1, 0], [14.85, 1, 0]]);
/** How large it is. */
const SIZE = 1.2;

/** A page so and so long from its fold to where somebody has it over the shoulder: the places between which a curve goes from the one to the other. It `leaves` the fold at that angle, to the left as long as there is enough of it, and comes up behind whoever pulls. */
const drag = (from: Place, to: Place, long: number, leaves: number): readonly [Place, Place] => {
  const pulls = (h: number): readonly [Place, Place] => [[from[0] + h * Math.cos(leaves), from[1] - h * Math.sin(leaves)], [to[0] - 0.86 * h, to[1] + 0.5 * h * smooth((from[1] - to[1]) / 30)]];
  let [low, high] = [0, 90];
  for (let i = 0; i < 12; i++) {
    const h = (low + high) / 2;
    const [c, d] = pulls(h);
    let [far, was] = [0, from];
    for (let n = 1; n <= 14; n++) {
      const k = n / 14;
      const now = [0, 1].map((e) => from[e] * (1 - k) ** 3 + 3 * c[e] * k * (1 - k) ** 2 + 3 * d[e] * k * k * (1 - k) + to[e] * k ** 3) as [number, number];
      far += Math.hypot(now[0] - was[0], now[1] - was[1]);
      was = now;
    }
    if (far > long) high = h; else low = h;
  }
  return pulls(low);
};

/** One topic: the largest book of the house lies on the floor, and to turn a page of it one takes that over the shoulder like a carpet and goes across, in slippers. Then one has to sit down. */
export const pageOnFoot: MakeOwnPage = (look) => {
  const room = quietRoom(look);
  const { ink, light, wash, rim, soft, inked, round, pipe, reach, inside, floor, shine, glass, white, paper, edge, dark, mouthInk, pick, dusk, pale, near, warm, burns, behind } = room;
  const { writing } = volumes(room);
  const [fur, furDark] = [pick("#8d8a90", "#75727c"), pick("#3f3a42", "#4a4650")];
  const [gown, gownDark] = [wash([74, 104, 138]), wash([56, 82, 114])];
  const slipper = wash([186, 90, 78]);
  const PANE = "M-104 -30V-84Q-104 -108 -88 -112Q-72 -108 -72 -84V-30Z";

  /** The two pages that lie, each thicker or thinner by turns, and what is written on them as one sees it from here. */
  const lying = (g: Pen) => {
    const [dx, dy] = DEPTH;
    inked(g, wash(ink.oxblood), `M${FOLD - PAGE - 5} .2V-2.4H${FOLD + PAGE + 5}V.2ZM${FOLD - PAGE - 5} -2.4L${FOLD - PAGE - 5 + dx} ${dy - 1}H${FOLD + PAGE + 5 + dx}L${FOLD + PAGE + 5} -2.4Z`, 0.9);
    for (const side of [-1, 1]) {
      const end = FOLD + side * PAGE;
      const top = `Q${FOLD + side * PAGE * 0.4} ${HIGH - 5} ${end} ${HIGH}`;
      const page = `M${FOLD} ${HIGH + 2}${top}L${end + dx} ${HIGH + dy}Q${FOLD + side * PAGE * 0.4 + dx} ${HIGH - 5 + dy} ${FOLD + dx} ${HIGH + 2 + dy}Z`;
      inked(g, paper, page, 0.8);
      inside(g, page, () => at(g, side < 0 ? end : FOLD, HIGH - 1, 0, 1, () => { g.transform(1, 0, dx / dy, 1, 0, 0); writing(g, 14, -12.6, PAGE - 24, 4, 3.5, side < 0 ? 5 : 19, 1.3); if (side < 0) fill(g, wash(ink.oxblood, 0.8), "M6 -14.4H12V-7.6H6Z"); }));
      inked(g, edge, `M${FOLD} ${HIGH + 2}${top}V-2.4H${FOLD}Z`, 0.8);
      line(g, soft, 0.45, `M${FOLD + side * 3} -5.6Q${FOLD + side * PAGE * 0.4} -9 ${end - side} -5.2M${FOLD + side * 3} -4Q${FOLD + side * PAGE * 0.4} -6 ${end - side} -3.8`);
    }
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // A hall like a church, arch behind arch, and the window at its end.
          fill(g, light ? "#fdfdfb" : "#141826", PANE);
          dusk(g, PANE, [-112, -30]);
          const arch = (half: number, foot: number) => `M${-88 - half} ${foot}V${-54 - half * 0.2}Q${-88 - half} ${-74 - half * 0.74} -88 ${-86 - half * 0.86}Q${-88 + half} ${-74 - half * 0.74} ${-88 + half} ${-54 - half * 0.2}V${foot}Z`;
          for (const [i, half] of [26, 46, 74, 112].entries()) { g.fillStyle = i % 2 ? pale : near; const foot = -16 + i * 5; g.globalAlpha = i === 0 ? 0.8 : 1; g.fill(new Path2D(`${arch(half + 6 + i * 3, foot)}${arch(half, foot)}`), "evenodd"); g.globalAlpha = 1; }
          line(g, near, 2.4, PANE);
          line(g, near, 1.2, "M-88 -112V-30M-104 -84L-88 -96L-72 -84M-104 -64H-72M-104 -47H-72");
          fill(g, pale, "M-118 -18L-206 2H30L-58 -18Z");
        }, [-250, 38]);
        floor(g, "tiles");
        // A lamp on the margin.
        const [x, y] = [0, 0];
        at(g, 2, -1.6, 0, 1.34, () => {
          shine(g, x, y - 12, 44, y + 1);
          inked(g, wash(ink.brass, 0.95, 0.82), `M${x - 8} ${y + 1}Q${x - 8} ${y - 3} ${x} ${y - 3}Q${x + 8} ${y - 3} ${x + 8} ${y + 1}Z`, 0.8);
          inked(g, glass(light ? "#f6f8f8" : "#fff", "#ffe2a0"), `M${x - 4} ${y - 3}Q${x - 8} ${y - 12} ${x - 3} ${y - 24}H${x + 3}Q${x + 8} ${y - 12} ${x + 4} ${y - 3}Z`, 0.9);
          if (burns) fill(g, light ? "#f0a040" : "#ffb648", `M${x} ${y - 5}Q${x - 3} ${y - 9} ${x} ${y - 15}Q${x + 3} ${y - 9} ${x} ${y - 5}Z`);
        });
        lying(g);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          // The light of that window goes over the stone floor.
          const x = -88 + 22 * often(1);
          fill(g, warm ? `rgba(255,176,120,${0.4 * warm})` : light ? "rgba(255,218,140,.5)" : "rgba(160,184,232,.16)", `M${x - 9} -15.6H${x + 9}L${x + 24} -3H${x - 24}Z`);
        }, [-250, 38]);

        const own = s < 2.1 ? s + 20 : s;
        const [x, sits] = badger(own);
        const [way] = looks(s);
        const [was] = badger(own - 0.1);
        const speed = Math.min(1, Math.abs(x - was) / 0.9);
        const steps = x / 5.6;
        const ground = HIGH - 8.6;
        /** It pulls from the one end to the other, bends down for the edge and to lay it down, gets its breath back, and reads. */
        const pulls = s < 10 ? 1 - smooth((s - 2.1) / 0.5) : smooth((s - 14.9) / 0.5);
        const bends = momentOf(s, [2.5], 0.8, 0.4) + momentOf(s, [13.8], 0.9, 0.4);
        const pants = smooth((s - 3.4) / 0.6) * (1 - smooth((s - 7.4) / 1));
        const reads = smooth((s - 7.6) / 0.6) * (1 - smooth((s - 10.4) / 0.4));
        const wipes = momentOf(s, [5.3], 1.7, 0.4);
        const puffs = 0.5 + 0.5 * Math.sin(s * TAU * 0.9);

        // ── The badger, in pieces, for the page lies over its shoulder ──
        const lean = 0.42 * pulls + 0.75 * bends + 0.06 * smooth((s - 1.6) / 0.6) * (1 - smooth((s - 14) / 0.6)) + 0.1 * pants * puffs * sits + 0.14 * reads;
        const bob = 1.1 * speed * Math.abs(Math.sin(steps));
        const hip: Place = [-3 * sits, -12.5 + 9 * sits - bob];
        const from = ([a, b]: Place): Place => [hip[0] + a * Math.cos(lean) - b * Math.sin(lean), hip[1] + a * Math.sin(lean) + b * Math.cos(lean)];
        const shoulder = from([1, -21]);
        const onPage = ([a, b]: Place): Place => [x + SIZE * way * a, ground + SIZE * b];

        // ── The page, always as long as it is ──
        const isOff = s < 10 ? 1 - smooth((s - 2.95) / 0.4) : smooth((s - 14.05) / 0.35);
        const base: Place = [FOLD, HIGH + 1];
        const over = onPage([shoulder[0] + 1, shoulder[1] - 5]);
        const tip: Place = s < 10 ? mix(over, [FOLD + PAGE - 2, HIGH - 2], smooth((s - 2.1) / 0.8)) : mix([FOLD - PAGE + 2, HIGH - 2], over, smooth((s - 14.35) / 0.8));
        const [dx, dy] = DEPTH;
        if (isOff > 0) {
          const tight = pulls * (0.5 + 0.5 * Math.sin(steps * 2));
          // The further it is pulled, the more of its underside one sees: its far corner comes after the near one.
          const lags = pulls * smooth((over[0] - 78) / 44);
          const aslant: Place = mix(DEPTH, [-9, -15], lags);
          const nearBase = base;
          const nearTip: Place = [tip[0] - aslant[0] * 0.5 * pulls, tip[1] - aslant[1] * 0.45 * pulls];
          const [farBase, farTip]: readonly Place[] = [[base[0] + dx, base[1] + dy], [nearTip[0] + aslant[0], nearTip[1] + aslant[1]]];
          const across = smooth((nearTip[0] - FOLD - 6) / 76);
          const leaves = Math.PI * (1 - across) + 0.62 * across;
          // Its far edge hangs through as much as the near one.
          const long = PAGE - 2 - 1.4 * tight;
          const apart = (from: Place, to: Place) => Math.hypot(to[0] - from[0], to[1] - from[1]);
          const farLong = Math.min(long, (apart(farBase, farTip) * long) / apart(nearBase, nearTip));
          const [[a, b], [c, d]] = [drag(nearBase, nearTip, long, leaves), drag(farBase, farTip, farLong, leaves)];
          g.globalAlpha = isOff;
          inked(g, paper, `M${nearBase}C${a} ${b} ${nearTip}L${farTip}C${d} ${c} ${farBase}Z`, 1);
          // What is written on it, line beside line.
          const words = [0.28, 0.5, 0.72].flatMap((share, row) => {
            const [p0, p1, p2, p3] = [[nearBase, farBase], [a, c], [b, d], [nearTip, farTip]].map(([near2, far2]) => mix(near2, far2, share));
            const on = (k: number) => mix(mix(mix(p0, p1, k), mix(p1, p2, k), k), mix(mix(p1, p2, k), mix(p2, p3, k), k), k);
            return [0.12, 0.26, 0.41, 0.54, 0.7].slice(0, 5 - (row % 2)).map((from, i) => { const k = from + 0.02 * ((i + row) % 3); return `M${on(k)}L${on(k + 0.05)}L${on(k + 0.1)}`; });
          });
          line(g, room.written, 1.2, words.join(""));
          g.globalAlpha = 1;
        }

        const paw = (to: Place, side: 1 | -1, colour: string) => {
          const at2 = from([side < 0 ? 3 : -1, -19]);
          const [elbow, wrist] = reach({ from: at2, to, half: 10.6, bends: [-0.6, 1] });
          pipe(g, colour, 6, `M${at2}L${elbow}L${mix(elbow, wrist, 0.74)}`);
          round(g, furDark, wrist[0], wrist[1], 3.5, 3.3, 0, 0.8);
        };
        const local = ([px, py]: Place): Place => [(px - x) / (SIZE * (way || 1)), (py - ground) / SIZE];
        const holds = Math.max(pulls, s < 10 ? 1 - smooth((s - 3) / 0.4) : smooth((s - 13.9) / 0.4));
        const swing = 5 * Math.sin(steps) * speed;
        const knee: Place = [11 * sits + 1 + swing, hip[1] + 2 + 6 * (1 - sits)];
        const grip = pulls > 0.5 ? from([9.6, -13]) : local(tip);
        const text: Place = [17 - 5.6 * lineByLine(s - 7.6), -1.4];
        const nearPaw = mix(mix(mix(knee, text, reads), from([8, -31]), wipes), grip, holds);
        const farPaw = mix([knee[0] + 2 - 2 * swing, knee[1]], [grip[0] + 1.4, grip[1] - 4], holds);

        at(g, x, ground, 0, 1, () => {
          g.scale(SIZE * way, SIZE);
          paw(farPaw, -1, gownDark);
          for (const k of [0, 1]) {
            const phase = steps * (way < 0 ? -1 : 1) + k * Math.PI;
            const foot = mix([(k ? 2.6 : -2.6) - 5.4 * Math.sin(phase) * speed - 2 * pulls, -2.4 * Math.max(0, Math.cos(phase)) * speed], [16 + k * 2, -0.6], sits);
            pipe(g, furDark, 5.6, `M${hip[0] + (k ? 1.6 : -1.6)} ${hip[1] + 1}L${foot[0] - 5 * sits} ${foot[1] - 4 + sits}`);
            at(g, foot[0], foot[1], -1.1 * sits + (sits > 0.9 ? 0.16 * Math.sin(s * TAU * 0.4 + k * 2) * reads : 0), 1, () => {
              inked(g, slipper, "M-4.4 .4Q-5 -5 0 -5Q6.4 -5 7.4 .4Z", 0.8);
              round(g, white, 4, -4, 1.7, 1.7, 0, 0.6);
            });
          }
          // A dressing gown with a cord round it.
          const chest = 0.8 * pants * puffs;
          at(g, hip[0], hip[1], lean, 1, () => {
            inked(g, gown, `M-9 6Q-12.6 -10 -7 -20Q-4 -24.6 2 -24Q${9 + chest} -21 ${9.6 + chest} -8Q10 0 9 6Q0 9 -9 6Z`);
            line(g, soft, 0.9, "M4 -22Q8 -10 6.6 7");
            line(g, rim, 3, "M-10.4 -4Q0 -1 9.8 -4.4"); line(g, wash(ink.brass, 1, 0.86), 1.6, "M-10.4 -4Q0 -1 9.8 -4.4M6 -3L7.4 4M6 -3L10 3");
          });
          const neck = from([3.4, -23]);
          const nods = lean * 0.4 + 0.3 * reads - 0.3 * wipes * sits - 0.12 * pants * puffs;
          at(g, neck[0] + 1, neck[1] - 5.4, nods, 1.08, () => {
            // A long white face with a black stripe from the ear over the eye to the nose, and small ears.
            const gasps = pants * puffs + 0.4 * pulls * (0.5 + 0.5 * Math.sin(steps * 2));
            const face = "M-8.4 1C-9.4 -8 -4 -12 2.4 -10.6Q10.6 -8.6 18.6 -2.6Q21.4 -.4 19.4 2Q13 4.6 7 6.4Q-1 9.6 -5.6 7.4Q-8 5 -8.4 1Z";
            if (gasps > 0.1) inked(g, mouthInk, `M17 2.2L6 5.4L7 ${6.4 + 2.6 * gasps}Q13 ${6 + 3 * gasps} 16.6 ${3 + 1.6 * gasps}Z`, 0.7);
            inked(g, white, face, 1);
            inside(g, face, () => {
              fill(g, fur, "M-10 -12L-5.6 -11Q-3.4 -2 -5.6 9H-12Z");
              fill(g, furDark, "M-9 -9.6Q-2 -11.6 4.4 -8Q11 -4.6 17 -.6Q10 .6 5 -.6Q-2 -2.4 -8.6 -1.4Z");
            });
            line(g, rim, 1, face);
            inked(g, furDark, "M-7.8 -6.8Q-9.2 -13 -5 -13.2Q-1 -13 -1.2 -8.6Z", 0.9); line(g, white, 1.2, "M-7 -10.8Q-5.4 -12.6 -3 -11.2");
            const open = blinks(t, 8) * (1 - 0.75 * Math.max(pulls * (0.6 + 0.4 * Math.sin(steps * 2)), wipes));
            if (open < 0.3) line(g, white, 1.1, "M3.4 -4.8q2.2 1.4 4.2 .4");
            else { oval(g, white, 5.4, -4.9, 2, 2.2 * open); oval(g, dark, 5.9 + 0.4 * reads, -4.9 + 0.8 * reads, 1.2, 1.4 * open); }
            round(g, dark, 19.2, -1.4, 2.4, 2, 0.4, 0.6);
            if (gasps <= 0.1) line(g, dark, 0.9, `M17 2.4Q12 ${4.6 + 0.8 * reads * Math.sin(s * 11)} 9 3`);
          });
          // The page goes over the shoulder, and hangs down in front as far as both paws can hold it.
          if (pulls > 0.02) { g.globalAlpha = Math.min(1, pulls * 1.6); at(g, hip[0], hip[1], lean, 1, () => { inked(g, paper, "M-9 -21.6Q-4 -28 3 -27.4Q9.6 -26.4 11 -19L12.6 -9.6L2 -8L-.6 -17Q-2 -20.4 -7 -18.4Z", 1); }); g.globalAlpha = 1; }
          paw(nearPaw, 1, gown);
        });
        // Out of breath: what comes out of its mouth, and what it wipes off.
        if (pants > 0.1 && sits > 0.5) for (const k of [0, 1]) {
          const p = (s * 0.9 + k * 0.5) % 1;
          g.globalAlpha = pants * Math.sin(p * Math.PI) * 0.8;
          line(g, soft, 1.2, `M${x - 32 - 9 * p} ${ground - 36 + 3 * k}q-3 -2.4 -5 0t-5 0`);
          g.globalAlpha = 1;
        }
      },
    },
  };
};
