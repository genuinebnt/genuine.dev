import type { MakeOwnPage } from "../../costume";
import { flowing } from "../../flowing";
import { TAU, glow, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, eyes } from "../../small";
import { waypoints } from "../../waypoints";
import { seabed } from "./seabed";

/** The mouth of the old jar, which is the door of a house: where it is, and how wide. */
const DOOR = { x: 82, y: -35, rx: 6.4, ry: 18 };
/** Seconds of every twenty: out goes the air, in it slips, out it comes once more, and there is that bubble again. */
const [SIGHS, SLIPS, AGAIN, SCARE] = [1.8, 6.8, 12.4, 17];
/** Where the middle of the fish is: stuck, in its house, and on the threshold. */
const PLACE = waypoints([[0, 62, -35], [SLIPS, 66, -35], [SLIPS + 1.4, 88, -35], [AGAIN, 88, -35], [AGAIN + 2, 66, -35], [SCARE + 0.1, 66, -35], [SCARE + 0.4, 60, -35], [20, 62, -35]]);
/** How large it is without its air, and with it. */
const [SLIM, FULL] = [12.5, 26.5];

/** One topic: a pufferfish that got a fright in its own door. Now it is stuck, half in and half out, and has to let the air out first. */
export const tooRoundForItsDoor: MakeOwnPage = (look) => {
  const { light, wash, rim, soft, outlined, ball, within, sea, bed, pebbles, bubble, shine, burns, pale, near, behind, dark, blade, ...ink } = seabed(look);
  const [skin, skinDark, belly] = [wash([238, 180, 78], 0.94, 0.8), wash([196, 134, 50], 0.94, 0.64), wash([252, 244, 224], 0.98, 0.82)];
  const [clay, clayDark, clayLight] = [wash([204, 138, 104], 0.7, 0.56), wash([168, 100, 76], 0.76, 0.42), wash([236, 206, 176], 0.8, 0.56)];
  const shutter = wash([84, 150, 170], 0.8, 0.62);
  const [wood, woodDark] = [wash([176, 128, 82], 0.9, 0.7), wash([140, 98, 62], 0.9, 0.56)];

  /** The fish, its middle at 0, 0, looking to the left. `air` goes from 0 to 1; `sulks` is how much of a reproach there is in its face. */
  const fish = (g: Pen, { air, sulks, open, puffs, fin, startled }: Record<"air" | "sulks" | "open" | "puffs" | "fin" | "startled", number>) => {
    const r = SLIM + (FULL - SLIM) * air;
    const [rx, ry] = [r + 4.4 * (1 - air), r];
    // Every spine lies flat until there is air behind it.
    const spines = Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * TAU + 0.1;
      const lean = 0.5 * (1 - air);
      const [x, y] = [rx * Math.cos(a), ry * Math.sin(a)];
      const long = 1.6 + 5.4 * air;
      return `M${x - 1.3 * Math.sin(a)} ${y + 1.3 * Math.cos(a)}L${x + long * Math.cos(a + lean)} ${y + long * Math.sin(a + lean)}L${x + 1.3 * Math.sin(a)} ${y - 1.3 * Math.cos(a)}Z`;
    }).join("");
    line(g, rim, 1.5, spines);
    fill(g, skinDark, spines);
    ball(g, skin, 0, 0, rx, ry, 0, 1);
    const round = `M${-rx} 0A${rx} ${ry} 0 1 1 ${rx} 0A${rx} ${ry} 0 1 1 ${-rx} 0Z`;
    within(g, round, () => {
      fill(g, belly, `M${-rx - 1} ${ry * 0.3}Q${-rx * 0.2} ${ry * 0.62} ${rx + 1} ${ry * 0.2}V${ry + 2}H${-rx - 1}Z`);
      for (const [x, y, s] of [[0.1, -0.72, 2.2], [0.44, -0.5, 1.8], [-0.24, -0.8, 1.5], [0.36, -0.12, 1.5], [0.7, -0.3, 1.4], [0.16, -0.36, 1.3]] as const) oval(g, skinDark, x * rx, y * ry, s * (0.6 + 0.5 * air), s * (0.5 + 0.4 * air));
    });
    line(g, rim, 1, round);
    // A face that has been waiting for somebody to say sorry.
    const [ex, ey] = [-rx * 0.42, -ry * 0.24];
    const big = 3.9 + 1.7 * air + 0.8 * startled;
    for (const [x, wide] of [[ex - big * 1.1, 0.84], [ex + big * 1.16, 1]] as const) {
      ball(g, "#ffffff", x, ey, big * wide, big, 0, 0.8);
      eyes(g, [[x - 0.6 * wide - (sulks ? 0 : 0.4), ey + 0.5]], big * 0.46, open, dark);
      // The lid that hangs over it.
      if (sulks > 0.03) within(g, `M${x - big * wide} ${ey}a${big * wide} ${big} 0 1 1 ${2 * big * wide} 0a${big * wide} ${big} 0 1 1 ${-2 * big * wide} 0Z`, () => {
        const low = ey - big + big * 0.86 * sulks;
        fill(g, skin, `M${x - big - 1} ${ey - big - 1}H${x + big + 1}V${low}H${x - big - 1}Z`);
        line(g, rim, 0.9, `M${x - big - 1} ${low}H${x + big + 1}`);
      });
    }
    const [mx, my] = [-rx * 0.62, ry * 0.26];
    if (puffs > 0.06) ball(g, "#b2544a", mx - 1, my, 1.4 + puffs, 1.4 + 1.1 * puffs, 0, 0.8);
    else line(g, rim, 1.2, `M${mx - 3.4} ${my + 1.4 * sulks}Q${mx} ${my + 1.6 - 3.6 * sulks} ${mx + 3.4} ${my + 1.4 * sulks}`);
    for (const x of [ex - big * 2, ex + big * 2.5]) oval(g, "rgba(226,104,90,.34)", x + 1, my - 0.8, 2.4, 1.5);
    // Two small fins that can do nothing about it.
    at(g, rx * 0.42, ry * 0.22, 0.5 + 0.5 * fin, 1, () => { outlined(g, skinDark, "M0 -2C4 -5 9 -4.4 10.6 -1.6Q11 1.6 8.6 3.6C5 4.4 2 3 0 2Z", 0.8); line(g, rim, 0.5, "M3 -1.6L8.6 -1.4M3 1L7.6 1.6"); });
  };

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          sea(g, [[-140, 26], [10, 22], [128, 34]]);
          fill(g, pale, "M-345 0V-46C-270 -44 -200 -30 -130 -18C-60 -8 60 -6 276 -8V0Z");
          // Whole and broken ones, one behind the other, down the slope.
          for (const [x, y, s, turn, colour] of [[-236, -36, 0.8, 1.3, pale], [-196, -26, 0.9, -1.2, near], [-152, -16, 1, 1.42, near], [-104, -7, 0.86, 0.3, near], [196, -4, 0.9, -0.24, near]] as const) at(g, x, y, turn, s, () => {
            fill(g, colour, "M-6 -40H6V-36L4 -34V-28C14 -24 15 -14 10 -5L4 4H-4L-10 -5C-15 -14 -14 -24 -4 -28V-34L-6 -36Z");
            line(g, colour, 2, "M-4 -34C-12 -35 -13 -28 -10 -24M4 -34C12 -35 13 -28 10 -24");
          });
        });
        bed(g, 15);
        const inside = burns ? (light ? "#ffdc94" : "#f4c878") : light ? "#48606f" : "#141c28";
        shine(g, DOOR.x - 10, DOOR.y, 56);
        // The lid of the jar, which is the door, folded up.
        at(g, DOOR.x - 9, DOOR.y - 33, -0.62, 1, () => {
          ball(g, wood, 0, 0, 5.4, DOOR.ry - 1);
          line(g, woodDark, 0.9, "M-2.6 -13.4Q-3.4 0 -2.4 13.4M1.4 -15.6Q.8 0 1.6 15.6");
          line(g, rim, 1.1, "M-4.4 1a2.4 2.8 0 1 0 3.4 0");
        });
        // The jar on its side, with the bands that a potter painted round it.
        const jar = "M82 -53Q88 -53 91 -50.4C104 -66 118 -70 136 -69.6C164 -69 186 -58 201 -44Q206 -44 206 -40V-29Q206 -25 201 -25C186 -10 164 -.6 136 0C118 .4 104 -4 91 -19.4Q88 -17 82 -17Z";
        for (const [colour, wide] of [[rim, 5.4], [clay, 3.6]] as const) line(g, colour, wide, "M87 -53C92 -71 108 -74 116 -66M88 -18C93 -3 104 .6 112 -3");
        outlined(g, clay, jar, 1.1);
        within(g, jar, () => {
          fill(g, clayDark, "M80 -14C110 6 170 2 208 -28V4H80Z");
          for (const [x, bow] of [[112, 7], [160, 8]] as const) line(g, clayLight, 7, `M${x} -74Q${x + bow} -35 ${x} 4`);
          line(g, clayDark, 1.1, flowing(Array.from({ length: 19 }, (_, i) => [114.6 + (i % 2 ? 1.4 : -1.6) + 1.4 * Math.sin((i / 18) * Math.PI), -72 + i * 4.2] as const)));
          line(g, soft, 0.9, "M172 -62L176 -52L173 -46M184 -12l4 6");
        });
        line(g, rim, 1.1, jar);
        // A window like any other, with its shutters open.
        for (const x of [119.6, 147]) {
          outlined(g, shutter, `M${x} -52H${x + 9.4}V-30H${x}Z`, 0.8);
          line(g, rim, 0.5, `M${x + 2} -48h5.4M${x + 2} -44.6h5.4M${x + 2} -41h5.4M${x + 2} -37.4h5.4M${x + 2} -34h5.4`);
        }
        outlined(g, clayLight, "M128 -29V-49Q128 -57 138 -57Q148 -57 148 -49V-29Z", 0.9);
        outlined(g, inside, "M130.4 -31V-48.6Q130.4 -54.6 138 -54.6Q145.6 -54.6 145.6 -48.6V-31Z", 0.8);
        line(g, rim, 1, "M138 -54.6V-31M130.4 -43.6H145.6");
        outlined(g, clayLight, "M125.6 -30H150.4V-26.6H125.6Z", 0.8);
        ball(g, clay, DOOR.x, DOOR.y, DOOR.rx + 1.8, DOOR.ry + 1.8);
        ball(g, inside, DOOR.x, DOOR.y, DOOR.rx, DOOR.ry);
        if (burns) within(g, `M${DOOR.x - DOOR.rx} ${DOOR.y}a${DOOR.rx} ${DOOR.ry} 0 1 1 ${2 * DOOR.rx} 0a${DOOR.rx} ${DOOR.ry} 0 1 1 ${-2 * DOOR.rx} 0Z`, () => glow(g, DOOR.x + 3, DOOR.y, 18, [255, 246, 216], 0.8));
        // Two stones, or the house would roll away.
        ball(g, wash(ink.rock, 0.5, 0.5), 112, -2.4, 8, 5);
        ball(g, wash(ink.rock, 0.5, 0.5), 168, -2.2, 7, 4.4);
        pebbles(g, 28, 0.6, 50, 4);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => at(g, -56, -2, 0.05 * often(5), 1, () => {
          // A fan, as wide as it is high.
          for (let i = -4; i <= 4; i++) line(g, near, 2.2 - 0.2 * Math.abs(i), flowing([[0, 2], [i * 1.4, -12], [i * 6 + 1.6 * often(5, 0.6 * i), -38 + Math.abs(i) * 3.4]]));
          line(g, near, 1, "M-9 -18Q0 -23 9 -18M-15 -26Q0 -34 15 -26");
        }));
        const [x, y] = PLACE(s);
        const letsOut = smooth((s - SIGHS) / (SLIPS - SIGHS - 0.4));
        const air = s < SCARE ? 1 - letsOut : smooth((s - SCARE) / 0.3) * (1 + 0.1 * Math.sin((s - SCARE) * 16) * Math.exp(-(s - SCARE) * 2.4));
        const isOut = smooth((s - SLIPS - 0.8) / 0.8) * (1 - smooth((s - AGAIN - 0.6) / 0.8));
        const startled = smooth((s - SCARE) / 0.16) * (1 - smooth((s - SCARE - 1.2) / 0.6));
        const sulks = s < SLIPS + 1 ? 1 - 0.4 * letsOut : smooth((s - SCARE - 1.4) / 0.7);
        const puffs = letsOut < 1 && s > SIGHS && s < SLIPS ? 0.6 + 0.4 * Math.sin(s * 11) : 0;
        g.save();
        // Whatever of it is behind the threshold cannot be seen.
        g.clip(new Path2D(`M-300 -200H${DOOR.x}V${DOOR.y - DOOR.ry}A${DOOR.rx} ${DOOR.ry} 0 0 1 ${DOOR.x} ${DOOR.y + DOOR.ry}V60H-300Z`));
        if (isOut < 1) {
          g.globalAlpha = 1 - isOut;
          at(g, x, y + 0.7 * often(12) * (1 - air), 0.03 * often(20) * air, 1, () => fish(g, { air, sulks, open: blinks(t, 3.4) * blinks(t, 15.2), puffs: Math.max(puffs, startled), fin: often(air > 0.5 ? 150 : 50), startled }));
          g.globalAlpha = 1;
        }
        g.restore();
        // At home. Is it still about?
        if (isOut > 0) {
          const peeps = 1.6 * often(6) - 0.6;
          g.save();
          g.globalAlpha = isOut;
          within(g, `M${DOOR.x - DOOR.rx} ${DOOR.y}a${DOOR.rx} ${DOOR.ry} 0 1 1 ${2 * DOOR.rx} 0a${DOOR.rx} ${DOOR.ry} 0 1 1 ${-2 * DOOR.rx} 0Z`, () => {
            ball(g, skin, DOOR.x + 6.4, DOOR.y + 1, 10, 11.4);
            for (const [ex, wide] of [[-2.9, 2], [2.1, 2.8]] as const) { ball(g, "#ffffff", DOOR.x + ex, DOOR.y - 2, wide, 3.6, 0, 0.8); eyes(g, [[DOOR.x + ex - 0.4, DOOR.y - 2 + peeps]], 1.6, blinks(t, 10.4), dark); }
          });
          g.restore();
        }
        // The air, one small bubble after the other.
        for (let i = 0; i < 9; i++) {
          const late = s - SIGHS - 0.2 - i * 0.5;
          if (late > 0 && late < 3.4) bubble(g, x - 26 - 6 * Math.sqrt(late) - 2 * Math.sin(late * 4 + i), y + 5 - 17 * late, 1.4 + (i % 3) * 0.5, Math.min(1, late * 6) * smooth((3.4 - late) / 0.8));
        }
        // And the one that came by: it is off already when a page opens.
        const rises = (s < SCARE - 5 ? s + 20 : s) - (SCARE - 3.2);
        if (rises > 0 && rises < 9.4) bubble(g, 17 + 3 * Math.sin(rises * 1.6), -2 - 10.6 * rises, 4.2, Math.min(1, rises * 2) * smooth((9.4 - rises) / 1.4));
        for (const [bx, high, late] of [[-22, 30, 0], [-15, 22, 0.8], [-28, 19, 1.6]] as const) blade(g, wash(ink.kelp, late === 0.8 ? 0.88 : 0.64, 0.6), bx, 0, high, 5 + 3 * often(6, late), 4);
      },
    },
  };
};
