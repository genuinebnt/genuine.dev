import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { holidays } from "./holidays";
import { neighbours } from "./neighbours";

const PANE = "M-128 -86H-16V-32H-128Z";
/** Where his hips are, how long his trunk is, and the upper edge of the chest of drawers. */
const [HIPS, TRUNK, CHEST] = [[82, -40] as const, 27, -39];
/** Where the vase stands. Its owner has moved it back a little already. */
const VASE = 142;
/** How far he bows, second by second of every twenty: he listens and nods, and then he says it once more, because the other one has said it again. */
const bowAt = waypoints([[1.2, 1.3, 0], [2.6, 0.06, 0], [3.4, 0.06, 0], [3.8, 0.24, 0], [4.2, 0.08, 0], [4.6, 0.24, 0], [5.1, 0.06, 0], [6, 0.06, 0], [7, 0.94, 0], [7.6, 0.94, 0], [8.6, 0.4, 0], [9.6, 1.12, 0], [10.4, 1.12, 0], [11.8, 0.06, 0], [13, 0.06, 0], [13.4, 0.24, 0], [13.9, 0.06, 0], [15.6, 0.06, 0], [17.4, 1.3, 0]]);

/** Guestbook: on the telephone one says thank you properly. He bows, very deep, to the chest of drawers on which it stands. */
export const bowsToTheTelephone: MakeOwnPage = (look) => {
  const kit = holidays(look);
  const { ink, light, wash, rim, inked, round, pipe, inside, arm, leg, ground, shine, burns, glass, white, shade, paper, skins, pick, dusk, pale, near, hint, behind } = kit;
  const { side } = neighbours(kit);
  const skin = skins.warm;
  const who = { skin, hair: "short", ink: pick("#54505e", "#6a677e"), glasses: true } as const;
  const [wood, woodLight, woodDark] = [wash([168, 112, 74], 0.86, 0.72), wash([190, 136, 96], 0.86, 0.72), wash([120, 78, 54], 0.92, 0.78)];
  const [phone, phoneDark] = [wash(ink.red, 0.9, 0.8), wash([168, 62, 60], 0.94, 0.72)];
  const trousers = wash([104, 112, 130], 0.9, 0.72);

  /** Somebody very small who bows in the lit window over there. */
  const farOne = (g: Pen, bow: number) => at(g, -96, -52.4, 0, 1.06, () => {
    const colour = light ? (burns ? pick("#7a5a3c", "") : near) : pick("", "#6a5236");
    line(g, colour, 2.4, "M0 0V-5.4");
    at(g, 0, -5.4, -bow, 1, () => { line(g, colour, 3, "M0 0V-4"); oval(g, colour, 0, -7, 2, 2.1); line(g, colour, 1.1, "M0 -4L-2.6 -6"); });
  });

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // The bay, the hill on its other side, and a house with one window on it.
          dusk(g, PANE, [-86, -32]);
          fill(g, pale, "M-128 -44Q-118 -62 -104 -68Q-84 -76 -68 -62Q-46 -44 -16 -41V-32H-128Z");
          fill(g, near, "M-128 -38H-16V-32H-128Z");
          line(g, light ? "rgba(255,255,255,.6)" : "rgba(10,12,22,.5)", 0.9, "M-120 -35.4h16M-90 -34.2h20M-56 -35.6h18");
          fill(g, near, "M-112 -50V-67H-80V-50ZM-117 -66.6L-106 -77H-86L-75 -66.6Z");
          fill(g, burns ? kit.window(ink.lamp, 0.86) : hint([255, 255, 255], light ? 0.9 : 0.2), "M-108 -52V-65H-84V-52Z");
        });
        // The wall of the hall, and the frame of the window.
        const wall = g.createLinearGradient(-190, 0, 230, 0);
        for (const [share, much] of [[0, 0], [0.4, 0.8], [1, 0.8]] as const) wall.addColorStop(share, light ? `rgba(238,232,212,${0.62 * much})` : `rgba(88,84,108,${0.34 * much})`);
        g.fillStyle = wall;
        g.fill(new Path2D(`M-190 -130H232V0H-190Z${PANE}`), "evenodd");
        line(g, rim, 4.6, `${PANE}M-68 -86V-32`); line(g, wash(ink.wood, 0.7, 0.62), 3, `${PANE}M-68 -86V-32`);
        inked(g, wash(ink.wood, 0.8, 0.66), "M-134 -32H-10V-28H-134Z", 0.9);
        ground(g, "boards", 3);
        // The lamp. He does not come up under it.
        shine(g, 132, -80, 62, -2, [-82, 11]);
        line(g, rim, 1, "M132 -124V-94");
        inked(g, glass("#fffbe8", "#ffe9b4"), "M127 -86Q127 -80 132 -80Q137 -80 137 -86Z", 0.8);
        inked(g, wash(ink.leaf, 0.7, 0.62), "M120 -85.4Q122 -95 132 -95Q142 -95 144 -85.4Z", 0.9);
        // The chest of drawers.
        inked(g, wood, `M136 0V${CHEST}H214V0H208V-4H142V0Z`, 1);
        for (const y of [-35, -20]) { inked(g, woodLight, `M140 ${y}H210V${y + 13}H140Z`, 0.8); for (const x of [158, 192]) { line(g, rim, 2.6, `M${x - 5} ${y + 5.6}q5 3.4 10 0`); line(g, wash(ink.yellow, 0.9, 0.8), 1.3, `M${x - 5} ${y + 5.6}q5 3.4 10 0`); } }
        inked(g, woodDark, `M132 ${CHEST}H218V${CHEST - 3.6}H132Z`, 0.9);
        inked(g, white, `M158 ${CHEST - 3.6}H206L203 ${CHEST + 4}L198 ${CHEST + 0.6}L190 ${CHEST + 5}L182 ${CHEST + 0.6}L174 ${CHEST + 5}L166 ${CHEST + 0.6}L161 ${CHEST + 4}Z`, 0.7);
        // The telephone, with a dial, and no receiver on it.
        const y = CHEST - 3.6;
        inked(g, phone, `M166 ${y}Q167 ${y - 6} 172 ${y - 14}H192Q197 ${y - 6} 198 ${y}Z`, 0.9);
        inked(g, phoneDark, `M170 ${y - 14}V${y - 18.6}H174V${y - 16}H190V${y - 18.6}H194V${y - 14}Z`, 0.8);
        round(g, paper, 182, y - 6.8, 6, 5.4, 0, 0.8);
        for (let i = 0; i < 9; i++) { const a = -2.2 + i * 0.6; oval(g, phoneDark, 182 + 4.1 * Math.cos(a), y - 6.8 + 3.6 * Math.sin(a), 0.8); }
        oval(g, wash(ink.red), 182, y - 6.8, 1.7, 1.5);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        const [bow] = bowAt(s);
        const [answer] = bowAt((s + 16.6) % 20);
        behind(g, () => farOne(g, answer));

        const hips: Place = [HIPS[0] - 5 * Math.sin(bow), HIPS[1] + 0.6 * Math.sin(bow)];
        const speaks = Math.max(momentOf(s, [0.1, 6.6, 9.2, 17.2], 2.4, 0.2) * (0.5 + 0.5 * Math.sin(s * 13)), 0) * 0.55;
        const neck = -TRUNK - 2;
        /** Where something on his trunk is in the room. */
        const inRoom = ([x, y]: Place): Place => [hips[0] + x * Math.cos(bow) - y * Math.sin(bow), hips[1] + x * Math.sin(bow) + y * Math.cos(bow)];
        const nods = 0.1 * Math.sin(bow);
        const receiver = inRoom([1.8, neck - 9.6]);

        for (const [x, colour] of [[-4, wash([88, 96, 114], 0.9, 0.7)], [3, trousers]] as const) {
          // The other hand, the one on the far side, is where it has to be: flat on the seam of his trousers.
          if (x > 0) arm(g, { from: inRoom([1.6, -TRUNK + 5.4]), to: inRoom([7, 0.6 - 7 * Math.sin(bow)]), half: 11.6, bends: [Math.cos(bow), Math.sin(bow)] }, skin.shade, { colour: shade, share: 0.76, wide: 7 }, (h) => { inked(h, skin.shade, "M-1.4 -2.4Q6.4 -3.4 6.8 0Q6.4 3 -1.4 2.4Z", 0.8); }, 4.4);
          const foot = leg(g, { from: [hips[0] + x * 0.4, hips[1] + 1], to: [HIPS[0] + x - 2, -4], half: 17.9, bends: [1, 0] }, colour, 9);
          inked(g, wash([120, 160, 180], 0.9, 0.7), `M${foot[0] - 5} .4V-3.6Q${foot[0]} -5.6 ${foot[0] + 5} -4.4Q${foot[0] + 11} -3 ${foot[0] + 11} .4Z`, 0.9);
        }
        at(g, hips[0], hips[1], bow, 1, () => {
          const shirt = `M-7.4 2Q-9 -10 -8.6 -18Q-8 -${TRUNK + 0.6} -2 -${TRUNK + 1}H3.4Q8 -${TRUNK} 8.4 -17Q8.6 -8 7.4 2Z`;
          inked(g, trousers, "M-7.8 -2H7.8L8 6Q0 8.6 -8 6Z", 0.9);
          inked(g, white, shirt, 1);
          inside(g, shirt, () => { fill(g, shade, `M-10 -${TRUNK + 2}H-4Q-7 -14 -5 4H-10Z`); inked(g, woodDark, "M-9 -2.4H9V.8H-9Z", 0.7); });
          line(g, rim, 1, shirt);
          inked(g, skin.shade, `M-3 ${neck - 2}H3V-${TRUNK - 1}Q0 -${TRUNK - 3} -3 -${TRUNK - 1}Z`, 0);
          // The tie always hangs straight down, whatever he does.
          at(g, 4.6, -TRUNK + 1.4, -bow - 0.06 * Math.sin(s * 3) * Math.sin(bow), 1, () => inked(g, wash([72, 110, 164], 0.92, 0.8), "M-1.6 0H1.6L1.2 2.6L2.8 15L0 18.6L-2.8 15L-1.2 2.6Z", 0.8));
          at(g, 1.8, neck - 9.6, nods, 1.12, () => side(g, who, { opens: speaks, open: bow > 0.7 ? 0.1 : blinks(t, 14.6), isMerry: bow > 0.7, smile: 1.2, brows: 0.5 }));
        });
        // The receiver at his ear, and the arm that holds it: down from the shoulder to the elbow before his chest, and up again.
        /** Where something on the receiver is in the room: its one end is at his ear, and the other one before his mouth. */
        const onReceiver = ([x, y]: Place): Place => { const a = bow + nods; return [receiver[0] + 1.3 * (x * Math.cos(a) - y * Math.sin(a)), receiver[1] + 1.3 * (x * Math.sin(a) + y * Math.cos(a))]; };
        const grip = onReceiver([2.4, 11.6]);
        at(g, receiver[0], receiver[1], bow + nods, 1.3, () => {
          line(g, rim, 5.4, "M-6 0Q-5.4 10.4 7 11.4"); line(g, phone, 3.8, "M-6 0Q-5.4 10.4 7 11.4");
          inked(g, phone, "M-8.6 -3.6Q-3 -6 -1.8 -1.6Q-1.6 2.4 -6 3.2Q-9.4 1.6 -8.6 -3.6Z", 0.9);
          inked(g, phone, "M5.4 7.4Q10 5.6 11.4 9.4Q12 13.6 8 14.4Q4 14 5.4 7.4Z", 0.9);
        });
        const { joint, turn } = arm(g, { from: inRoom([-4.6, -TRUNK + 6]), to: grip, half: 12, bends: [-Math.sin(bow), Math.cos(bow)] }, skin.skin, { colour: white, share: 1.24, wide: 7 }, undefined, 4.6);
        // The forearm is the nearer one of the two halves.
        pipe(g, skin.skin, 4.6, `M${mix(joint, grip, 0.42)}L${grip}`);
        pipe(g, white, 6.6, `M${joint}L${mix(joint, grip, 0.24)}`);
        line(g, white, 6.6, `M${mix(joint, inRoom([-4.6, -TRUNK + 6]), 0.3)}L${joint}`);
        // His fingers go round it.
        at(g, grip[0], grip[1], turn, 1, () => { inked(g, skin.skin, "M-2.4 -3Q4.8 -4.6 5.4 0Q4.8 4.2 -2.4 3Z", 0.8); line(g, skin.shade, 0.7, "M2.2 -2.8V3M4 -2V2.2"); });

        // The curly cord, which swings when he comes up.
        const from = onReceiver([8.4, 14]);
        const to: Place = [168, CHEST - 6];
        const far = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const sag = 34 - far * 0.2 + 3 * Math.sin(s * 4) * momentOf(s, [2, 8, 11, 17], 2.2, 0.6);
        const cord = Array.from({ length: 85 }, (_, i) => {
          const k = i / 84;
          const curl = i > 3 && i < 81 ? (i % 2 ? 2 : -2) : 0;
          return `${(from[0] + (to[0] - from[0]) * k + curl * 0.3).toFixed(1)} ${(from[1] + (to[1] - from[1]) * k + sag * 4 * k * (1 - k) + curl).toFixed(1)}`;
        });
        line(g, pick("#35333f", "#85829f"), 1.2, `M${cord.join("L")}`);

        // The vase, and three flowers that nod too.
        const wind = 0.12 * smooth((bow - 0.9) / 0.35) + 0.02 * often(8);
        for (const [lean, high, colour] of [[-0.42, 13, ink.yellow], [0.02, 20, ink.pink], [0.44, 14, ink.red]] as const) at(g, VASE, CHEST - 15, lean + wind, 1, () => {
          line(g, wash(ink.leaf, 0.9, 0.8), 1.5, `M0 2V${-high}M0 -5Q3 -9 5 -8`);
          at(g, 0, -high, 0, 1, () => { inked(g, wash(colour, 0.9, 0.8), Array.from({ length: 8 }, (_, i) => { const a = i * 0.785; return `M0 0Q${(6.4 * Math.cos(a - 0.5)).toFixed(1)} ${(6.4 * Math.sin(a - 0.5)).toFixed(1)} ${(5 * Math.cos(a)).toFixed(1)} ${(5 * Math.sin(a)).toFixed(1)}Q${(6.4 * Math.cos(a + 0.5)).toFixed(1)} ${(6.4 * Math.sin(a + 0.5)).toFixed(1)} 0 0Z`; }).join(""), 0.5); oval(g, wash([150, 104, 62], 1, 0.9), 0, 0, 1.8); });
        });
        at(g, VASE, CHEST, 0, 1, () => { inked(g, wash([120, 172, 196], 0.86, 0.72), "M-4 -17H4L3 -14Q8 -9 4 -3.6H-4Q-8 -9 -3 -14Z", 0.9); line(g, white, 1.1, "M-4.4 -9q2.2 1.6 4.4 0t4.4 0"); });
      },
    },
  };
};
