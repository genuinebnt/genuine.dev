import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { bodies, type Build } from "./bodies";
import { hands } from "./hands";
import { holidays } from "./holidays";
import { neighbours } from "./neighbours";

/** The spot on the map where one is. It is higher than a child can reach with both feet on the ground. */
const SPOT: Place = [133, -51];
/** Where the child stands who wants to know, and how large its hand is, whose first finger ends 24 before the wrist. */
const [STANDS, HAND] = [161, 0.4];
const FINGER = 23.8 * HAND;
/** What is rubbed off the map, round 0, 0. */
const SHAPE = "M-9.4 .4C-9.8 -4.4 -5.4 -7.4 -.6 -7.3C4.8 -7.6 9.2 -5 9.4 -.6C9.7 3.8 5.6 7 .8 7.2C-4.4 7.6 -9 5 -9.4 .4Z";

/** Wiki: the map of the town by the harbour. Where one is nothing is to be seen any more, because everybody has put a finger on it. */
export const rubbedAway: MakeOwnPage = (look) => {
  const kit = holidays(look);
  const { ink, light, wash, soft, inked, round, inside, arm, ground, shine, glass, skins, pick, pale, near, behind } = kit;
  const { front } = neighbours(kit);
  const { stands, hand } = bodies(kit);
  const { points } = hands(kit);
  const skin = skins.tan;
  const child: Build = { who: { skin, hair: "crop", ink: pick("#4b3a34", "#6d5f62") }, shirt: wash([142, 186, 122]), low: wash([92, 128, 176]), shoe: wash(ink.red), legs: 16, trunk: 16.4, arm: 8.2, head: 1.2, wide: 8.4 };
  const [straw, strawDark] = [wash([238, 208, 134], 0.96, 0.76), wash([206, 168, 96], 0.96, 0.7)];
  const wood = wash(ink.wood, 0.72, 0.6);
  const bare = pick("#e4cfb6", "#9d8778");
  const [land, landEdge] = [pick("#f3ead2", "#b0a492"), pick("#d8c9a4", "#7f7670")];

  /** The hill as everybody knows it: steps up its side, and one pine on top that has grown to the left. Its foot is at 0, 0, and it is 72 high with the pine. */
  const hill = (g: Pen, slope: string, steps: string) => {
    fill(g, slope, "M-92 0C-72 -8 -60 -40 -26 -47Q-6 -51 12 -45C36 -36 48 -10 84 0Z");
    line(g, steps, 3.4, "M30 0L18 -11L31 -21L8 -32L12 -44");
  };
  const pine = (g: Pen, colour: string, nod: number) => {
    line(g, colour, 3, "M9 -44Q10 -52 3 -57T-7 -70");
    for (const [x, y, w, much] of [[-14, -71, 16, 1], [-22, -63, 12, 0.8], [9, -62, 12, 0.6], [-3, -79, 10, 1.3]] as const) oval(g, colour, x + nod * much, y, w, 4.2, -0.06 + 0.02 * nod);
  };

  /** What forty summers of fingers have left of it: the paper is thin all round, in the middle there is only the pale wood of the board, and of the red arrow and its ring there is just so much. */
  const worn = (g: Pen) => at(g, ...SPOT, 0, 1, () => {
    const red = wash(ink.red, 0.9, 0.86);
    line(g, red, 2, "M-11.4 -8.4Q-15.4 -3 -14 3.4M9 -11Q14 -7.6 14.6 -2");
    line(g, red, 3.6, "M-29 20L-17.4 10.6");
    fill(g, red, "M-22.8 7L-13.8 15.2L-12 9L-16 5.2Z");
    const thin = pick("#faf5e8", "#beb3a4");
    for (const [size, much] of [[1.3, 0.5], [1.16, 1]] as const) { g.globalAlpha = much; at(g, 0, 0, 0, size, () => fill(g, thin, SHAPE)); }
    g.globalAlpha = 0.5; at(g, 0, 0, 0, 1.05, () => fill(g, bare, SHAPE));
    g.globalAlpha = 1; fill(g, bare, SHAPE);
    inside(g, SHAPE, () => {
      line(g, pick("rgba(140,104,78,.26)", "rgba(74,58,64,.32)"), 0.6, "M-12 -4.4H12M-12 -1.2Q-2 -1.6 12 -.8M-12 2.2Q2 1.6 12 2.4M-12 5.2H12");
      // This way everybody's finger went.
      line(g, pick("rgba(140,104,78,.13)", "rgba(74,58,64,.18)"), 3.2, "M-5.4 -2.6L1.4 -4.2M-2.6 1.4L5 -.6M-4.4 5L1.6 3.6");
    });
  });

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, "M-330 0V-16Q-270 -26 -200 -18T-60 -20T100 -14T230 -18V0Z");
          at(g, -128, -4, 0, 1.12, () => hill(g, near, light ? "rgba(255,255,255,.62)" : "rgba(10,12,22,.55)"));
          for (const [x, w] of [[-226, 20], [-60, 18], [-36, 22], [-8, 18]] as const) fill(g, near, `M${x - 3} -9L${x + w * 0.24} -16H${x + w * 0.76}L${x + w + 3} -9H${x + w}V0H${x}V-9Z`);
        });
        ground(g, "street");
        // The board on its two posts, with a little roof.
        at(g, -16, 0, 0, 1, () => {
        for (const x of [50, 168]) inked(g, wood, `M${x} 0V-88H${x + 5}V0Z`, 0.9);
        inked(g, wood, "M42 -86H181V-21H42Z", 1);
        const map = "M46 -82H177V-25H46Z";
        fill(g, land, map);
        inside(g, map, () => {
          // The sea and the harbour with its mole.
          fill(g, pick("#a5d6ea", "#5d7fae"), "M46 -25V-46Q58 -44 64 -38L74 -36L76 -32H92L94 -25Z");
          line(g, landEdge, 1.2, "M46 -46Q58 -44 64 -38L74 -36L76 -32H92L94 -25");
          line(g, land, 2.4, "M64 -38L58 -31M76 -32L70 -28");
          at(g, 73, -52, 0, 0.3, () => { hill(g, pick("#a4cb97", "#6a937c"), pick("#fffaf0", "#d3c9b8")); pine(g, pick("#5a9360", "#35604c"), 0); });
          // Streets, and the blocks between them.
          const streets = "M46 -51H92L113 -50L124 -52L150 -58L177 -57M94 -82L93.6 -59L113 -50L116 -25M150 -82L150 -58L154 -25M116 -38L154 -40L177 -38M93.6 -59L150 -72L177 -72M124 -52L126 -39M94 -25L92 -38L113 -50";
          line(g, landEdge, 3.8, streets);
          line(g, pick("#ffffff", "#d3c9b8"), 2.4, streets);
          const block = pick("#ecd3c6", "#94808a");
          fill(g, block, "M118 -78H128V-74L118 -71.6ZM134 -78H145V-76L134 -73.4ZM121 -47H134V-43H121ZM137 -49L147 -51V-43.4H137ZM121 -34H132V-29H121ZM138 -34.6H149V-29H138ZM158 -52H170V-43H158ZM158 -33H172V-28H158ZM156 -67H172V-62H156ZM104 -60L112 -62V-55.6L107 -57.6Z");
          // The bath house, as every map shows it, a good way from the ring, and a small boat.
          for (const dx of [-2.6, 0, 2.6]) line(g, wash(ink.red), 0.9, `M${105 + dx} -72q1.4 -1.4 0 -2.8t0 -2.6`);
          line(g, wash(ink.red), 0.9, "M99.6 -73.4Q100 -70 105 -70T110.4 -73.4");
          fill(g, wash(ink.red), "M50 -31H57L55.6 -28.6H51.6ZM53 -32V-37L56.4 -32Z");
        });
        line(g, soft, 0.8, map);
        inked(g, wash(ink.roof, 0.8, 0.66), "M34 -85.6L50 -94H173L189 -85.6Z", 1);
        line(g, soft, 0.6, "M60 -94L50 -86M80 -94L74 -86M100 -94L97 -86M123 -94L126 -86M143 -94L149 -86M163 -94L173 -86");
        });
        worn(g);
        inked(g, glass("#fffbe8", "#ffe9b4"), `M${SPOT[0] - 9} -85.4H${SPOT[0] + 9}L${SPOT[0] + 7.6} -82.4H${SPOT[0] - 7.6}Z`, 0.8);
        shine(g, SPOT[0], -72, 54, -1, [-82.4, 7.6]);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => at(g, -128, -4, 0, 1.12, () => pine(g, near, 1.8 * often(9))));

        const s = t % 20;
        const rubs = momentOf(s, [0.9, 3.2, 17.2], 1.3, 0.3);
        // On tiptoe one is as tall as one can be, and one shakes.
        const reaches = 1 - smooth((s - 4.6) / 1.1) + smooth((s - 13.2) / 1.2);
        const shakes = 0.5 * Math.sin(s * 23) * reaches * (1 - rubs);
        const thinks = momentOf(s, [6.4], 6.4, 0.6);
        const hops = 2.4 * momentOf(s, [14.6, 15.3], 0.16, 0.12);
        const tip: Place = [SPOT[0] + 0.6 + 2.6 * rubs * Math.sin(s * 9), SPOT[1] + 0.6 + shakes + 1.2 * rubs * Math.sin(s * 18)];
        const shoulder: Place = [STANDS - 7 - 1.8 * reaches, -child.legs - child.trunk + 1.4 - 3.4 * reaches - hops];
        // The finger goes to the spot, and when nothing comes of it, the arm hangs down and the hand is shut.
        const aims = Math.atan2(tip[1] - shoulder[1], tip[0] - shoulder[0]);
        const wrist = mix([STANDS - 12.4, -13], [tip[0] - FINGER * Math.cos(aims), tip[1] - FINGER * Math.sin(aims)], reaches);
        const turn = (1.7 - TAU) * (1 - reaches) + aims * reaches;
        for (const side of [-1, 1]) round(g, child.shoe, STANDS + side * 4.8, -1.4 - hops, 2.9, 2, 0, 0.8);
        at(g, STANDS, -hops, 0, 1, () => stands(g, child, { hips: -child.legs - 2.2 - 3.4 * reaches, lean: -0.1 * reaches + 0.015 * often(12), feet: [[-4.8, 3 * reaches], [4.8, 3 * reaches]] }, (top) => {
          const w = child.wide;
          inked(g, child.shirt, `M1.4 ${top + 7}H5.8V${top + 11}Q3.6 ${top + 12.6} 1.4 ${top + 11}Z`, 0.6);
          at(g, -1.2 * reaches, top - 11 * child.head, -0.12 * reaches + 0.05 * thinks * often(16), child.head, () => {
            front(g, child.who, { turn: -0.9 + 0.75 * momentOf(s, [9.4], 1.6, 0.4), down: -1.4 * reaches, open: blinks(t, 6.4), smile: 1 - 1.4 * thinks, brows: 0.9 * reaches + 0.5 * thinks, laughs: 0.5 * rubs });
            // A straw hat, pushed back to see better.
            at(g, 1.8, -9.2, 0.2, 1, () => {
              inked(g, straw, "M-9 0C-9.6 -12 9.6 -12 9 0Z", 0.8);
              fill(g, wash(ink.red), "M-9.1 -3.4Q0 -1 9.1 -3.4L9 0H-9Z");
              inked(g, straw, "M-16 1.6Q-15 -3 0 -2.4Q15 -3 16 1.6Q10 4 0 3.2Q-10 4 -16 1.6Z", 0.8);
              line(g, strawDark, 0.6, "M-12 1.2Q0 -.8 12 1.2M-5.6 -6.4Q0 -7.6 5.6 -6.4");
            });
          });
          // The other hand is on the hip, and scratches behind the ear when there is something to think about.
          arm(g, { from: [w - 1.6, top + 4], to: [w - 0.4 + 3.4 * thinks, top + 15.6 - (24.4 + 0.8 * Math.sin(s * 11)) * thinks], half: child.arm, bends: [1, 0.2] }, skin.skin, { colour: child.shirt, share: 0.6, wide: 5.6 }, hand(skin.skin), 3.8);
        }));
        const { end } = arm(g, { from: shoulder, to: wrist, half: child.arm, bends: [-0.4, 1] }, skin.skin, { colour: child.shirt, share: 0.6, wide: 6 }, undefined, 4.2);
        at(g, ...end, turn, HAND, () => { g.scale(1, -1); points(g, skin, 0, smooth((reaches - 0.3) / 0.45)); });
        // What it rubs off comes down as crumbs.
        for (let n = 0; n < 9; n++) {
          const late = s - [1.1, 3.4, 17.4][n % 3] - Math.floor(n / 3) * 0.4;
          if (late < 0 || late > 1.4) continue;
          g.globalAlpha = 1 - smooth((late - 0.8) / 0.6);
          oval(g, pick("#dcc7a2", "#cfc5b8"), SPOT[0] - 5 + ((n * 5) % 11), SPOT[1] + 8 + 14 * late * late, 0.9, 0.8);
          g.globalAlpha = 1;
        }
      },
    },
  };
};
