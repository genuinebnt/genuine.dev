import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { outOfSight, type Cloth } from "./outOfSight";

/** The pot and who cooks in it; and where the others are, if they are anywhere: in the jar, in the well, behind the stone, and up under the roof. */
const [POT, COOK] = [{ x: 98, rim: -37, half: 22 }, 131];
const [JAR, WELL, STONE, EAVES] = [{ x: 8, rim: -40 }, { x: 50, rim: -25 }, { x: 170, rim: -27 }, { x: 191, rim: -87 }];
/** Three times a minute: they go one after the other, she tastes, she knocks, and there they are again. A page opens when all of them are there. */
const [ROUND, TASTES, KNOCKS, SERVES] = [20, 8.4, 12.4, 16.6];
/** When each of them goes, in which order they come back, and in which round it is the last by far. */
const GUESTS = [
  { at: STONE, goes: 2.2, comes: 0.5, isLateIn: 1 },
  { at: JAR, goes: 3.2, comes: 0.8, isLateIn: 0 },
  { at: EAVES, goes: 4.2, comes: 1.2, isLateIn: 2 },
  { at: WELL, goes: 5.4, comes: 0.2, isLateIn: -1 },
] as const;

/** Status: nobody is ever to be seen in this village. Then somebody knocks on the pot, and all are well and all are hungry. */
export const soupIsReady: MakeOwnPage = (look) => {
  const kit = outOfSight(look);
  const { ink, light, tone, pick, wash, rim, wood, woodDark, stone, stoneDark, cloths, red, white, plate, earth, shade, burns, shine, hood, near, pale, hint, behind, mist, skins, head, TAU } = kit;
  const guests = [
    { ...cloths.slate, skin: skins.warm, band: red },
    { ...cloths.rust, skin: skins.fair },
    { ...cloths.indigo, skin: skins.tan, band: wash(ink.gold, 1, 0.8) },
    { ...cloths.pine, skin: skins.brown },
  ];
  const cook: Head = { skin: skins.warm, hair: "kerchief", ink: pick("#ecd08a", "#cdb277") };
  const robe: Cloth = cloths.plum;
  const [iron, ironLight] = [pick("#4d5468", "#3f4966"), pick("#6b748c", "#5a6688")];
  const [soup, clay, clayDark] = [pick("#e3a65c", "#c98f55"), wash(ink.wood, 0.78, 0.62), wash(ink.wood, 1, 0.42)];
  const [moss, mossDark] = [wash(ink.moss, 0.8, 0.62), wash(ink.moss, 1, 0.46)];

  const bowl = (g: Pen) => {
    fill(g, red, "M-7.4 -6H7.4C7.4 0 4 2 0 2C-4 2 -7.4 0 -7.4 -6ZM-3 1.4H3V3.6H-3Z");
    oval(g, pick("#7c2f28", "#6d2f2c"), 0, -6, 7.4, 1.8);
  };
  /** Somebody who looks out of something, a bowl in one hand. The edge of it is at 0, 0, and `up` is how far they are out. */
  const guest = (g: Pen, who: (typeof guests)[number], up: number, side: number, gaze: Place, open: number, holds: number, isHanging = false) => {
    if (up < 0.01) return;
    g.save();
    // Below the edge there is nothing of them beside it.
    g.beginPath();
    g.rect(-60, -90, 120, 90);
    g.rect(-18, 0, 36, 6);
    g.clip();
    at(g, 0, 38 * (1 - up), 0, 1.08, () => {
      fill(g, who.cloth, "M-13 16C-15 -4 -10 -9 0 -9C10 -9 15 -4 13 16Z");
      line(g, who.shade, 1.4, "M-5 -8.4L2 4M5 -8.4L-2 4");
      at(g, 0, -8, 0, 1, () => hood(g, who, { gaze, open, wide: 0.3, brows: 0.8 }));
      // Whoever goes down takes the bowl in before them.
      const hand: Place = [side * (3 + 15 * up), 2 - 14 * up - 2 * holds];
      const shoulder: Place = [side * 9.4, -4.4];
      const bent = elbow(shoulder, hand, 9, [side * 0.5, 1]);
      line(g, who.shade, 7.6, `M${shoulder}L${bent}L${mix(hand, bent, 0.3)}`);
      line(g, who.cloth, 6.2, `M${shoulder}L${bent}L${mix(hand, bent, 0.3)}`);
      oval(g, who.skin.skin, ...hand, 3);
      // Whoever hangs with their head down holds the bowl the right way up all the same.
      at(g, hand[0] + side * 1.4, hand[1] - (isHanging ? -4 : 4), isHanging ? Math.PI : 0, 1, () => bowl(g));
    });
    g.restore();
  };
  /** The ladle: `turn` is where it points from the hand. What is in it stays level. */
  const ladle = (g: Pen, [x, y]: Place, turn: number, full: number) => {
    const [tipX, tipY] = [x + 24 * Math.cos(turn), y + 24 * Math.sin(turn)];
    line(g, woodDark, 2.4, `M${x - 5 * Math.cos(turn)} ${y - 5 * Math.sin(turn)}L${tipX} ${tipY}`);
    fill(g, wood, `M${tipX - 6} ${tipY - 2}H${tipX + 6}C${tipX + 6} ${tipY + 6} ${tipX - 6} ${tipY + 6} ${tipX - 6} ${tipY - 2}Z`);
    line(g, woodDark, 0.8, `M${tipX - 6} ${tipY - 2}H${tipX + 6}`);
    if (full > 0) oval(g, soup, tipX, tipY - 2, 5 * full, 1.3);
  };
  const flames = (g: Pen, t: number) => {
    const licks = (x: number, high: number, wide: number, colour: string, late: number) => {
      const h = high * (1 + 0.16 * Math.sin((t / 60) * TAU * 92 + late) + 0.1 * Math.sin((t / 60) * TAU * 57 + 2 * late));
      const lean = 1.6 * Math.sin((t / 60) * TAU * 41 + late);
      fill(g, colour, `M${x - wide} 0C${x - wide - 1} ${-h * 0.4} ${x - 1 + lean * 0.4} ${-h * 0.6} ${x + lean} ${-h}C${x + 2 + lean * 0.4} ${-h * 0.6} ${x + wide + 1} ${-h * 0.4} ${x + wide} 0Z`);
    };
    for (const [x, h, w] of [[-10, 11, 4], [1, 14, 5], [11, 10, 4]] as const) licks(x, h, w, pick("#e2703f", "#e8814a"), x);
    for (const [x, h, w] of [[-9, 6, 2.2], [1.6, 8, 3], [10.4, 5.6, 2.2]] as const) licks(x, h, w, pick("#f6b95a", "#ffd68a"), x + 1);
    line(g, woodDark, 4, "M-16 -1L12 -3.4M16 -1L-10 -3.4");
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // Rice fields lie one below the other down to a river, each with a bit of the sky in it.
          for (const [i, y] of [-74, -64, -54, -44, -34, -24].entries()) {
            const [x, bulge] = [-172 + i * 21, i % 2 ? 7 : -3];
            fill(g, i % 2 ? near : pale, `M-330 0V${y - 6}Q${x - 110} ${y - 12 + bulge} ${x - 40} ${y - 3}Q${x + 6} ${y + 2 + bulge * 0.4} ${x + 16} ${y + 12}L${x + 22} 0Z`);
            line(g, hint(ink.water, 0.24), 2, `M${x - 118} ${y - 2 + bulge * 0.5}Q${x - 70} ${y - 4 + bulge * 0.4} ${x - 24} ${y + 5}`);
          }
          for (const [i, y] of [-58, -46, -34].entries()) fill(g, i % 2 ? near : pale, `M${90 - i * 24} 0L${98 - i * 24} ${y + 14}Q${124 - i * 20} ${y - 2} 170 ${y}T240 ${y - 6}V0Z`);
          fill(g, hint(ink.water, 0.34), "M-14 -30C-4 -26 -24 -20 -8 -15C6 -11 -20 -6 -26 0H26C30 -6 26 -12 12 -16C0 -20 8 -26 -8 -30Z");
        });
        earth(g);
        shade(g, JAR.x, 0, 22);
        shade(g, WELL.x, 0, 26);
        shade(g, POT.x, 0, 30);
        shade(g, COOK, 0, 18);
        shade(g, STONE.x, 0, 30);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const [s, round] = [t % ROUND, Math.floor(t / ROUND)];
        // Mist goes through the valley.
        behind(g, () => {
          for (const [i, y] of [-14, -26].entries()) mist(g, -90 + 46 * often(1, i * 2.4), y, 80, 7, 0.8);
        });

        /** They look out once more before they go. */
        const upOf = ({ goes, comes, isLateIn }: (typeof GUESTS)[number]) => {
          const back = KNOCKS + 0.5 + comes + (isLateIn === round ? 2.6 : 0);
          return waypoints([[goes, 1, 0], [goes + 0.45, 0.5, 0], [goes + 1.3, 0.5, 0], [goes + 1.7, 0, 0], [back, 0, 0], [back + 0.32, 1, 0]])(s)[0];
        };
        const nods = 0.5 + 0.5 * often(30);
        const looksOut = (i: number, side: 1 | -1, isHanging = false) => {
          const { at: { x, rim: edge }, goes } = GUESTS[i];
          const up = upOf(GUESTS[i]);
          // To the soup; and, before they go, to the left and to the right.
          const wary = smooth((s - goes) / 0.3) * (1 - smooth((s - goes - 2) / 0.1));
          const gaze = mix([x < POT.x ? 0.9 : -0.9, 0.35], [Math.sin((s - goes) * 5.5), -0.1], wary);
          at(g, x, edge, isHanging ? Math.PI : 0, 1, () => guest(g, guests[i], up, isHanging ? -side : side, isHanging ? [-gaze[0], -0.4] : gaze, blinks(t + i * 3, 7), nods, isHanging));
          return up;
        };

        // The jar. Its lid lies on the head like a hat, a little askew, and hops with every sip.
        const jarUp = looksOut(1, 1);
        fill(g, clay, "M-6 0C-18 -8 -18 -28 -6 -40H22C34 -28 34 -8 22 0Z");
        fill(g, clayDark, "M14 0C27 -8 28 -28 16 -40H22C34 -28 34 -8 22 0Z");
        line(g, wash(ink.gold, 0.5, 0.6), 3, "M-14 -24Q8 -18 30 -24");
        plate(g, clay, "M-8 -40H24V-43.6H-8Z", 0.8);
        const crown = JAR.rim - 30.4 + 38 * (1 - jarUp);
        const isHat = smooth((-43.6 - crown - 2) / 6);
        at(g, JAR.x - 1.4 * isHat, Math.min(-43.6, crown + 4.4 - 1.6 * nods), isHat * (-0.1 + 0.05 * nods), 1, () => {
          plate(g, wood, "M-17 0H17V-3.4H-17Z", 0.8);
          line(g, woodDark, 2.2, "M-5 -4.6H5");
        });

        // The well has an edge of stones.
        oval(g, light ? tone(0.5, ink.line) : "#10131f", WELL.x, WELL.rim, 20, 4);
        looksOut(3, 1);
        fill(g, stone, `M${WELL.x - 20} ${WELL.rim}Q${WELL.x} ${WELL.rim + 8} ${WELL.x + 20} ${WELL.rim}L${WELL.x + 21} 0H${WELL.x - 21}Z`);
        line(g, stoneDark, 1.1, `M${WELL.x - 20.4} -16Q${WELL.x} -8.6 ${WELL.x + 20.4} -16M${WELL.x - 21} -8Q${WELL.x} -1 ${WELL.x + 21} -8M${WELL.x - 9} -21.6v7.6M${WELL.x + 7} -21.4v7.4M${WELL.x - 1} -12.4v7.6M${WELL.x + 14} -13.6v7.4M${WELL.x - 14} -13.6v7.4`);
        line(g, rim, 0.8, `M${WELL.x - 20} ${WELL.rim}Q${WELL.x} ${WELL.rim + 8} ${WELL.x + 20} ${WELL.rim}L${WELL.x + 21} 0H${WELL.x - 21}Z`);

        looksOut(0, 1);
        fill(g, stone, "M144 0C142 -14 150 -26 162 -29C176 -33 192 -24 197 -10L199 0Z");
        fill(g, stoneDark, "M172 0C186 -4 188 -18 182 -27C190 -23 196 -14 199 0Z");
        fill(g, moss, "M151 -22C156 -30 170 -33 180 -28C174 -26 170 -28 165 -25C160 -22 156 -25 151 -22Z");
        for (const [x, h] of [[143, 7], [147, 10], [202, 8], [206, 5]] as const) line(g, mossDark, 1.6, `M${x} 0Q${x} ${-h * 0.6} ${x - 2} ${-h}M${x + 2} 0Q${x + 2} ${-h * 0.5} ${x + 5} ${-h * 0.8}`);

        looksOut(2, -1, true);
        // The corner of a roof.
        fill(g, wood, "M170 -92H240V-86H170Z");
        for (const x of [180, 200, 220]) fill(g, woodDark, `M${x - 2.4} -91h4.8v6.6h-4.8Z`);
        fill(g, wash(ink.roof, 0.86, 0.6), "M156 -88C176 -95 184 -112 198 -132H240V-90Q190 -91 156 -88Z");
        line(g, wash(ink.roof, 0.5, 0.86), 1.2, "M166 -91.4C182 -98 190 -114 203 -131M184 -92.4C196 -100 202 -116 212 -131M203 -92.6C211 -101 214 -116 221 -131M222 -92.4Q227 -106 230 -131");

        // She stands behind the pot, and she has time.
        const breath = 0.4 * often(14);
        const isWaiting = s > 6.6 && s < KNOCKS;
        const tastes = momentOf(s, [TASTES], 1.7, 0.6);
        const knocks = momentOf(s, [KNOCKS - 0.5], 1, 0.35);
        const serves = Math.max(momentOf(s, [SERVES], 9, 0.8), 1 - smooth((s - 0.9) / 0.8));
        const hit = smooth((knocks - 0.7) / 0.3) * Math.max(0, Math.sin((s - KNOCKS + 0.1) * 21));
        const stirs: Place = [113 + 2.6 * often(40), -52 + 1.2 * Math.cos((t / 60) * TAU * 40)];
        fill(g, robe.cloth, `M${COOK - 13} -48C${COOK - 17} -30 ${COOK - 18} -14 ${COOK - 17} -3H${COOK + 17}C${COOK + 18} -14 ${COOK + 17} -30 ${COOK + 13} -48Q${COOK} -53 ${COOK - 13} -48Z`);
        fill(g, robe.shade, `M${COOK + 6} -3C${COOK + 9} -16 ${COOK + 10} -30 ${COOK + 8} -49L${COOK + 13} -48C${COOK + 17} -30 ${COOK + 18} -14 ${COOK + 17} -3Z`);
        fill(g, white, `M${COOK - 14} -30H${COOK + 12}L${COOK + 11} -8Q${COOK - 1} -6 ${COOK - 14} -8Z`);
        fill(g, wash(ink.gold, 0.96, 0.72), `M${COOK - 15.6} -36H${COOK + 15.6}V-29H${COOK - 15.6}Z`);
        line(g, white, 2, `M${COOK - 5} -50L${COOK + 1} -42L${COOK + 6} -50`);
        // Her sleeves are tied up with a red cord.
        line(g, red, 2, `M${COOK - 11} -48L${COOK + 9} -37M${COOK + 11} -48L${COOK - 9} -37`);
        // One hand is on her hip.
        const back = elbow([COOK + 12, -45], [COOK + 14, -31], 12, [1, 0.1]);
        line(g, cook.skin.skin, 5.8, `M${back}L${COOK + 14} -31`);
        line(g, robe.shade, 8.6, `M${COOK + 12} -45L${back}L${mix(back, [COOK + 14, -31], 0.16)}`);
        oval(g, cook.skin.skin, COOK + 13.4, -31, 3.3);
        const looks: Place = isWaiting && !tastes ? [Math.sin((s - 6.6) * 2.1), -0.2] : mix([-0.7, 0.4], [-0.1, 0], tastes);
        at(g, COOK, -50 + breath, 0.05 * often(6), 1.18, () => head(g, cook, { gaze: looks, open: blinks(t, 17) * (1 - 0.9 * tastes), laughs: s > KNOCKS + 0.4 || s < 5 ? 0.6 : 0.1, brows: isWaiting ? 1.6 : 0.4, isMerry: tastes > 0.6 }));

        // The fire, and the pot over it on two stones.
        at(g, POT.x, 0, 0, 1, () => flames(g, t));
        if (burns) shine(g, POT.x, -8, 62 + 2 * often(80), 1);
        const wobbles = 0.02 * hit;
        at(g, POT.x, 0, wobbles, 1, () => {
          oval(g, iron, 0, POT.rim, POT.half, 4.4);
          oval(g, soup, 0, POT.rim + 0.6, POT.half - 3, 3);
        });
        const hand = mix(mix(mix(stirs, [109, -47], tastes), [117 + 1.5 * hit, -58 - 4 * hit], knocks), [93, -54 + 1.4 * often(20)], serves);
        const turn = 2.3 + 3.63 * tastes - 0.92 * knocks + 0.54 * serves;
        ladle(g, hand, turn, serves * smooth(Math.sin((s - SERVES) * 2.2) + 0.7));
        at(g, POT.x, 0, wobbles, 1, () => {
          fill(g, iron, `M${-POT.half} ${POT.rim}Q0 ${POT.rim + 9} ${POT.half} ${POT.rim}C${POT.half + 6} -22 14 -12 0 -12C-14 -12 ${-POT.half - 6} -22 ${-POT.half} ${POT.rim}Z`);
          line(g, ironLight, 1.6, `M${-POT.half} ${POT.rim}Q0 ${POT.rim + 9} ${POT.half} ${POT.rim}M-17 -29Q-19 -23 -13 -18`);
        });
        for (const x of [-19, 19]) plate(g, stoneDark, `M${POT.x + x - 7} 0Q${POT.x + x - 7} -14 ${POT.x + x} -14T${POT.x + x + 7} 0Z`, 0.7);
        const shoulder: Place = [COOK - 11, -45];
        const bent = elbow(shoulder, hand, 15, [-0.2, 1]);
        // The sleeve goes on past the elbow, so that the arm comes out of it and not out of its side.
        line(g, cook.skin.skin, 5.8, `M${bent}L${hand}`);
        for (const [colour, wide] of [[robe.shade, 9.4], [robe.cloth, 8]] as const) line(g, colour, wide, `M${shoulder}L${bent}L${mix(bent, hand, 0.2)}`);
        oval(g, cook.skin.skin, ...hand, 3.3);
        if (hit > 0.2) line(g, wash(ink.red, 1, 0.96), 1.6, [-1.9, -1.2, -0.5].map((a) => `M${POT.x + 23 + 6 * Math.cos(a)} ${POT.rim - 3 + 6 * Math.sin(a)}l${7 * hit * Math.cos(a)} ${7 * hit * Math.sin(a)}`).join(""));
        // It smells as far as the well.
        for (const i of [0, 1, 2]) {
          const u = (t / 6 + i / 3) % 1;
          g.save();
          g.globalAlpha = 0.75 * Math.sin(Math.PI * u);
          line(g, tone(light ? 0.24 : 0.5, ink.line), 2.6, `M${POT.x - 9 + i * 8 - 6 * u} ${POT.rim - 6 - 26 * u}q4 -4 0 -8t0 -8`);
          g.restore();
        }
      },
    },
  };
};
