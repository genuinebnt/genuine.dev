import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { tapered } from "../../flowing";
import { hands } from "./hands";
import { holidays } from "./holidays";
import { neighbours } from "./neighbours";

/** Where the dog's belly is, the shoulder of the one who scratches it, and where that one's head is. */
const [BELLY, SHOULDER, HEAD] = [[118, -27], [150, -63], [163.4, -85]] as const;
/** Half an arm, and how large a hand is. */
const [UPPER, HAND] = [18, 0.52];

/** Glossary: what the sign on the gate means. On it is a terrible dog. Under it lies the dog, all four paws in the air, and waits to be scratched. Behind the bars somebody has squatted down to do just that. */
export const bewareOfTheDog: MakeOwnPage = (look) => {
  const kit = holidays(look);
  const { ink, light, wash, rim, soft, inked, round, pipe, inside, arm, ground, white, paper, skins, pick, dark, mouthInk, pale, near, behind } = kit;
  const { scratches } = hands(kit);
  const { front } = neighbours(kit);
  const [fur, furDark, cream] = [wash([222, 152, 84], 0.92, 0.76), wash([184, 114, 58], 0.92, 0.74), pick("#fff6e6", "#d9d0cc")];
  const [iron, leaf, leafDark] = [wash([70, 84, 104], 0.86, 0.72), wash(ink.leaf, 0.36, 0.3), wash([82, 142, 84], 0.5, 0.42)];
  const pad = pick("#7a5a58", "#5d4a54");
  const skin = skins.fair;
  const friend = { skin, hair: "bob", ink: pick("#6b4a3a", "#7f665e") } as const;
  const jeans = wash([98, 112, 134]);

  /** A leg that hangs in the air: from the body to its paw, which is bent over. */
  const paw = (g: Pen, from: Place, knee: Place, to: Place, colour: string, wide: number) => {
    line(g, rim, wide + 1.7, `M${from}L${knee}L${to}`);
    line(g, colour, wide, `M${from}L${knee}L${to}`);
    round(g, cream, to[0], to[1], wide * 0.74, wide * 0.62, 0.2, 0.8);
    line(g, soft, 0.7, `M${to[0] - 1.6} ${to[1] + 0.4}v2M${to[0] + 0.8} ${to[1] + 0.8}v2`);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => at(g, 44, 0, 0, 1, () => {
          // A steep lane between walls, with steps at its side.
          fill(g, pale, "M-400 0L-250 -58H-196L-70 -8L40 0Z");
          fill(g, near, "M-380 0V-30L-262 -76H-246L-330 0ZM-196 -58L-192 -74L-150 -60V-46L-104 -30V-44L-50 -24L20 -8V0L-70 -8Z");
          for (const [x, y, w] of [[-296, -62, 34], [-186, -72, 30], [-146, -52, 34]] as const) { fill(g, pale, `M${x} ${y + 22}V${y}H${x + w}V${y + 22}Z`); fill(g, near, `M${x - 4} ${y}L${x + w * 0.24} ${y - 10}H${x + w * 0.76}L${x + w + 4} ${y}Z`); }
          for (let i = 0; i < 9; i++) line(g, near, 1.1, `M${-240 + i * 17} ${-50 + i * 5}h${14 + i}`);
        }));
        ground(g, "street");
        // A bush behind the gate.
        const hedge = "M126 -2Q116 -14 124 -26Q114 -38 125 -49Q117 -62 128 -71Q124 -86 137 -91Q140 -106 155 -106Q166 -118 181 -111Q200 -120 214 -110Q226 -112 232 -106V-2Z";
        fill(g, leaf, hedge);
        inside(g, hedge, () => { for (let i = 0; i < 78; i++) { const [x, y] = [118 + ((i * 47) % 112), -6 - ((i * 31) % 104)]; at(g, x, y, i, 1, () => oval(g, i % 3 ? leafDark : wash([150, 200, 120], 0.44, 0.3), 0, 0, 3.4, 1.7)); } });
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          // The post comes down the lane on its moped.
          const k = smooth(((t + 14) % 60) / 46);
          const [x, y] = [-182 + 200 * k, -55 + 52 * k ** 0.8];
          g.globalAlpha = smooth(k / 0.08) * (1 - smooth((k - 0.86) / 0.12));
          at(g, x, y, 0.2 * (1 - k), 0.5 + 0.5 * k, () => { oval(g, near, -5, -2.4, 2.6, 2.6); oval(g, near, 6, -2.4, 2.6, 2.6); fill(g, near, "M-9 -4H4L6 -12H8L9 -4L7 -3H-8Z"); fill(g, near, "M-4 -5V-15Q-3 -18 0 -17L4 -10L3 -5Z"); oval(g, near, 0, -20, 3.2, 3.2); fill(g, wash(ink.red, 0.4, 0.4), "M-11 -14H-4V-6H-11Z"); });
          g.globalAlpha = 1;
        });

        // An arm comes through, scratches, and goes again.
        const comes = Math.max(1 - smooth((s - 5) / 0.95), smooth((s - 16.4) / 1.1));
        const scratch = Math.max(1 - smooth((s - 4.6) / 0.4), smooth((s - 17.3) / 0.3));
        /** So many times in a round, so that its end goes on where it began. */
        const beats = (times: number) => Math.sin((s / 20) * TAU * times);
        const rubs = scratch * beats(48);
        const breath = 0.8 * often(20) + 0.3 * rubs;
        const missing = momentOf(s, [6.2], 3, 0.4);
        const hopes = momentOf(s, [10.6, 13.6], 1.4, 0.3);

        // Whoever is the dog's friend squats behind the gate. The hand comes through the bars, and in between it lies on a knee.
        const wrist: Place = mix([155.6, -40], [BELLY[0] + 12 + 3 * rubs, BELLY[1] - 11 - 0.8 * Math.abs(rubs)], comes);
        const reaches = () => arm(g, { from: [...SHOULDER], to: wrist, half: UPPER, bends: [0.3, 1] }, skin.skin, { colour: wash(ink.pink), share: 0.7, wide: 8.6 }, (h) => { h.scale(HAND, -HAND); scratches(h, skin, 0.5 + 0.5 * rubs); }, 5.4);
        at(g, HEAD[0], 0, 0, 1, () => {
          inked(g, skin.shade, "M-3.4 -76H3.4V-66H-3.4Z", 0);
          inked(g, wash(ink.pink), "M-11 -14L-12.6 -44L-15.4 -60Q-14.6 -67.6 -5 -68.6H5Q14.6 -67.6 15.4 -60L12.6 -44L11 -14Z", 1);
          // Squatting, with the knees up.
          for (const side of [1, -1]) { inked(g, white, `M${side * 12 - 6} -.6V-4Q${side * 12} -7.6 ${side * 12 + 6} -4V-.6Z`, 0.9); pipe(g, jeans, 11.4, `M${side * 9} -30L${side * 12} -9`); }
          arm(g, { from: [13, -63], to: [15, -39], half: 13, bends: [1, 0.2] }, skin.skin, { colour: wash(ink.pink), share: 0.7, wide: 8.6 }, (h) => inked(h, skin.skin, "M-1.6 -2.8Q5 -4 6 0Q5 3.6 -1.6 2.8Z", 0.8), 5.4);
          at(g, 0, HEAD[1], -0.06 * comes + 0.02 * often(11), 1.4, () => front(g, friend, { turn: -0.35 * comes + 0.2 * hopes, down: 1.4 * comes + 0.6, open: blinks(t, 4.2) * blinks(t, 14.6), laughs: 0.5 * scratch + 0.3 * hopes, brows: 0.8 * hopes, smile: 1 }));
        });
        reaches();
        for (let x = 74; x < 196; x += 16) pipe(g, iron, 2.6, `M${x} -130V-4`, 1.5);
        pipe(g, iron, 3.4, "M62 -9H202", 1.6);
        for (const x of [56, 206]) { inked(g, wash(ink.stone, 0.6, 0.5), `M${x - 7} 0V-130H${x + 7}V0Z`, 1); line(g, soft, 0.6, `M${x - 7} -93H${x + 7}M${x - 7} -62H${x + 7}M${x - 7} -31H${x + 7}`); }
        // The sign, on which he looks different.
        at(g, 98, -71, 0.012 * often(9), 1, () => {
          inked(g, paper, "M-25 -17H25V17H-25Z", 1);
          line(g, wash(ink.red), 1.8, "M-22 -14H22V14H-22Z");
          for (const x of [-23, 23]) for (const y of [-15, 15]) oval(g, rim, x, y, 0.8);
          const coat = pick("#5a4a4c", "#54464e");
          fill(g, wash(ink.red), "M-9 7L-13 13H13L9 7Z");
          for (const x of [-9, -3, 3, 9]) fill(g, dark, `M${x - 2.2} 10L${x} 15L${x + 2.2} 10Z`);
          inked(g, coat, "M-11 -9Q-6 -13 0 -13Q6 -13 11 -9Q14 -3 12.4 4Q9 10 0 10Q-9 10 -12.4 4Q-14 -3 -11 -9Z", 0.8);
          for (const side of [-1, 1]) {
            inked(g, dark, `M${side * 7} -11.6Q${side * 14} -15 ${side * 18} -8Q${side * 18.6} -3 ${side * 16} -1Q${side * 13} -6 ${side * 10} -7Z`, 0.7);
            fill(g, pick("#ffffff", "#f4efe6"), `M${side * 2.6} -5.4L${side * 9} -8.6Q${side * 9.6} -4 ${side * 5} -3.6Z`);
            oval(g, wash(ink.red, 1, 1), side * 5.8, -5.6, 1.1);
            line(g, dark, 1.5, `M${side * 1.8} -6.4L${side * 9.4} -10`);
          }
          fill(g, pick("#a98d7c", "#8d7a78"), "M-6 -3Q0 -5.6 6 -3Q12.6 2 9.6 7Q5 11 0 11Q-5 11 -9.6 7Q-12.6 2 -6 -3Z");
          fill(g, pick("#b03a3a", "#a04044"), "M-8.6 2.4Q0 .2 8.6 2.4Q9 9.6 0 9.6Q-9 9.6 -8.6 2.4Z");
          for (const [x, y, long] of [[-7, 2, 4.6], [-3.6, 1.5, 3], [0, 1.3, 2.6], [3.6, 1.5, 3], [7, 2, 4.6], [-5.2, 9, -3.6], [-1.8, 9.6, -2.6], [1.8, 9.6, -2.6], [5.2, 9, -3.6]] as const) fill(g, white, `M${x - 1.6} ${y}H${x + 1.6}L${x} ${y + long}Z`);
          fill(g, dark, "M-3.6 -3.4Q0 -5 3.6 -3.4Q3.6 0 0 .8Q-3.6 0 -3.6 -3.4Z");
        });

        // The dog on its back. Its head hangs back to the left, and so it has us upside down.
        const wag = (beats(19) * (1 - comes) + beats(35) * comes) * (0.45 + 0.55 * Math.max(comes, hopes));
        const tail = [[150, -10], [164, -6], [176 + wag * 2, -8 - wag * 3], [184 + wag * 5, -15 - wag * 6], [181 + wag * 9, -23 - wag * 5]] as const;
        fill(g, light ? "rgba(90,84,96,.16)" : "rgba(0,0,0,.34)", "M52 -1.6Q110 -5 176 -1.6Q110 2.4 52 -1.6Z");
        const tailPath = tapered(tail, (k) => 1 + 5.6 * Math.sin(Math.PI * (0.16 + 0.8 * k)));
        inked(g, fur, tailPath);
        // The legs on the far side.
        const kick = scratch * beats(76);
        paw(g, [94, -26], [90, -38], [97 + 1.2 * often(16), -43 + 1.4 * hopes * Math.sin(s * 12)], furDark, 6.4);
        paw(g, [138, -22], [147, -36], [139 + 1 * often(13), -46], furDark, 7.4);
        const body = `M80 -8C78 -20 88 -28 100 -${29 + breath}C116 -${31 + breath} 134 -${30 + breath} 146 -25C158 -20 160 -6 150 -2.6C130 -.6 100 -.6 86 -2.6Q81 -4 80 -8Z`;
        inked(g, fur, "M96 -28Q82 -31 72 -28L72 -6Q80 -3 96 -3Z", 0.9);
        inked(g, fur, body, 1);
        inside(g, body, () => {
          fill(g, cream, `M76 -34H164V-20Q140 -13 118 -13T76 -18Z`);
          line(g, soft, 0.7, `M${BELLY[0] - 9} -24q1.6 3 0 5.4M${BELLY[0] + 14} -25q1.6 3 0 5.4`);
        });
        line(g, rim, 1, body);
        // The hand that knows him better: it comes in between his hind legs.
        if (comes > 0.01) inside(g, "M-20 20V-55H138L152.6 -48V20Z", reaches);
        paw(g, [102, -25], [105, -40], [112 + 1.2 * often(11), -44 + 1.6 * hopes * Math.sin(s * 12 + 1)], fur, 7);
        paw(g, [146, -18], [160 + 2 * kick, -31 + 1.4 * kick], [152 + 6 * kick, -42 + 3 * Math.abs(kick)], fur, 8.4);
        inked(g, wash(ink.teal), "M87 -29.6Q80 -17 83 -3L77.4 -3.4Q75 -17 81.6 -30.6Z", 0.9);
        round(g, wash(ink.yellow, 1), 81.6, -31.6, 2.4, 2.4, 0, 0.7);

        // The head lies on its crown: the ears are below, the chin is on top.
        const turn = 0.05 * often(9) + 0.16 * missing - 0.05 * rubs;
        at(g, 65, -18, Math.PI + turn - 0.16, 1, () => {
          for (const [x, lean] of [[-8.6, -0.3], [8.4, 0.34]] as const) at(g, x, -9.6, lean + 0.1 * Math.sin(s * 7) * hopes, 1, () => { inked(g, fur, "M-5 2L-1.4 -9.4Q0 -11 1.4 -9.4L5 2Z", 0.9); fill(g, pick("#f0b9a4", "#a97f82"), "M-2.6 .6L0 -7L2.6 .6Z"); });
          const face = "M-13.4 -1C-13.4 -11.4 -7 -12.6 0 -12.6S13.4 -11.4 13.4 -1C14.6 7 8.6 11.6 0 11.6S-14.6 7 -13.4 -1Z";
          inked(g, fur, face, 1);
          inside(g, face, () => { oval(g, cream, -8.6, 6, 7, 6.6); oval(g, cream, 8.6, 6, 7, 6.6); oval(g, cream, 0, 5, 7, 7); oval(g, cream, -5, -6, 2.2, 1.5); oval(g, cream, 5, -6, 2.2, 1.5); });
          line(g, rim, 1, face);
          const open = blinks(t, 8.4) * (scratch > 0.4 ? 0 : 1);
          for (const x of [-5.8, 5.8]) {
            if (open < 0.3) line(g, dark, 1.3, `M${x - 2.3} -.4q2.3 -2.8 4.6 0`);
            else { oval(g, dark, x, -0.8, 2, 2.2 * open); oval(g, "#ffffff", x - 0.7, 0.4, 0.7); }
          }
          // The tongue hangs where a tongue hangs when up is down.
          const laughs = 0.55 + 0.45 * Math.max(scratch, hopes) - 0.5 * missing;
          fill(g, mouthInk, `M-5 6Q0 7.4 5 6Q4 ${6 + 5 * laughs} 0 ${6 + 5 * laughs}Q-4 ${6 + 5 * laughs} -5 6Z`);
          line(g, rim, 0.8, `M-5.6 5.4Q-2.6 7.6 0 5.6Q2.6 7.6 5.6 5.4M-5 6Q-4 ${6 + 5 * laughs} 0 ${6 + 5 * laughs}Q4 ${6 + 5 * laughs} 5 6`);
          inked(g, wash(ink.pink, 1, 0.9), `M1 7Q${4 + laughs} 7.6 ${6.4 + 2 * laughs} ${3 - 5 * laughs}Q${8.4 + 2 * laughs} ${-1 - 5 * laughs} ${10.4 + laughs} ${2 - 3 * laughs}Q${10 + laughs} 8 3 ${8.6 + laughs}Z`, 0.7);
          inked(g, pad, "M-2.6 1.4H2.6Q2.6 4 0 4.6Q-2.6 4 -2.6 1.4Z", 0.7);
        });
      },
    },
  };
};
