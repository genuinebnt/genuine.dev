import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { outOfSight } from "./outOfSight";

/** The opening in the front of the house, in the middle of which the wall turns, and the floor of the house. */
const [MIDDLE, HALF, TOP, FLOOR] = [150, 42, -80, -7];
/** The walls at the two sides of it, and where somebody stands and keeps watch. */
const [LEFT, RIGHT, WATCH] = [[64, MIDDLE - HALF], [MIDDLE + HALF, 214], 34] as const;
/** How far the round step before the wall comes out, and how high it is. */
const STEP = { r: 38, high: 4.6 };
/** We look at the house from a little above, and from so far away. */
const EYE = { y: -70, far: 400 };
/** Three times a minute the wall makes half a turn and takes three seconds for it: somebody is gone. Later it makes the other half. A page opens when it is in the middle of the first one, for without the turning one sees only a hen in a house. */
const [ROUND, GOES, COMES, LONG] = [20, -1.75, 10.68, 3];
/** What comes round when the watch turns its head, each time something else. */
type Guest = "hen" | "pine" | "hat";
const GUESTS: readonly Guest[] = ["hen", "pine", "hat"];

/** Topics: the house with the turning wall. The watch has a picture of somebody and looks for them everywhere. Behind its back they have tea, and when it turns round there is a hen, rather surprised. */
export const whoComesRound: MakeOwnPage = (look) => {
  const kit = outOfSight(look);
  const { ink, light, tone, pick, wash, rim, wood, woodDark, stone, cloths, red, white, paper, plate, earth, shade, shed, glass, smoke, pale, near, behind, mist, dark, hood, sock, skins, head, TAU } = kit;
  const [plank, plankShade, plankLine] = [pick("#ddc3a2", "#75615b"), pick("#c9aa86", "#5d4d4b"), pick("#ab8462", "#4a3d3f")];
  const [thatch, thatchDark] = [pick("#d3bd86", "#7d7052"), pick("#a98f59", "#5b5140")];
  const inside = pick("#8d8f9b", "#161a28");
  const watch: Head = { skin: skins.tan, hair: "bun", ink: pick("#4b434e", "#6a6474"), whiskers: pick("#4b434e", "#5d5666") };
  const master = { ...cloths.indigo, skin: skins.warm };
  const [feather, featherShade] = [pick("#c97f4f", "#b9764f"), pick("#a5603a", "#93593f")];

  /** One of the sides of the wall at an angle: where a point of it is seen that is `x` along the wall, at height `y`, and `z` before it. */
  const seenAt = (angle: number) => (x: number, y: number, z: number): Place => {
    const [across, out] = [x * Math.cos(angle) + z * Math.sin(angle), z * Math.cos(angle) - x * Math.sin(angle)];
    const near = EYE.far / (EYE.far - out);
    return [MIDDLE + across * near, EYE.y + (y - EYE.y) * near];
  };
  type Seen = ReturnType<typeof seenAt>;

  /** The watch, 66 high. `peers` is how far it looks into the distance under a hand, `compares` how far the picture is up, and `scratches` how much it does not understand. */
  const guard = (g: Pen, { peers, compares, scratches, gaze, open, brows, t }: { peers: number; compares: number; scratches: number; gaze: Place; open: number; brows: number; t: number }) => {
    for (const side of [-1, 1]) {
      line(g, cloths.slate.shade, 8, `M${side * 4} -26L${side * 5.4} -10`);
      line(g, watch.skin.skin, 4.4, `M${side * 5.4} -10V-3`);
      fill(g, woodDark, `M${side * 5.4 - 5 + side} 0Q${side * 5.4 - 5 + side} -3.4 ${side * 5.4 + side} -3.4T${side * 5.4 + 5 + side} 0Z`);
    }
    at(g, 0, -24, -0.07 * peers + 0.03 * compares, 1, () => {
      /** An arm from its shoulder to a hand, with the elbow `to` that side. */
      const reaches = (side: number, hand: Place, to: Place) => {
        const from: Place = [side * 8, -14];
        const bent = elbow(from, hand, 12, to);
        for (const [ink, wide] of [[cloths.rust.shade, 7.8], [cloths.rust.cloth, 6.4]] as const) line(g, ink, wide, `M${from}L${bent}L${mix(hand, bent, 0.3)}`);
        oval(g, watch.skin.skin, ...hand, 3);
      };
      fill(g, cloths.rust.cloth, "M-8 -18C-12 -13 -11 -2 -11 5H11C11 -2 12 -13 8 -18Z");
      line(g, cloths.rust.shade, 1.4, "M-5 -18L4 -6M5 -18L-1 -9");
      line(g, cloths.slate.shade, 3.6, "M-10.8 -3H10.8");
      at(g, 0, -17.4, -0.05 * peers + 0.07 * scratches, 1.16, () => head(g, watch, { gaze, open, brows }));
      // The picture: a hood, and two eyes. It could be anybody.
      const low: Place = [-16, 2];
      const paperAt = mix(low, [-18, -11], compares);
      reaches(-1, paperAt, [-1, 0.6]);
      at(g, paperAt[0] - 1, paperAt[1] - 1, 0.1 * Math.sin(t * 0.8) - 0.12 * (1 - compares), 1, () => {
        plate(g, paper, "M-9 -10H9V11H-9Z", 0.8);
        at(g, 0, 8.4, 0, 0.72, () => hood(g, master, { brows: -1.4 }));
      });
      oval(g, watch.skin.skin, paperAt[0] + 5.6, paperAt[1] + 9, 2.2, 1.7);
      const brow: Place = [2.6 + 2 * gaze[0], -32.6];
      const crown: Place = [9.6 + 1.6 * Math.sin(t * 11) * scratches, -36 - 0.8 * Math.cos(t * 11) * scratches];
      const hand = mix(mix([13.6, 1], crown, scratches), brow, peers);
      reaches(1, hand, [1, -0.1]);
      // Flat over the eyes, against a sun that is not there.
      if (peers > 0.4) at(g, ...hand, 0.1, smooth((peers - 0.4) / 0.4), () => oval(g, watch.skin.skin, -4, 0.4, 6.6, 2.2));
    });
  };
  /** Who is looked for, 44 high, on a cushion with a cup of tea. `alarm` from 0 to 1: it is time to go, or not yet quite certain that it was not. */
  const hides = (g: Pen, t: number, sips: number, alarm: number) => {
    fill(g, master.shade, "M-20 -1C-22 -8 -12 -13 0 -13C12 -13 22 -8 20 -1Q0 3 -20 -1Z");
    at(g, 13, 0.6, 0.12, 0.8, () => sock(g, master.cloth));
    fill(g, master.cloth, "M-9 -27C-14 -22 -13 -9 -12 -4Q0 0 12 -4C13 -9 14 -22 9 -27Z");
    line(g, master.shade, 1.4, "M-5 -26L4 -13M5 -26L-1 -17");
    const drinks: Place = [0, -17 - 5 * sips];
    at(g, 0, -25.4, -0.04 * sips, 1.12, () => hood(g, master, { gaze: mix([-0.1, 0.3], [-1, -0.1], alarm), open: Math.max(alarm, blinks(t, 15) * (1 - 0.9 * sips)), wide: 0.8 * alarm, brows: 1.6 * alarm }));
    for (const side of [-1, 1]) {
      const [from, hand]: readonly Place[] = [[side * 10, -22], [side * 4.4, drinks[1] + 2]];
      const bent = elbow(from, hand, 8.6, [side, 0.9]);
      for (const [colour, wide] of [[master.shade, 6.6], [master.cloth, 5.2]] as const) line(g, colour, wide, `M${from}L${bent}L${mix(hand, bent, 0.3)}`);
    }
    at(g, drinks[0], drinks[1] + 5, 0, 1, () => cup(g));
    for (const side of [-1, 1]) oval(g, master.skin.skin, side * 4.6, drinks[1] + 1.6, 2.2);
    steam(g, t, drinks[0] + 8, drinks[1] + 2, 1 - sips);
  };
  const steam = (g: Pen, t: number, x: number, y: number, much: number) => {
    for (const i of [0, 1]) {
      const u = (t / 5 + i * 0.5) % 1;
      g.save();
      g.globalAlpha *= 0.8 * much * Math.sin(Math.PI * u);
      line(g, tone(light ? 0.32 : 0.56, ink.line), 1.6, `M${x - 1 + i * 2.6} ${y - 10 * u}q3 -3 0 -6t0 -6`);
      g.restore();
    }
  };

  /** The hen, 38 high. `looks` is where her head turns, from -1 to 1. */
  const hen = (g: Pen, looks: number, open: number, breath: number, flap = 0) => {
    fill(g, featherShade, "M-9 -12C-19 -14 -22 -24 -20 -30C-15 -27 -15 -24 -11 -23C-12 -29 -9 -32 -6 -33C-6 -26 -2 -22 0 -18Z");
    fill(g, feather, `M0 0C-13 0 ${-17 - breath} -7 ${-16 - breath} -14C-14 -21 -7 -22 -5.4 -29H5.4C7 -22 14 -21 ${16 + breath} -14C${17 + breath} -7 13 0 0 0Z`);
    fill(g, pick("#f0d3a6", "#d8b994"), "M0 -2C-8 -2 -9 -9 -6 -15Q0 -11 6 -15C9 -9 8 -2 0 -2Z");
    for (const side of [-1, 1]) at(g, side * 14, -15, -side * 0.9 * flap, 1, () => fill(g, featherShade, `M0 -1C${side * 5} 3 ${side * 3} 11 ${-side * 3} 11.6C${-side * 6} 8 ${-side * 5} 1 0 -1Z`));
    at(g, 1.6 * looks, -29, 0.07 * looks, 1, () => {
      fill(g, red, `M-4.6 -6C-7 -12 -3 -13 -2 -9.6C-2.4 -15 2.4 -15 2 -9.6C3 -13 7 -12 4.6 -6Z`);
      oval(g, feather, 0, 0, 7.8, 7.6);
      oval(g, red, 2.6 * looks - 1.7, 6.4, 1.7, 3);
      oval(g, red, 2.6 * looks + 1.7, 6.4, 1.7, 3);
      for (const side of [-1, 1]) {
        const x = side * 4.5 + 1.9 * looks;
        if (open < 0.3) line(g, dark, 1.1, `M${x - 2} -1q2 1.4 4 0`);
        else {
          oval(g, white, x, -1.4, 3, 3.2 * open);
          oval(g, dark, x + 1.1 * looks, -1.2, 1.4, 1.5 * open);
        }
      }
      fill(g, pick("#e9a63c", "#d79c46"), `M${3 * looks - 2.8} .8Q${3 * looks} -.8 ${3 * looks + 2.8} .8L${4.6 * looks} 5Z`);
    });
  };
  const cushion = (g: Pen, dent: number) => {
    fill(g, cloths.plum.shade, "M-21 0C-24 -3 -23 -6 -20 -7H20C23 -6 24 -3 21 0Q0 2 -21 0Z");
    fill(g, cloths.plum.cloth, `M-20 -3.4C-23 -5.4 -21 -8 -17 -8Q0 ${-8.6 + 4.4 * dent} 17 -8C21 -8 23 -5.4 20 -3.4Q0 -1 -20 -3.4Z`);
    for (const side of [-1, 1]) line(g, wash(ink.gold, 1, 0.8), 1.4, `M${side * 20.6} -5l${side * 3} 3`);
  };
  const cup = (g: Pen) => {
    plate(g, white, "M-4.6 -8H4.6L3.6 0H-3.6Z", 0.8);
    line(g, wash(ink.cloth, 0.8, 0.8), 1.2, "M-4.2 -5.4H4.2");
  };
  /** A small pine in its pot, 46 high, and it sways after it has come. */
  const pine = (g: Pen, sways: number) => {
    line(g, stone, 2.4, "M-10 0H10");
    plate(g, cloths.slate.cloth, "M-14 -10H14L10 0H-10Z", 0.8);
    plate(g, cloths.slate.shade, "M-15.6 -12.6H15.6V-9.4H-15.6Z", 0.7);
    at(g, 0, -12, sways, 1, () => {
      line(g, woodDark, 4, "M0 0C-6 -7 7 -10 1 -18C-1 -22 1 -24 2 -26M2 -12Q9 -13 13 -17M0 -7Q-7 -9 -11 -13");
      for (const [x, y, w] of [[-12, -14, 9], [14, -18, 9.6], [2, -28, 13]] as const) {
        fill(g, wash(ink.pine, 0.98, 0.62), `M${x - w} ${y + 1}C${x - w - 1} ${y - 4} ${x - w * 0.6} ${y - 5} ${x - w * 0.5} ${y - 4.6}C${x - w * 0.3} ${y - 9} ${x + w * 0.4} ${y - 9} ${x + w * 0.5} ${y - 4.6}C${x + w} ${y - 5} ${x + w + 1} ${y - 2} ${x + w} ${y + 1}Z`);
        line(g, wash(ink.moss, 0.96, 0.8), 1, `M${x - w * 0.4} ${y - 4}q${w * 0.4} -2.6 ${w * 0.8} 0`);
      }
    });
  };
  /** A pair of sandals, and a straw hat under which something moves: `up` is how far it has been lifted. */
  const hat = (g: Pen, up: number, looks: number, open: number) => {
    for (const x of [18, 28]) {
      fill(g, wash(ink.gold, 0.96, 0.72), `M${x - 3.6} 1C${x - 5} -4 ${x - 3} -9 ${x} -9C${x + 3} -9 ${x + 5} -4 ${x + 3.6} 1Z`);
      line(g, red, 1.5, `M${x} -7.4L${x - 3} -2.6M${x} -7.4L${x + 3} -2.6`);
    }
    if (up > 0.02) {
      g.save();
      g.beginPath();
      g.rect(-36, -60, 46, 60);
      g.clip();
      at(g, -10, 30 - 29 * up, 0, 1, () => hen(g, looks, open, 0));
      g.restore();
    }
    at(g, -10 + 1.4 * looks * up, -35.5 * up, 0.06 * looks * up, 1, () => {
      fill(g, thatchDark, "M-25 -1Q0 5 25 -1Q0 -6 -25 -1Z");
      fill(g, wash(ink.gold, 0.84, 0.72), "M-25 -1Q-10 -8 0 -22Q10 -8 25 -1Q0 4 -25 -1Z");
      line(g, wash(ink.wood, 0.7, 0.4), 0.7, "M-16 -3Q0 1 16 -3M-10 -8.6Q0 -5.6 10 -8.6M-5 -14.6Q0 -13 5 -14.6M0 -22V1");
    });
  };

  /** The wall itself, whichever side of it is seen. */
  const wall = (g: Pen, seen: Seen, dim: number) => {
    const face = (x0: number, x1: number, y0: number, y1: number) => `M${seen(x0, y0, 0)}L${seen(x1, y0, 0)}L${seen(x1, y1, 0)}L${seen(x0, y1, 0)}Z`;
    fill(g, plank, face(-HALF + 1, HALF - 1, TOP, FLOOR));
    for (let x = -28; x <= 28; x += 14) line(g, plankLine, 0.8, `M${seen(x, TOP, 0)}L${seen(x, FLOOR, 0)}`);
    for (const [x0, x1, y0, y1] of [[-HALF + 1, -HALF + 6, TOP, FLOOR], [HALF - 6, HALF - 1, TOP, FLOOR], [-HALF + 1, HALF - 1, TOP, TOP + 6]] as const) plate(g, wood, face(x0, x1, y0, y1), 0.7);
    if (dim > 0) {
      g.save();
      g.globalAlpha *= dim;
      fill(g, plankShade, face(-HALF + 1, HALF - 1, TOP, FLOOR));
      g.restore();
    }
  };
  /** What belongs to one side of the wall: the round step, the shelf with the lamp, and whoever has come with it. */
  const side = (g: Pen, seen: Seen, t: number, guest: Guest | "master", since: number) => {
    // The shelf is up on the left, and the lamp stands on it.
    const [shelfFrom, shelfTo] = [seen(-34, -52, 7), seen(-15, -52, 7)];
    line(g, woodDark, 3, `M${shelfFrom}L${shelfTo}`);
    const lamp = seen(-24.5, -53.4, 7);
    const narrow = Math.max(0.3, Math.abs(shelfTo[0] - shelfFrom[0]) / 19);
    at(g, ...lamp, 0, 1, () => {
      g.scale(narrow, 1);
      fill(g, glass(paper, "#ffe0a4"), "M-6 -1V-16H6V-1Z");
      line(g, woodDark, 1, "M-6 0V-16M6 0V-16M-6 -8.4H6M0 -1V-16");
      line(g, woodDark, 1.6, "M-7.4 -16.4H7.4M-6.6 -.6H6.6");
    });

    const rimOf = (y: number) => Array.from({ length: 19 }, (_, i) => seen(STEP.r * Math.cos((i / 18) * Math.PI), y, STEP.r * Math.sin((i / 18) * Math.PI)));
    const [up, low] = [rimOf(FLOOR - STEP.high), rimOf(FLOOR)];
    fill(g, plankShade, up.map((place, i) => (i ? `M${up[i - 1]}L${place}L${low[i]}L${low[i - 1]}Z` : "")).join(""));
    line(g, rim, 0.8, `M${low.join("L")}`);
    plate(g, plank, `M${up.join("L")}Z`, 0.8);

    const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
    const stands = (x: number, z: number, draw: () => void) => {
      const [px, py] = seen(x, FLOOR - STEP.high, z);
      at(g, px, py, 0, 1, draw);
    };
    if (guest === "master") stands(-2, 19, () => {
      cushion(g, 1);
      at(g, 0, -4, 0, 1.04, () => hides(g, t, momentOf(since, [0.9, 2.9], 0.7, 0.35), since < 1 ? 1 - smooth(since / 0.7) : smooth((since - 4.2) / 0.25)));
    });
    else if (guest === "hen") {
      stands(-5, 19, () => {
        cushion(g, 1);
        // To the left, to the right, and to us: a moment ago this was the kitchen.
        const looks = Math.sin(since * 1.5) * (0.55 + 0.45 * Math.abs(Math.sin(since * 0.42)));
        at(g, 0, -5, 0, 1.06, () => hen(g, looks, blinks(t, 6.4), 0.5 * often(14), 0.5 * Math.exp(-1.4 * Math.abs(since)) * Math.abs(Math.sin(since * 14))));
      });
      // And the tea is still warm.
      stands(26, 18, () => {
        cup(g);
        steam(g, t, 0, -10, 1);
      });
    } else if (guest === "pine") stands(0, 18, () => pine(g, 0.12 * Math.exp(-0.7 * Math.max(0, since)) * Math.sin(since * 6) + 0.012 * often(11)));
    else stands(-2, 18, () => {
      const up = smooth((since - 1.8) / 0.7) * (1 - smooth((since - 8.4) / 0.4)) * (0.94 + 0.06 * Math.sin(since * 3));
      hat(g, up, Math.sin(since * 1.4), blinks(t, 5));
    });
  };
  /** The end of a roof of the village, its ridge `wide`. */
  const farRoof = (g: Pen, colour: string, x: number, y: number, wide: number) =>
    fill(g, colour, `M${x - wide * 0.72} 0V${y + 17}L${x - wide * 0.86} ${y + 18}Q${x - wide * 0.56} ${y + 12} ${x - wide * 0.4} ${y}H${x + wide * 0.4}Q${x + wide * 0.56} ${y + 12} ${x + wide * 0.86} ${y + 18}L${x + wide * 0.72} ${y + 17}V0ZM${x - wide * 0.46} ${y + 1}V${y - 2.6}H${x + wide * 0.46}V${y + 1}Z`);

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The ridge of the village, roof by roof, and the one with the smoke is the third.
          for (const [x, y, w] of [[-292, -28, 44], [-210, -40, 48], [-128, -52, 50], [-44, -64, 54]] as const) farRoof(g, pale, x, y, w);
          for (const [x, y, w] of [[-252, -22, 46], [-166, -31, 50], [-78, -41, 52], [6, -51, 50]] as const) farRoof(g, near, x, y, w);
          mist(g, -190, -12, 110, 10, 0.8);
          mist(g, -40, -14, 90, 10, 0.7);
        });
        earth(g);
        shade(g, (LEFT[0] + RIGHT[1]) / 2, 0, 90);
        shade(g, WATCH, 0, 16);
        // Stones, a floor on them, and four posts.
        for (const x of [69, 106, MIDDLE, 194, 210]) plate(g, stone, `M${x - 7} 0Q${x - 7} -4.6 ${x} -4.6T${x + 7} 0Z`, 0.6);
        for (const [x0, x1] of [LEFT, RIGHT]) {
          fill(g, light ? "#fffaf0" : tone(0.6, [150, 142, 150]), `M${x0} ${TOP}H${x1}V${FLOOR}H${x0}Z`);
          fill(g, plank, `M${x0} -34H${x1}V${FLOOR}H${x0}Z`);
          for (let x = x0 + 9; x < x1; x += 9) line(g, plankLine, 0.7, `M${x} -34V${FLOOR}`);
          plate(g, wood, `M${x0} -36H${x1}V-33H${x0}Z`, 0.6);
        }
        // A round window with bars at the left, and at the right the radishes have been hung up to dry.
        fill(g, light ? tone(0.36, ink.line) : "#141826", "M76 -56a11 11 0 1 0 22 0a11 11 0 1 0 -22 0Z");
        line(g, wood, 1.8, "M76 -56a11 11 0 1 0 22 0a11 11 0 1 0 -22 0ZM81.4 -65V-47M87 -67V-45M92.6 -65V-47");
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          smoke(g, -92, -41, t, 34);
          smoke(g, -66, -41, (t + 21) % 60, 30);
        });

        const s = t % ROUND;
        // The next guest gets on while the wall is before it.
        const isEarly = s > 15;
        const now = isEarly ? s - ROUND : s;
        const guest = GUESTS[(Math.floor(t / ROUND) + (isEarly ? 1 : 0)) % GUESTS.length];
        const angle = Math.PI * (smooth((now - GOES) / LONG) + smooth((now - COMES) / LONG));

        // While the watch looks into the distance, it all happens behind its back.
        const peers = 1 - smooth((now - 0.5) / 0.6) * (1 - smooth((now - COMES + 1.4) / 0.7));
        const compares = smooth((now - 1.5) / 0.6) * (1 - smooth((now - COMES + 1.7) / 0.6));
        const reads = momentOf(now, [2.4, 4.6, 7.4], 0.7, 0.25);
        const distant: Place = [-1, -0.1 + 0.1 * often(9)];
        const onIt = mix([1, 0.1], [-0.8, 0.9], reads);
        at(g, WATCH, 0, 0, 1, () => guard(g, { peers, compares, scratches: momentOf(now, [5.4], 1.6, 0.4), gaze: mix(onIt, distant, peers), open: blinks(t, 3.9), brows: 1.4 * compares * (1 - reads) - 0.6 * peers, t }));

        // Behind the wall it is the inside of the house, and everything goes round in it.
        const door = `M${MIDDLE - HALF} ${TOP}H${MIDDLE + HALF}V${FLOOR}H${MIDDLE - HALF}Z`;
        fill(g, inside, door);
        fill(g, tone(light ? 0.36 : 0.5, ink.wood), `M${MIDDLE - HALF} -14H${MIDDLE + HALF}V${FLOOR}H${MIDDLE - HALF}Z`);
        const sides = [
          { seen: seenAt(angle), guest: "master", out: Math.cos(angle), since: (now + ROUND - COMES - LONG) % ROUND },
          { seen: seenAt(angle - Math.PI), guest, out: -Math.cos(angle), since: now - GOES - LONG },
        ] as const;
        const [back, front] = sides[0].out < 0 ? sides : [sides[1], sides[0]];
        g.save();
        // What is behind is seen through the opening and nowhere else.
        g.clip(new Path2D(door));
        if (front.out < 0.999) side(g, back.seen, t, back.guest, back.since);
        g.restore();
        wall(g, front.seen, 0.7 * (1 - front.out));
        side(g, front.seen, t, front.guest, front.since);
        const lit = smooth(front.out * 1.4);
        if (!light) shed(g, ...front.seen(-24.5, -61, 7), 50, 0.4 * lit);

        // The frame of the opening, the posts and the straw of the roof are before it all.
        for (const x of [LEFT[0] + 2, MIDDLE - HALF - 1.6, MIDDLE + HALF + 1.6, RIGHT[1] - 2]) plate(g, wood, `M${x - 3} ${FLOOR + 3}V${TOP - 4}H${x + 3}V${FLOOR + 3}Z`, 0.8);
        for (const [i, x] of [199.4, 207].entries()) at(g, x, TOP + 3, 0.05 * often(9, i * 0.6), 1, () => {
          line(g, woodDark, 0.8, "M0 -4V5");
          plate(g, white, "M-3.4 7C-4 13 -1.4 23 .4 27C2 22 4 13 3.4 7Q0 4.6 -3.4 7Z");
          for (const dx of [-3, 0, 3]) line(g, wash(ink.moss, 1, 0.8), 1.8, `M0 7L${dx} 1`);
        });
        fill(g, thatchDark, `M51 ${TOP - 2}L70 -100H208L227 ${TOP - 2}Q139 ${TOP + 3} 51 ${TOP - 2}Z`);
        fill(g, thatch, `M48 ${TOP - 7}C55 -98 72 -118 82 -134H196C206 -118 223 -98 230 ${TOP - 7}Q139 ${TOP - 2} 48 ${TOP - 7}Z`);
        line(g, thatchDark, 0.8, Array.from({ length: 17 }, (_, i) => `M${59 + i * 10} ${TOP - 6.4 + 3 * Math.sin((i / 16) * Math.PI)}l${(i - 8) * 0.18} -9`).join(""));
      },
    },
  };
};
