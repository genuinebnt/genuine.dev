import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Mood, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { woundUp } from "./woundUp";

/** The front of the tower, the rail on its ledge, the two doors in it, and the dial between them. */
const WALL = { left: 10, right: 250 };
const LEDGE = -9;
const DOOR = { out: 34, in: 189, half: 14.6, high: 58 };
const DIAL = { x: 111.5, y: -76.4, r: 15.4 };
/** Three times a minute it strikes. All of them go at one speed, and so far on they are when a page opens: the king, the baker, the bride, the watchman, and his other boot. */
const ROUND = 20;
const RAIL = 15;
const [KING, BAKER, BRIDE, WATCHMAN, BOOT] = [160, 130, 101, 71, 44];
/** When the right door shuts behind the boot, and when the left one opens for the king. */
const [SHUTS, OPENS] = [10.1, 10.9];
const STRIKES = [11.6, 13.2, 14.8, 16.4] as const;
/** When he takes a bite, and when he hears that something is coming after him. Before the door he stands as he should. */
const [BITES, LOOKS_BACK, STANDS] = [[1.2, 3], 4.6, 6.6];

/** Series: it strikes, the small door has opened, and out they come, as every hour: the king, the baker, the bride. The night watchman is not quite ready: he has his breakfast in his hand, and only one boot on. The other one comes after him. */
export const lateForTheHour: MakeOwnPage = (look) => {
  const kit = woundUp(look);
  const { ink, pick, wash, rim, cloths, plate, disc, dial, hands, shine, glass, pale, near, behind, veil, faintly, brass, brassDark, stone, white, metal, skins, head, arm, dark } = kit;
  const [wall, wallShade] = [pick("#f4ebda", "#30323f"), pick("#dccfba", "#23252f")];
  const [inside, leaf, leafDark] = [pick("#6d6474", "#0a0b12"), cloths.green.cloth, cloths.green.shade];
  const king: Head = { skin: skins.fair, hair: "crop", ink: pick("#c9b9a2", "#aa9d8d"), beard: pick("#d8ccba", "#b5aa9b") };
  const baker: Head = { skin: skins.warm, hair: "short", ink: pick("#8d5a3c", "#7c533d"), whiskers: pick("#8d5a3c", "#7c533d") };
  const bride: Head = { skin: skins.brown, hair: "bun", ink: pick("#46322e", "#2e2324") };
  const watchman: Head = { skin: skins.fair, hair: "short", ink: pick("#b7673f", "#a2603f"), beard: pick("#c4764c", "#a9654a") };
  const gold = wash(ink.OCHRE, 1, 0.88);

  /** What each of the three stands on, and runs on. */
  const stand = (g: Pen) => {
    plate(g, brass, "M-10 0V-2.4Q-9.6 -4 -8 -4H8Q9.6 -4 10 -2.4V0Z", 0.7);
    line(g, brassDark, 0.8, "M-9.4 -1.6H9.4");
  };
  const theKing = (g: Pen, mood: Mood) => {
    stand(g);
    plate(g, cloths.ruby.cloth, "M-12.4 -4C-12 -16 -10 -24 -6 -27H6C10 -24 12 -16 12.4 -4Z");
    fill(g, white, "M-4 -4C-3.6 -14 -3 -22 -2 -27H2C3 -22 3.6 -14 4 -4ZM-12.4 -4V-7.4Q0 -9.4 12.4 -7.4V-4Z");
    for (const [x, y] of [[-9, -5.8], [-4, -6.6], [2, -6.6], [7.4, -5.8]]) line(g, dark, 0.9, `M${x} ${y}v1.4`);
    line(g, gold, 1.7, "M10.6 -10V-34");
    disc(g, gold, 10.6, -35.4, 2.2, 0.6);
    arm(g, cloths.ruby.shade, 5, skins.fair, [6, -24], [11, -18], [10.6, -22]);
    at(g, 0, -26, 0, 1, () => {
      head(g, king, mood);
      plate(g, gold, "M-8.6 -15.4L-10.4 -24.6L-5.4 -20L0 -26L5.4 -20L10.4 -24.6L8.6 -15.4Q0 -17.4 -8.6 -15.4Z", 0.7);
      for (const x of [-5, 0, 5]) oval(g, metal.ruby, x, -18, 1);
    });
  };
  const theBaker = (g: Pen, mood: Mood) => {
    stand(g);
    plate(g, cloths.slate.shade, "M-8 -4V-12H8V-4Z");
    plate(g, white, "M-11 -7C-11.4 -17 -9.6 -24 -6 -26.6H6C9.6 -24 11.4 -17 11 -7Q0 -5 -11 -7Z");
    line(g, cloths.linen.shade, 1, "M-10.8 -13Q0 -11 10.8 -13M0 -12V-6.4");
    at(g, 1, -17.4, 0, 1, () => {
      const pretzel = "M-1 5C-10 4 -10 -6 -4.6 -5.6C.4 -5 1 1 5 4.6M1 5C10 4 10 -6 4.6 -5.6C-.4 -5 -1 1 -5 4.6";
      line(g, rim, 4.6, pretzel);
      line(g, pick("#b9713c", "#a0673f"), 3.2, pretzel);
    });
    for (const side of [-1, 1]) arm(g, white, 5, skins.warm, [side * 7.6, -23.4], [side * 12.4, -17], [side * 8.4 + 1, -15]);
    at(g, 0, -25.4, 0, 1, () => {
      head(g, baker, mood);
      plate(g, white, "M-8.4 -14.6V-17.6C-14 -19 -12.4 -26 -6.6 -24.6C-4.4 -28.6 4.4 -28.6 6.6 -24.6C12.4 -26 14 -19 8.4 -17.6V-14.6Q0 -16.6 -8.4 -14.6Z", 0.7);
    });
  };
  const theBride = (g: Pen, mood: Mood) => {
    stand(g);
    // Her veil goes down behind her to the ground.
    fill(g, pick("rgba(214,222,240,.9)", "rgba(148,156,184,.7)"), "M-9 -40C-15 -30 -19 -12 -20 -3.6H-4V-40Z");
    plate(g, white, "M-14 -4C-13 -12 -7 -14 -5.6 -18C-7.6 -22 -7 -25 -4.6 -26.6H4.6C7 -25 7.6 -22 5.6 -18C7 -14 13 -12 14 -4Z");
    line(g, cloths.linen.shade, 0.9, "M-5.6 -18Q0 -16.6 5.6 -18M-12 -7.6q3 2.4 6 0t6 0t6 0t6 0");
    arm(g, white, 4.4, skins.brown, [-5, -23.4], [-7, -17], [2, -16.4]);
    arm(g, white, 4.4, skins.brown, [5, -23.4], [9, -17.6], [4, -16]);
    line(g, cloths.green.cloth, 1.8, "M2 -14L3.6 -18");
    for (const [x, y, colour] of [[-1, -19.6, metal.ruby], [3.4, -21.6, gold], [7, -19, metal.ruby], [3.2, -17.8, cloths.rose.cloth]] as const) oval(g, colour, x, y, 2.5);
    at(g, 0, -25.6, 0, 1, () => {
      head(g, bride, mood);
      for (const [x, y] of [[-6, -16.6], [-2, -18.4], [2.4, -18.4], [6.2, -16.6]]) oval(g, white, x, y, 2.1);
    });
  };
  const boot = (g: Pen, x: number, y: number, turn: number) => at(g, x, y, turn, 1, () => {
    // Light leather, for one of them stands before the dark of the door when a page opens.
    plate(g, pick("#d29a5c", "#b98a58"), "M-3.4 1V-8.6H3.4V-3.4Q8.4 -3 8.2 1Z", 0.7);
    fill(g, pick("#8a5a3b", "#6f4c38"), "M-3.4 1V-0.6H8.1Q8.3 .2 8.2 1ZM-3.4 -8.6H3.4V-7H-3.4Z");
  });
  /** The watchman, carved like the others and on the same base. `bites` says how far the bread is at his mouth, `poses` how far he stands as he should, `looks` how far he has turned round. */
  const theWatchman = (g: Pen, { bites, poses, eaten }: { bites: number; poses: number; eaten: number }, mood: Mood) => {
    stand(g);
    // One boot, and one sock with stripes.
    for (const side of [-1, 1]) line(g, cloths.iron.shade, 5, `M${side * 4} -14V-8`);
    boot(g, -5, -5, 0);
    fill(g, cloths.linen.cloth, "M1.4 -4V-11.4H7.4V-7.6Q12.6 -7.2 12 -4Z");
    line(g, metal.ruby, 1.4, "M1.8 -9.6H7M1.8 -6.8H8.6");
    const [cloth, dim] = [cloths.blue.cloth, cloths.blue.shade];
    plate(g, cloth, "M-6 -27.4H6C9.6 -24 10.4 -18 11 -11Q0 -8.8 -11 -11C-10.4 -18 -9.6 -24 -6 -27.4Z");
    line(g, dim, 1, "M1 -26V-10M-10.4 -16Q0 -14 10.4 -16");
    for (const y of [-19.6, -13.4]) oval(g, gold, 2.6, y, 1.3);
    // The napkin is still in his collar.
    plate(g, white, "M-5 -26.6H5L3.4 -18.6L0 -16.6L-3.4 -18.6Z", 0.6);
    const lantern: Place = [13.6, -17.4];
    line(g, metal.ink, 0.9, `M${lantern[0]} ${lantern[1]}v2.6`);
    fill(g, glass(pick("#eef2f4", "#d9d0c0"), "#ffe2a0"), `M${lantern[0] - 3.4} ${lantern[1] + 4}h6.8v7h-6.8Z`);
    line(g, metal.ink, 1.1, `M${lantern[0] - 3.8} ${lantern[1] + 4}h7.6v7.4h-7.6ZM${lantern[0] - 2} ${lantern[1] + 3.6}l2 -2.2l2 2.2`);
    arm(g, dim, 5, skins.fair, [6, -24], [11, -20.4], lantern);
    at(g, 0, -26, -0.06 * (1 - poses), 1, () => {
      head(g, watchman, mood);
      at(g, 0, 0, -0.16 * (1 - poses), 1, () => {
        plate(g, cloths.iron.cloth, "M-7.6 -15C-8 -25 8 -25 7.6 -15Z", 0.7);
        plate(g, cloths.iron.cloth, "M-13 -14.6Q-10 -17.6 0 -17.4Q10 -17.6 13 -14.6Q0 -13 -13 -14.6Z", 0.7);
        line(g, gold, 1.4, "M-7.4 -17.6Q0 -18.8 7.4 -17.6");
      });
    });
    // A slice of bread as large as his face, with an egg on it; at last it is behind his back, more or less.
    const bread = mix(mix([-12.6, -23], [-8.8, -26.6], bites), [-12, -15.8], poses);
    at(g, bread[0], bread[1], -0.3 + 0.7 * bites - 0.5 * poses, 1, () => {
      g.save();
      if (eaten > 0) g.clip(new Path2D(`M-12 -12H12V12H-12ZM${7.6 - 3 * eaten} -5a3.6 3.6 0 1 0 .01 7.2a3.6 3.6 0 1 0 -.01 -7.2Z`), "evenodd");
      plate(g, pick("#b9713c", "#a0673f"), "M-6.4 4.6V-3.4C-9 -7 -5 -9 0 -8.6C5 -9 9 -7 6.4 -3.4V4.6Z", 0.7);
      fill(g, pick("#f3dfb8", "#d8c39c"), "M-5 3.4V-3.6C-6.6 -6 -4 -7.4 0 -7.2C4 -7.4 6.6 -6 5 -3.6V3.4Z");
      oval(g, white, -0.4, -2, 4.2, 3.4);
      oval(g, pick("#f2b63e", "#d8a243"), -0.2, -2.2, 1.8);
      g.restore();
    });
    const hand: Place = [bread[0] - 0.6, bread[1] + 4.4];
    arm(g, dim, 5, skins.fair, [-6, -24], elbow([-6, -24], hand, 7.4, [-1, 1]), hand);
  };
  /** And here is the other one, on a base of its own. */
  const theBoot = (g: Pen) => {
    stand(g);
    at(g, -2, -5, 0, 1.3, () => boot(g, 0, 0, 0));
  };

  const arch = (x: number, half = DOOR.half) => `M${x - half} ${LEDGE}V${LEDGE - DOOR.high + DOOR.half}A${half} ${half} 0 0 1 ${x + half} ${LEDGE - DOOR.high + DOOR.half}V${LEDGE}Z`;
  /** As much of a door as its open leaves leave free. */
  const BETWEEN = DOOR.half * 0.86;
  /** The two leaves of a door, `open` from 0 to 1. */
  const leaves = (g: Pen, x: number, open: number) => {
    g.save();
    g.clip(new Path2D(arch(x)));
    for (const side of [-1, 1]) {
      const [edge, meets] = [x + side * DOOR.half, x + side * BETWEEN * open];
      const top = LEDGE - DOOR.high - 2;
      plate(g, leaf, `M${edge} ${LEDGE}V${top}L${meets} ${top - 3 * open}V${LEDGE + 2 * open}Z`, 0.9);
      const [a, b] = [edge + (meets - edge) * 0.24, edge + (meets - edge) * 0.78];
      line(g, leafDark, 1.1, `M${a} ${LEDGE - 5}V${LEDGE - 24}H${b}V${LEDGE - 5}ZM${a} ${LEDGE - 29}V${LEDGE - 46}H${b}V${LEDGE - 29}Z`);
      if (open < 0.9) oval(g, brass, meets + side * 2.6 * (1 - open), LEDGE - 26.5, 1.3 * Math.min(1, 3 * (0.9 - open)));
    }
    g.restore();
  };
  const farGable = (g: Pen, x: number, wide: number, high: number, steps: boolean) => {
    const half = wide / 2;
    const roof = steps
      ? `L${x - half} ${-high}h${half * 0.34}v-7h${half * 0.33}v-7h${half * 0.33 - 4}v-6h8v6h${half * 0.33 - 4}v7h${half * 0.33}v7H${x + half}`
      : `L${x - half} ${-high}C${x - half * 0.4} ${-high - 3} ${x - half * 0.5} ${-high - 18} ${x} ${-high - 22}C${x + half * 0.5} ${-high - 18} ${x + half * 0.4} ${-high - 3} ${x + half} ${-high}`;
    fill(g, pale, `M${x - half} 0${roof}V0Z`);
    for (const dx of [-0.52, 0, 0.52]) for (const dy of [0.42, 0.76]) fill(g, near, `M${x + dx * half - 3} ${-high * dy}v-9h6v9Z`);
  };
  /** A pigeon far away, its wings `up` from -1 to 1. */
  const pigeon = (g: Pen, x: number, y: number, up: number) => {
    line(g, near, 1.7, `M${x - 6} ${y - 4 * up}Q${x - 2} ${y - 1.4 * up} ${x} ${y}Q${x + 2} ${y - 1.4 * up} ${x + 6} ${y - 4 * up}`);
    fill(g, near, `M${x - 4} ${y + 0.6}Q${x} ${y - 1.4} ${x + 4} ${y}Q${x} ${y + 2.6} ${x - 4} ${y + 0.6}Z`);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const [x, wide, high, steps] of [[-300, 52, 34, true], [-243, 56, 44, false], [-184, 54, 38, true], [-126, 58, 50, false], [-66, 56, 42, true], [-8, 54, 52, false]] as const) farGable(g, x, wide, high, steps);
        });
        veil(g, -120, -3, 190, 12, 0.9);
        fill(g, wall, `M${WALL.left} ${LEDGE}V-140H${WALL.right}V${LEDGE}Z`);
        line(g, rim, 0.9, `M${WALL.left} ${LEDGE}V-140`);
        // The corner stones, and a band of stone over the doors.
        for (let i = 0; i < 9; i++) fill(g, wallShade, `M${WALL.left} ${LEDGE - 2 - i * 15}h${i % 2 ? 5 : 8}v-13h${i % 2 ? -5 : -8}Z`);
        for (const y of [-20, -52, -84]) line(g, wallShade, 1, `M${DOOR.in + 24} ${y}h9M${DOOR.in + 38} ${y - 9}h10M${DOOR.in + 27} ${y - 18}h8`);
        plate(g, stone, `M${WALL.left - 4} -108V-113H${WALL.right + 4}V-108Z`, 0.8);
        for (const x of [DOOR.out, DOOR.in]) {
          fill(g, inside, arch(x));
          line(g, rim, 5, arch(x));
          line(g, stone, 3.6, arch(x));
        }
        disc(g, stone, DIAL.x, DIAL.y, DIAL.r + 5.6, 0.9);
        dial(g, DIAL.x, DIAL.y, DIAL.r);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          // The pigeons go up as soon as it strikes, one round over the roofs, and down again.
          const since = (s - STRIKES[0] + ROUND) % ROUND;
          for (const [i, x] of [-160, -136, -40, -96].entries()) {
            const u = smooth((since - 0.2 - i * 0.25) / (7 + i));
            const out = Math.sin(Math.PI * u);
            const roof = i < 2 ? -74 : i === 2 ? -52 : -56;
            const flies = out > 0.02;
            pigeon(g, x + 44 * Math.sin(TAU * u) + (flies ? 0 : 2 * often(5, i)), roof - 26 * out, flies ? Math.sin(since * 13 + i) : -0.1);
          }
        });
        hands(g, DIAL.x, DIAL.y, DIAL.r);

        // Two bells with a hammer between the doors, one on each side of the dial.
        const strikes = Math.max(...STRIKES.map((when) => smooth((s - when) / 0.15) * Math.exp(-1.7 * Math.max(0, s - when))));
        for (const side of [-1, 1]) {
          const x = DIAL.x + side * 36;
          const struck = STRIKES.reduce((last, when, i) => (s >= when ? i : last), -1);
          const isOn = struck % 2 === (side < 0 ? 0 : 1);
          const swings = isOn ? strikes : 0;
          line(g, brassDark, 1.6, `M${x} -92V-87`);
          at(g, x, -88, 0.22 * swings * Math.sin((s - (STRIKES[struck] ?? 0)) * 11), 1, () => {
            disc(g, brassDark, 0, 15.4, 2, 0.6);
            plate(g, brass, "M-9.6 14C-7 11 -7.6 0 0 0C7.6 0 7 11 9.6 14Q0 16 -9.6 14Z", 0.8);
            line(g, kit.brassLight, 1.1, "M-4.4 9.4Q-4.4 3.6 -1 2.4");
          });
          faintly(g, 1.4 * swings, () => line(g, gold, 1.5, `M${x + side * 13} -86q${side * 4} 6 0 12M${x + side * 17} -88.6q${side * 5.6} 9 0 17`));
        }

        // The left door shuts when all of them are out, and opens as soon as the last one is in on the right.
        const opened = s < 8 ? 1 - smooth((s - 2) / 0.7) : smooth((s - OPENS) / 0.5);
        const lets = s < OPENS ? 1 - smooth((s - SHUTS) / 0.5) : smooth((s - OPENS - 2) / 0.7);
        leaves(g, DOOR.out, opened);
        leaves(g, DOOR.in, lets);

        const seenAt = (x: number) => Math.min(smooth((x - DOOR.out + 3) / 10), 1 - smooth((x - DOOR.in + 3) / 10));
        /** Somebody on the rail at x: they come out of the dark of one door, and go into that of the other. The dark lies over them, and the far post of the door before them. */
        const onRail = (x: number, draw: () => void) => {
          const seen = seenAt(x);
          if (seen <= 0) return;
          const isOut = x < DIAL.x;
          const door = isOut ? DOOR.out : DOOR.in;
          const open = new Path2D(arch(door, BETWEEN));
          open.addPath(new Path2D(isOut ? `M${door + BETWEEN} -140H${WALL.right}V0H${door + BETWEEN}Z` : `M${door - BETWEEN} -140H${WALL.left}V0H${door - BETWEEN}Z`));
          g.save();
          if (Math.abs(x - door) < 40) g.clip(open);
          at(g, x, LEDGE, 0, 0.94 + 0.06 * seen, draw);
          g.restore();
          faintly(g, 1 - seen, () => fill(g, inside, arch(door, BETWEEN)));
        };
        const now = s > SHUTS + 0.6 ? s - ROUND : s;
        const along = (from: number) => from + RAIL * now;
        const nods = 0.03 * Math.sin((t / 60) * TAU * 60);
        // The bride has seen him. The king never sees anything.
        const looksBack = momentOf(now, [-0.6], 4, 0.5);
        const bites = momentOf(now, BITES, 0.8, 0.35);
        const chews = momentOf(now, BITES.map((when) => when + 0.9), 1, 0.2) * Math.abs(Math.sin(now * 9));
        const [hears, poses] = [momentOf(now, [LOOKS_BACK], 2, 0.35), smooth((now - STANDS) / 0.5)];
        const eaten = 0.5 * smooth((now - BITES[0] - 0.4) / 0.2) + 0.5 * smooth((now - BITES[1] - 0.4) / 0.2);
        // His lantern shines on the wall, but not into the doors: in there it is dark all the way back.
        g.save();
        g.clip(new Path2D(`M-20 -140H260V20H-20Z${arch(DOOR.out)}${arch(DOOR.in)}`), "evenodd");
        shine(g, along(WATCHMAN) + 13.6, LEDGE - 10, 46, seenAt(along(WATCHMAN)));
        g.restore();
        onRail(along(KING), () => at(g, 0, 0, nods, 1, () => theKing(g, { gaze: [0.8, -0.1], open: Math.min(0.62, blinks(t, 3)) })));
        onRail(along(BAKER), () => at(g, 0, 0, -nods, 1, () => theBaker(g, { gaze: [0.85, 0], open: blinks(t, 5) })));
        onRail(along(BRIDE), () => at(g, 0, 0, nods, 1, () => theBride(g, { gaze: [0.8 - 1.6 * looksBack, 0.1], open: blinks(t, 7), brows: looksBack })));
        onRail(along(BOOT), () => at(g, 0, 0, -nods, 1, () => theBoot(g)));
        onRail(along(WATCHMAN), () => at(g, 0, 0, -nods, 1, () => theWatchman(g, { bites, poses, eaten }, {
          gaze: [0.75 - 1.65 * hears - 0.5 * poses, 0.1 + 0.5 * hears], open: blinks(t, 8.8), says: Math.max(0.8 * bites, 0.5 * chews, 0.7 * hears), fullCheek: 0.9 * chews, brows: 1.6 * hears + 0.6 * poses,
        })));

        // The ledge with its rail lies before all of them.
        plate(g, stone, `M${WALL.left - 8} -4.6V${LEDGE}H${WALL.right + 8}V-4.6Z`, 0.8);
        plate(g, stone, `M${WALL.left - 4} 1V-4.6H${WALL.right + 4}V1Z`, 0.8);
        line(g, brass, 1.5, `M${WALL.left - 6} ${LEDGE - 0.2}H${WALL.right + 6}`);
      },
    },
  };
};
