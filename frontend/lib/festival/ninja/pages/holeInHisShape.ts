import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { outOfSight } from "./outOfSight";

/** The sliding door: its middle, half its width, its upper edge and its lower one. It leaves a gap at the left, and there one looks into the garden too. */
const DOOR = { x: 90, half: 43, top: -92, low: -5 };
/** The gap, and how far a door has to go until it is behind the wall. */
const [GAP, AWAY] = [{ from: 27, to: DOOR.x - DOOR.half }, 112];
/** The pot of paste, and the lamp. */
const [PASTE, LAMP] = [146, 201];
/** Three times a minute: the brush goes round the hole, a fresh sheet, somebody has just been able to stop, and the door goes aside. A page opens while the brush is at work. */
const [ROUND, PASTED, FETCHES, LAID, SMOOTH, STOPS, PUSHES, GOES, SLID, TAKES, BEGINS] = [20, 4, 6.8, 9.9, 11.6, 12, 14.2, 15, 17, 17.2, 18.9];
/** How far she stands from the middle of the sheet when she has it by its edge, and how far she goes along with the door. */
const [BESIDE, ALONG] = [52, 22];
/** Where she is while she has no brush: from the pot out of the picture and back with the sheet, a leap away from it, to the door again, along with that, and to the pot. */
const HERS = waypoints([[5.2, 172, 0], [6.7, 262, 0], [FETCHES, 262, 0], [FETCHES + 0.01, 318, 0], [LAID, DOOR.x + BESIDE, 0], [STOPS + 0.05, DOOR.x + BESIDE, 0], [STOPS + 0.35, 158, 0], [13.6, 158, 0], [PUSHES + 0.2, 140, 0], [GOES, 140, 0], [15.6, 140 - ALONG, 0], [15.8, 140 - ALONG, 0], [TAKES - 0.1, 172, 0]]);
/** So much of the way round the hole is done at a second, from 0 to 1. She begins at its head, a little before a round does. */
const doneAt = (s: number) => Math.max(0, Math.min(1, ((s > SLID ? s - ROUND : s) + ROUND - BEGINS) / (ROUND - BEGINS + PASTED)));
/** Where she stands. For the far side of the hole she has to come nearer. */
const standsAt = (s: number) => {
  if (s > PASTED + 1 && s < TAKES) return HERS(s)[0];
  const done = doneAt(s);
  const pastes = 160 - 9 * (1 - smooth((done - 0.04) / 0.12)) - 24 * smooth((done - 0.5) / 0.14) + 10 * smooth((done - 0.9) / 0.1);
  const atPot = s > TAKES ? 1 - smooth((s - TAKES - 0.2) / 1.3) : smooth((s - PASTED) / 1);
  return pastes + (172 - pastes) * atPot;
};
/** Half of one of her arms, how long the brush is, and how it lies in the pot: where one takes hold of it, which way its hairs are from there, and how far. */
const [HALF_ARM, LONG, LIES] = [11.8, 73, { grip: [163.8, -26] as Place, way: 2.62, far: 24 }] as const;

