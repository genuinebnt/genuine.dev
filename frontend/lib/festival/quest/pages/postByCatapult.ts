import type { MakeOwnPage } from "../../costume";
import { elbow, reachOf } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { workday, type Place } from "./workday";

/** The middle of the tower, how high its platform is, and where the fire basket stands. */
const [TOWER, TOP, FIRE] = [44, -34, 81];
/** Seconds of every twenty: when it leaves the other castle, when it comes down here, and when he has seen enough of what is in it. */
const [SHOT, LANDS, SEEN] = [4.4, 8.6, 13.6];
/** Where he stands: a step to the left, a step back, he has it, and it has him. */
const STEPS = waypoints([[0, 34, 0], [1.6, 34, 0], [2.4, 26, 0], [4.8, 26, 0], [5.6, 38, 0], [6.6, 38, 0], [7.4, 33, 0], [LANDS, 33, 0], [LANDS + 0.5, 42, 0], [10, 42, 0], [10.8, 38, 0], [15, 38, 0], [15.6, 44, 0], [17, 44, 0], [18.2, 34, 0]]);
/** Where in its round a picture begins: with the parcel in the air. */
const BEGINS = 7.5;
/** The tops of the firs at the foot of the tower: where, how high, and whether they stand further back. */
const FIRS = [[-52, 9, 1], [-24, 20, 1], [-38, 13, 0], [1, 14, 0], [96, 24, 1], [116, 12, 0]] as const;
/** The catapult on the other castle. */
const FAR = [-142, -59] as const;
/** How large a parcel is that has arrived, and half as wide as its basket. */
const [PARCEL, BASKET] = [1.15, 19];
/** How long his upper arm is, and as long is the lower one. */
const UPPER = 11.2;

