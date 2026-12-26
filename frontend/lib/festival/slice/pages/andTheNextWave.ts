import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { holidays } from "./holidays";

/** How far up the sand the water is, second by second of every twenty: an ordinary wave, and then a large one. */
const waterAt = waypoints([[0.5, 62, 0], [5, 196, 0], [7.4, 196, 0], [9.9, 112, 0], [10.3, 112, 0], [13.6, 196, 0], [17.4, 196, 0], [19.2, 96, 0], [19.8, 62, 0]]);
/** Where the first of the small ones is, and where the large one. */
const flockAt = waypoints([[4.6, 44, 0], [7, 116, 0], [7.8, 116, 0], [9.7, 52, 0], [12.2, 52, 0], [14.4, 112, 0], [16.8, 112, 0], [18.7, 44, 0]]);
const gullAt = waypoints([[4.8, 124, 0], [6.8, 162, 0], [8, 162, 0], [9.9, 96, 0], [12.3, 96, 0], [14.6, 158, 0], [18, 158, 0], [18.8, 130, 0], [19.5, 124, 0]]);
/** Which way they look, from which second on: 1 to the sea, -1 away from it. */
const FLOCK_TURNS = [[4.5, 1], [7.8, -1], [10, 1], [16.8, -1], [18.9, 1]] as const;
const GULL_TURNS = [[4.6, 1], [8, -1], [12.2, 1], [18, -1]] as const;
/** Foam lies flat and is soft all round: a wide tongue where it goes ahead, and a shallow bay where it stays behind. The line goes past these places in one bow after the other. This is the edge that runs up the sand, seen from where the water ends. */
const FOAM: readonly Place[] = [[30, -5], [22, -9.4], [13, -6.4], [5, -9.6], [-4, -6], [-11, -5], [-15, -0.6], [-8, 1.6], [4, 1.4], [10, -2.6], [18, -0.6], [25, -4.4]];
/** And this is the lip of the large wave, as high as it is itself (1). It hangs over in front. */
const LIP: readonly Place[] = [[47, 0.7], [33, 0.98], [18, 1.1], [0, 1.2], [-20, 1.18], [-34, 1], [-37, 0.72], [-27, 0.58], [-20, 0.8], [-10, 0.7], [-1, 0.94], [12, 0.84], [24, 0.96], [36, 0.76]];
/** The beach goes down to the water. */
const sandAt = (x: number) => -9 + 6 * smooth((x - 30) / 200);