type Curve = readonly [x1: number, y1: number, x2: number, y2: number, x: number, y: number];
/** Somebody in a great hurry, 78 high: head, scarf, two arms, two legs. His feet are at 0. */
const SHAPE: { from: Place; curves: readonly Curve[] } = {
  from: [-6, -53],
  curves: [
    [-13, -56, -12, -78, 0, -78], [12, -78, 13, -57, 6, -54],
    [14, -62, 20, -53, 31, -63], [32, -61, 32, -58, 31, -55], [23, -48, 18, -53, 12, -49],
    [17, -46, 21, -43, 25, -38], [33, -40, 35, -29, 27, -28], [20, -28, 15, -35, 11, -38],
    [10, -33, 9, -29, 11, -25], [17, -22, 21, -16, 23, -9], [30, -8, 32, -3, 26, -1], [21, 0, 16, 0, 14, -2], [13, -10, 7, -16, 0, -18],
    [-4, -14, -9, -10, -16, -4], [-20, 2, -26, -1, -27, -6], [-27, -9, -25, -12, -21, -14], [-15, -18, -11, -23, -10, -29],
    [-10, -33, -10, -36, -11, -39], [-18, -40, -24, -45, -27, -52], [-35, -54, -34, -66, -26, -64], [-20, -63, -19, -57, -18, -52], [-15, -49, -11, -50, -6, -53],
  ],
};
const OUTLINE = `M${SHAPE.from}${SHAPE.curves.map((curve) => `C${curve}`).join("")}Z`;
/** Places on its edge, all the way round and equally far from each other, for the brush. */
const EDGE = (() => {
  const dots: Place[] = [];
  let [x0, y0] = SHAPE.from;
  for (const [x1, y1, x2, y2, x3, y3] of SHAPE.curves) {
    for (let i = 0; i < 12; i++) {
      const [u, v] = [i / 12, 1 - i / 12];
      dots.push([v ** 3 * x0 + 3 * v * v * u * x1 + 3 * v * u * u * x2 + u ** 3 * x3, v ** 3 * y0 + 3 * v * v * u * y1 + 3 * v * u * u * y2 + u ** 3 * y3]);
    }
    [x0, y0] = [x3, y3];
  }
  dots.push(SHAPE.from);
  const far = [0];
  for (const [i, [x, y]] of dots.slice(1).entries()) far.push(far[i] + Math.hypot(x - dots[i][0], y - dots[i][1]));
  return Array.from({ length: 121 }, (_, i): Place => {
    const to = (i / 120) * far[far.length - 1];
    const next = Math.max(1, far.findIndex((so) => so >= to - 1e-6));
    return mix(dots[next - 1], dots[next], (to - far[next - 1]) / (far[next] - far[next - 1] || 1));
  });
})();
/** The place on its edge after so much of the way round, from 0 to 1. */
const edgeAt = (u: number): Place => {
  const i = Math.min(119, Math.floor(u * 120));
  return mix(EDGE[i], EDGE[i + 1], u * 120 - i);
};
const PALM = "M-3.6 6C-6 3 -6 -1 -4.6 -3L-5 -8Q-3.6 -9.6 -2.6 -8L-2.2 -4L-1.6 -10Q0 -11.6 1 -10L1 -4L2.4 -9Q4 -10 4.8 -8.4L4 -2.6L6.6 -5Q8.4 -5 8 -3L5 3C4 6 0 8 -3.6 6Z";