/** Follow: the post comes by catapult. On the top of the tower somebody stands ready with a wide basket and eyes in the air. It must be here in a moment. */
export const postByCatapult: MakeOwnPage = (look) => {
  const { inks, wash, edge, soft, dark, inked, round, limb, inside, shine, burns, pale, near, behind, skinOf, hairOf, head, warmEdge } = workday(look);
  const own = skinOf("tan");
  const hair = hairOf([78, 56, 46]);
  const [stone, stoneDark, iron] = [wash([200, 192, 178], 0.86), wash([164, 156, 146], 0.86), wash([98, 96, 102], 0.96)];
  const [tunic, tunicDark, hose, wicker, wickerDark, cap] = [wash([88, 116, 158], 0.94), wash([66, 90, 128], 0.94), wash([176, 146, 108], 0.94), wash([214, 170, 108], 0.98), wash([162, 116, 70], 0.98), wash([206, 92, 76], 0.96)];
  const [green, greenDark] = [wash([148, 178, 124], 0.7), wash([118, 154, 108], 0.7)];
  const [paper, paperDark, string] = [wash([214, 178, 128], 0.98), wash([178, 140, 94], 0.98), wash([176, 60, 50], 0.98)];

  /** A parcel round 0, 0. */
  const parcel = (g: Pen) => {
    inked(g, paper, "M-6.4 -4.4H6.4V4.6H-6.4Z");
    fill(g, paperDark, "M3 -4H6V4.2H3Z");
    line(g, string, 1.1, "M-1 -4.4V4.6M-6.4 0H6.4");
    line(g, string, 0.9, "M-1 -4.4q-3 -3.4 -4 -1q1 1.4 4 1q3 -3.4 4 -1q-1 1.4 -4 1");
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The other castle on its hill.
          fill(g, pale, "M-330 0V-10Q-260 -14 -212 -28Q-150 -44 -86 -27Q-50 -15 0 -12Q110 -8 230 -14V0Z");
          fill(g, near, "M-190 -30V-47H-187V-44H-183V-47H-179V-44H-175V-47H-172V-50V-60H-169V-57H-165V-60H-161V-57H-157V-60H-154V-54H-126V-57H-123V-54H-119V-57H-115V-54H-112V-46H-108V-43H-104V-46H-100V-43H-96V-46H-93V-28Q-136 -40 -190 -30Z");
          fill(g, near, "M-174 -60L-163 -76L-152 -60ZM-163 -75V-82L-156 -79.6L-163 -77.4Z");
          fill(g, pale, "M-147 -34V-41Q-142 -46 -137 -41V-35ZM-166 -46V-51H-162V-46ZM-107 -34V-38H-104V-34Z");
          fill(g, near, "M-330 0V-6Q-220 -12 -100 -7Q60 -3 230 -7V0Z");
        });
        // So high up is this that only the tops of the trees reach as far.
        for (const [x, high, back] of [...FIRS].sort((one, other) => other[2] - one[2])) {
          inked(g, back ? greenDark : green, `M${x} ${-high - 7}Q${x + 2.4} ${-high - 1} ${x + 6} ${-high + 2.6}L${x + 3.4} ${-high + 2.2}Q${x + 6} ${-high + 7} ${x + 10.4} ${-high + 11}L${x + 6} ${-high + 10.4}L${x + 13} 1H${x - 13}L${x - 6} ${-high + 10.4}L${x - 10.4} ${-high + 11}Q${x - 6} ${-high + 7} ${x - 3.4} ${-high + 2.2}L${x - 6} ${-high + 2.6}Q${x - 2.4} ${-high - 1} ${x} ${-high - 7}Z`, 0.8);
          line(g, soft, 0.6, `M${x - 1} ${-high + 1}l-1.6 2.6M${x + 1.6} ${-high + 5}l2 3M${x - 2.6} ${-high + 7}l-1.8 2.4`);
        }
        // The top of the tower: the battlement behind him.
        let teeth = `M${TOWER - 41} ${TOP + 8}V${TOP - 9}`;
        for (let i = 0; i < 5; i++) teeth += `H${TOWER - 41 + i * 18 + 10}V${TOP - 2}${i < 4 ? `H${TOWER - 41 + i * 18 + 18}V${TOP - 9}` : `V${TOP + 8}`}`;
        inked(g, stoneDark, `${teeth}Z`);
      },
      moves: (g, t) => {
        const since = (t + BEGINS) % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const flies = (since - SHOT) / (LANDS - SHOT);
        behind(g, () => {
          // The arm of their catapult goes up, and somebody winds it down again.
          const arm = -0.3 - 1.3 * smooth((since - SHOT + 0.12) / 0.2) * (1 - smooth((since - 9) / 7));
          at(g, FAR[0], FAR[1] + 3, 0, 1, () => {
            line(g, near, 1.1, "M-5 2H6M-2.6 2L0 -3L3 2");
            at(g, 0, -2, arm + 0.3, 1, () => { line(g, near, 1, "M3 1L-7 -1.4"); oval(g, near, -7.6, -1.8, 1.5, 1.1); });
          });
        });

        const [x] = STEPS(since);
        const lands = momentOf(since, [LANDS], 0.26, 0.24);
        const has = since >= LANDS && since < 16.4;
        const looks = smooth((since - 10) / 0.5) * (1 - smooth((since - SEEN) / 0.4));
        const bows = smooth((since - 14.4) / 0.9) * (1 - smooth((since - 16.6) / 0.8));
        const walks = Math.abs(STEPS(since + 0.08)[0] - x) > 0.05 ? 1 : 0;
        const step = walks * Math.sin((t / 60) * TAU * 105);
        const eager = (1 - looks) * (1 - bows) * Math.max(1 - smooth((since - LANDS) / 0.2), smooth((since - 17.4) / 0.8));

        // He himself: only as much of him as is over the battlement in front.
        const lean = 0.05 * often(7) * eager - 0.24 * lands + 0.42 * bows;
        const low = 10 * bows + 1.6 * lands;
        for (const [side, colour] of [[1, tunicDark], [-1, hose]] as const) limb(g, colour === hose ? hose : wash([146, 120, 88], 0.94), 5, `M${x + side * 3.4} ${TOP - 14 + low}Q${x + side * 4.4 + 2 * lands} ${TOP - 8} ${x + side * 4 + side * step * 2 + 3 * lands} ${TOP + 2 - Math.max(0, side * step) * 2}`);
        /** The parcels of the hours before stand beside him. */
        const stack = [[70, 0], [58, 0.05]] as const;
        for (const [px, turn] of stack) at(g, px, TOP - 4.6, turn, 1.04, () => parcel(g));
        const [basketX, basketY] = [x - 3 + 2 * smooth((since - LANDS) / 0.5) * (1 - smooth((since - 17.4) / 0.8)) + 3 * lands, TOP - 24 + 1.2 * often(24) * eager + 4 * lands + 2 * looks];
        at(g, x, TOP - 13 + low, lean, 1, () => {
          inked(g, tunic, "M-8.4 3C-9.4 -8 -9 -18 -5.4 -22Q0 -24.6 5.4 -22C9.4 -18 9.6 -8 8.6 3L5 1.4L1.6 3.4L-2 1.4L-5.4 3.4Z");
          inside(g, "M-9 4V-24H10V4Z", () => fill(g, tunicDark, "M5 -22C8 -16 7 -6 5.6 1.4L8.6 3Q10 -10 6 -21Z"));
          line(g, edge, 2.8, "M-8.8 -5Q0 -3 9 -5");
          line(g, cap, 1.4, "M-8.8 -5Q0 -3 9 -5");
          at(g, 0, -31 + 0.4 * often(13), -lean * 0.6 - 0.3 * eager + 0.2 * looks, 1, () => {
            const { x: mx, mouth } = head(g, own, hair, { turn: -0.62 + 0.9 * looks + 0.5 * bows, down: -1.7 * eager + 2 * looks + 1.4 * bows, open: blinks(t, 3.2) * blinks(t, 12.8) * (1 - lands), lift: 1 + 0.8 * lands, smile: 0.4 + 0.8 * looks, blush: 0.2 + 0.2 * looks, r: 1.4 });
            if (eager > 0.3) oval(g, dark, mx, mouth + 0.4, 2.6, (1.9 + 0.3 * often(9)) * eager);
            // The cap slips back when he looks up.
            at(g, 1.8 * eager, -1.2 * eager, 0.16 * eager, 1, () => {
              inked(g, hair, "M-6 -7Q0 -5.4 7 -7.4Q11 -2 9.4 4Q6.6 4 6.4 -1.4Q1 -3.4 -5 -3.8Q-8 -4.4 -6 -7Z", 0.8);
              inked(g, cap, "M-9.4 -4.6C-10 -12 -4 -15 1 -14.4Q8 -14 14 -7Q16.6 -3 14.4 .4Q11.4 -3.4 8.6 -4.8Q0 -7.6 -9.4 -4.6Z");
              line(g, soft, 0.7, "M-7 -7Q2 -9.6 9.6 -6.4");
            });
            warmEdge(g, 1, 9.2, 9.2, 0);
          });
        });

        // On its way it is a dot, then a parcel, and it turns over once.
        if (flies > 0 && flies < 1) {
          const [toX, toY] = [basketX + 1, basketY - 5];
          const px = FAR[0] - 6 + (toX - FAR[0] + 6) * (0.36 * flies + 0.64 * flies ** 2);
          const py = FAR[1] - 2 + (toY - FAR[1] + 2) * flies - 4 * 24 * flies * (1 - flies) * (1 - 0.32 * flies);
          const size = 0.2 + (PARCEL - 0.2) * flies ** 1.1;
          at(g, px, py, flies * TAU, size, () => parcel(g));
        }

        // The basket is as wide as he can reach, and his two hands are at its ends.
        const tilt = (0.05 * often(9) + 0.1) * eager + 0.1 * lands;
        const gone = smooth((since - 14.4) / 0.9) * (1 - smooth((since - 17) / 0.9));
        const [cx, cy] = [basketX + 4 * gone, basketY + 17 * gone];
        const hand = (side: number) => [cx + side * BASKET * Math.cos(tilt), cy + side * BASKET * Math.sin(tilt) - 1.4] as const;
        const shoulder = (side: number): Place => [x + side * 7.6 + 21 * Math.sin(lean), TOP - 13 + low - 18 * Math.cos(lean)];
        const arm = (side: number, colour: string) => {
          const from = shoulder(side);
          const to = reachOf(from, hand(side), UPPER * 2);
          limb(g, colour, 4.8, `M${from}L${elbow(from, to, UPPER, [side, 0.8])}L${to}`);
        };
        arm(1, tunicDark);
        // One looks into it a little.
        at(g, cx, cy, tilt, 1, () => round(g, wickerDark, 0, -2.6, BASKET, 4.8));
        if (has) {
          // He puts it down behind the wall, with the others.
          const down = smooth((since - 15) / 0.9);
          const [px, py] = mix([cx + 1, cy - 5 + 2 * lands], [cx + 12, TOP + 10], down);
          at(g, px, py, tilt + 0.08, PARCEL, () => parcel(g));
        }
        at(g, cx, cy, tilt, 1, () => {
          const bowl = `M${-BASKET} -2.6Q0 5.4 ${BASKET} -2.6Q${BASKET - 1} 6 ${BASKET - 6} 9.4Q0 12.6 ${6 - BASKET} 9.4Q${1 - BASKET} 6 ${-BASKET} -2.6Z`;
          inked(g, wicker, bowl);
          inside(g, bowl, () => {
            for (const y of [1.6, 5.2, 8.8]) line(g, wickerDark, 0.9, `M${-BASKET} ${y - 4}Q0 ${y + 3} ${BASKET} ${y - 4}`);
            for (let i = -4; i <= 4; i++) line(g, wickerDark, 0.8, `M${i * 4.4} 0L${i * 3.4} 13`);
          });
          line(g, edge, 3.4, `M${-BASKET} -2.6Q0 5.4 ${BASKET} -2.6`);
          line(g, wicker, 1.9, `M${-BASKET} -2.6Q0 5.4 ${BASKET} -2.6`);
        });
        arm(-1, tunic);
        for (const side of [-1, 1]) { const [hx, hy] = hand(side); round(g, own.skin, hx, hy, 2.8, 2.6); }

        // The battlement in front of him, and the tower.
        const [left, right] = [TOWER - 32, TOWER + 32];
        const wall = `M${left} .8V${TOP + 12}H${right}V.8Z`;
        inked(g, stone, wall);
        inside(g, wall, () => {
          let shade = "";
          for (let y = -20; y < 0; y += 2.6) shade += `M${right} ${y}h${-7 - ((-y * 7) % 5)}`;
          line(g, soft, 0.7, `${shade}M${left} -6H${right - 8}M${left} -14H${right - 8}M${left + 12} -6V1M${left + 42} -6V1M${left + 6} -14V-6M${left + 22} -14V-6M${left + 48} -14V-6M${left + 14} -22V-14M${left + 46} -22V-14`);
        });
        inked(g, wash([92, 84, 84], 0.8), `M${TOWER - 2} -4V-14Q${TOWER} -17 ${TOWER + 2} -14V-4Z`, 0.8);
        const from = TOWER - 44;
        let front = `M${from} ${TOP + 14}V${TOP - 4}`;
        for (let i = 0; i < 5; i++) front += `H${(from + i * 19.2 + 11.2).toFixed(1)}V${i < 4 ? `${TOP + 3}H${(from + i * 19.2 + 19.2).toFixed(1)}V${TOP - 4}` : TOP + 14}`;
        inked(g, stone, `${front}Z`);
        line(g, soft, 0.7, `M${from} ${TOP + 8}H${from + 88}M${from + 12} ${TOP + 8}V${TOP + 14}M${from + 33} ${TOP + 8}V${TOP + 14}M${from + 56} ${TOP + 8}V${TOP + 14}M${from + 75} ${TOP + 8}V${TOP + 14}`);
        for (let i = 0; i < 5; i++) fill(g, stoneDark, `M${TOWER - 35 + i * 16} ${TOP + 14}h6l-1.6 5h-2.8Z`);

        // The fire basket on its corner, so that the others can find the tower in the dark.
        line(g, iron, 1.6, `M${FIRE} ${TOP - 3}V${TOP - 15}`);
        if (burns) {
          shine(g, FIRE, TOP - 25, 50);
          for (const [dx, high, late] of [[-2.6, 8, 0], [2.4, 9, 2], [0, 13, 4]] as const) fill(g, dx ? "#e9853a" : "#ffd27a", `M${FIRE + dx - 3} ${TOP - 19}C${FIRE + dx - 4} ${TOP - 23} ${FIRE + dx - 1.4} ${TOP - 25} ${FIRE + dx + often(70, late)} ${TOP - 19 - high - 1.4 * often(90, late)}C${FIRE + dx + 2} ${TOP - 25} ${FIRE + dx + 4} ${TOP - 23} ${FIRE + dx + 3} ${TOP - 19}Z`);
        } else line(g, wash(inks.wood, 0.96), 1.8, `M${FIRE - 4} ${TOP - 19}L${FIRE + 3} ${TOP - 24}M${FIRE + 4} ${TOP - 19}L${FIRE - 2} ${TOP - 24.6}`);
        line(g, iron, 1.4, `M${FIRE - 6} ${TOP - 22}L${FIRE - 3.6} ${TOP - 15}H${FIRE + 3.6}L${FIRE + 6} ${TOP - 22}M${FIRE - 6.4} ${TOP - 21.6}Q${FIRE} ${TOP - 19.6} ${FIRE + 6.4} ${TOP - 21.6}M${FIRE - 1.4} ${TOP - 15}L${FIRE - 2} ${TOP - 20.4}M${FIRE + 1.4} ${TOP - 15}L${FIRE + 2} ${TOP - 20.4}`);
      },
    },
  };
};
