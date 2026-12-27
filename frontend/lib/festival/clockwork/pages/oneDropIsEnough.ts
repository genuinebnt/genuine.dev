import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { tinFolk, type TinPerson } from "./tinFolk";
import { woundUp } from "./woundUp";

/** Three times a minute she holds out the can to him, and thinks better of it. The rest of the time he shows her the place, and that it creaks. */
const ROUND = 20;
const [OFFERS, TAKES_BACK, TURNS_BACK] = [9.4, 12.6, 16.4];
const PORTER = { x: 56, hips: -28, chin: -62 };
const HER = { x: 116, seat: -15, chin: -52 };
const HIM = { x: 189, seat: -23, chin: -58 };
/** The knee that has never had a drop, and how far down the leg goes from there: it is stretched out, with its heel on the ground. */
const KNEE: Place = [164, -22];
const STRETCHED = Math.PI - 0.68;
/** When he lifts his heel to let her hear it. */
const CREAKS = [-0.5, 2.6, 5.6, 17.2, ROUND - 0.5];

/** TIL: one drop of oil, and the knee of the tin porter squeaks no more. Grandfather has watched that very closely, has rolled up his trouser leg, holds out his own leg to her, and points at the exact place. */
export const oneDropIsEnough: MakeOwnPage = (look) => {
  const kit = woundUp(look);
  const { ink, pick, cloths, plate, disc, street, shade, shine, glass, pale, near, window: farLamp, burns, behind, veil, wood, woodDark, brass, brassDark, white, metal, skins, head, arm, shoe, dark, faintly } = kit;
  const { tinHead, limb, mitten, buttons, tinInk } = tinFolk(kit);
  const porter: TinPerson = { skin: skins.tan, hair: pick("#4a3630", "#372a28"), lacquer: cloths.blue, hat: "cap", moustache: pick("#4a3630", "#372a28") };
  const clockmaker: Head = { skin: skins.fair, hair: "bun", ink: pick("#a2583a", "#8e5440"), glasses: brassDark };
  const grandfather: Head = { skin: skins.dark, hair: "bald", ink: pick("#e8e4e2", "#c9c4c4"), whiskers: pick("#f1edea", "#d2cdcc") };
  const oil = pick("#d9a530", "#e0b24a");

  /** The can, its handle in a hand at 0, 0 and its long spout to the right. */
  const oilCan = (g: Pen) => {
    line(g, brassDark, 1.4, "M1 0L13 -9");
    line(g, brass, 0.8, "M1 0L13 -9");
    plate(g, brass, "M-7 6.4L-5.4 -1Q-5 -4 -1 -4Q3 -4 3.4 -1L5 6.4Z", 0.7);
    plate(g, brass, "M-3 -4Q-1 -6.8 1 -4Z", 0.6);
  };
  const case_ = (g: Pen, x: number, y: number, wide: number, high: number, colour: string, band: string) => {
    plate(g, colour, `M${x - wide / 2} ${y}V${y - high}H${x + wide / 2}V${y}Z`, 0.8);
    line(g, band, 1.7, `M${x - wide * 0.3} ${y}V${y - high}M${x + wide * 0.3} ${y}V${y - high}`);
    disc(g, brass, x, y - high + 3, 1.4, 0.5);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The hall of the station: one wide arch of iron and glass, open to the rails.
          fill(g, pale, "M-310 0V-40A95 74 0 0 1 -120 -40V0H-130V-38A85 64 0 0 0 -300 -38V0Z");
          line(g, pale, 1.2, `${[0, 1, 2, 3, 4, 5, 6].map((i) => { const a = Math.PI * (0.1 + (i / 6) * 0.8); return `M${-215 - 85 * Math.cos(a)} ${-38 - 64 * Math.sin(a)}V-38`; }).join("")}M-300 -38H-130M-296 -58H-134`);
          fill(g, near, "M-330 -7H60V-4H-330ZM-250 -4V-26Q-250 -30 -246 -30H-196Q-192 -30 -192 -26V-4Z");
          for (const x of [-243, -228, -213]) fill(g, pale, `M${x} -25h10v9h-10Z`);
          line(g, near, 2, "M-62 -4V-78M-68 -4H-56");
        });
        veil(g, -140, -2, 170, 5, 0.7);
        street(g);
        shade(g, PORTER.x, -0.6, 22);
        shade(g, 150, -0.6, 62);
        case_(g, HIM.x + 3, 0, 46, 12, pick("#b5764f", "#8f5f47"), woodDark);
        case_(g, HIM.x + 5, -12, 38, 11, cloths.green.cloth, cloths.green.shade);
        plate(g, wood, `M${HER.x - 11} ${HER.seat + 3}V${HER.seat}H${HER.x + 12}V${HER.seat + 3}Z`, 0.8);
        plate(g, wood, `M${HER.x - 9} ${HER.seat + 3}L${HER.x - 11} 0H${HER.x - 7}L${HER.x - 5} ${HER.seat + 3}ZM${HER.x + 10} ${HER.seat + 3}L${HER.x + 12} 0H${HER.x + 8}L${HER.x + 6} ${HER.seat + 3}Z`, 0.7);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          // A signal goes up, and after a while it comes down again.
          const up = momentOf(t, [6, 26, 46], 9, 1);
          at(g, -62, -73, -0.75 * up, 1, () => {
            fill(g, near, "M-2 -2.6H24V2.6H-2Z");
            fill(g, pale, "M17 -2.6H20.6V2.6H17Z");
          });
          oval(g, burns ? farLamp(ink.LAMP, 0.6) : pale, -62, -64, 2);
        });

        // ── The porter, who does nothing else today ──
        const bends = 0.5 - 0.5 * Math.cos((t / 60) * TAU * 24);
        const bob = 0.8 * bends;
        const { x: px, hips, chin } = PORTER;
        // He is drawn the other way round: the lantern is on the side of the two, and the foot swings away from them.
        g.save();
        g.translate(2 * px, 0);
        g.scale(-1, 1);
        const lantern: Place = [px - 22, -36 + bob];
        shine(g, lantern[0], lantern[1] + 12, 58);
        const leg = (from: Place, knee: Place, foot: Place, turn: number) => {
          limb(g, cloths.blue.shade, 6.4, from, knee, [foot[0], foot[1] - 4]);
          at(g, ...foot, turn, 1, () => plate(g, tinInk, "M-4 0V-5.4H3Q9 -5 9 0Z", 0.5));
        };
        leg([px - 5, hips + 2 + bob], [px - 5.4, -15], [px - 6, 0], 0);
        const knee: Place = [px + 5 + 11.4 * smooth(bends * 1.4), hips + 2 + bob + 12.4 - 9 * smooth(bends * 1.4)];
        const swing = 1.15 * Math.sin((t / 60) * TAU * 24 - 0.7) * bends;
        const foot: Place = [knee[0] + 13.4 * Math.sin(swing * 0.7 - 0.1 * bends), Math.min(0, knee[1] + 13.4 * Math.cos(swing * 0.7))];
        leg([px + 5, hips + 2 + bob], knee, foot, -0.5 * swing * bends);
        // One drop, and it still shines.
        oval(g, oil, knee[0] + 1, knee[1] - 1.8, 1.5);
        at(g, px, hips + bob, 0.02 * often(24), 1, () => {
          plate(g, cloths.blue.cloth, "M-13 5C-14.6 -12 -14 -27 -9 -32H9C14 -27 14.6 -12 13 5Q0 8 -13 5Z", 0.9);
          line(g, metal.ruby, 1.3, "M-13.2 1Q0 4 13.2 1");
          line(g, cloths.blue.shade, 1.1, "M-13.9 -11Q0 -8.6 13.9 -11");
          buttons(g, [[-4, -25], [4, -25], [-4, -18], [4, -18], [-4, -5], [4, -5]]);
        });
        limb(g, cloths.blue.shade, 5.4, [px - 10, chin + 9 + bob], elbow([px - 10, chin + 9 + bob], lantern, 13.4, [-0.6, 1]), lantern);
        at(g, lantern[0], lantern[1], 0.07 * often(24, 0.8), 1, () => {
          line(g, brassDark, 1.2, "M-3.6 6Q-3.6 0 0 0Q3.6 0 3.6 6");
          fill(g, glass(pick("#eef2f4", "#ccc"), "#ffe2a0"), "M-5 7H5V17H-5Z");
          plate(g, brass, "M-6.4 7.4L-3 4H3L6.4 7.4ZM-6.4 16.6H6.4V20H-6.4Z", 0.7);
          line(g, brassDark, 1, "M-5 7V17M5 7V17");
        });
        mitten(g, porter.skin, ...lantern, Math.PI / 2, 1);
        const glad = mix([px + 21, -45], [px + 23, -55], bends);
        limb(g, cloths.blue.shade, 5.4, [px + 10, chin + 9 + bob], elbow([px + 10, chin + 9 + bob], glad, 11, [0.4, 1]), glad);
        mitten(g, porter.skin, ...glad, -0.9, 1);
        // He looks at his knee, and then at her: do you see that?
        const seesIt = waypoints([[0, -0.9, 0.2], [2.6, -0.9, 0.2], [3.1, 0.8, 0.9], [8, 0.8, 0.9], [8.5, -0.9, 0.2], [11.6, -0.9, 0.2], [12.1, 0.8, 0.9], [18.2, 0.8, 0.9], [18.7, -0.9, 0.2], [ROUND, -0.9, 0.2]])(s);
        at(g, px, chin + bob, 0.05 * often(24), 1.24, () => tinHead(g, porter, { gaze: seesIt, isMerry: momentOf(s, [5, 14], 2.4, 0.2) > 0.5, laughs: 0.6 * bends, open: blinks(t, 5) }));
        g.restore();

        // ── Grandfather on his cases ──
        const hopes = momentOf(s, [OFFERS + 0.6], TAKES_BACK - OFFERS - 0.4, 0.5);
        const sinks = momentOf(s, [TAKES_BACK + 0.4], TURNS_BACK - TAKES_BACK - 0.4, 0.6);
        const lifts = momentOf(s, CREAKS, 0.9, 0.25);
        const { x: gx } = HIM;
        const gy = HIM.chin + 2.4 * sinks + 0.3 * often(13);
        // The far leg is dressed, the near one is as it has been for eighty years.
        line(g, cloths.iron.shade, 7.4, `M${gx + 4} ${HIM.seat - 4}L${gx - 14} ${HIM.seat - 4}L${gx - 13} -5`);
        shoe(g, dark, gx - 12, 0, -1);
        const [kx, ky] = KNEE;
        // A leg that is seldom in the sun, a little lighter than his hands.
        const [bare, bareShade] = [pick("#a5745a", "#8f6650"), pick("#8a5c46", "#74503f")];
        line(g, bare, 10.4, `M${kx + 12} ${ky - 2.4}L${kx + 1} ${ky}`);
        at(g, kx, ky, STRETCHED + 0.17 * lifts, 1, () => {
          // Down the leg is to the right here, and the shin is on the side of +y.
          fill(g, bare, "M-2 5.2Q8 4.4 22 2.7V-2.7C16 -4 13.6 -7.6 8.6 -7.2C4.6 -7 3 -5 -2 -5.2Z");
          line(g, bareShade, 0.9, "M4 -5.4Q9 -6.4 13.6 -4.4");
          fill(g, cloths.linen.cloth, "M14.6 4.2L24 3.4V-3.4L14.6 -4.8Q13.4 0 14.6 4.2Z");
          line(g, metal.ruby, 1.3, "M16.8 3.9Q15.9 0 16.8 -4.2M19.6 3.6Q18.8 0 19.6 -3.8");
          fill(g, dark, "M22.4 -4H27.6Q29.6 0 28.8 8.4Q28.4 11 26 10.2Q23.6 7.4 22.4 3.8Z");
        });
        line(g, bareShade, 0.9, `M${kx - 4.2} ${ky + 0.6}q.4 -4.4 4.6 -4.4M${kx + 1.4} ${ky + 3.6}q2.4 .4 4 -1`);
        line(g, cloths.iron.cloth, 11.6, `M${gx + 3} ${HIM.seat - 4.6}L${kx + 13} ${ky - 2.6}`);
        // The trouser leg, rolled up three times.
        for (const [dx, high] of [[11.4, 13], [8.8, 14.4]] as const) at(g, kx + dx, ky - 2.2, -0.1, 1, () => plate(g, pick("#c3cad6", "#8f96a6"), `M-1.7 ${-high / 2}Q0 ${-high / 2 - 1} 1.7 ${-high / 2}V${high / 2}Q0 ${high / 2 + 1} -1.7 ${high / 2}Z`, 0.6));
        faintly(g, lifts, () => {
          for (const [x, y, turn] of [[-11, -5, -0.7], [-4, -11, 0]] as const) at(g, kx + x, ky + y, turn, 1, () => line(g, metal.ruby, 1.2, "M0 0l-1.8 -2.2l3 -1.6l-2 -2.4"));
        });
        fill(g, white, `M${gx - 10} ${HIM.seat}C${gx - 14} -38 ${gx - 12} -48 ${gx - 6} ${gy + 1}H${gx + 8}C${gx + 15} -48 ${gx + 16} -36 ${gx + 13} ${HIM.seat}Z`);
        fill(g, cloths.ochre.cloth, `M${gx - 10.6} ${HIM.seat + 1}C${gx - 13} -38 ${gx - 11} -47 ${gx - 7} ${gy + 2.4}L${gx - 2} -38L${gx + 7} ${gy + 2}C${gx + 12} -48 ${gx + 14} -36 ${gx + 11} ${HIM.seat + 1}Z`);
        for (const y of [-34, -29]) oval(g, brass, gx - 2.4, y, 1.1);
        at(g, gx - 1, gy, -0.05 + 0.06 * sinks, 1.24, () => {
          head(g, grandfather, { gaze: mix([-0.95, 0.55], [-0.7, 1], sinks), open: blinks(t, 8.4), brows: 1.5 - 2.6 * sinks, laughs: 0.9 * hopes });
        });
        // He points at it from above, there and nowhere else. When the can comes he folds his hands, and when it goes again they sink.
        const taps = 1.6 * Math.abs(often(36));
        const folded: Place = [gx - 8, gy + 19 - 0.6 * hopes * Math.abs(often(48))];
        const rests: Place = [kx + 18, ky - 9.6];
        const his = mix(mix([kx + 2, ky - 17.6 - taps], folded, hopes), rests, sinks);
        const other = mix([gx + 15, HIM.seat - 3], [folded[0] + 4, folded[1] - 0.4], hopes);
        const right: Place = [gx + 10, gy + 11];
        arm(g, cloths.linen.shade, 6.4, skins.dark, right, elbow(right, other, 13, [1, 0.3]), other);
        const left: Place = [gx - 8, gy + 11];
        const hides = Math.max(hopes, sinks);
        arm(g, cloths.linen.shade, 6.4, skins.dark, left, elbow(left, his, 12.6, [-1 + 0.6 * hides, -0.5 + 1.5 * hides]), his);
        at(g, ...his, 0, 1, () => {
          // One finger, as long as it is needed.
          const finger = 3.4 + 5.2 * (1 - hides);
          const lines = `M-1.4 1L-2 ${finger}${[0, 1, 2].map((i) => `M${0.2 + i * 1.3} 1l${-0.6 - 2.6 * hopes} ${2.6 - i * 0.4}`).join("")}`;
          line(g, skins.dark.shade, 3, lines);
          line(g, skins.dark.skin, 2, lines);
          oval(g, skins.dark.skin, 0, 0, 3);
        });
        // ── The clockmaker between the two, with her can ──
        const { x, seat } = HER;
        const hy = HER.chin + 0.3 * often(14, 1);
        for (const dx of [5, 0]) {
          line(g, cloths.plum.shade, 7, `M${x + 2} ${seat - 3}L${x - 12 + dx} ${seat - 4}L${x - 12 + dx} -5`);
          shoe(g, dark, x - 11 + dx, 0, -1);
        }
        fill(g, cloths.linen.cloth, `M${x - 10} ${seat}C${x - 13} -30 ${x - 12} -42 ${x - 6} ${hy + 1}H${x + 6}C${x + 12} -42 ${x + 13} -30 ${x + 11} ${seat}Z`);
        fill(g, cloths.green.cloth, `M${x - 9.6} ${seat + 1}C${x - 11.6} -28 ${x - 9} -34 ${x - 6.6} -40H${x + 5}C${x + 8} -34 ${x + 9} -28 ${x + 8} ${seat + 1}Z`);
        line(g, cloths.green.shade, 1.7, `M${x - 6} -40L${x - 4} ${hy + 2}M${x + 4.4} -40L${x + 4} ${hy + 2}`);
        const seesHim = waypoints([[0, 0.9, 0.2], [1.8, 0.9, 0.2], [2.2, -0.2, 0.9], [4, -0.2, 0.9], [4.4, 0.9, 0], [6.4, 0.9, 0], [6.8, -0.2, 0.9], [OFFERS, -0.2, 0.9], [OFFERS + 0.5, 0.9, 0.6], [TAKES_BACK, 0.9, 0.6], [TAKES_BACK + 0.4, 0.2, 0.1], [TURNS_BACK - 1.6, 0.2, 0.1], [TURNS_BACK - 1.2, -0.9, 0.5], [TURNS_BACK + 1, -0.9, 0.5], [TURNS_BACK + 1.4, 0.9, 0.2], [ROUND, 0.9, 0.2]])(s);
        const no = momentOf(s, [TAKES_BACK], 1.7, 0.3) * Math.sin(s * 9) * 0.5;
        at(g, x, hy, 0.03 * often(9), 1.2, () => head(g, clockmaker, { gaze: [Math.max(-1, Math.min(1, seesHim[0] + no)), seesHim[1]], open: blinks(t, 3.2), brows: 1.5 * momentOf(s, [0.2, 4.4, TURNS_BACK + 1.4], 1.8, 0.4) }));
        const can = waypoints([[0, x + 14, -31], [OFFERS, x + 14, -31], [OFFERS + 1.2, x + 24, -36], [TAKES_BACK, x + 24, -36], [TAKES_BACK + 0.8, x + 14, -31], [ROUND, x + 14, -31]])(s);
        at(g, can[0] + 1, can[1] - 3, 0.35 * hopes, 1.15, () => oilCan(g));
        arm(g, cloths.linen.shade, 6, skins.fair, [x + 8, -40], elbow([x + 8, -40], can, 11.6, [0, 1]), can);
        const rag: Place = [x - 11, seat - 7];
        fill(g, cloths.rose.cloth, `M${rag[0] - 4} ${rag[1]}l8 -1l2 8l-5 2l-6 -3Z`);
        arm(g, cloths.linen.shade, 6, skins.fair, [x - 8, -40], elbow([x - 8, -40], rag, 11.6, [-1, 0.4]), rag);
      },
    },
  };
};
