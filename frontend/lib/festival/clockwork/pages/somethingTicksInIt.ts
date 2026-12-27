import type { MakeOwnPage } from "../../costume";
import { elbow, reachOf } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { woundUp } from "./woundUp";

/** Three times a minute the spring has run down. A page opens while she winds it up again. */
const ROUND = 20;
const [WOUND, IS_HOME, SETS_OFF, SLOWS, STANDS, SIGHS, COMES_OUT, AT_THE_KEY] = [3.2, 4.8, 4.2, 10.8, 13.2, 13.9, 14.8, 16.4];
/** How far it walks in one round: the park repeats itself after three of them. */
const WAY = 120;
const PARK = 3 * WAY;
/** The door in its side, how wide it is, and where its arch begins and ends. Beside it the key, and a balcony goes from the one to the other. */
const DOOR = { x: 126, y: -30, wide: 27, lintel: -44, top: -64 };
const KEY = { x: 170, y: -39 };
const SILL = DOOR.y + 7;
/** So far round she can push a ring of the key. */
const REACHES = 0.8;
/** Where she stands when she winds. */
const AT_WORK = 148;
/** Where its neck comes out of the shoulders. */
const NECK: Place = [90, -48];
/** What there is in the park, tree by tree, and how high each is. */
const TREES = [[8, 26], [46, 34], [86, 30], [158, 36], [196, 28], [244, 33], [288, 27], [330, 31]] as const;

/** How far it has walked at a second of the round: it sets off slowly, and slows down again. */
const walked = (s: number) => {
  const cruise = WAY / ((SLOWS - SETS_OFF - 1) + 1 / 2 + (STANDS - SLOWS) / 2);
  const [startsUp, goes, runsDown] = [Math.min(1, Math.max(0, s - SETS_OFF)), Math.min(SLOWS, Math.max(SETS_OFF + 1, s)) - SETS_OFF - 1, Math.min(STANDS - SLOWS, Math.max(0, s - SLOWS))];
  return cruise * (startsUp ** 2 / 2 + goes + runsDown - runsDown ** 2 / (2 * (STANDS - SLOWS)));
};

