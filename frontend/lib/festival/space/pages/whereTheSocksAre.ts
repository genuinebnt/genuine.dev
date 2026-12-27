import type { MakeOwnPage } from "../../costume";
import { smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks } from "../../small";
import { outThere } from "./outThere";
import { suitOf } from "./suit";

/** The small blue world they all come from; where the finder floats, and the hand that takes one after the other. */
const [WORLD, FINDER] = [{ x: -118, y: -42, R: 25 }, { x: 62, y: -8 }];
/** The way of the socks: how far along it that hand is, and how far each has gone after a minute, seen at `u` from 0 to 1. */
const HAND_AT = 0.39;
const way = (u: number): Place => [WORLD.x + 14 + 344 * u, -55 - 12 * Math.sin(u * 8.1 - 0.6) * Math.min(1, u * 5)];
/** Every ten seconds one is taken and held for a while. Those that go by between them are further off, and pass over her or under her. */
const [TAKEN, PAST, HOLDS, MINUTE] = [6, 9, 5, 60];

/** What a sock is like: its colour, the one of its toe and heel, its pattern, and how long it is. */
type Sock = { colour: Rgb; other: Rgb; has?: "stripes" | "spots" | "ring"; long?: number };

/** Discover: so this is where they are. All the single socks of the whole world go by, and one of them has to be the other one. */
export const whereTheSocksAre: MakeOwnPage = (look) => {
  const kit = outThere(look);
  const { light, tone, ground, pick, wash, rim, shell, shellDark, steel, steelDark, plate, stars, dayStars, hint, behind, brightEdge, shed, skins, TAU, ...ink } = kit;
  const { body, leg, sleeve, glove, helmet } = suitOf(kit, wash(ink.coral, 0.94, 0.8));
  const white: Rgb = light ? [232, 236, 244] : [226, 232, 244];
  /** The one that has been alone for so long, and one that would be it, but for the toe. */
  const OWN: Sock = { colour: ink.teal, other: ink.amber, has: "stripes" };
  const NEARLY: Sock = { ...OWN, other: ink.coral };
  const held: readonly Sock[] = [NEARLY, { colour: ink.violet, other: ink.violet, has: "spots" }, NEARLY, { colour: ink.coral, other: white, has: "ring" }, NEARLY, { colour: ink.sand, other: ink.leaf }];
  const passing: readonly Sock[] = [
    { colour: ink.coral, other: ink.coral, has: "stripes" }, { colour: ink.hull, other: ink.amber }, { colour: ink.mint, other: ink.leaf, has: "spots", long: 1.9 }, { colour: ink.amber, other: ink.coral },
    { colour: ink.blue, other: white, has: "ring" }, { colour: ink.violet, other: ink.amber, has: "stripes" }, { colour: white, other: ink.blue, has: "ring" }, { colour: ink.leaf, other: ink.leaf },
    { colour: ink.coral, other: ink.sand, long: 1.6 },
  ];

  /** A sock 22 high, held at its upper edge. */
  const sock = (g: Pen, { colour, other, has, long = 1 }: Sock) => {
    const foot = 10 * long;
    const shape = `M-4.4 0H4.4V${foot - 1}C4.4 ${foot + 2} 11 ${foot + 2} 11.4 ${foot + 6.4}C11.4 ${foot + 10.4} 4 ${foot + 10.6} 0 ${foot + 9}C-5 ${foot + 7} -4.4 ${foot + 2} -4.4 ${foot - 1}Z`;
    fill(g, wash(colour, 0.84, 0.76), shape);
    g.save();
    g.clip(new Path2D(shape));
    if (has === "stripes") line(g, wash(white, 1, 0.9), 2, Array.from({ length: Math.ceil(foot / 4.4) }, (_, i) => `M-6 ${4.6 + i * 4.4}H8`).join(""));
    if (has === "spots") for (let i = 0; i < 4 * long + 2; i++) oval(g, wash(white, 1, 0.9), i % 2 ? -1.8 : 2, 5 + i * 2.8, 1.1);
    if (has === "ring") line(g, wash(other, 0.94, 0.86), 2, "M-6 5H8M-6 8.6H8");
    oval(g, wash(other, 0.94, 0.86), 11.4, foot + 6.6, 4.4, 5);
    oval(g, wash(other, 0.94, 0.86), -4, foot + 6, 3.4, 3.4);
    g.restore();
    fill(g, wash(other, 0.94, 0.86), "M-5 0H5V3H-5Z");
  };
  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        if (!light) stars(g, [-240, -96], [224, -6], 60, 21);
        dayStars(g, [[-158, -86, 2.2], [-76, -16, 2.8], [-52, -84, 2], [-24, -30, 3], [12, -10, 2], [118, -86, 2.6], [120, -12, 2.2]]);
        behind(g, () => {
          const { x, y, R } = WORLD;
          oval(g, hint(ink.blue, light ? 0.34 : 0.38), x, y, R);
          g.save();
          g.beginPath();
          g.arc(x, y, R, 0, TAU);
          g.clip();
          fill(g, hint(ink.mint, light ? 0.5 : 0.44), `M${x - 20} ${y - 14}Q${x - 6} ${y - 24} ${x + 4} ${y - 13}Q${x + 2} ${y - 4} ${x - 8} ${y - 4}Q${x - 14} ${y + 4} ${x - 20} ${y - 14}ZM${x + 2} ${y + 6}Q${x + 14} ${y + 2} ${x + 16} ${y + 12}Q${x + 6} ${y + 20} ${x + 2} ${y + 6}Z`);
          line(g, hint(white, 0.7), 2.4, `M${x - 20} ${y + 9}q12 -5 20 -1M${x + 2} ${y - 17}q8 -2 14 3`);
          g.restore();
          brightEdge(g, x, y, R, -1.2, 0.7);
        });
        // The end of the station, with the hatch she has come out of, and one cabin after the other. It goes on, but not in this picture.
        const goesOn = (colour: string) => {
          const thin = g.createLinearGradient(196, 0, 230, 0);
          thin.addColorStop(0, colour);
          thin.addColorStop(1, ground);
          return thin;
        };
        fill(g, goesOn(rim), "M145.2 1V-21Q145.2 -30.8 155 -30.8H230V1Z");
        fill(g, goesOn(shell), "M146 1V-21Q146 -30 155 -30H230V1Z");
        fill(g, goesOn(shellDark), "M146.4 1V-7H230V1Z");
        line(g, rim, 0.7, "M158 -29.6V.6M196 -29.6V.6");
        plate(g, steelDark, "M164 -30Q165 -34.6 169 -34.6H187Q191 -34.6 192 -30Z");
        for (const [x, r] of [[177, 6.6], [211, 6.6]] as const) {
          oval(g, goesOn(rim), x, -17, r + 1.6);
          oval(g, goesOn(steel), x, -17, r + 0.8);
          oval(g, goesOn(light ? tone(0.5, ink.blue) : "#ffdf9e"), x, -17, r - 1);
        }
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const arrives = HAND_AT * MINUTE;
        /** Where the hand is, and what is in it: it goes a little to meet the next one. */
        const s = ((t + 5) % 10) - 5;
        const holds = 1 - smooth((Math.abs(s) - HOLDS / 2 + 0.3) / 0.7);
        const isNearly = Math.round(t / 10) % 2 === 0;
        const bobs: Place = [1.2 * often(4), 1.6 * often(7)];
        const shakes = Math.sin((s - 0.9) * 7) * smooth((s - 0.9) / 0.3) * (1 - smooth((s - 2.2) / 0.4));
        const taking = way(HAND_AT);

        const free = (kind: Sock, since: number, lane: number, i: number) => {
          const isHeld = lane === 0;
          const [before, after] = [arrives - HOLDS / 2, arrives + HOLDS / 2];
          // One that is held waits, and the way before and after it is a little quicker.
          const u = !isHeld ? since / MINUTE : since < before ? (since / before) * HAND_AT : since < after ? HAND_AT : HAND_AT + ((since - after) / (MINUTE - after)) * (1 - HAND_AT);
          const [x, y] = way(u);
          const size = 0.12 + (isHeld ? 0.88 : 0.56) * smooth(u / 0.36);
          const aside = lane * (0.55 + 1.25 * Math.exp(-(((x - FINDER.x) / 62) ** 2)));
          const turns = isHeld ? (since < before ? smooth(since / before) : since < after ? 0 : smooth((since - after) / (MINUTE - after))) * (i % 2 ? -1 : 1) : u * (i % 3 - 1 || 1.6) + i * 0.3;
          at(g, x + (isHeld ? 0.5 * often(12) : 0), y + aside * Math.min(1, size * 1.5), turns * TAU, size, () => sock(g, kind));
        };
        passing.forEach((kind, i) => free(kind, (t + arrives + 2.5 + i * (MINUTE / PAST)) % MINUTE, (i % 2 ? 1 : -1) * (13.6 + 2.4 * ((i * 0.37) % 1)), i));
        const inHand = (i: number) => (t + arrives + (i * MINUTE) / TAKEN) % MINUTE;
        const isTaken = (i: number) => Math.abs(inHand(i) - arrives) <= HOLDS / 2;
        held.forEach((kind, i) => { if (!isTaken(i)) free(kind, inHand(i), 0, i); });
        // The line that she is on.
        line(g, wash(ink.amber, 0.9, 0.8), 1.5, `M178 -32C166 ${-50 + 4 * often(3)} 120 ${-10 + 5 * often(2)} ${FINDER.x + 12 + bobs[0]} ${FINDER.y - 22 + bobs[1]}`);

        // By night it falls on what is before her; at dusk on a light page only the lamp itself burns, for a round spot of light would look like a sun.
        if (!light) shed(g, 26, -54, 42, 0.42);
        at(g, FINDER.x + bobs[0], FINDER.y + bobs[1], 0.05 * often(3), 1, () => {
          const hopes = holds * (isNearly ? 1 : 0.5) * (1 - smooth((s - 0.6) / 0.4));
          const compares = Math.sin((s + 2.4) * 2.3);
          const turned = holds * (1 - Math.min(1, Math.abs(shakes) * 2 + smooth((s - 0.8) / 0.3) * (1 - smooth((s - 2.6) / 0.3)))) * compares;
          body(g);
          for (const side of [-1, 1]) leg(g, side, side * (0.14 + 0.1 * often(8)));
          const both = smooth((s + 2.3) / 0.9) * (1 - smooth((s - 1.4) / 0.9));
          const left = mix([taking[0] - FINDER.x + 2 * (1 - holds) * Math.sin(s), taking[1] - FINDER.y + 1.4 - 4 * (1 - holds)], [-13, -24], both);
          const right = mix([33.4, -55 + 1.4 * often(9)], [15, -24], both);
          at(g, right[0], right[1], 0.05 * often(6), 1, () => sock(g, OWN));
          for (const [i, hand] of [left, right].entries()) {
            sleeve(g, [i ? 11 : -11, -38], hand, mix([0, 1], [i ? 1 : -1, 0.1], both));
          }
          helmet(g, { skin: skins.brown, hair: "bob", ink: pick("#3a2f3e", "#4a4052") }, { gaze: [0.85 * turned - 0.9 * (1 - holds) + 0.7 * shakes, 0.35], open: blinks(t, 6.4), laughs: 0.75 * hopes, brows: 1.4 * hopes }, -1);
          held.forEach((kind, i) => { if (isTaken(i)) at(g, left[0], left[1] - 1.4, 0.04 * often(12), 1, () => sock(g, kind)); });
          for (const hand of [left, right]) glove(g, hand);
        });
      },
    },
  };
};
