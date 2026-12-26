import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { FLOOR, grownOver, type Robot } from "./grownOver";

/** Three times a minute it sees that something small has come up beside its flower. */
const ROUND = 20;
/** In a round: when it looks down, from when to when the small one gets water too, and when it is back. */
const [NOTICES, WATERS, BACK] = [5.8, [8.2, 12.6], 13.3] as const;
/** Where the robot stands, on a crate, and how high that is. */
const STANDS = { x: 61, high: 21 };
/** The trough, the plastic flower in it with its bloom, and the small one that is alive. */
const TROUGH = { from: 80, to: 143, top: -19 };
const BLOOM: Place = [109, -46];
const SMALL: Place = [91, TROUGH.top + 1];
/** Where the rose of the can is, counted from the middle of its hip. */
const ROSE: Place = [24.6, -17.4];

/** TIL: it has watered this flower for years. Never a brown leaf, never a slug, it is the best of them all, and the price tag is still on. Beside it something small has come up. */
export const thePriceTagIsStillOn: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, white, black, plate, shade, meadow, grass, ivy, greens, fern, leaf, umbel, farTree, farBird, robot, near, pale, behind, often } = grownOver(look);
  const [pink, pinkDark, pinkLight] = [wash([240, 96, 152], 0.96, 0.9), wash([196, 58, 118], 0.94, 0.8), `rgba(255,255,255,${light ? 0.75 : 0.45})`];
  const [plastic, plasticDark] = [wash([54, 190, 104], 0.95, 0.82), wash([28, 146, 82], 0.95, 0.74)];
  const [yellow, yellowDark] = [wash([252, 208, 74], 0.98, 0.92), wash([222, 166, 40], 0.96, 0.8)];
  const [blue, blueDark] = [wash([94, 142, 188], 0.94, 0.74), wash([62, 104, 150], 0.94, 0.66)];
  const [clay, clayDark, soil] = [wash([204, 128, 92], 0.95, 0.72), wash([164, 94, 66], 0.95, 0.66), wash([96, 72, 58], 0.96, 0.62)];
  const drop = tone(light ? 0.85 : 0.8, light ? [92, 170, 206] : [130, 196, 226]);

  /** The flower that never fades: every petal the same, a seam on every leaf, and it shines. */
  const plasticFlower = (g: Pen, nods: number) => {
    const [bx, by] = BLOOM;
    const foot: Place = [113, TROUGH.top + 1];
    const stem = `M${foot}C${foot[0] + 1} -30 ${bx + 1 + nods} -36 ${bx + nods} ${by}`;
    line(g, rim, 4, stem);
    line(g, plastic, 2.8, stem);
    line(g, pinkLight, 0.6, stem);
    for (const [y, way] of [[-25, 1], [-30, -1]] as const) at(g, foot[0] - (way < 0 ? 0.8 : 0), y, way < 0 ? -0.24 : 0.1, 1, () => {
      g.scale(way * (way < 0 ? 0.56 : 1), way < 0 ? 0.6 : 1);
      plate(g, plastic, "M0 0C4 -9 12 -11 18 -8C16 -1 8 4 0 0Z", 0.8);
      line(g, plasticDark, 0.9, "M1 -.6Q9 -5 16.6 -7.6M6 -3L7 -7M10 -5L12 -8.6M7 -3.4L10 -1M11 -5.2L13.4 -3.4");
      line(g, pinkLight, 1, "M4.6 -6.6Q8 -9 12 -9.2");
    });
    at(g, bx + nods, by, 0.05 * nods, 1, () => {
      for (const [turn, colour, r] of [[0.2, pinkDark, 12.6], [-0.2, pink, 11.6]] as const) for (let i = 0; i < 8; i++) at(g, 0, 0, turn + (i * TAU) / 8, 1, () => {
        plate(g, colour, `M0 0C-5.4 -4 -5 ${-r} 0 ${-r}C5 ${-r} 5.4 -4 0 0Z`, 0.7);
        if (colour === pink) line(g, pinkLight, 1.1, `M-1.7 ${-r + 2.8}Q-2.4 -7 -1.6 -5.4`);
      });
      oval(g, rim, 0, 0, 4.9);
      oval(g, yellow, 0, 0, 4.3);
      for (let i = 0; i < 6; i++) oval(g, yellowDark, 2.5 * Math.cos(i * (TAU / 6)), 2.5 * Math.sin(i * (TAU / 6)), 0.7);
      oval(g, pinkLight, -1.6, -1.9, 1.2, 0.8);
    });
  };
  /** Its price, as it left the shop. */
  const tag = (g: Pen, turn: number) => at(g, 113.6, -34, turn, 1, () => {
    line(g, rim, 0.9, "M-2 0Q9 -1 14.6 10.4M2 .6Q9 4 14.6 10.4");
    at(g, 15.6, 8.4, 0.05 - 0.4 * turn, 1, () => {
      plate(g, yellow, "M-9 0H7.6L11.4 3.8V21Q11.4 22 10.4 22H-10.4Q-11.4 22 -11.4 21V2.4Q-11.4 0 -9 0Z", 0.9);
      oval(g, rim, 0, 2.6, 1.5);
      oval(g, white, 0, 2.6, 0.9);
      g.fillStyle = black;
      g.font = "800 8.6px ui-sans-serif, system-ui, sans-serif";
      g.textAlign = "center";
      g.fillText("1.99", 0, 12.2);
      const bars = [0.8, 0.4, 1.1, 0.4, 0.7, 1.2, 0.4, 0.8, 0.4, 1.1, 0.7];
      let x = -7.6;
      for (const wide of bars) {
        g.fillRect(x, 14.2, wide, 5.4);
        x += wide + 0.7;
      }
    });
  });

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // What is left of the garden centre: the ribs of its halls, and what was for sale has grown up between them.
          for (const [x, wide, high, colour] of [[-300, 78, 66, pale], [-216, 78, 66, near], [-132, 78, 66, pale], [146, 78, 66, pale]] as const) {
            farTree(g, x + 26, -4, 42, colour === near ? pale : near, 3);
            farTree(g, x + 56, -4, 30, colour === near ? pale : near, 6);
            for (const [dx, up, w] of [[0, 0, 3.2], [12, -7, 2]] as const) {
              line(g, colour, w, `M${x + dx} -4V${-high * 0.66 + up}L${x + dx + wide / 2} ${-high + up}L${x + dx + wide} ${-high * 0.66 + up}V-4M${x + dx} ${-high * 0.66 + up}H${x + dx + wide}`);
            }
            line(g, colour, 1.4, `M${x + wide / 2} ${-high}V${-high * 0.66}M${x + wide / 4} ${-high * 0.83}V-4M${x + (wide * 3) / 4} ${-high * 0.83}V-4`);
          }
        });
        meadow(g, 71, 22);
        grass(g, [[-40, 12], [-84, 9], [36, 9],  [204, 10]], 6);
        umbel(g, 190, FLOOR + 1, 27, () => 0.4, 0.9);
        fern(g, 166, FLOOR + 1, 15, 0.9);
        // The crate.
        const { x, high } = STANDS;
        shade(g, x, 19);
        plate(g, blue, `M${x - 16} ${FLOOR + 1}V${FLOOR - high}H${x + 16}V${FLOOR + 1}Z`, 0.9);
        fill(g, blueDark, `M${x + 11} ${FLOOR + 0.6}V${FLOOR - high + 0.5}H${x + 15.6}V${FLOOR + 0.6}Z`);
        plate(g, blueDark, `M${x - 5} ${FLOOR - high + 4}H${x + 5}Q${x + 6.6} ${FLOOR - high + 6} ${x + 5} ${FLOOR - high + 8}H${x - 5}Q${x - 6.6} ${FLOOR - high + 6} ${x - 5} ${FLOOR - high + 4}Z`, 0.7);
        for (const dx of [-13, -7.4, -1.8, 3.8]) fill(g, blueDark, `M${x + dx} ${FLOOR - 9}h3.6v7h-3.6Z`);
        // The trough.
        const { from, to, top } = TROUGH;
        shade(g, (from + to) / 2, 34);
        oval(g, soil, (from + to) / 2, top + 1, (to - from) / 2 - 2, 3.4);
        plate(g, clay, `M${from + 2} ${top + 4}H${to - 2}L${to - 5} ${FLOOR + 1}H${from + 5}Z`, 0.9);
        fill(g, clayDark, `M${to - 10} ${top + 4.4}H${to - 2.6}L${to - 5.4} ${FLOOR + 0.6}H${to - 11.6}Z`);
        ivy(g, to - 17, FLOOR + 1, 13, 13, 3, 4, 12, { k: 0.95, edge: 0.3, rise: () => 1, tints: greens(0.95) });
      },
      moves: (g, t) => {
        behind(g, () => {
          // Swallows go in at one end and come out at the other.
          for (let i = 0; i < 3; i++) {
            const k = ((t / 60) * 3 + i * 0.05 + (i === 2 ? 0.45 : 0)) % 1;
            const x = -330 + 330 * k;
            farBird(g, x, -34 - 12 * Math.sin(k * TAU * 1.5 + i) - 5 * i, 0.62, often(t, 105, i * 2) * 0.5 + 0.2, 0.55 * smooth(k / 0.08) * smooth((1 - k) / 0.1));
          }
        });
        const u = t % ROUND;
        const bends = smooth((u - NOTICES) / 1) * (1 - smooth((u - WATERS[1]) / 0.45));
        const over = smooth((u - 7.2) / 0.8) * (1 - smooth((u - WATERS[1]) / 0.45));
        const caught = momentOf(u, [BACK + 0.5], 1.6, 0.3);
        // While the spout goes from one to the other nothing comes out of it.
        const pours = Math.min(1, 1 - smooth((u - NOTICES) / 0.4) + smooth((u - WATERS[0]) / 0.3) * (1 - smooth((u - WATERS[1] + 0.1) / 0.15)) + smooth((u - BACK) / 0.4));
        const { x, high } = STANDS;
        const feet = FLOOR - high;
        const tip = 0.4 + 0.12 * bends + 0.02 * often(t, 14);
        const hip: Place = mix([6, -23], [-2.4, -21], over);
        const rose: Place = [x + hip[0] + ROSE[0] * Math.cos(tip) - ROSE[1] * Math.sin(tip), feet + hip[1] + ROSE[0] * Math.sin(tip) + ROSE[1] * Math.cos(tip)];

        // The one that is alive: two leaves, soft, and it gets up under the water.
        const glad = smooth((u - WATERS[0] - 0.5) / 1.2) * (1 - 0.5 * smooth((u - 17) / 3)) + 0.5 * (1 - smooth(u / 5));
        const [sx, sy] = SMALL;
        const height = 7.4 + 2 * glad;
        const sway = 0.7 * often(t, 13) + 0.8 * momentOf(u, [WATERS[0] + 0.4], 3.6, 0.3) * Math.sin(u * 9);
        line(g, rim, 1.9, `M${sx} ${sy}Q${sx + 0.6} ${sy - height * 0.6} ${sx + sway} ${sy - height}`);
        line(g, wash(ink.fresh, 1, 0.95), 1.2, `M${sx} ${sy}Q${sx + 0.6} ${sy - height * 0.6} ${sx + sway} ${sy - height}`);
        for (const side of [-1, 1]) leaf(g, sx + sway, sy - height, 8.4, 3.6, (side < 0 ? Math.PI : 0) - side * (0.35 + 0.45 * glad), wash(ink.fresh, 1, 0.95), 0.6);

        const hit = pours * (1 - over);
        plasticFlower(g, 0.25 * hit * often(t, 84) + 0.4 * often(t, 10));
        tag(g, 0.05 * often(t, 15) + 0.05 * hit * often(t, 30));

        // The water: fine drops out of the rose. From plastic they roll off, on the soil they stay.
        for (let i = 0; i < 18; i++) {
          const k = (t * 1.5 + i / 18) % 1;
          const spread = ((i * 0.618) % 1) - 0.5;
          const aim: Place = mix([BLOOM[0] + 1 + 17 * spread, BLOOM[1] - 10 + 12 * Math.abs(spread) ** 1.4], [SMALL[0] + 9 * spread, SMALL[1] - 2], over);
          const at0: Place = [rose[0] + 1 - 2 * spread, rose[1] + 1 + 2.4 * spread];
          const [px, py] = [at0[0] + (aim[0] - at0[0]) * k, at0[1] + (aim[1] - at0[1]) * k * k - 2 * Math.sin(Math.PI * k)];
          g.globalAlpha = pours * smooth(k / 0.12) * (1 - smooth((k - 0.93) / 0.07));
          oval(g, drop, px, py, 0.85, 1.3);
          g.globalAlpha = 1;
        }
        for (let i = 0; i < 6; i++) {
          // A bead on a petal: round, whole, and down it goes over the edge.
          const k = (t * 0.55 + i / 6) % 1;
          const side = [-1, 1, -0.55, 0.7, -0.8, 0.45][i];
          const rolls = smooth(k / 0.6);
          const falls = Math.max(0, (k - 0.6) / 0.4);
          const px = BLOOM[0] + side * (3 + 10.4 * rolls + 2.6 * falls);
          const py = BLOOM[1] - 8 + 7 * rolls + (TROUGH.top - BLOOM[1] + 2) * falls * falls;
          g.globalAlpha = hit * smooth(k / 0.1) * (1 - smooth((k - 0.95) / 0.05));
          oval(g, rim, px, py, 1.9, 2.1);
          oval(g, drop, px, py, 1.5, 1.7);
          oval(g, "#ffffff", px - 0.5, py - 0.6, 0.5);
          g.globalAlpha = 1;
        }

        const doing: Robot = {
          hip, tip,
          feet: [[4.4, -1.4], [-8, 0], [10.4, 0]],
          gaze: mix(mix([0.7, -0.1 + 0.2 * often(t, 9)], [0.9, 0.9], bends), [0.9, -0.7], caught),
          lid: blinks(t, 4.4) < 0.5 ? 1 : 0.12 * bends,
          // When it bends over, one hand is on its spout and the other one out behind it: hanging down they would be two more legs among the three.
          hands: [mix([15, -22], [15.6, -21], over), mix([-10, -23], [-16.4, -23], bends)],
          elbows: [[0.4, 1], [-1, 0.2]],
          glows: 1,
        };
        robot(g, x, feet, doing);
      },
    },
  };
};
