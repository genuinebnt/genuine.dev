import type { MakeOwnPage } from "../../costume";
import { elbow, reachOf } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { workday, type Place } from "./workday";

/** Where the corner of the cottage is, and the pie on the sill of its window. */
const [HOUSE, PIE] = [106, 128];
/** How long his upper arm is, and as long is the lower one. */
const UPPER = 13.8;
/** How far he slides every twenty seconds, when that happens, and the three times his heels win some of it back. */
const [SLIDES, WHEN, WINS] = [7, 5, [10, 11.6, 13.2]] as const;

/** Discover: the forked twig ought to look for water. It knows better what he means, and drags him over the meadow to the window sill on which a pie is cooling. */
export const rodKnowsBetter: MakeOwnPage = (look) => {
  const { light, inks, wash, edge, soft, dark, white, inked, round, limb, inside, ground, grass, shine, glass, pale, near, behind, smoke, skinOf, hairOf, head, warmEdge } = workday(look);
  const own = skinOf("fair");
  const hair = hairOf([150, 92, 52]);
  const [plaster, beam, straw, strawDark] = [wash([240, 228, 204], 0.8), wash([146, 108, 76], 0.84), wash([222, 188, 116], 0.86), wash([184, 146, 84], 0.86)];
  const [shirt, shirtDark, trousers, trousersDark, boot, hat] = [wash([92, 138, 128], 0.94), wash([68, 110, 104], 0.94), wash([150, 126, 96], 0.94), wash([122, 100, 76], 0.94), wash([98, 72, 54], 0.96), wash([196, 160, 96], 0.94)];
  const [earth, crust, twig] = [wash([128, 98, 72], 0.8), wash([222, 164, 90], 0.98), wash([138, 98, 62], 0.98)];

  /** A leg from the hip to the heel at 0, 0, whose toes are up in the air. */
  const leg = (g: Pen, x: number, y: number, colour: string) => {
    limb(g, colour, 5.6, `M${x} ${y}Q${x * 0.5 + 5} ${y * 0.5 - 6} -1.4 -5`);
    at(g, 0, 0, -0.5, 1, () => inked(g, boot, "M-3 .4C-4.4 -4 -4 -8 -2.6 -9.6L3.4 -9C3.6 -6 5 -4.6 8.4 -4Q11.4 -3 10.6 .2Z"));
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // Fields, and poplars along the road.
          fill(g, pale, "M-330 0V-16Q-240 -24 -150 -18Q-60 -12 40 -20Q130 -28 230 -20V0Z");
          for (const [x, high] of [[-196, 34], [-183, 40], [-169, 36], [-154, 43], [-140, 37]] as const) {
            line(g, near, 1.2, `M${x} -12V${-20}`);
            fill(g, near, `M${x - 3.8} -18C${x - 5} ${-high * 0.7 - 8} ${x - 2} ${-high - 10} ${x} ${-high - 13}C${x + 2.4} ${-high - 10} ${x + 5} ${-high * 0.7 - 8} ${x + 3.8} -18Z`);
          }
          fill(g, near, "M-330 0V-8Q-220 -14 -110 -10Q0 -6 110 -10L230 -8V0Z");
          fill(g, near, "M-86 -6V-14H-73V-6ZM-104 -7L-101.6 -33L-97 -33L-94.6 -7H-97L-99.2 -28L-101.6 -7Z");
        });
        ground(g);
        for (const [x, y, r] of [[-20, -1.6, 1.1], [2, -2.2, 1.5], [17, -1.4, 1], [28, -2.4, 1.6], [37, -1.6, 1.2]] as const) oval(g, earth, x, y, r * 1.3, r);
        for (const [x, wide, seed] of [[-88, 18, 3], [-44, 12, 8], [84, 14, 5]] as const) grass(g, x, 0.6, wide, seed);

        // The corner of the cottage.
        inked(g, plaster, `M${HOUSE} .6V-61H232V.6Z`);
        fill(g, beam, `M${HOUSE} .6V-61H${HOUSE + 5}V.6ZM${HOUSE + 5} -28H232V-24H${HOUSE + 5}ZM162 .6V-61H167V.6ZM${HOUSE + 5} -4L${HOUSE + 24} -24H${HOUSE + 29}L${HOUSE + 5} 1Z`);
        line(g, edge, 0.7, `M${HOUSE + 5} 0V-60M${HOUSE + 5} -28H162M${HOUSE + 5} -24H162M162 0V-60M167 0V-60M167 -28H178M167 -24H178M${HOUSE + 5} -4L${HOUSE + 24} -24M${HOUSE + 5} 1L${HOUSE + 29} -24`);
        inked(g, wash([168, 122, 80], 0.9), "M178 .6V-46Q190 -52 202 -46V.6Z");
        line(g, soft, 0.7, "M184 0V-48M190 0V-49M196 0V-48M182 -34H192");
        oval(g, dark, 198.6, -24, 1);
        inked(g, wash([172, 118, 94], 0.9), "M172 -76V-88.6H184V-76Z");
        const roof = `M${HOUSE - 11} -58.6Q${HOUSE - 2} -70 ${HOUSE + 9} -80Q170 -83 234 -81V-60Q170 -64 ${HOUSE - 11} -58.6Z`;
        inked(g, straw, roof);
        inside(g, roof, () => {
          let blades = "";
          for (let x = HOUSE - 4; x < 230; x += 7) blades += `M${x} ${-61 - ((x * 7) % 5)}L${x + 5} ${-70 - ((x * 3) % 6)}M${x + 7} -72L${x + 10} -80`;
          line(g, strawDark, 0.7, blades);
          line(g, strawDark, 1.4, `M${HOUSE + 4} -76Q150 -79 234 -77`);
        });
        // The open window, with whatever light there is behind it.
        inked(g, beam, "M115 -33V-57H143V-33Z");
        fill(g, glass(wash([92, 84, 84], 0.62), "#e8b768"), "M117.4 -34V-54.6H140.6V-34Z");
        // Its two shutters stand open.
        for (const x of [107, 143]) { inked(g, wash([112, 148, 128], 0.96), `M${x} -33.6V-57H${x + 8}V-33.6Z`, 0.8); line(g, soft, 0.8, `M${x + 1.8} -52.6H${x + 6.2}M${x + 1.8} -48.6H${x + 6.2}M${x + 1.8} -44.6H${x + 6.2}M${x + 1.8} -40.6H${x + 6.2}M${x + 1.8} -36.8H${x + 6.2}`); }
        inked(g, wash([176, 130, 88], 0.96), "M111 -34H147V-30.6H111Z");
        shine(g, PIE, -44, 54);
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // The arm of the well dips and comes up again with its bucket.
          const dips = 0.27 * Math.sin((t / 60) * TAU * 3);
          at(g, -99.4, -32, dips, 1, () => { line(g, near, 1.7, "M-22 0H20"); fill(g, near, "M-25 -2H-18V4H-25Z"); });
          const [x, y] = [-99.4 + 20 * Math.cos(dips), -32 + 20 * Math.sin(dips)];
          line(g, near, 0.7, `M${x} ${y}V-14`);
          fill(g, near, `M${x - 2.4} ${y + 8}H${x + 2.4}L${x + 1.8} ${y + 12.4}H${x - 1.8}Z`);
        });
        smoke(g, 178, -88, t, 6.5);

        const won = WINS.map((when, i) => ({ i, k: smooth((since - when) / 0.5) }));
        const slid = SLIDES * smooth((since - WHEN) / 0.55);
        const back = won.reduce((sum, { k }) => sum + (SLIDES / WINS.length) * k, 0);
        const dx = slid - back;
        /** One heel goes back after the other, and is up in the air for that. */
        const heel = (late: number) => WINS.reduce((sum, when) => sum + (SLIDES / WINS.length) * smooth((since - when - late) / 0.3), 0);
        const lifted = (late: number) => WINS.reduce((sum, when) => sum + Math.sin(Math.PI * Math.min(1, Math.max(0, (since - when - late) / 0.3))), 0);
        const pulls = 0.5 + 0.5 * often(18);
        const nods = momentOf(since, [6.6, 7.4, 8.2], 0.24, 0.16);
        const [shakes, drags] = [0.5 * Math.sin((t / 60) * TAU * 420) * (0.35 + 0.65 * pulls), momentOf(since, [WHEN - 0.1], 0.8, 0.2)];
        const leans = 0.02 * often(18) - 0.05 * momentOf(since, [WINS[0] - 0.3], 3.6, 0.5) + 0.07 * drags;

        // Clods and grass fly up before his heels.
        const flies = (since - WHEN) / 0.9;
        if (flies > 0 && flies < 1) for (const [far, high, r] of [[7, 9, 1.2], [12, 13, 0.9], [4, 15, 0.8], [15, 7, 1]] as const) oval(g, earth, 64 + 8 + far * flies, -2 - 4 * high * flies * (1 - flies), r);

        // Two furrows: this is how far he has come.
        for (const [y, end] of [[-0.9, 66], [0.7, 58]] as const) {
          const way = g.createLinearGradient(-60, 0, 60, 0);
          for (const [share, much] of [[0, 0], [0.45, 0.6], [1, 1]] as const) way.addColorStop(share, earth.replace("rgb(", "rgba(").replace(")", `,${much})`));
          fill(g, way, `M-60 ${y}Q0 ${y - 1.4} ${end + slid} ${y - 0.4}V${y + 1.1}Q0 ${y + 0.8} -60 ${y + 0.6}Z`);
        }

        // The hips are what everything else hangs on.
        const [hipX, hipY] = [35 + dx + 0.6 * pulls, -21 + 1.2 * drags];
        const farHeel = [70 + slid - heel(0.3), -0.6 - 2.2 * lifted(0.3)] as const;
        const nearHeel = [58 + slid - heel(0), 0.4 - 2.2 * lifted(0)] as const;
        at(g, ...farHeel, 0, 1, () => leg(g, hipX + 1 - farHeel[0], hipY - farHeel[1], trousersDark));

        const [handX, handY] = [54.6 + dx + 1.4 * pulls + 1.6 * drags, -46 + shakes * 0.4 - 0.8 * nods];
        // The far arm, then the twig.
        const turn = -0.42 + leans;
        const shoulder = [hipX + 24 * Math.sin(turn), hipY - 24 * Math.cos(turn)] as const;
        const sleeve = (colour: string, x: number, y: number, aside: number) => {
          const from: Place = [shoulder[0] + aside, shoulder[1] + 3];
          const to = reachOf(from, [x - 3, y + 0.4], UPPER * 2);
          limb(g, colour, 4.8, `M${from}L${elbow(from, to, UPPER, [0, 1])}L${to}`);
        };
        sleeve(shirtDark, handX + 3, handY - 5, 5);
        const tip = [handX + 32 + 0.6 * pulls, handY - 1.6 + shakes + 7 * nods] as const;
        const fork = [handX + 12.4, handY - 3.4 + shakes * 0.6 + 0.8 * nods] as const;
        const way = `M${handX - 3} ${handY + 0.6}Q${handX + 6} ${handY + 0.6} ${fork[0]} ${fork[1]}M${handX + 1} ${handY - 6}Q${handX + 7} ${handY - 6.6} ${fork[0]} ${fork[1]}Q${fork[0] + 8} ${fork[1] - 2} ${tip[0]} ${tip[1]}`;
        limb(g, twig, 1.8, way);
        line(g, edge, 1.5, `M${fork[0] + 8} ${fork[1] - 0.6}L${fork[0] + 10.6} ${fork[1] - 4.6}`);
        at(g, fork[0] + 10.6, fork[1] - 4.6, -0.4 + 0.12 * often(120) + 0.4 * nods, 1, () => inked(g, wash(inks.leaf, 0.96), "M0 0C1 -3.6 5 -5 8.4 -3.4C7 0 3 1.4 0 0Z", 0.7));
        round(g, own.shade, handX + 1.6, handY - 5.8, 2.6, 2.5);

        // He himself, leaning back with all he has.
        at(g, ...nearHeel, 0, 1, () => leg(g, hipX - nearHeel[0], hipY - nearHeel[1], trousers));
        at(g, hipX, hipY, turn, 1, () => {
          inked(g, shirt, "M-8 1.6C-9 -8 -9.6 -20 -5 -26Q0 -28.4 6 -26C9 -19 8.6 -8 6.6 2Q-1 4.6 -8 1.6Z");
          line(g, soft, 0.7, "M4.6 -20Q6 -10 4.4 -1M-5 -19Q-6 -10 -5 -2");
          fill(g, boot, "M-8.4 -2.4Q-1 .8 7 -2L6.6 1.6Q-1 4.4 -8.2 1.4Z");
          inked(g, wash(inks.gold, 0.96), "M1 -.8H4.8V2.4H1Z", 0.6);
        });
        const [headX, headY] = [hipX + 36 * Math.sin(turn + 0.06), hipY - 36 * Math.cos(turn + 0.06)];
        const sees = smooth((since - 6.4) / 0.4) * (1 - smooth((since - 9.4) / 0.4));
        at(g, headX, headY, -0.16 + leans * 0.6 + 0.03 * often(12), 1, () => {
          // Hair behind, and the straw hat that has slipped to his neck.
          at(g, -6.4, 1.6, -1.02 + 0.05 * often(14), 1, () => { inked(g, hat, "M-13 0Q-9 3 0 3Q9 3 13 0Q9 -3 6.6 -3C6 -9.6 -6 -9.6 -6.6 -3Q-9 -3 -13 0Z"); line(g, wash(inks.trail, 0.94), 1.6, "M-6.4 -3.2Q0 -1.6 6.4 -3.2"); });
          const { mouth, x } = head(g, own, hair, { turn: 0.72, down: 0.4 + 0.6 * sees, open: blinks(t, 3.4) * blinks(t, 16), lift: 0.8 + 1.4 * Math.max(sees, drags), smile: 0.1 - 0.8 * (1 - sees), blush: 0.3, r: 1.5 });
          if (Math.max(drags, sees) > 0.05) oval(g, dark, x, mouth + 0.6, 2.5, 2.2 * Math.max(drags, 0.8 * sees));
          inked(g, hair, "M4.8 -7.8C0 -12.6 -9 -10.6 -10 -3.4Q-10.8 1.6 -9 4.6Q-6.4 2.6 -6.6 -1.6Q-4.6 -5.6 4.8 -7.8Z");
          line(g, soft, 0.6, "M-8.4 -2.4Q-7 -7 -1 -8.6");
          warmEdge(g, 1, 9.4, 9.4, 0);
        });
        sleeve(shirt, handX, handY, 2);
        round(g, own.skin, handX - 1, handY + 0.6, 2.8, 2.6);
        line(g, soft, 0.6, `M${handX} ${handY - 1}Q${handX + 1.4} ${handY + 0.4} ${handX} ${handY + 2}`);

        // The pie does not know about any of this. It steams.
        inked(g, white, `M${PIE - 13} -36Q${PIE} -33 ${PIE + 13} -36L${PIE + 9.6} -31.4Q${PIE} -29.8 ${PIE - 9.6} -31.4Z`, 0.8);
        const lid = `M${PIE - 12} -36.4Q${PIE - 10} -43.6 ${PIE} -44Q${PIE + 10} -43.6 ${PIE + 12} -36.4Q${PIE} -33.6 ${PIE - 12} -36.4Z`;
        inked(g, wash([150, 54, 60], 0.96), lid);
        inside(g, lid, () => line(g, crust, 1.7, `M${PIE - 14} -40L${PIE - 4} -33M${PIE - 9} -44L${PIE + 5} -33M${PIE - 1} -45L${PIE + 13} -35M${PIE + 14} -40L${PIE + 4} -33M${PIE + 9} -44L${PIE - 5} -33M${PIE + 1} -45L${PIE - 13} -35`));
        line(g, edge, 3, `M${PIE - 12} -36.2Q${PIE} -33.4 ${PIE + 12} -36.2`);
        line(g, crust, 1.8, `M${PIE - 12} -36.2Q${PIE} -33.4 ${PIE + 12} -36.2`);
        for (const [x, late] of [[-4, 0], [1, 0.36], [5, 0.7]] as const) {
          const up = ((t / 60) * 15 + late) % 1;
          const at01 = Math.sin(up * Math.PI);
          line(g, light ? `rgba(255,250,242,${0.85 * at01})` : `rgba(255,236,206,${0.5 * at01})`, 1, `M${PIE + x} ${-46 - 9 * up}q-1.6 -2 0 -4t0 -4`);
        }
      },
    },
  };
};