/** Changelog: a paper door, and in it a hole with a head, two arms, two legs and the end of a scarf. She mends it. It is not the last one. */
export const holeInHisShape: MakeOwnPage = (look) => {
  const kit = outOfSight(look);
  const { ink, light, tone, pick, wash, rim, wood, woodDark, paperDark, cloths, white, plate, boards, shade, shine, paperLamp, dusk, pale, behind, dark, skins, head, TAU } = kit;
  const her: Head = { skin: skins.tan, hair: "bun", ink: pick("#aaa6b2", "#b4b0be"), glasses: pick("#6a4a40", "#8a665a") };
  const wet = pick("rgba(120,168,196,.62)", "rgba(150,190,226,.6)");
  const [hill, water, stone, sheen] = [tone(light ? 0.34 : 0.3, ink.pine), tone(light ? 0.42 : 0.46, ink.water), tone(light ? 0.66 : 0.5, ink.cliff), tone(light ? 0.36 : 0.14, light ? ink.sky : [96, 116, 196])];

  /** The garden behind the doors: a pond with a stone, and a ring on the water where something has just jumped in. */
  const garden = (g: Pen, t: number) => {
    const [from, to] = [GAP.from - 2, DOOR.x + DOOR.half + 2];
    const all = `M${from} ${DOOR.top}H${to}V${DOOR.low}H${from}Z`;
    fill(g, sheen, all);
    dusk(g, all, [DOOR.top, -36]);
    fill(g, hill, `M${from} -44Q50 -58 76 -46T118 -50T${to} -44V-34H${from}Z`);
    fill(g, water, `M${from} -36H${to}V${DOOR.low}H${from}Z`);
    for (const [i, x] of [70, 104, 40].entries()) {
      const u = (t / 5 + i * 0.37) % 1;
      g.save();
      g.globalAlpha *= 0.9 * Math.sin(Math.PI * u);
      g.strokeStyle = white;
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(x, -24 + i * 7, 3 + 17 * u, 1 + 4 * u, 0, 0, TAU);
      g.stroke();
      g.restore();
    }
    // It lies where only the gap shows it, for behind the hole there has to be nothing but water.
    fill(g, stone, "M24 -26C25 -35 31 -40 37 -38C44 -37 47 -31 47 -26Q36 -22 24 -26Z");
    for (const [x, h] of [[33, 20], [37, 27], [41, 17]] as const) line(g, wash(ink.pine, 0.7, 0.56), 1.6, `M${x} ${DOOR.low}Q${x} ${DOOR.low - h * 0.6} ${x + 3} ${DOOR.low - h}`);
  };
  /** A door of paper in its frame, with its middle at 0. With a hole in it one sees through. */
  const door = (g: Pen, hasHole: boolean) => {
    const { half, top, low } = DOOR;
    g.save();
    if (hasHole) {
      const cut = new Path2D(`M${-half - 4} ${top - 4}H${half + 4}V${low + 4}H${-half - 4}Z`);
      cut.addPath(new Path2D(OUTLINE), { e: 0, f: -9 });
      g.clip(cut, "evenodd");
    }
    fill(g, light ? "#fffaf0" : tone(0.72, [208, 200, 198]), `M${-half} ${top}H${half}V${low}H${-half}Z`);
    line(g, wood, 1.5, `M${-half} -64H${half}M${-half} -36H${half}M-14.4 ${top}V${low}M14.4 ${top}V${low}`);
    g.restore();
    if (hasHole) at(g, 0, -9, 0, 1, () => {
      // Its edge is torn, and a few bits of paper still hang on it.
      line(g, light ? "#ffffff" : tone(0.9, [226, 220, 220]), 2.6, OUTLINE);
      line(g, rim, 0.7, OUTLINE);
    });
    line(g, woodDark, 4.4, `M${-half + 1} ${top + 2}H${half - 1}V${low - 2}H${-half + 1}Z`);
    oval(g, woodDark, half - 7.4, -46, 1.8, 4.4);
  };
  /** The fresh sheet, a little larger than the hole. `stops` is how far somebody has run into it from behind, from 0 to 1. */
  const sheet = (g: Pen, stops: number, shines: number) => {
    plate(g, light ? "#ffffff" : tone(0.86, [226, 220, 222]), "M-37 -89L37 -88.4L37.4 -7.6L-36.6 -7Z", 0.8);
    g.save();
    g.globalAlpha *= 0.1 + 0.12 * shines;
    at(g, 0, -9, 0, 1, () => fill(g, wash(ink.water, 0.8, 0.5), OUTLINE));
    g.restore();
    if (stops <= 0) return;
    g.save();
    g.globalAlpha *= Math.min(1, stops);
    const [fold, lit] = [pick("#a9a4b8", "#777089"), pick("#ffffff", "#f2eef4")];
    // Two palms and a nose, and the paper is tight between them.
    line(g, fold, 0.9, "M-16 -50Q-12 -47 -9.4 -49M16 -50Q12 -47 9.4 -49M-15 -44Q-8 -38 -4 -42M15 -44Q8 -38 4 -42M0 -72V-76M-5 -71L-8 -75M5 -71L8 -75");
    for (const side of [-1, 1]) at(g, side * 23, -52, side * 0.12, 1.25, () => {
      g.scale(side, 1);
      fill(g, fold, PALM);
      at(g, -0.9, -0.9, 0, 0.92, () => fill(g, lit, PALM));
    });
    fill(g, fold, "M-2 -67C-3 -60 -8 -57 -7.6 -52C-7 -46.4 9.4 -45.6 9.4 -52C9.4 -57 5 -60 4 -67Q1 -69.4 -2 -67Z");
    fill(g, lit, "M-2.6 -67C-3.4 -60 -8.6 -57 -8 -52.6C-7 -48 6.6 -47.6 7 -52.6C7 -57 3 -60 2.6 -67Q0 -69 -2.6 -67Z");
    // His eyes are shut, and that is right.
    for (const side of [-1, 1]) line(g, fold, 1.2, `M${side * 9 - 3.2} -62.4q3.2 2.8 6.4 0`);
    line(g, fold, 1.2, "M-3.6 -41.6Q0 -44 3.6 -41.6");
    g.restore();
  };

  /** The brush, held at `grip`: its hairs are `far` from there in the direction `way`, and the rest of its long handle stands out on the other side. */
  const brush = (g: Pen, grip: Place, way: number, far: number) => at(g, ...grip, way, 1, () => {
    line(g, wood, 2.6, `M${far - LONG} 0H${far - 7}`);
    line(g, woodDark, 5.4, `M${far - 9} 0H${far - 7}`);
    line(g, rim, 6.2, `M${far - 5.6} 0H${far - 2}`);
    line(g, white, 5, `M${far - 5.6} 0H${far - 2}`);
  });
  /** She who mends the doors, 64 high, her feet at 0, 0. All of her but the arms. */
  const mender = (g: Pen, { steps, walks, breath, sinks }: { steps: number; walks: number; breath: number; sinks: number }, face: () => void) => {
    for (const side of [-1, 1]) {
      const swing = side * walks * Math.sin(steps);
      const [foot, up] = [side * 4.4 + 6 * swing, 3 * walks * Math.max(0, side * Math.cos(steps))];
      line(g, cloths.slate.shade, 7, `M${side * 4} -17L${foot} ${-4 - up}`);
      fill(g, dark, `M${foot - 4.4} ${-up}Q${foot - 4.4} ${-5 - up} ${foot} ${-5 - up}T${foot + 4.4} ${-up}Z`);
    }
    fill(g, cloths.pine.cloth, `M-8 -42.6C${-11.6 - breath} -34 -12 -22 -12.4 -11Q0 -8.6 12.4 -11C12 -22 ${11.6 + breath} -34 8 -42.6Q0 -45.4 -8 -42.6Z`);
    // Her apron has had its share of the paste.
    fill(g, white, "M-8.4 -27H8.4L9.4 -11.6Q0 -9.8 -9.4 -11.6Z");
    for (const [x, y, wide] of [[-4, -19, 2], [3.6, -15, 2.6], [1, -23, 1.4]] as const) oval(g, paperDark, x, y, wide, wide * 0.7);
    line(g, wash(ink.gold, 0.96, 0.72), 3.4, "M-11 -27.4Q0 -25.4 11 -27.4");
    line(g, cloths.pine.shade, 1.3, "M-5 -43L4 -29M5 -43L0 -35");
    at(g, 0, -42.6 + 1.6 * sinks, 0.05 * sinks, 1, face);
  };
  const herArm = (g: Pen, shoulder: Place, hand: Place, bends: Place, isFlat: number) => {
    const bent = elbow(shoulder, hand, HALF_ARM, bends);
    line(g, her.skin.skin, 5.2, `M${bent}L${hand}`);
    // The sleeves are turned up, and end below the elbow: ending on it they would make a joint like a puppet's.
    for (const [colour, wide] of [[cloths.pine.shade, 7.8], [cloths.pine.cloth, 6.4]] as const) line(g, colour, wide, `M${shoulder}L${bent}L${mix(bent, hand, 0.3)}`);
    oval(g, her.skin.skin, ...hand, 3, 2.8);
    if (isFlat > 0.1) for (const dx of [-2, 0, 2]) line(g, her.skin.skin, 1.7, `M${hand}l${dx * 1.2 * isFlat} ${-4.4 * isFlat}`);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // The doors along the passage. Each of them has been mended already.
          // Somebody's figure is seen before any hill, and at dusk what is far off gets darker: so they are paler then.
          g.globalAlpha = 1 - 0.45 * look.hour.warm;
          for (const [i, x] of [-300, -216, -132, -48].entries()) {
            line(g, pale, 1.8, `M${x - 38} -88H${x + 38}V-6H${x - 38}Z`);
            line(g, pale, 0.7, `M${x - 38} -62H${x + 38}M${x - 38} -34H${x + 38}M${x - 13} -88V-6M${x + 13} -88V-6`);
            at(g, x, -8, 0, 0.92, () => {
              if (i % 2) g.scale(-1, 1);
              fill(g, pale, OUTLINE);
            });
          }
          fill(g, pale, "M-330 -97H20V-92H-330Z");
          g.globalAlpha = 1;
        });
        boards(g);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        // How far the brush has come, and what of its way is wet.
        const round = doneAt(s);
        const slides = AWAY * smooth((s - GOES) / (SLID - GOES));
        const isLaid = s > LAID;
        const stops = momentOf(s, [STOPS], 1.7, 0.14) * (1 - 0.85 * smooth((s - STOPS - 1.3) / 0.55));

        const { x, half, top, low } = DOOR;
        g.save();
        g.beginPath();
        g.rect(GAP.from, top, x + half - GAP.from, low - top + 2);
        g.clip();
        garden(g, t);
        // The next door is behind the first one, and as soon as that is gone the brush begins on it.
        const isNext = slides >= AWAY;
        if (slides > 0 || !isLaid) at(g, x, 0, 0, 1, () => {
          door(g, true);
          if (round > 0 && (isNext || !isLaid)) at(g, 0, -9, 0, 1, () => line(g, wet, 5.4, `M${[...EDGE.slice(0, 1 + Math.floor(120 * round)), edgeAt(round)].join("L")}`));
        });
        if (isLaid && !isNext) at(g, x - slides, 0, 0, 1, () => {
          door(g, false);
          sheet(g, stops, 1 - smooth((s - LAID) / 3));
        });
        g.restore();

        // What the doors run in, and the wall they go behind.
        plate(g, wood, "M-6 -99H232V-91H-6Z", 0.8);
        plate(g, wood, "M-6 -5.6H146V-1.6H-6Z", 0.7);
        plate(g, light ? "#f3ead9" : tone(0.5, [150, 140, 150]), `M-6 -91H${GAP.from}V-5.6H-6Z`, 0.8);
        plate(g, wood, `M${GAP.from - 5} -91H${GAP.from + 1}V-3H${GAP.from - 5}ZM-9 -91H-3V-3H-9Z`, 0.8);
        plate(g, wood, `M${x + half - 1} -91H${x + half + 6}V-3H${x + half - 1}Z`, 0.8);
        // Behind the pot it is the wall of the room.
        shine(g, LAMP, -16, 56);
        at(g, LAMP, -1, 0, 1, () => paperLamp(g, 15, 28));

        // She stands before the frame of the door and not before the hole, so the brush has a long handle and she lets it slide through her hands.
        const [ex, ey] = edgeAt(round < 1 ? round : 0);
        const wetTip: Place = [x + ex, -9 + ey + 0.8 * often(150)];
        const pastes = s > 10 ? smooth((s - TAKES) / 0.3) : 1 - smooth((s - PASTED) / 0.3);
        const pushed = 140 - Math.min(140, standsAt(Math.max(GOES, Math.min(15.7, s))));
        const stands = standsAt(s);
        const sheetAt = s >= FETCHES && s < LAID ? stands - BESIDE : null;
        if (sheetAt !== null) at(g, sheetAt, 0, 0.02 * Math.sin(s * 9) * (1 - smooth((s - LAID + 0.8) / 0.6)), 1, () => sheet(g, 0, 1));

        const startles = smooth((s - STOPS - 0.04) / 0.16) * (1 - smooth((s - 13.5) / 0.6));
        const looks = momentOf(s, [16.1], 1.2, 0.3);
        const walks = Math.min(1, Math.abs(standsAt((s + 0.05) % ROUND) - standsAt((s + ROUND - 0.05) % ROUND)) / 2.4) * (startles > 0.1 ? 0 : 1);
        const turnsBack = smooth((s - 15.8) / 0.3) * (1 - smooth((s - TAKES + 0.3) / 0.3));
        const hops = 5 * momentOf(s, [STOPS + 0.1], 0.08, 0.13);
        const gaze: Place = mix(mix(mix(mix(s < FETCHES ? [0.9, 0.2] : [-0.9, 0.1], [-0.95, Math.max(-0.9, Math.min(0.9, (wetTip[1] + 50) / 30))], pastes), [-1, -0.1], startles), [0.9, 0.3], turnsBack), [0, -0.6], looks);
        shade(g, stands, -1, 14 - hops);
        at(g, stands, -1 - hops, 0, 1, () => mender(g, { steps: stands * 0.2, walks, breath: 0.4 * often(14), sinks: looks }, () =>
          head(g, her, { gaze, open: blinks(t, 5.6) * (1 - 0.9 * looks), brows: 2.4 * startles - 0.6 * looks, says: 0.9 * startles, laughs: 0.4 * pastes })));

        // The brush: at the edge of the hole, or in the pot, and on its way between the two it turns in her hands.
        const inPot = smooth((s - PASTED - 0.1) / 0.85) * (1 - smooth((s - TAKES - 0.2) / 1.3)) * (s < PASTED || s > BEGINS ? 0 : 1);
        const shoulders: readonly [Place, Place] = [[stands - 8, -41.6 - hops], [stands + 8, -41.6 - hops]];
        const [dx, dy] = [wetTip[0] - shoulders[0][0], wetTip[1] - shoulders[0][1]];
        const away = Math.hypot(dx, dy);
        const holds: Place = [shoulders[0][0] + (16 * dx) / away, shoulders[0][1] + (16 * dy) / away + 7];
        const grip = mix(holds, LIES.grip, inPot);
        const way = (Math.atan2(wetTip[1] - holds[1], wetTip[0] - holds[0]) + TAU) % TAU;
        const turned = way + (LIES.way - way) * inPot;
        const far = Math.hypot(wetTip[0] - holds[0], wetTip[1] - holds[1]) * (1 - inPot) + LIES.far * inPot;
        const drawn = () => brush(g, grip, turned, far);
        if (inPot > 0.94) drawn();
        shade(g, PASTE, -1, 13);
        at(g, PASTE, -1, 0, 1, () => {
          fill(g, paperDark, "M-10 -17Q0 -14 10 -17V-14H-10Z");
          plate(g, cloths.slate.cloth, "M-11 -17Q0 -12.6 11 -17C13 -8 9 -2 6 0H-6C-9 -2 -13 -8 -11 -17Z", 0.8);
          line(g, white, 1.6, "M-10.6 -10Q0 -5.6 10.6 -10");
        });
        if (inPot <= 0.94) drawn();

        // Her hands: they hang, hold the brush or the edge of the sheet, smooth it, are thrown up, and push the door.
        const hanging: readonly [Place, Place] = [[stands - 12.4, -21], [stands + 12.4, -21]];
        const holdsBrush = s < PASTED + 1.2 || s > TAKES - 0.2 ? smooth((s < PASTED + 1.2 ? PASTED + 1.2 - s : s - TAKES + 0.2) / 0.24) : 0;
        // The other hand is further down the handle, as far as that arm gets.
        const [toX, toY] = [grip[0] - shoulders[1][0], grip[1] - shoulders[1][1]];
        const down = toX * Math.cos(turned) + toY * Math.sin(turned);
        const beside = toX * Math.sin(turned) - toY * Math.cos(turned);
        const apart = Math.max(5, Math.min(17, LONG - far - 2, down + Math.sqrt(Math.max(0, (1.96 * HALF_ARM) ** 2 - beside ** 2))));
        const lower: Place = [grip[0] - apart * Math.cos(turned), grip[1] - apart * Math.sin(turned)];
        const carries = smooth((s - FETCHES) / 0.01) * (1 - smooth((s - LAID) / 0.4));
        const smooths = smooth((s - LAID) / 0.4) * (1 - smooth((s - SMOOTH) / 0.3));
        const pushing = smooth((s - PUSHES) / 0.5) * (1 - smooth((s - 15.7) / 0.4));
        const strokes: Place = [x + 31 + 4 * Math.sin((s - LAID) * 5), -46 - 12 * Math.sin((s - LAID) * 3.4)];
        const poses: readonly (readonly [much: number, left: Place, right: Place])[] = [
          [holdsBrush, grip, lower],
          [carries, [stands - BESIDE + 36, -51], [stands - BESIDE + 37.4, -36]],
          [smooths, strokes, [x + 40.4, -29]],
          [startles, [stands - 17, -53 - hops], [stands + 17, -53 - hops]],
          [pushing, [x + half - 13 - pushed, -39], [x + half - 3.4 - pushed, -32]],
        ];
        const [left, right] = poses.reduce<readonly [Place, Place]>(([a, b], [much, toLeft, toRight]) => [mix(a, toLeft, much), mix(b, toRight, much)], hanging);
        herArm(g, shoulders[1], right, mix([1, 0.4], [0.2, 1], Math.max(holdsBrush, carries, smooths, pushing)), startles);
        herArm(g, shoulders[0], left, mix([-1, 0.4], [-0.1, 1], Math.max(holdsBrush, carries, smooths, pushing)), Math.max(startles, smooths, pushing));
      },
    },
  };
};
