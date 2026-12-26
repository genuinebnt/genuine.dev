import type { MakeOwnPage } from "../../costume";
import { elbow, reachOf } from "../../joints";
import { TAU, smooth } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { aloft, reaches, type Puff } from "./aloft";

const ROUND = 20;
/** Left and right together take so long. */
const PULLS = 1.25;
/** Seconds of a round: it bends down to the mist, eats, and is itself again. */
const [BENDS, EATS, ROUNDED] = [12.6, 14.2, 18.4];
/** The meadow and where it ends; the middle of the cloud; and the two places from which it gives. */
const [GRASS, EDGE, CLOUD] = [-7, -18, { x: 67, y: -47 }];
const TEATS = [82, 88.4] as const;
/** Whoever milks sits with the back to its head, so that its tail has room to swing; and is drawn from the other side, `ACROSS` minus every x. */
const [PAIL, ACROSS, STOOL] = [85, 148.4, 95];
/** The cloud from its middle: `HEAD` is what the halter goes round, and what bends down, with two ears and what will be horns one day. */
const BODY: readonly Puff[] = [[-27, -1, 12, 10.6], [-13, -5.6, 14, 12], [3, -4.6, 15, 12], [18, -4.4, 14, 11.6], [28, 0, 10, 10], [0, 4.4, 30, 8.4], [18, 7.6, 9.6, 6]];
const HEAD: readonly Puff[] = [[0, -1, 9.2, 8.6], [-8, 3.6, 7.4, 5.8], [-4, -10, 1.6, 3.2], [3.4, -10.4, 1.6, 3.2]];
/** What it has on its coat: a cloud is nowhere quite white. */
const FLECKS = [[-14, -8, 6, 4.4], [-9, -5, 5, 4], [20, -9, 7, 4], [26, -5, 5, 4.4]] as const;