/** Discover: what is it that ticks in the tin rhinoceros? It gets slower, it stands still. Then the small door opens, a mouse in an apron comes out with a sigh, winds it up, and goes back to her tea. */
export const somethingTicksInIt: MakeOwnPage = (look) => {
  const kit = woundUp(look);
  const { ink, pick, wash, rim, cloths, plate, disc, path, stones, shade, shine, rivets, faintly, pale, near, behind, veil, brass, brassDark, white, dark } = kit;
  const [tin, tinDark, tinLight] = [pick("#8fa6c0", "#6f86a6"), pick("#6f86a4", "#546a8a"), pick("#c4d3e2", "#94a9c4")];
  const [fur, furDark, pink] = [pick("#a58d7c", "#94806f"), pick("#806a5c", "#6d5b50"), pick("#e8a99c", "#c98f86")];
  const inside = kit.burns ? pick("#fbdc9c", "#e8b564") : pick("#e9d9bd", "#e8b564");

  /** A leg as thick as a bucket, its foot at 0, 0, that swings from the hip. */
  const leg = (g: Pen, x: number, [dx, lift]: Place, colour: string) => at(g, x, -20, -dx * 0.045, 1, () => {
    g.translate(0, 20 - lift);
    plate(g, colour, "M-9.4 -24H9.4L8 -4Q9.6 -3 9.6 0H-9.6Q-9.6 -3 -8 -4Z", 0.9);
    line(g, tinDark, 1, "M-8 -6.4H8");
    for (const toe of [-6, 0, 6]) oval(g, white, toe, -1.6, 2, 1.7);
    disc(g, brass, 0, -15.6, 2.3, 0.6);
  });
  /** The body from the side, in plates that are riveted together. */
  const body = (g: Pen, tail: number) => {
    line(g, tinDark, 2.6, `M190 -46Q199 -40 ${196 + 2 * tail} -28`);
    plate(g, brassDark, `M${196 + 2 * tail} -29l-3 8h6Z`, 0.6);
    plate(g, tin, "M80 -34C76 -62 100 -74 134 -73C172 -73 194 -62 192 -38C191 -20 178 -13 136 -13C98 -13 83 -18 80 -34Z", 1);
    line(g, tinLight, 3, "M108 -66Q134 -71 164 -66");
    line(g, tinDark, 1.2, "M108 -70.6Q101 -44 108 -14.4M184 -60.6Q179 -42 183.6 -22");
    rivets(g, brass, 1.1, [[104.4, -60], [102.4, -48], [102.6, -36], [104.2, -24], [187, -52], [186.4, -42], [186.8, -32]]);
  };
  /** The key in its side, seen from before: two rings on a square, and it goes round. */
  const sideKey = (g: Pen, turn: number) => {
    disc(g, brassDark, KEY.x, KEY.y, 4.4, 0.7);
    at(g, KEY.x, KEY.y, turn, 1, () => {
      const rings = "M-2 -2.4C-6 -7 -15 -6.4 -15 0C-15 6.4 -6 7 -2 2.4H2C6 7 15 6.4 15 0C15 -6.4 6 -7 2 -2.4Z";
      g.fillStyle = brass;
      const bow = new Path2D(`${rings}M-9.4 -2.8a2.8 2.8 0 1 0 .01 5.6a2.8 2.8 0 1 0 -.01 -5.6ZM9.4 -2.8a2.8 2.8 0 1 0 .01 5.6a2.8 2.8 0 1 0 -.01 -5.6Z`);
      g.fill(bow, "evenodd");
      g.strokeStyle = rim;
      g.lineWidth = 0.8;
      g.stroke(bow);
      disc(g, brassDark, 0, 0, 1.8, 0.5);
    });
  };
  /** The head, 44 long, its neck at 0, 0, its nose to the right. `ear` lies down from 0 to 1. */
  const rhino = (g: Pen, open: number, ear: number, brows: number) => {
    plate(g, tinDark, "M-12 -12C-4 -18 6 -17 9 -12L8 10C2 17 -8 16 -14 8Z", 0.9);
    line(g, rim, 0.8, "M-5 -14.6Q-10 0 -6 13M1 -15.6Q-3 0 1 13");
    at(g, -1, -12, -0.5 - 0.9 * ear, 1, () => plate(g, tinDark, "M-3 1C-7 -6 -3 -12 1 -14C5 -10 5 -4 3 1Z", 0.8));
    plate(g, tin, "M-3 -12C6 -17 18 -14 24 -7C30 -6 38 -5 41 0C44 8 40 14 33 14C24 15 20 13 12 13C2 13 -7 8 -7 0C-7 -6 -6 -10 -3 -12Z", 1);
    line(g, tinLight, 2, "M2 -11Q10 -14 18 -9.6");
    // Two horns, the second one for the sake of completeness.
    plate(g, white, "M27 -6C30 -9 33 -16 38 -20C39 -12 39 -6 37.6 -3.4Z", 0.8);
    plate(g, white, "M18 -9.6C20 -12 21 -14 23.4 -16C24.4 -12 25 -9 24.6 -7Z", 0.8);
    line(g, tinDark, 1.2, "M41 8Q34 9.4 28 7.4");
    oval(g, tinDark, 36.6, 2.4, 1.6, 1.1, 0.4);
    disc(g, brass, 3, 7, 1.8, 0.6);
    // The lid comes down when the spring runs down.
    if (open < 0.2) line(g, dark, 1.5, "M8.8 -3.4q4.2 3 8.4 0");
    else {
      oval(g, white, 13, -4, 4.4, 4.6);
      oval(g, dark, 14.6, -3.4, 2.3, 2.6);
      oval(g, "#ffffff", 15.4, -4.6, 0.8);
      g.save();
      g.clip(new Path2D("M8.2 -4a4.8 5 0 1 0 9.6 0a4.8 5 0 1 0 -9.6 0Z"));
      fill(g, tinDark, `M7 -10H19V${-9.4 + 9.6 * (1 - open)}Q13 ${-8.4 + 9.6 * (1 - open)} 7 ${-9.4 + 9.6 * (1 - open)}Z`);
      g.restore();
    }
    line(g, tinDark, 1.6, `M8 ${-10.4 - brows}Q12.6 ${-13 - brows} 17.6 ${-10.6 - 0.6 * brows}`);
    at(g, 5, -11, 0.2 - 1.5 * ear, 1.1, () => {
      plate(g, tin, "M-4 1C-8 -7 -4 -14 1 -16C6 -11 6 -4 4 1Z", 0.9);
      fill(g, pink, "M-2 -1C-4 -6 -2 -10 .6 -12C3 -8 3 -4 2 -1Z");
    });
  };
  /** The mouse in her apron, 21 high, and she looks to the left; `grips` are the places her two hands are at. When she winds, her arms go up behind her head, so that one still sees her face. */
  const mouse = (g: Pen, { t, steps = 0, grips, open, sighs = 0, winds }: { t: number; steps?: number; grips: readonly [Place, Place]; open: number; sighs?: number; winds: number }) => {
    line(g, pink, 1.2, `M5 -1.4Q12 -2 ${11 + Math.sin((t / 60) * TAU * 19)} -8`);
    for (const side of [-1, 1]) oval(g, pink, side * 2.6 - 0.8, -0.6 - 1.6 * Math.max(0, side * steps), 2.4, 1.1);
    const arm = (to: Place, from: Place) => {
      const [x, y] = reachOf(from, to, 8);
      line(g, cloths.green.shade, 2.4, `M${from}L${elbow(from, [x, y], 4, [0.2, 1])}L${x} ${y}`);
      oval(g, fur, x, y, 1.5);
    };
    const isWinding = winds > 0.02;
    // Both hands go to the key, and so this shoulder comes round to it.
    arm(grips[1], [2.4 - 3 * winds, -9.6]);
    fill(g, cloths.green.cloth, "M-6 -.8C-6.6 -7 -4 -11.6 0 -11.6C4 -11.6 6.6 -7 6 -.8Z");
    fill(g, white, "M-4.6 -.8C-5 -5 -4 -8.6 -1 -8.6C2 -8.6 3 -5 2.6 -.8Z");
    line(g, white, 1, "M-4 -8L-2 -11M2 -8L1 -11");
    if (isWinding) arm(grips[0], [-2.6, -9.4]);
    at(g, -0.6, -11.4 + 1.2 * sighs, -0.14 + 0.1 * sighs, 1, () => {
      for (const side of [-1, 1]) {
        oval(g, furDark, side * 4.6, -9 + 1.4 * sighs, 3.7, 3.9);
        oval(g, pink, side * 4.6 - 0.2, -8.7 + 1.4 * sighs, 2.4, 2.6);
      }
      fill(g, fur, "M-7.6 -2.6C-7 -8.4 -3 -10 .4 -9.6C5 -9 6.4 -4.6 5 -1.4C3 1.6 -3 1.4 -7.6 -2.6Z");
      oval(g, pink, -7.6, -2.7, 1.2, 1);
      for (const x of [-3.6, 1.2]) {
        if (open < 0.3) line(g, dark, 0.8, `M${x - 1.1} -4.8q1.1 .8 2.2 0`);
        else {
          oval(g, dark, x, -5, 1.2, 1.4 * open);
          oval(g, "#ffffff", x - 0.2, -5.7, 0.45);
        }
      }
      if (sighs > 0.3) oval(g, furDark, -4.4, -0.8, 1.1, 1.2);
      else line(g, furDark, 0.7, "M-5.6 -1.4q1.6 1.2 3.2 .2");
      line(g, furDark, 0.6, "M2 -2.4l5 -.8M2 -1.4l4.8 .8");
    });
    if (!isWinding) arm(grips[0], [-2.6, -9.4]);
  };
  /** Her cup, as large as a thimble, its foot at 0, 0. */
  const teacup = (g: Pen, x: number, y: number, tilt: number) => at(g, x, y, tilt, 1, () => {
    line(g, white, 1, "M2.2 -3.4q2.2 0 1.8 1.4t-2.4 .8");
    plate(g, cloths.rose.cloth, "M-2.8 -4.6H2.8Q2.6 0 0 0Q-2.6 0 -2.8 -4.6Z", 0.5);
  });
  const doorway = `M${DOOR.x - DOOR.wide / 2} ${SILL}V${DOOR.lintel}Q${DOOR.x} ${DOOR.top} ${DOOR.x + DOOR.wide / 2} ${DOOR.lintel}V${SILL}Z`;

  /** The park goes by behind it. The giraffe comes once a minute, and looks. */
  const park = (g: Pen, gone: number, t: number) => {
    const from = ((gone % PARK) + PARK) % PARK;
    for (const shift of [-2 * PARK, -PARK, 0]) {
      const at_ = (x: number) => x + shift + from + 40;
      for (const [x, high] of TREES) {
        const [tx, r] = [at_(x), high];
        if (tx < -370 || tx > 290) continue;
        fill(g, pale, `M${tx - 1.6} 0V${-r}H${tx + 1.6}V0ZM${tx} ${-r * 0.7}C${tx - r} ${-r * 0.6} ${tx - r * 0.8} ${-r * 1.9} ${tx} ${-r * 2}C${tx + r * 0.8} ${-r * 1.9} ${tx + r} ${-r * 0.6} ${tx} ${-r * 0.7}Z`);
      }
      const [x, y] = [at_(122), -76];
      if (x < -370 || x > 290) continue;
      fill(g, near, `M${x - 16} -24C${x - 20} -40 ${x - 6} -44 ${x + 6} -44L${x + 3} ${y + 8}H${x + 11}L${x + 17} -40C${x + 22} -34 ${x + 22} -28 ${x + 20} -24ZM${x - 15} 0V-28h5V0ZM${x + 14} 0V-28h5V0Z`);
      at(g, x + 7, y + 6, 0.2 * Math.sin((t / 60) * TAU * 3), 1, () => {
        fill(g, near, "M-5 3C-6 -5 -2 -8 3 -7L17 -3.6Q19 1 15 2L4 4Z");
        line(g, near, 1.6, "M-2 -6V-13M2 -6.6V-13.6M-4 -5L-8.4 -8");
        oval(g, near, -2, -13.4, 1.4);
        oval(g, near, 2, -14, 1.4);
      });
      for (const [dx, dy] of [[1, -30], [12, -34], [-8, -32], [8, -52], [9, -62]]) oval(g, pale, x + dx, dy, 2.6, 2.2);
    }
    line(g, near, 1.2, `M-330 -19H240M-330 -5H240${Array.from({ length: 73 }, (_, i) => `M${-338 + (from % 8) + i * 8} 0V-22`).join("")}`);
  };

  return {
    beside: {
      view: (g) => {
        path(g);
        shade(g, 134, -0.6, 66);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        const way = walked(s);
        behind(g, () => {
          park(g, Math.floor(t / ROUND) * WAY + way, t);
          veil(g, -110, -1, 190, 5, 0.8);
        });
        stones(g, way);

        // ── How it goes ──
        const speed = smooth((s - SETS_OFF) / 1) * (1 - smooth((s - SLOWS) / (STANDS - SLOWS)));
        const awake = s < SIGHS ? smooth((s - WOUND + 0.5) / 0.5) * (1 - smooth((s - SLOWS) / (STANDS - SLOWS + 0.3))) : 0;
        /** A foot stands on the ground as long as the ground takes it along, and then it is quickly set before the others. */
        const foot = (late: number): Place => {
          const u = (((way / 30 + late) % 1) + 1) % 1;
          const isUp = u > 0.62;
          const k = isUp ? (u - 0.62) / 0.38 : u / 0.62;
          const dx = isUp ? 6 - 12 * smooth(k) : -6 + 12 * k;
          const goes = Math.max(speed, smooth((s - SETS_OFF) / 0.4) * (1 - smooth((s - STANDS + 0.3) / 0.6)));
          return [dx * goes, (isUp ? 4.6 * Math.sin(Math.PI * k) : 0) * goes];
        };
        const bob = 0.9 * Math.abs(Math.sin((way / 30) * TAU)) * speed;
        // While she winds, the whole tin gives a little at every turn.
        const winds = s < WOUND ? 1 : smooth((s - AT_THE_KEY) / 0.3);
        const clicks = (s < WOUND ? s + ROUND - AT_THE_KEY : Math.max(0, s - AT_THE_KEY)) * (5 / (ROUND - AT_THE_KEY + WOUND));
        const half = Math.floor(clicks) + smooth((clicks % 1) / 0.62);
        const pulls = winds * Math.sin(Math.PI * smooth((clicks % 1) / 0.62));
        const wound = s > WOUND && s < AT_THE_KEY ? 5 * (1 - way / WAY) : s < WOUND ? half : half;
        const keyAt = -0.6 + wound * Math.PI;

        leg(g, 108, foot(0.5), tinDark);
        leg(g, 162, foot(0), tinDark);
        g.save();
        g.translate(0, -bob - 0.5 * pulls);
        body(g, often(24) * (0.4 + 0.6 * awake));

        // ── The small door, and who lives there ──
        shine(g, DOOR.x, DOOR.y - 6, 34, 0.8);
        fill(g, inside, doorway);
        g.save();
        g.clip(new Path2D(doorway));
        // A shelf with a jar on it, and the tea on a table that hangs on the wall.
        line(g, wash(ink.WOOD, 0.8, 0.7), 1.4, `M${DOOR.x + 2} ${DOOR.y - 14}h12`);
        plate(g, cloths.blue.cloth, `M${DOOR.x + 5} ${DOOR.y - 15}h5v-5h-5Z`, 0.5);
        g.restore();
        line(g, brassDark, 3.4, doorway);
        line(g, brass, 2.2, doorway);
        // The leaf stands open all day, for the air.
        plate(g, cloths.green.cloth, `M${DOOR.x - DOOR.wide / 2} ${SILL}V${DOOR.lintel}Q${DOOR.x - DOOR.wide / 2 - 4} ${DOOR.top + 4} ${DOOR.x - DOOR.wide / 2 - 7} ${DOOR.lintel + 1}V${SILL + 1.6}Z`, 0.8);
        sideKey(g, keyAt);

        // ── What she does ──
        const goesOut = smooth((s - COMES_OUT) / (AT_THE_KEY - COMES_OUT - 0.2));
        const goesHome = s < 10 ? smooth((s - WOUND) / (IS_HOME - WOUND)) : 0;
        const out = s < 10 ? 1 - goesHome : goesOut;
        const isWalking = out > 0.01 && out < 0.99 ? 1 : 0;
        const steps = isWalking * Math.sin(s * 14);
        const mx = DOOR.x + 4 + (AT_WORK - DOOR.x - 4) * out;
        const turnsRound = s < 10 ? 1 - 2 * smooth((s - WOUND - 0.1) / 0.24) : 2 * smooth((s - COMES_OUT + 0.1) / 0.24) - 1;
        const facesKey = turnsRound > 0 ? 1 : -1;
        const table: Place = [DOOR.x - 8, SILL - 7.4];
        const sips = momentOf(s, [6, 8.4, 10.8], 1.1, 0.35) * (1 - out);
        const sighs = momentOf(s, [SIGHS], 1, 0.3);
        const size = 1.24;
        /** A place on the page as she has it, who may look the other way. */
        const asHers = ([x, y]: Place): Place => [((x - mx) / size) * -facesKey, (y - SILL) / size];
        // Her hand pushes the lower one of the two rings up, as far as she can reach, and then takes hold of the next one.
        const grip = Math.PI - 0.6 + Math.min(REACHES, Math.PI * smooth((clicks % 1) / 0.62)) - REACHES * smooth(((clicks % 1) - 0.66) / 0.3);
        const ring: Place = [KEY.x + 12 * Math.cos(grip), KEY.y + 12 * Math.sin(grip)];
        const cupAt = mix(table, [DOOR.x - 3.4, SILL - 15.6], sips);
        const rests: readonly [Place, Place] = [[-5, -5], [4.6, -4.4]];
        const atTea = 1 - smooth(out * 6);
        const hands: readonly [Place, Place] = winds > 0.02
          ? [mix(rests[0], asHers(ring), winds), mix(rests[1], asHers([ring[0] - 2.4, ring[1] + 2]), winds)]
          : [mix(rests[0], asHers([cupAt[0] + 2.6, cupAt[1] - 2]), atTea), rests[1]];
        plate(g, wash(ink.WOOD, 0.9, 0.76), `M${table[0] - 4.6} ${table[1]}h9.4v1.7h-9.4ZM${table[0] - 0.9} ${table[1] + 1.7}h1.8V${SILL}h-1.8Z`, 0.5);
        const mouseNow = () => at(g, mx, SILL - 0.8 * Math.abs(steps) - 1.2 * pulls, 0.05 * pulls, size, () => {
          g.scale(-facesKey * Math.max(0.55, Math.abs(turnsRound)), 1);
          mouse(g, { t, steps, grips: hands, open: sips > 0.5 ? 0 : blinks(t, 9.6), sighs, winds });
        });
        mouseNow();
        teacup(g, ...cupAt, 0.5 * sips);
        // A sigh, and one sees it go.
        for (const [i, dx] of [0, 1].entries()) {
          const u = (s - SIGHS - 0.25 - 0.35 * i) / 1.3;
          if (u > 0 && u < 1) faintly(g, 0.8 * Math.sin(Math.PI * u), () => {
            for (const [px, py, r] of [[0, 0, 2.6], [-3, 0.6, 2], [2.4, 0.8, 1.8]]) oval(g, pick("#f3f6fb", "#c9d2e6"), DOOR.x - 12 - 10 * u - 3 * dx + px, SILL - 17 - 6 * u + py, r * (0.8 + 0.5 * u));
          });
        }
        // The balcony, with a rail one can see through.
        plate(g, brass, `M${DOOR.x - 16.4} ${SILL + 3}V${SILL - 0.4}H${AT_WORK + 14}V${SILL + 3}Z`, 0.7);

        // Its head sinks when it stands still, and comes up again with the last turn.
        const sleeps = 1 - awake;
        at(g, NECK[0], NECK[1] + 7 * sleeps + 0.8 * bob, -0.1 - 0.3 * sleeps + 0.03 * Math.sin((way / 30) * TAU) * speed, 1.12, () => {
          g.scale(-1, 1);
          rhino(g, Math.min(0.86 * awake, blinks(t, 7)), 0.8 * sleeps + 0.25 * Math.max(0, often(15)) ** 6 * awake, 0.9 * momentOf(s, [WOUND - 0.2], 1.2, 0.3));
        });
        g.restore();
        leg(g, 94, foot(0), tin);
        leg(g, 180, foot(0.5), tin);
      },
    },
  };
};
