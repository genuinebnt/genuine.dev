import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { momentOf } from "../../small";
import { headDown } from "./headDown";
import { quietEve } from "./quietEve";

const SHOP = 46;
/** Where they stand in the window, all by the shop, and where the rail is that one of them hangs from. */
const [PIRATE, WIZARD, BAT, FROG] = [-56, -33, -4, 21] as const;
const [SILL, RAIL] = [-13, -58] as const;
const PANE = `M-70 ${SILL}V-60H34V${SILL}Z`;
/** Seconds of every twenty: it stares at the frog, it has to blink, it holds a wing before the eyes of the frog, it hangs there like a costume, and it has another look. */
const [STARES, BLINKS, COVERS, SLEEPS, PEEPS] = [1.4, 7.4, 8.8, 11.8, 15.4] as const;

/** Topics: the shop for costumes. The frog in its window has never lost a staring match, and the bat beside it has no price that it knows of. */
export const oneInTheWindow: MakeOwnPage = (look) => {
  const { eve, leaf, pick, ink, glass, burns, shine, dark } = quietEve(look);
  const { pale, near, behind } = farAway(look, { day: [104, 96, 120], night: [148, 144, 182] });
  const bat = headDown(look);
  const [front, frontDark, frontLight] = [ink(0.86, 0.6, [112, 78, 132]), ink(0.92, 0.6, [82, 54, 102]), ink(0.7, 0.62, [152, 118, 170])];
  const [roof, gold] = [ink(0.8, 0.5, [92, 82, 104]), ink(0.9, 0.7, [226, 178, 92])];
  const [linen, linenDark, wood] = [pick("#ecdcc4", "#dcc4a0"), pick("#cdb597", "#b99a74"), pick("#9a7458", "#7c5a44")];
  const [red, redDark, navy] = [pick("#c44a4c", "#b04444"), pick("#96363e", "#883438"), pick("#3f4a78", "#434c7c")];
  const [blue, blueDark, cotton] = [pick("#4f6fb0", "#48629a"), pick("#3d5890", "#384e7e"), pick("#fbf8f2", "#efe4d2")];
  const [green, greenDark, greenLight] = [pick("#74a860", "#6b9a58"), pick("#578848", "#4f7c42"), pick("#a8cc8c", "#9cbc7e")];

  /** The other shops of the street have closed: a shutter down, a blind down, and nobody at the door. */
  const street = (g: Pen) => {
    fill(g, pale, "M-330 1V-58L-300 -76L-270 -58V-50H-222V-70L-206 -88H-160L-146 -70V-34H-92V1ZM146 1V-60H176L196 -82L216 -60H240V1Z");
    fill(g, near, "M-262 1V-34H-230V1ZM-212 -46H-154L-148 -36H-218ZM-206 -4V-32H-180V-4ZM-172 1V-32H-158V1ZM-134 1V-26H-106V1ZM162 1V-36H190V1ZM-196 -88V-97H-189V-88Z");
    for (const [x, w] of [[-262, 32], [-134, 28], [162, 28]] as const) line(g, pale, 1, Array.from({ length: 5 }, (_, i) => `M${x} ${-22 + i * 5.4}h${w}`).join(""));
    line(g, near, 1.6, "M-146 -58H-126M-146 -50L-136 -58");
  };
  /** The sign of the baker, a pretzel, squeaks to and fro on its iron. */
  const sign = (g: Pen, swings: number) => at(g, -130, -58, swings, 1, () => line(g, near, 1.7, "M0 0V3.4M0 3.6C-9 0 -9 11 -1.6 14L4.4 6.6M0 3.6C9 0 9 11 1.6 14L-4.4 6.6"));

  const star = (x: number, y: number, r: number) => `M${x} ${y - r}L${x + r * 0.3} ${y - r * 0.3}L${x + r} ${y}L${x + r * 0.3} ${y + r * 0.3}L${x} ${y + r}L${x - r * 0.3} ${y + r * 0.3}L${x - r} ${y}L${x - r * 0.3} ${y - r * 0.3}Z`;
  /** A tailor's dummy, 42 high: a foot, a pole, and a head of linen that has never had a face. */
  const dummy = (g: Pen, x: number, dressed: () => void) => at(g, x, SILL, 0, 1, () => {
    line(g, wood, 1.4, "M0 -10V-1.6M0 -2L-5 0M0 -2L5 0");
    fill(g, linenDark, "M-1.8 -27h3.6v4h-3.6z");
    oval(g, linen, 0, -31.4, 5, 5.8);
    line(g, linenDark, 0.5, "M.8 -37Q2.4 -31 .8 -25.8");
    dressed();
  });
  const pirate = (g: Pen) => {
    fill(g, cotton, "M-6 -25H6L5 -9H-5Z");
    line(g, navy, 1.2, "M-5.6 -21H5.6M-5.4 -17.6H5.4M-5.2 -14.2H5.2");
    fill(g, red, "M-3 -25.6C-9 -25 -9 -20 -9 -7L-3.4 -7C-3.6 -14 -4 -20 -3 -25.6ZM3 -25.6C9 -25 9 -20 9 -7L3.4 -7C3.6 -14 4 -20 3 -25.6Z");
    line(g, redDark, 3.4, "M-8.4 -23Q-11.4 -18 -10.6 -13M8.4 -23Q11.4 -18 10.6 -13");
    line(g, linenDark, 1, "M10.6 -10.6V-9Q10.4 -6.4 8.4 -7.4");
    fill(g, gold, "M-5.4 -11.6H5.4V-9.6H-5.4Z");
    // A patch, over no eye.
    line(g, dark, 0.6, "M-4.8 -33.6L4.6 -31.4");
    oval(g, dark, -1.8, -32, 1.8, 1.6);
    fill(g, dark, "M-10 -34.6Q-7 -42 0 -42.6T10 -34.6Q0 -38 -10 -34.6Z");
    line(g, gold, 0.8, "M-9.4 -34.6Q0 -38 9.4 -34.6");
    fill(g, cotton, "M4 -38C6 -44 11 -44.6 13 -42Q9.4 -41.6 8 -38.4Z");
  };
  const wizard = (g: Pen) => {
    fill(g, blue, "M-4 -26C-8 -24 -8 -12 -9.6 -2.4Q0 -.6 9.6 -2.4C8 -12 8 -24 4 -26Z");
    fill(g, blueDark, "M4 -26C8 -24 8 -12 9.6 -2.4L4 -1.8C5 -12 5 -20 4 -26Z");
    line(g, blueDark, 3.8, "M-6.6 -22.6Q-10 -18 -8.8 -12.6M6.6 -22.6Q10 -18 8.8 -12.6");
    fill(g, gold, star(-3.6, -7.6, 1.9) + star(2.4, -13, 1.5) + star(0.6, -5.4, 1.2));
    // The beard is cotton wool, and hooks over the ears that are not there.
    fill(g, cotton, "M-5 -31.6Q0 -27.4 5 -31.6C6 -25 3.4 -18 .4 -14.6C-3 -18 -6 -25 -5 -31.6Z");
    fill(g, blue, "M-6 -34.4C-4 -40 -2 -43 3.6 -45Q3 -42.4 4.4 -40.6Q5.4 -37.4 6 -34.4Z");
    fill(g, blueDark, "M-10 -33.6Q0 -37 10 -33.6Q0 -31.4 -10 -33.6Z");
    fill(g, gold, star(1, -38.6, 1.6));
  };
  const frog = (g: Pen) => {
    line(g, green, 4.2, "M-3.4 -10V-2.6M3.4 -10V-2.6");
    fill(g, greenDark, "M-2 -3.4L-8.6 -.2Q-6 .8 -1.4 0ZM2 -3.4L8.6 -.2Q6 .8 1.4 0Z");
    line(g, greenDark, 3.6, "M-6 -22Q-10.6 -18 -9.6 -12.6M6 -22Q10.6 -18 9.6 -12.6");
    fill(g, green, "M-4 -26C-9 -24 -9 -10 -6 -7.6Q0 -5.6 6 -7.6C9 -10 9 -24 4 -26Z");
    oval(g, greenLight, 0, -14.6, 4.8, 6.4);
    // The hood: the face is left out, and the eyes are on top. They look to one side, and always will.
    fill(g, green, "M0 -40.4C-10 -40.4 -9.4 -24.6 0 -24.6S10 -40.4 0 -40.4ZM0 -36.6C5 -36.6 5.4 -27 0 -27S-5 -36.6 0 -36.6Z");
    for (const side of [-1, 1]) {
      oval(g, green, side * 4.8, -40, 3.8);
      oval(g, "#fffaf0", side * 4.8 - 0.4, -40.2, 2.8);
      oval(g, dark, side * 4.8 - 1.8, -40, 1.4, 1.6);
    }
  };

  /** The shop is old, so nothing on it is quite straight. */
  const shop = (g: Pen) => {
    fill(g, roof, "M-84 -76Q-74 -82 -70 -91L-48 -91.6V-98H-37V-92L66 -89.6Q72 -82 84 -76Z");
    line(g, ink(0.5, 0.4, [70, 60, 84]), 0.6, "M-75 -81H76M-71.6 -86H70");
    fill(g, front, "M-78 1V-66H78V1Z");
    fill(g, frontDark, "M-84 -76H84L81 -64H-81Z");
    line(g, gold, 0.9, "M-79 -73.4H79M-77 -66.6H77");
    // What it sells, in gold: a mask.
    fill(g, gold, "M-18 -72.6Q-12 -74.4 -8 -71.6Q-4 -74.4 2 -72.6Q2 -66.8 -3.4 -67.2Q-6.4 -67.4 -8 -69.6Q-9.6 -67.4 -12.6 -67.2Q-18 -66.8 -18 -72.6ZM-14.6 -70.8Q-12.6 -68.4 -10.6 -70.6Q-12.6 -72 -14.6 -70.8ZM-1.4 -70.8Q-3.4 -68.4 -5.4 -70.6Q-3.4 -72 -1.4 -70.8Z");
    fill(g, frontDark, `M-73 ${SILL + 3}V-62.6H37V${SILL + 3}ZM42 1V-59H70V1Z`);
    fill(g, front, "M44.4 1V-57H67.6V1Z");
    line(g, frontLight, 0.7, "M-68 -7H-24V-2H-68ZM-14 -7H32V-2H-14ZM48 -20H64V-5H48Z");
    fill(g, glass("#dfe3ec", "#8a6c56"), "M47.6 -26V-49Q56 -57 64.4 -49V-26Z");
    oval(g, gold, 65.6, -23, 1.3);
    line(g, linenDark, 1.6, "M40 .4H74");
    fill(g, glass("#e8e9f0", "#e6b062"), PANE);
    g.save();
    g.clip(new Path2D(PANE));
    if (burns) for (const x of [-46, 12]) {
      const falls = g.createRadialGradient(x, -62, 4, x, -46, 62);
      falls.addColorStop(0, "rgba(255,240,196,.95)");
      falls.addColorStop(1, "rgba(255,224,150,0)");
      g.fillStyle = falls;
      g.fillRect(-72, -62, 110, 52);
    }
    fill(g, glass("#d4cad2", "#b5813f"), `M-72 ${SILL}V${SILL - 5}Q-20 ${SILL - 7} 36 ${SILL - 5}V${SILL}Z`);
    line(g, wood, 1.3, `M-70 ${RAIL}H34`);
    dummy(g, PIRATE, () => pirate(g));
    dummy(g, WIZARD, () => wizard(g));
    dummy(g, FROG, () => frog(g));
    g.restore();
  };
  /** What everything in this window has: a little card on a thread. */
  const tag = (g: Pen, turns: number) => at(g, -8.6, 6, turns, 1, () => {
    line(g, linenDark, 0.5, "M0 -2V4.4");
    fill(g, cotton, "M-2.8 5.4L0 3.4L2.8 5.4V12H-2.8Z");
    line(g, redDark, 0.8, "M-1.4 8H1.4M-1.4 10H.8");
  });

  return {
    beside: {
      view: (g) => {
        behind(g, () => street(g));
        eve(g, [], [], [-150, 210, 20]);
        shine(g, SHOP - 18, -34, 60, 0.9);
        at(g, SHOP, 0, 0, 1, () => shop(g));
        leaf(g, SHOP - 58, SILL + 2.6, 1);
      },
      moves: (g, seconds) => {
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        behind(g, () => sign(g, 0.2 * often(14)));
        const t = seconds % 20;
        const stares = smooth((t - STARES) / 0.5) * (1 - smooth((t - BLINKS - 0.9) / 0.6));
        const strains = smooth((t - STARES - 2) / 4) * (1 - smooth((t - BLINKS) / 0.1));
        const blink = momentOf(t, [BLINKS, BLINKS + 0.44], 0.12, 0.1);
        const sleeps = smooth((t - SLEEPS) / 0.8);
        const [left, right] = [1 - sleeps * (1 - smooth((t - PEEPS - 1.8) / 0.3)), 1 - sleeps * (1 - smooth((t - PEEPS) / 0.3))];
        const peeps = momentOf(t, [PEEPS + 0.3], 1.6, 0.3);
        const covers = momentOf(t, [COVERS], 2, 0.24);
        at(g, SHOP + BAT, RAIL + 1.4, 0.03 * often(9) + 0.012 * strains * often(260), 1.12, () => {
          bat(g, {
            looks: [0.95 * stares + 0.8 * peeps - 0.5 * covers, -0.3 * covers],
            left: left * (1 - blink) * (1 + 0.16 * strains),
            right: right * (1 - blink) * (1 + 0.16 * strains),
            smile: 1 - 0.9 * stares + 0.5 * covers,
            tilt: -0.1 * stares + 0.1 * covers,
            yawns: momentOf(t, [SLEEPS - 0.3], 0.7, 0.4),
            spreads: covers,
          });
          tag(g, 0.16 * often(17) + 0.05 * often(31, 1));
        });
      },
    },
  };
};
