import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { stillAwake } from "./stillAwake";

/** The narrowest house: its middle, half of its width, half of its door, how high that is, and where its foot is. */
const HOUSE = { x: 98, half: 14.4, door: 11.6, high: 53, foot: -9 };
/** Its window, over the door. */
const WINDOW = { top: -81, sill: -66, half: 10 };
/** How deep the street is, and how wide the crack that is left beside the house. */
const [STREET, CRACK] = [12, 11];
/** Where he stands on the pavement, and where at the door; and how large he is there. */
const [OUT, AT_DOOR] = [{ y: -2.8, size: 1.14 }, { y: HOUSE.foot + 1, size: 0.97 }] as const;
/** Twenty seconds: he has tried it forwards; goes back; has turned round; is at the door again and tries it backwards; goes out once more; has turned back; and is where he was. A page opens when he has just tried it backwards: he is in, and the tray is not. */
const [ROUND, BEGINS, LEAVES, TURNS, IS_ROUND, BACKWARDS, LEAVES_AGAIN, TURNS_BACK, IS_BACK, FORWARDS] = [20, 7.92, 2.8, 3.9, 5.6, 7.4, 13.4, 14.5, 16.2, 17.8];
/** The seconds at which the tray meets both sides of the door. */
const BUMPS = [0, 1.3, 7.7, 9, 12, 18, 18.9];
/** Half of the tray, and so far before him he carries it. */
const [TRAY, BEFORE_HIM] = [25, 13];