/** One topic: early in the morning on the high meadow the cloud is being milked. */
export const milkingTheCloud: MakeOwnPage = (look) => {
  const { ink, light, tone, pick, wash, rim, plate, cloud, bank, keel, turf, lantern, pale, near, behind, skins, head } = aloft(look);
  const [back, front] = [bank(52, 11, false, 16), bank(36, 8, true, EDGE - 4)];
  const own = skins.fair;
  const [shirt, shirtDark] = [wash(ink.coral, 0.8, 0.7), wash(ink.coral, 1, 0.54)];
  const [trousers, trousersDark] = [wash(ink.line, 0.68, 0.42), wash(ink.line, 0.88, 0.3)];
  const [boot, bootDark] = [wash(ink.gold, 0.92, 0.74), wash(ink.gold, 1, 0.54)];
  const water = light ? tone(0.86, ink.sky) : tone(0.74, [160, 192, 244]);
  const [fleck, lash] = [tone(light ? 0.5 : 0.34, light ? [160, 192, 224] : [92, 112, 168]), pick("#5f7590", "#2c3856")];
  const mist = light ? "206,225,244" : "116,138,194";

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // Meadows one over the other. One has to be free from giddiness to be a cowherd here.
          for (const [x, y, w] of [[-126, -18, 28], [-66, -40, 24], [-122, -64, 20]] as const) {
            fill(g, pale, `M${x - w} ${y}Q${x - w * 0.6} ${y + w * 0.36} ${x - w * 0.1} ${y + w * 0.62}Q${x + w * 0.5} ${y + w * 0.4} ${x + w} ${y}Z`);
            fill(g, near, `M${x - w - 1.4} ${y + 1}Q${x} ${y - 3.4} ${x + w + 1.4} ${y + 1}Q${x} ${y + 3} ${x - w - 1.4} ${y + 1}Z`);
          }
          for (const [x, y, r] of [[-140, -21, 3.6], [-134, -22, 4.6], [-52, -42.6, 3.4], [-130, -66, 3]] as const) oval(g, near, x, y, r);
        });
        back(g);
        keel(g, `M${EDGE + 2} ${GRASS + 2}Q${EDGE + 10} 2 ${EDGE + 34} 5H236V${GRASS + 2}Z`, 8, 0, 1);
        turf(g, EDGE, 236, GRASS, 19);
        // A stake for the halter, and somebody's breakfast is not going to run away.
        line(g, wash([150, 108, 72], 0.9, 0.62), 2.6, `M-8 ${GRASS + 0.6}V-24`);
        line(g, wash(ink.gold, 1, 0.7), 1.2, "M-9.6 -21.4H-6.4M-9.6 -20H-6.4");
        for (const [x, y] of [[162, GRASS], [172, GRASS], [168, GRASS]] as const) {
          line(g, wash(ink.leaf, 1, 0.56), 0.7, `M${x} ${y}V${y - 5}`);
          oval(g, wash(x === 168 ? ink.gold : ink.coral, 0.9, 0.76), x, y - 6, 1.7);
        }
      },
      moves: (g, t) => {
        const s = t % ROUND;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        // One of the ladders sways a little. Nobody is on it.
        const ladder = (x1: number, y1: number, x2: number, y2: number) => {
          let path = `M${x1 - 1.8} ${y1}L${x2 - 1.8} ${y2}M${x1 + 1.8} ${y1}L${x2 + 1.8} ${y2}`;
          for (let i = 1; i < 8; i++) path += `M${x1 + ((x2 - x1) * i) / 8 - 1.8} ${y1 + ((y2 - y1) * i) / 8}h3.6`;
          line(g, near, 0.8, path);
        };
        ladder(-82, -39, -98 + 3 * often(4), -18.4);
        ladder(-108, -63, -84, -40);

        // It gives until it is flat, and then it has another mouthful.
        const down = smooth((s - BENDS) / 1.4) * (1 - smooth((s - ROUNDED + 1.6) / 1.4));
        const eats = momentOf(s, [EATS], 2.4, 0.4);
        const flat = s < EATS ? 0.32 + 0.68 * (s / EATS) : 1 - 0.68 * smooth((s - EATS - 0.4) / 2.6);
        const pulls = 1 - momentOf(s, [BENDS - 0.6], ROUNDED - BENDS + 1, 0.4);
        const phase = (t / PULLS + 0.25) % 1;
        /** How hard each hand pulls at this moment: left, right, left, right. */
        const pullOf = (i: number) => pulls * Math.max(0, Math.sin((phase + i / 2) * TAU));

        // The mist that comes over the edge, of which it takes a little.
        for (let i = 0; i < 3; i++) {
          const thins = g.createRadialGradient(0, 0, 0, 0, 0, 1);
          thins.addColorStop(0, `rgba(${mist},${(light ? 0.95 : 0.4) * (1 - 0.4 * eats)})`);
          thins.addColorStop(1, `rgba(${mist},0)`);
          g.save();
          g.translate(EDGE + 1 + i * 8 + 3 * often(3, i * 2) + 5 * eats, GRASS - 1 - (i % 2) * 1.6);
          g.scale(17 - 2 * i, 5.4 + often(4, i));
          g.fillStyle = thins;
          g.beginPath();
          g.arc(0, 0, 1, 0, TAU);
          g.fill();
          g.restore();
        }

        const bob = 0.8 * often(6) + 0.35 * (pullOf(0) + pullOf(1));
        const [cx, cy] = [CLOUD.x + 0.7 * often(4, 1), CLOUD.y + bob];
        const body = BODY.map(([x, y, w, h = w], i): Puff => [x * (1 + 0.05 * flat), y * (1 - 0.3 * flat) + 3 * flat, (w + 0.4 * often(7, i * 1.7)) * (1 + 0.04 * flat), h * (1 - 0.3 * flat) * (1 + 0.02 * often(9, i))]);
        const [hx, hy] = [mix([-42, -8], [-49, 27], down)[0], mix([-42, -8], [-49, 27], down)[1] + 1.6 * eats * Math.sin(s * 5)];
        const neck: readonly Puff[] = [0.3, 0.62].map((k): Puff => [-29 + (hx + 29) * k, 1 + (hy - 1) * k - 2 * down * (1 - k), 8.6 - 1.4 * k, 7.4 - 0.8 * k]);
        // The wisp at its other end hangs down and swishes, as all of them do.
        const swish = (k: number) => 0.9 * Math.sin((t / 60) * TAU * 15 - k * 1.3) + 0.8 * momentOf(s, [4.6, 9.8], 0.7, 0.3);
        const tail: Puff[] = [];
        let [tx, ty, turn] = [36, -4 + 2 * flat, 0.2];
        for (const [i, r] of [3, 2.7, 2.5, 2.3, 2.2, 2, 1.9, 1.8, 1.8, 1.9, 2.3, 2.9, 3.3, 3.2, 2.6, 1.8].entries()) {
          tail.push([tx, ty, r]);
          turn += Math.max(0, 0.34 - 0.05 * i) - 0.055 * swish(i * 0.64);
          tx += 2 * Math.cos(turn);
          ty += 2 * Math.sin(turn);
        }
        const teats = TEATS.map((x, i): Puff => [x - cx, 12.4 - 2 * flat + 1.4 * pullOf(i), 2.1, 3.6 + 1.2 * pullOf(i)]);
        // One ear listens to what is behind it.
        const flicks = momentOf(s, [2.2, 7.8, 11], 0.25, 0.12);
        const ears: readonly Puff[] = [[hx + 10.6, hy - 4.4 - 2.4 * flicks, 6.4, 3], [hx - 10, hy - 6, 4.6, 2.5]];
        at(g, cx, cy, 0, 1, () => {
          cloud(g, [...tail, ...body, ...teats, ...neck, ...ears, ...HEAD.map(([x, y, w, h = w]): Puff => [hx + x, hy + y, w, h])], 2.4, 0.06);
          for (const [x, y, w, h] of FLECKS) oval(g, fleck, x * (1 + 0.05 * flat), y * (1 - 0.3 * flat) + 3 * flat, w, h * (1 - 0.3 * flat));
          // It is still very early, for a cloud as well.
          const sleepy = 0.5 * momentOf(s, [3], 1.6, 0.5) + 0.5 * down;
          line(g, lash, 1.3, `M${hx - 5.4} ${hy - 1.4}q2.4 ${2.2 - 1.2 * sleepy} 4.8 0`);
          line(g, lash, 0.8, `M${hx - 5} ${hy - 0.9}l-1.5 1.1M${hx - 3.8} ${hy - 0.2}l-.7 1.6M${hx - 2.2} ${hy - 0.2}l.3 1.6`);
          oval(g, lash, hx - 12, hy + 2.2, 0.8, 1.1, 0.3);
          line(g, lash, 0.8, `M${hx - 13} ${hy + 5.8}q2.8 1.8 5.4 .4`);
          // A bell, or one would never find it again when it is foggy.
          at(g, hx + 8.4, hy + 8, 0.16 * often(15) + 0.3 * eats * Math.sin(s * 5), 1, () => {
            plate(g, wash(ink.gold, 0.96, 0.84), "M-1.6 0Q-3 .6 -3.2 3.4L-4.2 6.6H4.2L3.2 3.4Q3 .6 1.6 0Z", 0.6);
            oval(g, rim, 0, 7.4, 1.2);
          });
          line(g, wash(ink.coral, 1, 0.78), 1.8, `M${hx + 9.4} ${hy - 0.4}Q${hx + 10.6} ${hy + 4} ${hx + 8.4} ${hy + 8.4}`);
          // The halter goes round it as a halter does.
          line(g, wash(ink.coral, 1, 0.78), 1.5, `M${hx - 7.6} ${hy - 1.6}Q${hx - 4.4} ${hy + 3} ${hx - 6} ${hy + 8.4}M${hx - 5.6} ${hy + 3.4}Q${hx + 2} ${hy + 4} ${hx + 8} ${hy - 1.6}`);
          oval(g, wash(ink.gold, 1, 0.84), hx - 5.6, hy + 3.4, 1.4);
        });
        const [ringX, ringY] = [cx + hx - 6, cy + hy + 8.2];
        line(g, wash(ink.gold, 1, 0.7), 1.1, `M-8 -20.6Q${(ringX - 8) / 2} ${Math.min(GRASS, Math.max(ringY, -20) + 9 - 5 * down)} ${ringX} ${ringY}`);

        // Two thin jets, one from each hand, and what they say to the pail.
        const under = cy + 14.6 - 2 * flat;
        for (const [i, x] of TEATS.entries()) {
          const much = pullOf(i);
          if (much < 0.06) continue;
          g.globalAlpha = Math.min(1, much * 2);
          line(g, water, 1.5, `M${x} ${under + 2.6 * much}Q${x - 0.4} ${(under + GRASS - 11) / 2} ${PAIL - 1 + (i ? 2.4 : -2.4)} ${GRASS - 11}`);
          line(g, water, 0.8, `M${PAIL + (i ? 3 : -5)} ${GRASS - 13}l${i ? 2 : -2} -2.4`);
          g.globalAlpha = 1;
        }
        at(g, PAIL, GRASS + 0.4, 0, 1, () => {
          line(g, rim, 0.9, "M-9 -12.6Q-13 -4 -9.6 -1M-8.6 -12.6H8.6");
          fill(g, water, "M-8.4 -12.6H8.4L8 -11H-8Z");
          plate(g, light ? tone(0.34, ink.shell) : tone(0.5, ink.shell), "M-8.8 -12L-6.6 0H6.6L8.8 -12Q0 -10 -8.8 -12Z", 0.7);
          line(g, rim, 0.5, "M-8 -8.4Q0 -6.6 8 -8.4");
        });

        // Whoever does this sits as one sits at six in the morning.
        g.save();
        g.translate(ACROSS, 0);
        g.scale(-1, 1);
        const sinks = 0.5 * (pullOf(0) + pullOf(1));
        const [hip, chest]: readonly Place[] = [[STOOL, -22], [STOOL - 6, -38 + 0.4 * sinks]];
        line(g, wash([176, 126, 72], 0.9, 0.6), 2, `M${STOOL - 5} -18L${STOOL - 8} ${GRASS}M${STOOL + 5} -18L${STOOL + 8} ${GRASS}M${STOOL} -18V${GRASS}`);
        plate(g, wash([206, 158, 96], 0.86, 0.7), `M${STOOL - 9} -19.6H${STOOL + 9}V-16.8H${STOOL - 9}Z`, 0.6);
        const leg = (foot: Place, isFar: boolean) => {
          const [knee, ankle] = reaches(hip, foot, 13.6, 1);
          line(g, isFar ? trousersDark : trousers, 7.4, `M${hip}L${knee}L${mix(ankle, knee, 0.4)}`);
          line(g, isFar ? bootDark : boot, 7, `M${mix(ankle, knee, 0.46)}L${ankle}`);
          fill(g, isFar ? bootDark : boot, `M${ankle[0] - 8.4} ${ankle[1] + 3.6}Q${ankle[0] - 8.6} ${ankle[1] - 0.6} ${ankle[0] - 3} ${ankle[1] - 1.4}H${ankle[0] + 3.5}V${ankle[1] + 3.6}Z`);
        };
        leg([STOOL - 17, GRASS - 3.4], true);
        const hands = TEATS.map((x, i): Place => [ACROSS - x + 1.4, under - 1.4 + 2.6 * pullOf(i)]);
        // While it eats, one hand waits on the knee and the other one keeps hold of the pail.
        const waits = 1 - pulls;
        const arm = (i: number, isFar: boolean) => {
          const from: Place = [chest[0] - (isFar ? 4 : 0), chest[1] + 2];
          const hand = reachOf(from, mix(hands[i], isFar ? [ACROSS - PAIL + 6.8, GRASS - 13] : [STOOL - 16.6, -28.6], waits), 26.6);
          // The near elbow is up while it milks, and hangs beside the hip as long as the hand is on the knee.
          const joint = elbow(from, hand, 13.4, isFar ? [0, -1] : [0.5 * waits, 2 * waits - 1]);
          line(g, shirtDark, 6.4, `M${from}L${joint}L${mix(hand, joint, 0.24)}`);
          if (!isFar) line(g, shirt, 5.4, `M${from}L${joint}L${mix(hand, joint, 0.24)}`);
          oval(g, own.skin, ...hand, 2.7);
        };
        arm(1, true);
        line(g, shirtDark, 16.4, `M${hip[0]} ${hip[1] - 1}L${chest}`);
        line(g, shirt, 15.2, `M${hip[0]} ${hip[1] - 1}L${chest}`);
        leg([STOOL - 12, GRASS - 3], false);
        const looks = momentOf(s, [BENDS + 0.6], ROUNDED - BENDS - 1.2, 0.5);
        at(g, chest[0] - 3, chest[1] - 7.4, -0.1 + 0.03 * often(8), 1, () => {
          head(g, { skin: own, hair: "kerchief", ink: wash(ink.teal, 0.84, 0.68) }, { gaze: mix([-0.8, 0.9], [0.9, 0.3], looks), open: blinks(t, 7.4), isMerry: s > 5.4 && s < 7.2, laughs: 0.4 * looks });
        });
        arm(0, false);
        g.restore();
        lantern(g, 126, GRASS + 0.4, 0, true, 1.2);
        front(g, 4 * often(1));
      },
    },
  };
};
