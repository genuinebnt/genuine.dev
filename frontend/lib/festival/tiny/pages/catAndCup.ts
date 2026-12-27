import type { MakeOwnPage } from "../../costume";
import { seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { FLOOR, onBoard, type Who } from "./onBoard";

/** The opening in the lid through which the cat looks in: left, top, right, bottom. */
const [LEFT, TOP, RIGHT_END, BOTTOM] = [18, -98, 122, -40];
/** A matchbox is the counter. It stands right under the opening. */
const BOX = { from: 82, to: 142, y: -31 };
/** Between which two places the cup goes, and three times a minute it is at the second of them. In a round: when the hand comes, and when the paw begins again. The minute begins just before the hand does. */
const [HOME, EDGE] = [107, 139.4];
const [ROUND, BEGINS, SAVES, AGAIN] = [20, 18.4, 0.6, 3.6];
/** How often in a round it gives the cup a small push. */
const PUSHES = 9;
/** Where the cat has its chin and its shoulder, and how far it leans over while it pushes: its leg is not long. */
const [CHIN, SHOULDER, LEANS]: [Place, Place, number] = [[62, -50], [84, -47], 12];
/** Where the reader sits. */
const SEAT = 164;
/** What the town is made of here: cans with a crystal in them, strips of pins, and coils. */
const CANS = [[-306, 46, 40], [-226, 58, 52], [-116, 44, 36], [-60, 50, 30], [186, 40, 58]] as const;
const PINS = [[-256, 4, 24], [-162, 7, 30], [-78, 2, 26], [160, 3, 40]] as const;

/** Status: the cat of the house looks in through the gap, and its paw pushes a cup off the counter, very slowly. It has nothing to do with it. She pushes it back and reads on. */
export const catAndCup: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, plate, board, rays, led, person, faces, often, pale, near, window, behind, white, paper, pick } = onBoard(look);
  const reads: Who = { size: 0.84, head: faces.perm, coat: ink.plum, legs: ink.slate };
  /** It is cream, and dark where a cat of that kind is cold: at the nose, the ears and the paws. */
  const [room, fur, mask, maskDark, insideEar, lidded, seam] = [pick("#cfdadb", "#262d33"), pick("#f2e3cc", "#cdbda8"), pick("#73544a", "#5f463f"), pick("#3f2d2b", "#2c201f"), pick("#a97f72", "#855f55"), pick("#c9ad95", "#a18a78"), pick("#8d6e5e", "#4c3a34")];
  const [iris, pupil] = [pick("#8cc3e4", "#8fc4e2"), pick("#332c38", "#1c1a22")];
  const q = seeded(28);
  const motes = Array.from({ length: 12 }, () => ({ x: 90 + 110 * q(), late: q(), r: 0.6 + 0.6 * q(), sways: 3 + 4 * q() }));
  const opening = `M${LEFT + 9} ${TOP}H${RIGHT_END - 9}Q${RIGHT_END} ${TOP} ${RIGHT_END} ${TOP + 9}V${BOTTOM - 9}Q${RIGHT_END} ${BOTTOM} ${RIGHT_END - 9} ${BOTTOM}H${LEFT + 9}Q${LEFT} ${BOTTOM} ${LEFT} ${BOTTOM - 9}V${TOP + 9}Q${LEFT} ${TOP} ${LEFT + 9} ${TOP}Z`;

  /** What one sees of its face: it looks `gaze` far to that side, with its lids half down. */
  const face = (g: Pen, gaze: number, open: number) => {
    for (const side of [-1, 1]) at(g, 51, 0, 0, 1, () => {
      g.scale(side, 1);
      plate(g, mask, "M11 -70Q21 -85 33 -88.6Q36.4 -88.8 37 -85Q39.6 -72 38 -55Z", 1);
      fill(g, insideEar, "M20.4 -72Q26 -80.6 33.4 -84Q35.6 -73 34.6 -62Z");
      line(g, fur, 1, "M22 -71Q26 -73 28 -78M25.4 -68Q30 -70.6 31.6 -76.4");
    });
    const skull = "M51 -75.6C67 -77.6 84 -72 90 -56C95 -42 88 -28 74 -24H28C14 -28 7 -42 12 -56C18 -72 35 -77.6 51 -75.6Z";
    plate(g, fur, skull, 1);
    // The mask has no edge: it is darkest round the nose, and ends over the eyes.
    g.save();
    g.clip(new Path2D(skull));
    at(g, 51, -48, 0, 1, () => {
      g.scale(1, 0.86);
      const soft = g.createRadialGradient(0, 0, 8, 0, 0, 38);
      soft.addColorStop(0, mask);
      soft.addColorStop(0.36, mask);
      soft.addColorStop(1, light ? "rgba(115,84,74,0)" : "rgba(95,70,63,0)");
      g.fillStyle = soft;
      g.fillRect(-70, -62, 140, 100);
    });
    g.restore();
    for (const side of [-1, 1]) at(g, 51 + side * 19.6, -61, 0, 0.9, () => {
      const eye = "M-12 1C-8 -8 8 -8 12 1C7 9 -7 9 -12 1Z";
      fill(g, iris, eye);
      g.save();
      g.clip(new Path2D(eye));
      oval(g, pupil, 5.6 * gaze, 0.4, 4.9, 7.8);
      oval(g, "#ffffff", 5.6 * gaze + 1.6, -1.8, 1.5, 1.8);
      // The lid. It takes no interest in what its paw does.
      const lid = 14 * (1 - open) - 9.4;
      fill(g, lidded, `M-14 -12H14V${lid}Q0 ${lid - 1.6} -14 ${lid}Z`);
      line(g, pupil, 1.4, `M-13 ${lid}Q0 ${lid - 1.6} 13 ${lid}`);
      g.restore();
      line(g, pupil, 1.5, "M-12.6 1.6C-8 -8 8 -8 12.6 1.6C7 9 -7 9 -12.6 1.6Z");
    });
    fill(g, maskDark, "M45 -51.6Q51 -54 57 -51.6Q56 -47.6 51 -45.6Q46 -47.6 45 -51.6Z");
    line(g, maskDark, 1.2, "M51 -45.6V-42.6Q48 -38.6 43.6 -40.4M51 -42.6Q54 -38.6 58.4 -40.4");
    for (const side of [-1, 1]) for (const [y, to] of [[-47, -51], [-44, -44.6]] as const) line(g, light ? "#ffffff" : "rgba(255,255,255,.6)", 0.9, `M${51 + side * 15} ${y}Q${51 + side * 30} ${y - 3} ${51 + side * 45} ${to}`);
    for (const [x, y] of [[36, -46], [39, -43], [66, -46], [63, -43]] as const) oval(g, maskDark, x, y, 0.7);
  };
  /** Its breast and its shoulders, as far as the opening shows them. */
  const breast = (g: Pen, leans: number) => {
    const [x, y] = [CHIN[0] + leans, CHIN[1]];
    plate(g, fur, `M${x - 33} ${y + 22}C${x - 36} ${y + 2} ${x - 24} ${y - 12} ${x} ${y - 12}S${x + 38} ${y - 8} ${x + 36} ${y + 22}Z`, 1);
    line(g, seam, 0.9, `M${x - 7} ${y + 6}l2 3.4M${x} ${y + 5}v4M${x + 7} ${y + 6}l-2 3.4`);
  };
  /** Its front leg, from the shoulder over the edge of the opening to its round paw, which touches something at `x`, `y`. */
  const leg = (g: Pen, leans: number, x: number, y: number) => {
    const [sx, sy] = [SHOULDER[0] + leans, SHOULDER[1]];
    const bend = Math.min(sy, y) - 9;
    // All of it is one shape. Where it begins it is one with the breast: there is no line.
    const outline = `M${sx - 10} ${sy - 9}Q${(sx + x - 18) / 2} ${bend - 3} ${x - 16} ${y - 7.2}C${x - 9} ${y - 10.4} ${x + 0.6} ${y - 7.4} ${x + 0.6} ${y + 0.4}C${x + 0.6} ${y + 7.4} ${x - 7} ${y + 8} ${x - 13} ${y + 7.4}C${x - 20} ${y + 7} ${sx + 2} ${BOTTOM - 1} ${sx - 14} ${BOTTOM - 2}`;
    /** It gets darker all the way to its paw. */
    const darker = (from: string, to: string) => {
      const down = g.createLinearGradient(sx - 16, sy, x - 5, y);
      for (const [share, colour] of [[0.1, from], [0.9, to]] as const) down.addColorStop(share, colour);
      return down;
    };
    fill(g, darker(fur, mask), `${outline}Z`);
    g.lineWidth = 1;
    g.strokeStyle = darker(seam, maskDark);
    g.stroke(new Path2D(outline));
    // Two short lines between its toes: one sees at once whose foot that is.
    line(g, maskDark, 1.1, `M${x + 0.2} ${y - 1.8}Q${x - 3} ${y - 2.8} ${x - 5.6} ${y - 2}M${x} ${y + 3}Q${x - 3} ${y + 2.4} ${x - 5.6} ${y + 3}`);
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const [x, wide, high] of CANS) {
            fill(g, pale, `M${x} -4V${-high + 12}Q${x} ${-high} ${x + 12} ${-high}H${x + wide - 12}Q${x + wide} ${-high} ${x + wide} ${-high + 12}V-4Z`);
            fill(g, near, `M${x - 3} -4V-9H${x + wide + 3}V-4Z`);
          }
          for (const [x, many, high] of PINS) {
            fill(g, near, `M${x} -4V-14H${x + many * 7.4}V-4Z`);
            for (let i = 0; i < many; i++) fill(g, pale, `M${x + 2 + 7.4 * i} -14V${-high}h3V-14Z`);
          }
          for (const [x, y] of [[-292, -28], [-276, -18], [-208, -38], [-190, -38], [-198, -22], [-104, -23], [-6, -32], [10, -20], [206, -44]] as const) fill(g, light ? near : window(ink.lamp, 0.3), `M${x} ${y}h7v-8h-7Z`);
          // The inside of the lid, and the gap in it.
          fill(g, pale, "M-2 -4V-102Q-2 -108 4 -108H146V-4Z");
          rays(g, [[-206, 14], [-70, 18]]);
        });
        board(g, 16);
        // The matchbox, with the strip on which one strikes a match.
        const { from, to, y } = BOX;
        plate(g, wash(ink.blue, 0.8, 0.76), `M${from} ${FLOOR + 1}V${y}H${to}V${FLOOR + 1}Z`, 0.9);
        plate(g, wash([150, 104, 84], 0.9, 0.7), `M${from + 3} -11.6H${to - 3}V-6.4H${from + 3}Z`, 0.6);
        fill(g, paper, `M${from + 18} -28H${to - 18}V-14H${from + 18}Z`);
        line(g, wash([214, 170, 110], 1, 0.8), 2, `M${from + 32} -15.6V-21`);
        fill(g, wash(ink.red, 0.95, 0.86), `M${from + 32} -27.6Q${from + 36} -23 ${from + 32} -20.4Q${from + 28} -23 ${from + 32} -27.6Z`);
        led(g, SEAT + 20, FLOOR + 1, 66);
        // A thimble to sit on.
        at(g, SEAT, 0, 0, 1, () => {
          plate(g, wash(ink.tin, 0.7, 0.84), `M-10 ${FLOOR + 1}L-7.4 -17Q-7 -19.4 -4 -19.4H6Q9 -19.4 9.4 -17L12 ${FLOOR + 1}Z`, 0.8);
          for (const row of [-14, -10.4, -6.8]) for (let x = -5; x < 9; x += 3.4) oval(g, wash(ink.tin, 1, 0.56), x + (row === -10.4 ? 1.7 : 0), row, 0.8);
        });
      },
      moves: (g, t) => {
        const u = (t + BEGINS) % ROUND;
        // The hand comes, the cup slides back, and the paw is where it was.
        const saves = momentOf(u, [SAVES], 0.9, 0.35);
        const back = smooth((u - SAVES - 0.35) / 0.9);
        const lifts = smooth((u - SAVES - 0.1) / 0.45) * (1 - smooth((u - AGAIN + 0.5) / 0.6));
        /** Small pushes, and a rest after each. */
        const goes = (() => {
          const k = (Math.max(0, u - AGAIN) / (ROUND - AGAIN)) * PUSHES;
          return Math.min(1, (Math.floor(k) + smooth((k % 1) / 0.45)) / PUSHES);
        })();
        const share = u < AGAIN ? 1 - back : goes;
        const cx = HOME + (EDGE - HOME) * share;
        const paw: Place = mix([cx - 6.2, BOX.y - 6.6], [HOME + 4, BOX.y - 20], lifts);
        const leans = LEANS * ((cx - HOME) / (EDGE - HOME)) * (1 - lifts) + 0.6 * often(t, 12);

        for (const { x, late, r, sways } of motes) {
          const k = (t / 60 + late) % 1;
          g.globalAlpha = 0.7 * Math.sin(Math.PI * k);
          oval(g, wash(ink.dust, 0.6, 0.6), x + sways * often(t, 5, late * 8), -88 + 80 * k, r);
        }
        g.globalAlpha = 1;

        // The cat. It looks at nothing in particular, and only for a moment to the right.
        const peeps = momentOf(u, [8.4, 14.6], 0.8, 0.2);
        const caught = momentOf(u, [SAVES + 0.5], 1.4, 0.2);
        g.save();
        g.clip(new Path2D(opening));
        fill(g, room, opening);
        breast(g, leans);
        g.restore();
        line(g, rim, 4.6, opening);
        line(g, wash(ink.tin, 0.8, 0.8), 3.2, opening);

        // The cup, over the edge by half.
        const tips = 0.2 * smooth((share - 0.96) / 0.04) + 0.03 * often(t, 200) * momentOf(u, [SAVES + 0.5], 0.8, 0.2);
        const cup = () => at(g, cx, BOX.y - 0.6, tips, 1, () => {
          line(g, rim, 1.5, "M5 -8.6q5 -.4 4.2 3.2q-1.2 2.4 -5 2");
          plate(g, white, "M-6 -11H6Q5.8 0 2.8 0H-2.8Q-5.8 0 -6 -11Z", 0.9);
          line(g, wash(ink.red, 0.95, 0.8), 1.9, "M-5.4 -6.8H5.4");
          // It does not steam through the paw.
          if (lifts < 0.9) for (const x of [-2, 1.6]) line(g, tone(0.4 * (1 - lifts), [150, 160, 172]), 0.9, `M${x} -13q${1.6 * often(t, 60, x)} -2.4 0 -4.8t0 -4.6`);
        });
        // Its leg lies over the edge of the opening, and its cheek over the shoulder.
        leg(g, leans, ...paw);
        g.save();
        g.clip(new Path2D(opening));
        at(g, CHIN[0] + leans, CHIN[1] + 0.4 * often(t, 12), 0.02 * often(t, 6), 0.72, () => at(g, -51, 24, 0, 1, () => face(g, -0.8 + 1.7 * Math.max(peeps, caught) + 0.12 * often(t, 7), 0.62 * blinks(t, 6.4) + 0.24 * caught)));
        g.restore();
        cup();

        // She reads. Her hand knows where it is.
        const [px, py] = [SEAT, FLOOR + 1];
        const inHers = ([x, y]: Place): Place => [(x - px) / 0.84, (y - py) / 0.84];
        const turnsPage = momentOf(t, [9, 31, 49], 0.9, 0.35);
        person(g, px, py, reads, {
          hips: [1, -20], feet: [[-9.4, -8 - 0.8 * often(t, 14)], [-4.6, -7.4 + 0.8 * often(t, 14)]], knees: [-1, -0.4], way: -0.7, lean: -0.05 - 0.1 * saves, tilt: 0.04 * often(t, 6),
          hands: [mix(mix([-14, -29], [-9, -33], turnsPage), inHers([Math.max(cx + 8, BOX.to + 3), BOX.y - 8]), saves), [-4, -26]], elbows: [[-0.5, 1], [0.6, 1]],
          mood: { gaze: [-0.75, 0.75], open: blinks(t, 12), laughs: 0.25 },
        }, () => {
          // The book does not even go down for it.
          at(g, -10, -27, -0.14, 1, () => {
            plate(g, wash(ink.red, 0.95, 0.8), "M-9 -8L0 -5L9 -8V5L0 8.6L-9 5Z", 0.8);
            plate(g, paper, "M-7.8 -9.4Q-3.6 -10 0 -6.8Q3.6 -10 7.8 -9.4V-7L0 -4L-7.8 -7Z", 0.6);
          });
        });
      },
    },
  };
};