/** One topic: the narrowest house, and a tray that is wider than its door. Forwards it does not go in. He comes out, turns round, and tries it backwards. */
export const backsOutToTurnRound: MakeOwnPage = (look) => {
  const kit = stillAwake(look);
  const { ink, light, tone, pick, wash, rim, shell, steel, steelDark, plate, neonTube, street, shimmer, rain, shade, spill, glass, burns, pale, near, window: farLamp, behind, skins, head, TAU } = kit;
  const him: Head = { skin: skins.fair, hair: "short", ink: pick("#8a4f34", "#94604a"), whiskers: pick("#8a4f34", "#94604a") };
  const [shirt, shirtDark] = [wash(ink.cyan, 0.7, 0.66), wash(ink.cyan, 0.94, 0.48)];
  const guest: Head = { skin: skins.tan, hair: "bob", ink: pick("#5b4a8c", "#7a68ac") };
  const inside = pick("#9393b2", "#14161e");
  const [wall, wallDark] = [wash(ink.pink, 0.62, 0.56), wash(ink.pink, 0.86, 0.42)];
  const doorway = `M${HOUSE.x - HOUSE.door} ${HOUSE.foot}V${HOUSE.foot - HOUSE.high}H${HOUSE.x + HOUSE.door}V${HOUSE.foot}Z`;

  /** One of its two large neighbours. Of these one sees no more than what is nearest. `side` is where it goes on. */
  const neighbour = (g: Pen, from: number, side: 1 | -1, tops: readonly Place[], sign: readonly [Rgb, string]) => {
    const out = g.createLinearGradient(from, 0, from + side * 128, 0);
    for (const [share, much] of [[0, light ? 0.36 : 0.28], [0.4, light ? 0.26 : 0.2], [1, 0]] as const) out.addColorStop(share, `rgba(${ink.wall},${much})`);
    fill(g, out, `M${from} ${HOUSE.foot}V${tops[0][1]}${tops.map(([dx, y]) => `V${y}H${from + side * dx}`).join("")}V${HOUSE.foot}Z`);
    g.fillStyle = out;
    for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) {
      const [dx, y] = [13 + i * 17, -80 + row * 18];
      const roof = tops.find(([end]) => end > dx)?.[1] ?? 0;
      if (y > roof + 5 && (row * 5 + i * 3) % 7 !== 2) g.fillRect(from + side * dx - 4, y, 8, 9.4);
    }
    neonTube(g, ...sign, 0.8, 0.9);
  };
  const house = (g: Pen) => {
    const { x, half, foot } = HOUSE;
    plate(g, wall, `M${x - half} ${foot}V-83.4H${x + half}V${foot}Z`, 1.1);
    plate(g, wash(ink.violet, 0.84, 0.5), `M${x - half - 2.6} -83L${x} -96L${x + half + 2.6} -83Z`, 1);
    line(g, wallDark, 1, `M${x - half + 0.6} -66.4H${x + half - 0.6}`);
    fill(g, inside, doorway);
    // Two posts that stand out from the wall, and what lies on them.
    for (const side of [-1, 1]) plate(g, shell, `M${x + side * HOUSE.door} ${foot}V${foot - HOUSE.high}h${side * 3.6}V${foot}Z`, 0.7);
    plate(g, shell, `M${x - HOUSE.door - 4.4} ${foot - HOUSE.high}v-3h${2 * HOUSE.door + 8.8}v3Z`, 0.7);
    plate(g, steel, `M${x - HOUSE.door - 2.4} ${foot + 2.2}V${foot}H${x + HOUSE.door + 2.4}V${foot + 2.2}Z`, 0.7);
  };
  /** The window, and the guest who leans out of it and holds out the cup. `offers` is how far. */
  const window = (g: Pen, offers: number, swings: number, open: number, looksIn: number) => {
    const { x } = HOUSE;
    const { top, sill, half } = WINDOW;
    const pane = `M${x - half} ${sill}V${top}H${x + half}V${sill}Z`;
    fill(g, glass(tone(0.3, ink.amber), "#ffdf9e"), pane);
    line(g, shell, 1.8, pane);
    const hand: Place = [x + 15.4 + 2 * offers, sill - 3.4 - 1.6 * offers];
    // The shoulders first: a head alone on a sill is somebody's head on a sill.
    fill(g, wash(ink.amber, 0.76, 0.54), `M${x - 9.4} ${sill}V${sill - 3}Q${x - 8.6} ${sill - 6.4} ${x - 4.6} ${sill - 6.6}H${x - 0.8}Q${x + 4.6} ${sill - 6.4} ${x + 5.4} ${sill - 3}V${sill}Z`);
    at(g, x - 2.6, sill - 5, 0.12, 0.76, () => head(g, guest, { gaze: mix([-0.1, 1], [0.9, 0.7], looksIn), open, laughs: 0.5 * offers * (1 - looksIn), brows: 0.8 }));
    line(g, wash(ink.amber, 1, 0.66), 4.2, `M${x + 3} ${sill - 4}L${x + 10} ${sill - 0.6}L${hand}`);
    at(g, hand[0] + 0.6, hand[1] - 0.4, 0.34 + 0.22 * swings, 1.2, () => {
      // There is nothing in it, and there has been nothing in it for some time.
      plate(g, wash(ink.pink, 0.76, 0.72), "M-4 -6.4H4Q3.8 0 0 0T-4 -6.4Z", 0.7);
      fill(g, inside, "M-4 -6.4A4 1.2 0 0 1 4 -6.4A4 1.2 0 0 1 -4 -6.4Z");
      line(g, rim, 1, "M-4 -6.4A4 1.2 0 0 1 4 -6.4A4 1.2 0 0 1 -4 -6.4ZM4 -5.2q2.8 .2 .2 3");
    });
    oval(g, guest.skin.skin, ...hand, 2.2);
    plate(g, shell, `M${x - half - 2.4} ${sill}h${2 * half + 4.8}v2.4h${-2 * half - 4.8}Z`, 0.7);
  };
  /** Him with his tray, 56 high. `a` is how he stands: his back to us at 0, and at half a turn his face. */
  const waiter = (g: Pen, a: number, { steps, open, rattles, hops, slips, deep, looks, gaze, brows, says, within }: { steps: number; open: number; rattles: number; hops: number; slips: number; deep: number; looks: number; gaze: Place; brows: number; says: number; within?: string }) => {
    const [sin, cos] = [Math.sin(a), Math.cos(a)];
    const half = Math.hypot(10 * cos, 7.4 * sin);
    const legs = () => { for (const side of [-1, 1]) {
      const [x, up] = [side * 4.2 * Math.max(0.35, Math.abs(cos)), Math.max(0, side * steps) * 2.4];
      line(g, wash(ink.violet, 1, 0.42), 6, `M${x} -20V${-4 - up}`);
      plate(g, steelDark, `M${x - 3.2} ${-up}Q${x - 3.4} ${-4.6 - up} ${x} ${-4.6 - up}T${x + 3.2 + 3 * sin} ${-up}Z`, 0.6);
    } };
    /** His hands are on the near end of the tray. */
    const HANDS = 13;
    /** As much smaller and higher up he is while he is in there, at the length of his arms, and the tray is out here: the pot on it stays below his chin. */
    const [farther, RISES] = [1 - 0.13 * deep, 4.4];
    const isNear = cos < 0;
    /** From the side one sees one arm before him all the time. */
    const isBeside = a > 0.45;
    const limb = (side: 1 | -1) => {
      const [from, to]: readonly Place[] = [[side * 8.4 * cos * farther, -36 * farther - RISES * deep], [HANDS * sin + side * 7.4 * cos, -28]];
      const bent = elbow(from, to, 8.4, [side * cos * 0.9 + 0.01, 0.8]);
      line(g, side * sin > 0 ? shirtDark : shirt, 5.4, `M${from}L${bent}L${mix(to, bent, 0.2)}`);
      oval(g, him.skin.skin, ...to, 2.5);
    };
    /** He carries it across, and so it is as wide as the house whenever one sees him from before or from behind. */
    const tray = () => at(g, BEFORE_HIM * sin, -0.8 * rattles, 0.035 * rattles, 1, () => {
      const ends = TRAY * Math.abs(cos) + 6.4 * Math.abs(sin);
      plate(g, steel, `M${-ends} -29.6Q${-ends + 0.6} -26.8 ${-ends + 3} -26.8H${ends - 3}Q${ends - 0.6} -26.8 ${ends} -29.6Z`, 0.8);
      const things: readonly (readonly [number, () => void])[] = [
        [-18.4, () => { plate(g, wash(ink.pink, 0.8, 0.72), "M-5 0L-4 -7H4L5 0Z", 0.6); line(g, wash(ink.pink, 1, 0.5), 1, "M-4.4 -3.6H4.4"); oval(g, wash(ink.pink, 1, 0.6), 0, -8.2, 1.7); }],
        [0, () => {
          g.scale(0.84, 0.72);
          plate(g, shell, "M-5 -1Q-6 -8 0 -8.6Q6 -8 5 -1Q0 .6 -5 -1Z", 0.7);
          line(g, rim, 1.1, "M5 -5.4q3.4 -.4 3.8 -3M-4.8 -6q-4.4 0 -3.4 4");
          at(g, 0, -8.4 - 2.4 * hops, 0.3 * hops, 1, () => { plate(g, shell, "M-3 .6Q0 -1.6 3 .6Z", 0.6); oval(g, rim, 0, -1, 1.1); });
        }],
        [18.4, () => { plate(g, wash(ink.amber, 0.7, 0.72), "M-4 -6.4H4Q3.8 0 0 0T-4 -6.4Z", 0.6); line(g, rim, 0.9, "M4 -5.2q2.8 .2 .2 3"); }],
      ];
      // Whatever is nearer to us stands before the rest.
      for (const [along, draw] of [...things].sort(([one], [other]) => (one - other) * sin)) {
        // The cup jumps, the pot hops, and the cake goes for a slide.
        const [isCup, isCake] = [along > 0, along < 0];
        const out = isCake ? along * (1 + 0.3 * slips) : along;
        at(g, out * cos, -29.4 - (isCup ? 13 : isCake ? 1.5 : 0.8) * hops, (isCup ? 0.7 : 0) * hops - (isCake ? 0.2 * slips * cos : 0), 1, draw);
      }
    });
    const trunk = () => {
      plate(g, shirt, `M${-half} -17C${-half - 1} -30 ${-half + 1} -37 ${-half * 0.6} -39.4Q0 -41.6 ${half * 0.6} -39.4C${half - 1} -37 ${half + 1} -30 ${half} -17Q0 -14.6 ${-half} -17Z`, 0.8);
      // The apron: from behind one sees how it is tied, and from the front all of it.
      const [front, back] = [Math.max(0, -cos), Math.max(0, cos)];
      if (front > 0.05) plate(g, shell, `M${-7.6 * front + 4 * sin} -34H${7.6 * front + 4 * sin}L${8.4 * front + 4 * sin} -15.4H${-8.4 * front + 4 * sin}Z`, 0.6);
      line(g, shell, 1.8, `M${-half} -26.4H${half}`);
      if (back > 0.05) line(g, shell, 1.8, `M${-6 * sin} -26.4C${-6 * back} -32 ${-8 * back} -24 0 -26.4C${6 * back} -32 ${8 * back} -24 0 -26.4M0 -26.4L${-3 * back} -19M0 -26.4L${3 * back} -18.4`);
    };
    if (!isNear) { tray(); if (!isBeside) limb(1); limb(-1); }
    // In the door one only sees of him what is between its two sides.
    g.save();
    if (within) g.clip(new Path2D(within));
    g.translate(0, -RISES * deep);
    g.scale(farther, farther);
    // His feet stay near the sill.
    at(g, 0, (RISES - 2.4) * deep, 0, 1, legs);
    trunk();
    if (!isNear && isBeside) limb(1);
    /** He can look over his shoulder without turning round. */
    const faces = a + looks;
    at(g, 0, -39.6, 0, 0.92, () => {
      head(g, him, { gaze: [Math.max(-1, Math.min(1, 1.2 * Math.sin(faces) + gaze[0])), 0.1 + gaze[1]], open, laughs: 0, says, brows });
      // The back of the head, that turns away.
      const covers = 1 - smooth((faces - 0.8) / 1.2);
      if (covers <= 0) return;
      const skull = "M-10.8 -8.4C-11.6 -22 11.6 -22 10.8 -8.4C10.4 -3 6 .8 0 .8C-6 .8 -10.4 -3 -10.8 -8.4Z";
      g.save();
      g.beginPath();
      const ends = -13 + 26 * covers;
      g.moveTo(-13, -26);
      g.lineTo(ends, -26);
      g.quadraticCurveTo(ends + 7, -11, ends - 2, 4);
      g.lineTo(-13, 4);
      g.clip();
      fill(g, him.ink, skull);
      fill(g, him.skin.shade, "M-6 0Q-5.6 -3.4 0 -3.4T6 0L4 3H-4Z");
      g.restore();
    });
    g.restore();
    // It is dark in there.
    if (within && deep > 0) { g.save(); g.clip(new Path2D(within)); g.globalAlpha *= 0.17 * deep; fill(g, inside, "M-30 20V-90H30V20Z"); g.restore(); }
    if (isNear) { limb(-1); limb(1); tray(); }
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          const from = HOUSE.x - HOUSE.half - CRACK;
          fill(g, pale, `M${from - 6} ${HOUSE.foot}V-46h9v-22h7v34h13V${HOUSE.foot}Z`);
          fill(g, near, `M${from - 6} ${HOUSE.foot}V-30h7v-12h6v20h14V${HOUSE.foot}Z`);
          neighbour(g, from, -1, [[34, -95], [82, -80], [128, -58]], [ink.cyan, `M${from - 8} -72V-34M${from - 5} -72V-34M${from - 8} -76h3`]);
          neighbour(g, HOUSE.x + HOUSE.half, 1, [[52, -86], [96, -70], [128, -40]], [ink.violet, `M${HOUSE.x + HOUSE.half + 21} -62l5.6 -10l5.6 10Z`]);
        });
        street(g, STREET);
        spill(g, HOUSE.x, (WINDOW.top + WINDOW.sill) / 2, 32, 0.8);
        house(g);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = (t + BEGINS) % ROUND;
        behind(g, () => {
          g.save();
          g.globalAlpha = 0.5 + 0.5 * often(3);
          fill(g, burns ? farLamp(ink.lamp, 0.5) : tone(0.02, ink.wall), `M${HOUSE.x - HOUSE.half - 9} -37h2.6v4h-2.6Z`);
          g.restore();
        });

        // On the house it ends at the roof. He has no hand free for an umbrella.
        rain(g, t, 18, 51, [-160, 226], (x) => (Math.abs(x - HOUSE.x) < HOUSE.half + 4 ? -86 : -3));

        shimmer(g, ink.amber, HOUSE.x, 10, [HOUSE.foot + 3, 0], t, burns ? 0.9 : 0.2);
        window(g, momentOf(s, [1.6, 8.6, 14.6], 2.6, 0.5), often(20), blinks(t, 11), momentOf(s, [5, 12.4], 1.6, 0.4));

        /** How near the door he is, and how far he has turned: his back to us at 0, his face at 1. */
        const goes = (from: number, to: number) => smooth((s - from) / (to - from));
        const near1 = 1 - goes(LEAVES, TURNS) + goes(IS_ROUND + 0.4, BACKWARDS) - goes(LEAVES_AGAIN, TURNS_BACK) + goes(IS_BACK + 0.2, FORWARDS);
        const turned = goes(TURNS, IS_ROUND) - goes(TURNS_BACK, IS_BACK);
        // Bump. Everything on the tray hops, and he a little with it.
        const since = Math.min(...BUMPS.map((when) => (s - when + ROUND) % ROUND));
        const bump = smooth(since / 0.06) * (1 - smooth((since - 0.06) / 0.6));
        const rattles = bump * Math.abs(Math.cos(since * 13));
        /** What each of them does to the things on the tray, `after` that many seconds: they are in the air for a moment, and the cake comes back when he holds the tray level. */
        const most = (does: (after: number) => number) => Math.max(...BUMPS.map((when) => does((s - when + ROUND) % ROUND)));
        const hops = most((after) => (after < 0.56 ? 4 * (after / 0.56) * (1 - after / 0.56) : after < 0.8 ? 0.7 * ((after - 0.56) / 0.24) * (1 - (after - 0.56) / 0.24) : 0));
        const slips = most((after) => smooth(after / 0.3) * (1 - smooth((after - 1.7) / 0.8)));
        // He leans back with all his weight, and then it is the tray that decides.
        const pulls = Math.max(...[7.7, 9, 12].map((when) => smooth((s - when + 0.3) / 0.36) * (1 - smooth((s - when - 0.5) / 0.6))));
        const deep = goes(7.3, 7.7) * (1 - goes(LEAVES_AGAIN - 0.3, LEAVES_AGAIN + 0.2)) * (0.45 + 0.55 * pulls);
        const walks = 4 * near1 * (1 - near1);
        const isInDoor = turned > 0.5;
        const [y, size] = [OUT.y + (AT_DOOR.y - OUT.y) * near1 + (isInDoor ? 1 : -1) * 0.9 * bump, OUT.size + (AT_DOOR.size - OUT.size) * near1];
        shade(g, HOUSE.x, y + 1, 15 + 8 * (1 - near1));
        at(g, HOUSE.x, y, 0, size, () => waiter(g, Math.PI * turned, {
          steps: Math.sin(s * 9) * Math.max(walks, 0.4 * Math.sin(Math.PI * turned)),
          open: blinks(t, 4.6), rattles, hops, slips, deep, says: 0.8 * bump,
          looks: 1.4 * momentOf(s, [0.5], 1.7, 0.4) * (1 - turned),
          gaze: turned > 0.9 ? [0.9 * momentOf(s, [7.7], 1.1, 0.12) - 0.8 * momentOf(s, [9.6], 0.8, 0.2), -1.1 * momentOf(s, [10.8], 0.9, 0.3) + 0.2] : [0, 0],
          brows: 1.6 * Math.max(bump, momentOf(s, [8, 9.4], 2, 0.3)),
          within: isInDoor && near1 > 0.5 ? `M${-HOUSE.door / size} 20V${(HOUSE.foot - HOUSE.high - y) / size}H${HOUSE.door / size}V20Z` : undefined,
        }));
      },
    },
  };
};