/** Follow: the sanderlings run after the wave, and away from the next one. A young gull does exactly as they do, only it looks up a little later. The next one always comes. */
export const andTheNextWave: MakeOwnPage = (look) => {
  const kit = holidays(look);
  const { ink, light, wash, rim, soft, inked, round, inside, white, pick, dark, pale, near, behind } = kit;
  const wetSand = pick("#dcc698", "#3f4058");
  const [water, deep] = [pick("#bfe3ec", "#3a527e"), pick("#8fcbdc", "#2f4470")];
  const foam = pick("#ffffff", "#c3d0ec");
  /** Foam through which one sees the water. */
  const thin = pick("#cfeaf1", "#8ea0ca");
  const leg = pick("#4a4654", "#9698b4");
  const [grey, greyDark] = [pick("#b6bcc8", "#8289a4"), pick("#8c93a4", "#666d8a")];
  const [young, youngDark, foot] = [pick("#cfc3b4", "#9a94a0"), pick("#a0907e", "#746e80"), pick("#eeb39e", "#b98d90")];

  /** One of the small ones, 18 long, whose feet are at 0, 0 and which runs to the right. `steps` is how far its legs have come, `down` how far its bill is in the sand. */
  const sanderling = (g: Pen, steps: number, much: number, down: number) => {
    for (const late of [0, Math.PI]) { const s = Math.sin(steps + late) * much; line(g, leg, 1.1, `M${late ? 0.8 : -0.6} -5.6L${1.6 * s} -2.8L${4.4 * s} ${-1.4 * Math.max(0, Math.cos(steps + late)) * much}h1.4`); }
    at(g, 0, -5.4, 0.5 * down, 1, () => {
      const body = "M-9.4 -2Q-6 -8 1 -7.6Q6 -7 6.6 -3Q6 2.4 0 2.8Q-5 2.4 -9.4 -2Z";
      inked(g, white, body, 0.8);
      inside(g, body, () => { fill(g, grey, "M-11 -1Q-4 -2.6 3 -3Q7 -4 8 -9H-11Z"); line(g, greyDark, 0.8, "M-7.6 -2.6L-1 -4.6M-4.6 -2L1.6 -4.4"); });
      line(g, rim, 0.8, body);
      at(g, 5, -7, 0.3 * down, 1, () => { line(g, leg, 1.2, "M2.6 .4L8 1.4"); round(g, white, 0, 0, 3.5, 3.3, 0, 0.8); inside(g, "M-3.2 0A3.2 3 0 1 1 3.2 0Z", () => fill(g, grey, "M-4 -4H4V-1.2Q0 -.6 -4 .6Z")); oval(g, dark, 1.3, -0.4, 0.8); });
    });
  };
  /** What a wave leaves behind on a head. */
  const weed = (g: Pen) => {
    const green = wash([84, 140, 96], 0.94, 0.8);
    for (const d of ["M-9 -6Q-4 -11 2 -10T8 -8L11 1", "M-5 -9Q-10 -8 -11 0L-9.6 6", "M1 -10.4Q-4 -6 -3 0"]) { line(g, rim, 4, d); line(g, green, 2.5, d); }
  };
  /** The young gull, 50 long, and its feet, into which it still has to grow. */
  const gull = (g: Pen, steps: number, much: number, { down, wings, wet, open, puffs }: Record<"down" | "wings" | "wet" | "open" | "puffs", number>) => {
    for (const late of [Math.PI, 0]) {
      const s = Math.sin(steps + late) * much;
      const up = 5 * Math.max(0, Math.cos(steps + late)) * much;
      const [fx, fy] = [(late ? -1 : 3) + 10 * s, -up];
      line(g, rim, 3.8, `M${late ? -2 : 2} -17L${(late ? -1 : 4) + 4 * s} -9L${fx} ${fy - 1}`); line(g, foot, 2.2, `M${late ? -2 : 2} -17L${(late ? -1 : 4) + 4 * s} -9L${fx} ${fy - 1}`);
      at(g, fx, fy, 0.5 * (up / 5) * Math.sign(s || 1), 1, () => inked(g, foot, "M-3.4 .4L-1 -2.4L3 -2.6L10.4 -.8Q8.4 .2 9.6 1L5.6 .4L6 1.4Z", 0.8));
    }
    at(g, 0, -17, 0.3 * down, 1, () => {
      if (wings > 0.02) at(g, -2, -12, -0.4 - 0.5 * wings, 1, () => { g.scale(1, wings); inked(g, youngDark, "M8 4Q0 -20 -20 -26Q-18 -8 -8 6Z", 0.9); });
      // Wet through, everything hangs down from it in points.
      if (wet > 0.02) for (const [x, y, long] of [[-20, -1, 9], [-14, 2, 8], [-8, 4, 9], [-1, 5, 7], [6, 4, 8], [12, 1, 6]] as const) inked(g, x % 4 ? youngDark : young, `M${x - 3} ${y - 3}L${x - 1} ${y + long * wet}L${x + 3} ${y - 3}Z`, 0.7);
      const body = `M-27 -5Q-14 ${-20 - 2 * puffs} 2 ${-20 - 2 * puffs}Q${16 + 3 * puffs} -19 ${17 + 3 * puffs} -8Q${16 + 2 * puffs} 5 3 6.6Q-12 6 -27 -5Z`;
      inked(g, young, body, 1);
      inside(g, body, () => {
        oval(g, white, 6, 3, 13, 7);
        for (const [x, y] of [[-10, 0], [-3, 2], [5, -1], [11, -6], [0, -3], [8, 3]] as const) line(g, youngDark, 1, `M${x} ${y}q1.6 1.6 3.2 0`);
        if (wet > 0.02) { g.globalAlpha = 0.34 * wet; fill(g, youngDark, "M-30 -24H22V10H-30Z"); g.globalAlpha = 1; }
      });
      line(g, rim, 1, body);
      inked(g, dark, "M-25 -6L-34 -3.6L-24 -1.4Z", 0.7);
      at(g, 0, 0, -0.5 * wings - 0.24 * wet, 1, () => { inked(g, youngDark, "M7 -13Q-6 -17 -28 -5Q-14 3 1 0Q9 -4 7 -13Z", 0.9); line(g, young, 1.1, "M-17 -6.6q3 2.6 6 .6M-9 -9q3 2.6 6 .4M-11 -3.6q3 2.4 6 .4M-2 -11q2.6 2.2 5 .4M-3 -5q3 2 6 0"); });
      at(g, 13 + 4 * down, -21 + 9 * down, 0.7 * down, 1, () => {
        inked(g, young, "M-9 6Q-9 -2 -6 -5L5 2Q4 8 2 12Z", 0);
        line(g, rim, 1, "M-9.4 6Q-9 0 -7 -4M2.6 13Q4 9 5 5");
        inked(g, pick("#eab59a", "#b08a90"), "M6 -3.6Q12 -4 17 -1.6Q18.4 .6 16.6 1.8Q12 2.2 6 2.2Z", 0.8);
        fill(g, pick("#5a5460", "#4a4858"), "M12.6 -3.2Q16 -2.4 17 -1.6Q18.4 .6 16.6 1.8L12.6 2.1Z");
        round(g, young, 0, -1, 9.2, 8.6, 0, 1);
        for (const [x, y] of [[-5, -5], [-2, -7], [-6, -1]] as const) line(g, youngDark, 1, `M${x} ${y}q1.4 1.2 2.6 0`);
        if (wet > 0.02) { for (const [x, y, dx] of [[-7, 4, -3], [-4, 7, -1.6], [-8.6, 0, -4]] as const) inked(g, young, `M${x - 1} ${y - 2.6}L${x + dx * wet} ${y + 4 * wet}L${x + 2.4} ${y - 1}Z`, 0.7); }
        if (open < 0.3) line(g, dark, 1.1, "M1 -1.6q2 1.4 4 0"); else { oval(g, white, 2.8, -2, 3.2); oval(g, dark, 3.5 - 0.4 * down, -1.8 + 0.5 * down, 2.2); oval(g, "#ffffff", 4.2, -2.7, 0.7); }
        line(g, youngDark, 1.3, `M.6 ${-5.6 - 0.6 * puffs}L5.6 ${-6.4 + 1.6 * wet - 0.8 * puffs}`);
        if (wet > 0.5) weed(g);
      });
    });
  };
  /** What is left of a turn: 1 to the right, -1 to the left, and between them for a moment it is narrow. */
  const facing = (turns: readonly (readonly [when: number, to: number])[], s: number, quick: number) => turns.reduce((way, [when, to]) => way + (to - way) * smooth((s - when) / quick), turns[turns.length - 1][1]);

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The sea as far as one can see, and a long pier.
          fill(g, pale, "M-330 -27H230V-4H-330Z");
          fill(g, near, "M-330 -45H-62V-40.5H-330Z");
          for (let x = -318; x < -62; x += 24) line(g, near, 2, `M${x} -41V-10M${x + 8} -41V-12`);
          line(g, near, 0.9, "M-330 -51.6H-66V-45");
          fill(g, near, "M-92 -45V-62H-70V-45ZM-96 -61L-81 -70L-66 -61Z");
          for (const [x, way] of [[-246, 1], [-212, -1], [-166, 1], [-128, 1]] as const) {
            oval(g, near, x, -58.6, 2.6, 2.7); line(g, near, 4, `M${x} -54V-49`); line(g, near, 1.1, `M${x + way * 2} -52L${x + way * 17} -64`); line(g, near, 0.5, `M${x + way * 17} -64V-22`);
          }
        });
        // The beach.
        const across = g.createLinearGradient(-330, 0, 230, 0);
        for (const [share, much] of [[0, 0], [0.4, 0.75], [0.7, 1], [1, 1]] as const) across.addColorStop(share, light ? `rgba(240,223,180,${much})` : `rgba(79,74,88,${much})`);
        fill(g, across, `M-330 1V-8Q-100 -10 30 -9Q130 -8 232 -3V1Z`);
        for (const [x, y] of [[-40, -4], [-6, -5.4], [12, -2.6]] as const) at(g, x, y, 0.1, 1, () => { inked(g, wash(x < 0 ? ink.pink : ink.wall, 0.8), "M-3.6 1.4Q-4 -2.8 0 -3Q4 -2.8 3.6 1.4Z", 0.6); line(g, soft, 0.5, "M0 1.2V-2.6M-1.4 1.2L-2 -1.8M1.4 1.2L2 -1.8"); });
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          const k = t / 60;
          g.globalAlpha = smooth(k / 0.08) * (1 - smooth((k - 0.92) / 0.08));
          at(g, -40 + 230 * k, -27.4 + 0.2 * often(9), 0, 0.9, () => { fill(g, near, "M-30 0L-34 -6H33L26 0ZM-24 -6V-10.6H20V-6ZM-14 -10.6V-14H14V-10.6ZM2 -14L3 -20H8L8.6 -14Z"); });
          g.globalAlpha = 1;
        });

        // How far the last wave came the sand is still wet.
        const [edge] = waterAt(s);
        const damp = g.createLinearGradient(62, 0, 112, 0);
        damp.addColorStop(0, light ? "rgba(220,198,152,0)" : "rgba(63,64,88,0)"); damp.addColorStop(1, wetSand);
        g.globalAlpha = Math.max(1 - 0.6 * smooth((s - 2) / 9), smooth((s - 18.6) / 1.2));
        fill(g, damp, `M62 ${sandAt(62)}Q170 ${sandAt(150) - 1} 232 -3V1H62Z`);
        g.globalAlpha = 1;
        // The wave: thin at its edge, thicker further out, and foam where it ends.
        const rises = smooth((196 - edge) / 110);
        const top = (x: number) => sandAt(x) - Math.min(1, Math.max(0, (x - edge) / 90)) * (4 + 8 * rises) - (x > edge ? 1.2 : 0);
        const places = Array.from({ length: 12 }, (_, i) => edge + ((236 - edge) * i) / 11);
        const surface = places.map((x, i) => `${x.toFixed(1)} ${(top(x) + 0.7 * Math.sin(i * 1.3 + (t / 60) * TAU * 20)).toFixed(1)}`).join("L");
        fill(g, water, `M${edge - 5} 0Q${edge - 1} -3 ${edge} ${sandAt(edge)}L${surface}V1H${edge - 5}Z`);
        fill(g, deep, `M${edge + 44} 1Q${edge + 70} -6 ${edge + 110} ${top(edge + 110) + 5}L236 -7V1Z`);
        line(g, soft, 0.8, `M${surface}`);
        const flowing = (shape: readonly Place[], put: (place: Place) => Place, much: number) => {
          const by = shape.map((place, i): Place => { const [x, y] = put(place); return [x + much * Math.sin(s * 3 + i * 1.7), y + 0.6 * much * Math.sin(s * 4 + i * 2.3)]; });
          const between = by.map((place, i) => mix(place, by[(i + 1) % by.length], 0.5).map((v) => v.toFixed(1)).join(" "));
          return `M${between[by.length - 1]}${by.map(([x, y], i) => `Q${x.toFixed(1)} ${y.toFixed(1)} ${between[i]}`).join("")}Z`;
        };
        const sheet = flowing(FOAM, ([x, y]) => [edge + x, y * (0.8 + 0.3 * rises)], 0.5);
        fill(g, foam, sheet);
        // Only to the land it has an edge. On the other side it is still the sea, which looks through where the foam is thin.
        inside(g, `M${edge - 40} -30H${edge + 14}V6H${edge - 40}Z`, () => line(g, rim, 0.8, sheet));
        for (const [far, y, w] of [[1, -3.4, 3.4], [9.4, -5, 2.6], [17, -4.6, 3.6], [8, -1.4, 2.8]] as const) oval(g, thin, edge + far + 0.5 * often(24, far), y * (0.8 + 0.3 * rises), w, 0.32 * w);
        for (const [far, y, long] of [[16, -3, 13], [34, -6, 16], [58, -3.6, 18], [84, -8, 14]] as const) line(g, foam, 1.4, `M${edge + far + 2 * often(18, far)} ${y}q${long / 4} -1.8 ${long / 2} 0t${long / 2} 0`);

        // The small ones, one behind the other. When they are safe, all of them turn round and look.
        const stares = Math.max(1 - smooth((s - 4) / 0.5), smooth((s - 19) / 0.4));
        for (let i = 0; i < 7; i++) {
          const late = 0.05 * i;
          const [x] = flockAt(s - late);
          const [before] = flockAt(s - late - 0.05);
          const speed = Math.abs(x - before) / 0.05;
          const pecks = momentOf(s, [6.9 + late, 14.6 + late, 15.6 + late], 0.8, 0.2) * (0.5 + 0.5 * Math.sin(s * 14 + i * 2));
          const px = x - i * 15.4;
          at(g, px, sandAt(px) + 3 + 2 * ((i * 2) % 3), 0, 1.26, () => { g.scale(facing(FLOCK_TURNS, s - late, 0.32), 1); sanderling(g, (x / 4.2) * TAU * 0.24 + i, Math.min(1, speed / 9), pecks - 0.42 * stares * (1 - 0.3 * momentOf(t, [1.4 + i * 0.3], 0.2, 0.1))); });
        }

        // The large one was still looking for something in the sand.
        const [gx] = gullAt(s);
        const [before] = gullAt(s - 0.05);
        const speed = Math.abs(gx - before) / 0.05;
        const wet = Math.max(1 - smooth((s - 3.5) / 0.7), s > 19 ? 1 : 0);
        const shudders = momentOf(s, [3.3], 0.9, 0.2);
        const gullY = sandAt(gx) + 2.6;
        at(g, gx, gullY, 0.05 * shudders * Math.sin(s * 40), 1, () => {
          g.scale(facing(GULL_TURNS, s, 0.4), 1);
          gull(g, gx / 7.4, Math.min(1, speed / 12), {
            down: 0.9 * momentOf(s, [6.8, 14.8, 16.2], 0.9, 0.25) * (0.7 + 0.3 * Math.sin(s * 9)), wings: Math.max(0.6 * shudders * (0.6 + 0.4 * Math.sin(s * 34)), 0.9 * momentOf(s, [18.1], 0.8, 0.2)), wet, puffs: momentOf(s, [10.4], 1.5, 0.4) + 0.8 * shudders,
            open: wet > 0.5 ? 0.62 * blinks(t, 1.6) * blinks(t, 2.4) : blinks(t, 12.4) * blinks(t, 6),
          });
        });
        // What was on its head flies off when it shakes itself, and lies there until the water fetches it.
        const off = s - 3.85;
        if (off > 0 && s < 9.4) {
          const k = Math.min(1, off / 0.5);
          g.globalAlpha = 1 - smooth((s - 8.8) / 0.5);
          at(g, 111 + 34 * k, gullY - 38 - 26 * k * (1 - k) * 2 + 35 * k * k, 2.4 * k, 1, () => { g.scale(1, 1 - 0.5 * k); weed(g); });
          g.globalAlpha = 1;
        }
        // Water runs off it, from the bill, the wing and the tail.
        for (let i = 0; i < 9; i++) {
          const [dx, from] = [[-29, -35], [-25, -30], [-14, -14], [-6, -12], [2, -11], [9, -12], [18, -18], [27, -22], [-18, -26]][i];
          const fall = ((s + 20 + i * 0.37) * 1.25) % 1;
          g.globalAlpha = wet * smooth(fall * 5) * (s > 3.9 && s < 19.2 ? 0 : 1);
          if (g.globalAlpha > 0.02) { const y = gullY + from + (-from - 1) * fall * fall; fill(g, light ? "rgb(110,176,214)" : "rgb(150,190,236)", `M${gx + dx} ${y - 3.4}Q${gx + dx + 2.4} ${y} ${gx + dx} ${y + 1.4}Q${gx + dx - 2.4} ${y} ${gx + dx} ${y - 3.4}Z`); }
          g.globalAlpha = 1;
        }
        if (edge < gx) {
          // Water round its feet.
          g.globalAlpha = smooth((gx - edge) / 30);
          oval(g, water, gx + 2, -2.6, 27, 3.2);
          line(g, foam, 1.5, `M${gx - 17} -3.4q4 -2 8 0t8 0M${gx + 3} -2.4q4 -2 8 0`);
          g.globalAlpha = 1;
        }

        // The large wave stands up, bends over, and falls down on whoever is there.
        const high = 50 * smooth((s - 17.3) / 1.1) * (1 - smooth((s - 19) / 0.75));
        if (high > 1) {
          // It stands up a step away from the bird, and comes down on it.
          const c = edge + 26 + 34 * (1 - smooth((s - 18.05) / 0.8));
          const crest = `M${c - 26} 1Q${c - 6} ${-high * 0.2} ${c - 8} ${-high * 0.62}Q${c - 16} ${-high * 0.98} ${c - 30} ${-high * 0.74}Q${c - 26} ${-high * 1.14} ${c + 4} ${-high * 1.08}Q${c + 34} ${-high} ${c + 58} ${-high * 0.5}T${c + 150} -8V1Z`;
          const seen = smooth((high - 3) / 12);
          g.globalAlpha = 0.93 * seen; fill(g, water, crest); g.globalAlpha = seen;
          inside(g, crest, () => { fill(g, deep, `M${c + 4} 1Q${c + 16} ${-high * 0.5} ${c + 4} ${-high * 0.84}Q${c + 40} ${-high * 0.8} ${c + 150} 1Z`); line(g, foam, 1.6, `M${c + 2} -4Q${c + 10} ${-high * 0.5} ${c - 2} ${-high * 0.8}M${c + 24} -5Q${c + 30} ${-high * 0.4} ${c + 22} ${-high * 0.72}`); });
          line(g, rim, 1, crest);
          g.globalAlpha = smooth((high - 9) / 9);
          inked(g, foam, flowing(LIP, ([x, k]) => [c + x * Math.min(1, 0.3 + high / 40), -high * k], 0.7), 0.9);
          g.globalAlpha = 1;
        }
      },
    },
  };
};
