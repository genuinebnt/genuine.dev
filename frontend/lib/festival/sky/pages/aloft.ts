import { farAway } from "../../far";
import { TAU, glow, seeded, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { mix as mixInks } from "../../paint";
import { at, dayOrNight, fill, line } from "../../pen";
import { mix, people, type Place } from "../../people";
import { RIGHT } from "../../vista";
import { skyThings } from "../things";

/** So far to the left goes the sea of clouds. */
const SEA_ENDS = -440;
/** What lies far away has the blue of high air. */
const FAR: { day: Rgb; night: Rgb } = { day: [88, 128, 176], night: [124, 150, 212] };
/** What a cloud is made of, and what lies on its lower edge from a low sky. */
const CLOUD = { day: { low: [172, 200, 228], dusk: [250, 178, 160] }, night: { low: [134, 156, 208], dusk: [232, 142, 142] } } satisfies Record<"day" | "night", Record<string, Rgb>>;

/** One round part of a cloud: its middle, how wide it is to each side, and how high. */
export type Puff = readonly [x: number, y: number, wide: number, high?: number];

/**
 * An arm or a leg from where it is joined to the body, `long` in each of its two halves, to where its hand would like to be: the middle joint, and how
 * far the hand really gets. `side` is 1 or -1, for which way the joint points.
 */
export const reaches = (from: Place, to: Place, long: number, side: 1 | -1): readonly [joint: Place, hand: Place] => {
  const wish = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  const far = Math.min(wish, long * 1.98);
  const hand = mix(from, to, far / wish);
  const aside = (side * Math.sqrt(long ** 2 - (far / 2) ** 2)) / far;
  const [mx, my] = mix(from, hand, 0.5);
  return [[mx - (hand[1] - from[1]) * aside, my + (hand[0] - from[0]) * aside], hand];
};

/**
 * What the quiet pictures over the clouds have in common. The page is the sky, and where other pictures have their ground there is a sea of clouds. What is built has
 * a thin line round it, as in the picture over All articles; clouds have none, but a darker lower edge, or nobody would see them on a white page.
 */
export function aloft(look: Look) {
  const { light, tone, hour } = look;
  const { ink, white, shade } = skyThings(look);
  const pick = dayOrNight(look);
  /** One of the theme's inks, as strong as it is on paper by day and under a lamp by night. */
  const wash = (colour: Rgb, day = 0.88, night = 0.74) => tone(light ? day : night, colour);
  const rim = tone(light ? 0.72 : 0.56, ink.line);
  const lamps = lamplight(look, ink.lamp);
  const { low, dusk } = CLOUD[light ? "day" : "night"];
  const lit = mixInks(low, dusk, 0.62 * hour.warm);
  const vapour = {
    edge: tone(light ? 1 : 0.5, lit),
    low: tone(light ? 0.94 : 0.48, lit),
    body: light ? tone(0.42, low) : tone(0.66, [186, 202, 238]),
    high: light ? "#ffffff" : tone(0.78, [204, 217, 244]),
  };

  /** A part of something built: its colour, and a thin line round it. */
  const plate = (g: Pen, colour: string, path: string, width = 0.7) => {
    fill(g, colour, path);
    line(g, rim, width, path);
  };
  /** All parts in one, each of them by `more` larger to every side. */
  const outline = (puffs: readonly Puff[], more = 0) => {
    const path = new Path2D();
    for (const [x, y, wide, high = wide] of puffs) {
      path.moveTo(x + wide + more, y);
      path.ellipse(x, y, wide + more, high + more, 0, 0, TAU);
    }
    return path;
  };
  /** A cloud one can touch. `deep` is how thick its darker lower edge is, and `grey` how much rain is in it, from 0 to 1. */
  const cloud = (g: Pen, puffs: readonly Puff[], deep = 2.4, grey = 0) => {
    const path = outline(puffs);
    const rainy = (colour: string, much: number) => {
      g.fillStyle = colour;
      g.fill(path);
      if (grey) {
        g.fillStyle = `rgba(${light ? "100,138,190" : "40,54,92"},${much * grey})`;
        g.fill(path);
      }
    };
    g.save();
    // Its thin line is the same cloud, a little larger: so nothing shows inside when somebody looks through a thin one.
    g.fillStyle = vapour.edge;
    g.fill(outline(puffs, 0.55));
    rainy(vapour.low, 0.5);
    g.clip(path);
    g.translate(-deep * 0.3, -deep);
    rainy(vapour.body, 0.42);
    g.translate(-deep * 0.4, -deep * 1.3);
    rainy(vapour.high, 0.34);
    g.restore();
  };
  /** One bank of the sea of clouds along the foot of a picture, `high` at the most: `isNear` for the one that everything sinks into. Where a meadow begins it goes only `until` there. */
  const bank = (seed: number, high: number, isNear: boolean, until = RIGHT + 30) => {
    const q = seeded(seed);
    const puffs: Puff[] = [];
    for (let x = SEA_ENDS; x < until; ) {
      const wide = 9 + q() * 15;
      puffs.push([x, 1.5, wide, high * (0.42 + 0.58 * q())]);
      x += wide * (0.8 + 0.5 * q());
    }
    const path = outline(puffs);
    path.rect(SEA_ENDS, -1.4, puffs[puffs.length - 1][0] - SEA_ENDS, 4);
    const [day, night, much]: [Rgb, Rgb, number] = isNear ? [[206, 225, 244], [74, 92, 142], 0.96] : [[170, 203, 234], [48, 62, 108], 0.7];
    const colour = mixInks(light ? day : night, dusk, 0.34 * hour.warm).map(Math.round);
    return (g: Pen, dx = 0) => {
      const across = g.createLinearGradient(SEA_ENDS, 0, RIGHT, 0);
      for (const [share, part] of [[0.06, 0], [0.24, 0.55], [0.44, 1]] as const) across.addColorStop(share, `rgba(${colour},${part * much})`);
      g.save();
      g.translate(dx, 0);
      g.fillStyle = across;
      g.fill(path);
      g.restore();
    };
  };
  /** A piece of land from the side: what it hangs on is thin air. `path` is its keel, from one end of the rim to the other. */
  const keel = (g: Pen, path: string, y: number, from: number, to: number) => {
    plate(g, shade, path);
    line(g, wash(ink.teal, 0.8, 0.8), 0.9, `M${from} ${y}H${to}`);
  };
  /** Its rim: white, as everything they build up here. */
  const floor = (g: Pen, from: number, to: number, y: number, thick = 3.4) =>
    plate(g, white, `M${from + 1.4} ${y}H${to}V${y + thick}H${from + 1.4}Q${from - 0.6} ${y + thick / 2} ${from + 1.4} ${y}Z`);
  /** Grass along an edge, with a few longer blades. */
  const turf = (g: Pen, from: number, to: number, y: number, seed: number) => {
    const q = seeded(seed);
    fill(g, wash(ink.leaf, 0.86, 0.66), `M${from} ${y + 1.6}Q${from - 0.8} ${y - 1.4} ${from + 2.4} ${y - 1.2}H${to - 2.4}Q${to + 0.8} ${y - 1.4} ${to} ${y + 1.6}Q${to - 1} ${y + 3} ${to - 3} ${y + 2.6}H${from + 3}Q${from + 1} ${y + 3} ${from} ${y + 1.6}Z`);
    let blades = "";
    for (let x = from + 4; x < to; x += 5 + q() * 13) blades += `M${x} ${y - 0.6}l${-1.4 + q()} ${-2 - q() * 1.6}M${x + 1} ${y - 0.6}l${0.6 + q()} ${-1.6 - q() * 1.4}`;
    line(g, wash(ink.leaf, 1, 0.56), 0.8, blades);
  };
  /** The one light of a picture by night. In the light look a lantern, a flame or a window glows by itself: a round light before a pale sky would be a sun. */
  const shine = (g: Pen, x: number, y: number, R: number, much = 1) => {
    if (!light && much > 0) lamps.shed(g, x, y, R, 0.38 * much, much);
  };
  /** A lantern that hangs on its ring at x, y, or with `stands` stands there. */
  const lantern = (g: Pen, x: number, y: number, swing = 0, stands = false, size = 1) =>
    at(g, x, stands ? y - 13.4 * size : y, swing, size, () => {
      shine(g, 0, 8.4, 34);
      line(g, rim, 0.8, "M-3 4.4Q0 -3 3 4.4");
      plate(g, wash(ink.coral, 0.9, 0.7), "M-3.4 5.2L-1.8 3.2H1.8L3.4 5.2Z", 0.6);
      plate(g, lamps.glass(tone(light ? 0.16 : 0.3, ink.teal), `rgb(${ink.lamp})`), "M-2.8 5.2H2.8V11.6H-2.8Z", 0.6);
      plate(g, wash(ink.coral, 0.9, 0.7), "M-3.4 11.6H3.4V13.2H-3.4Z", 0.6);
    });
  /** A gull that stands at 0, 0 and looks to the right: `stoops` is how far its neck is stretched out. */
  const gull = (g: Pen, stoops = 0, open = 1, lifts = 0) => {
    const leg = wash(ink.gold, 1, 0.86);
    line(g, leg, 0.8, `M-1 -5V0M-2.4 0H1M1.4 -5L${1.4 + lifts} ${-3 * lifts}M${lifts} ${-3 * lifts}H3.4`);
    const [hx, hy] = [6 + 4 * stoops, -16 + 3.4 * stoops];
    plate(g, white, `M-13 -7Q-8 -13 0 -13Q3 -14 ${hx - 2.6} ${hy - 1}A3.2 3.2 0 0 1 ${hx + 3} ${hy + 0.6}Q${hx + 1} ${hy + 5} 5 -7Q2 -4 -4 -4.4Z`, 0.6);
    plate(g, tone(light ? 0.4 : 0.36, ink.shell), "M-15 -7.4Q-8 -13 1 -11.6Q-1 -6 -7 -6.6Z", 0.5);
    fill(g, leg, `M${hx + 2.8} ${hy - 0.8}L${hx + 7.4} ${hy + 0.8}L${hx + 2.6} ${hy + 1.6}Z`);
    oval(g, "#2b2430", hx + 1.1, hy - 0.5, 0.7, 0.7 * open);
  };
  /** Somebody who stands at 0, 0 and looks this way, up to the chin, which is at 32 over the ground. The coat goes down to `hem`. */
  const stands = (g: Pen, { coat, coatDark, legs, shoes }: { coat: string; coatDark: string; legs: string; shoes: string }, hem = -13) => {
    for (const k of [-1, 1]) {
      line(g, legs, 5.4, `M${k * 3.5} ${hem - 1}V-3.4`);
      fill(g, shoes, `M${k * 3.5 - 3} -3.4H${k * 3.5 + 3}Q${k * 3.5 + 3.6 + k} 0 ${k * 3.5 + 2.6 + k} .4H${k * 3.5 - 2.6 + k}Q${k * 3.5 - 3.6 + k} 0 ${k * 3.5 - 3} -3.4Z`);
    }
    const body = `M-9 ${hem}C-9.6 -20 -9.4 -30 -4.6 -31.8H4.6C9.4 -30 9.6 -20 9 ${hem}Q0 ${hem + 1.8} -9 ${hem}Z`;
    fill(g, coat, body);
    line(g, coatDark, 0.7, body);
  };
  return { ...lamps, ink, white, shade, light, tone, warm: hour.warm, pick, wash, rim, plate, cloud, bank, keel, floor, turf, shine, lantern, gull, stands, glow, ...farAway(look, FAR), ...people(pick) };
}
