import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Mood, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { townTime } from "../things";
import { woundUp, type Cloth } from "./woundUp";

/** Three times a minute somebody asks, and out they come, all five. */
const ROUND = 20;
const [SHUT, AWAY, ASKS, OUT, BENT] = [6.4, 8, 12.6, 14, 15.6];
/** The largest clock of the town, over the roofs. */
const GREAT = { x: -38, y: -50, r: 45 };
/** Who has a watch: where they stand, how high the chin is, and the face, the coat and the legs of each. */
type Somebody = { x: number; chin: number; head: Head; coat: Cloth; legs: Cloth; skirt?: boolean; wide: number };

/** Wiki: somebody has asked what time it is. Five people have taken out five watches with the same movement, and bend over them. Behind them stands the largest clock in the world. */
export const whatTimeIsIt: MakeOwnPage = (look) => {
  const kit = woundUp(look);
  const { ink, light, tone, pick, cloths, plate, disc, street, shade, pale, near, behind, brass, brassDark, brassLight, white, metal, skins, head, arm, shoe, dark } = kit;
  const five: readonly Somebody[] = [
    { x: 64, chin: -56, wide: 14, coat: cloths.slate, legs: cloths.iron, head: { skin: skins.tan, hair: "bob", ink: pick("#c9c2c0", "#a9a3a6") } },
    { x: 95, chin: -50, wide: 12, coat: cloths.ruby, legs: cloths.plum, skirt: true, head: { skin: skins.brown, hair: "perm", ink: pick("#46322e", "#2e2324") } },
    { x: 127, chin: -61, wide: 13.4, coat: cloths.ochre, legs: cloths.slate, head: { skin: skins.warm, hair: "short", ink: pick("#8d5a3c", "#7c533d"), beard: pick("#9a6344", "#875a43") } },
    { x: 158, chin: -52, wide: 12.6, coat: cloths.green, legs: cloths.iron, skirt: true, head: { skin: skins.fair, hair: "bun", ink: pick("#e0b264", "#c39a5c"), glasses: brassDark } },
    { x: 190, chin: -58, wide: 13, coat: cloths.blue, legs: cloths.plum, head: { skin: skins.dark, hair: "crop", ink: pick("#3a2c2c", "#241c1e") } },
  ];
  const small: Head = { skin: skins.fair, hair: "short", ink: pick("#c8592c", "#b0573a") };
  const [freckle, satchel, satchelDark] = [pick("#c98358", "#a8704f"), pick("#a8714a", "#8a6048"), pick("#7d5236", "#664636")];

  /** The head of the child, `x` far to the side and `y` down: hair that no comb gets through, and freckles. */
  const redHead = (g: Pen, mood: Mood) => {
    const [x, y] = [3 * (mood.gaze?.[0] ?? 0), 1.7 * (mood.gaze?.[1] ?? 0)];
    fill(g, small.ink, "M-10 -4C-14.6 -6 -13.6 -10 -12 -11C-15 -13.6 -12.6 -17.4 -10.4 -17.4C-11.4 -21.6 -7 -23.6 -4.6 -21.8C-3.6 -25.6 1.4 -25.8 2.6 -22.4C5.6 -25 9.6 -22.4 9 -19C12.8 -19 14 -14.6 11.8 -12.4C14.4 -10.4 13.6 -5.6 10 -4Z");
    head(g, small, mood);
    fill(g, small.ink, `M-9.6 -7.4C-12 -12 -10 -19 -5 -20.4H5C10 -19 12 -12 9.6 -7.4Q8.6 -9.6 ${8.4 + x * 0.1} -11.6L${6 + x * 0.4} -10.6L${4.4 + x * 0.5} -13.6L${1.4 + x * 0.5} -11.4L${-1 + x * 0.5} -14L${-4 + x * 0.5} -11.2L${-6 + x * 0.4} -13.4Q-8.8 -10.6 -9.6 -7.4Z`);
    line(g, pick("#a4431f", "#8d432c"), 0.8, "M-6 -19.4Q-7.6 -17 -7 -14.6M0 -21.6Q-1.6 -19 -.6 -16.4M6 -19.6Q5 -17.4 6 -14.8");
    for (const side of [-1, 1]) for (const [dx, dy] of [[3.4, -5.2], [5.2, -5.8], [4.6, -4.2]] as const) oval(g, freckle, side * dx + x, dy + y, 0.5);
  };

  /** A watch at 0, 0: its glass to whoever holds it, and a little to us. `open` is how far the lid is up: it turns on its hinge at the top, from the glass over to the back. */
  const watch = (g: Pen, open: number) => {
    const { hour, minute } = townTime(look);
    const lies = Math.cos(Math.PI * open);
    if (lies < -0.02) {
      at(g, 0, -6.4, 0, 1, () => {
        g.scale(1, -lies);
        plate(g, brassDark, "M-6.6 .6C-7.4 -12 7.4 -12 6.6 .6Z", 0.7);
        fill(g, brassLight, "M-4.6 -1C-5 -9 5 -9 4.6 -1Z");
      });
    }
    disc(g, brass, 0, 0, 7.4, 0.8);
    disc(g, brass, 0, 8.2, 1.5, 0.6);
    oval(g, metal.enamel, 0, 0, 5.9);
    line(g, metal.ink, 1.1, `M${3 * Math.sin(hour)} ${-3 * Math.cos(hour)}L0 0L${4.7 * Math.sin(minute)} ${-4.7 * Math.cos(minute)}`);
    if (lies > 0.02) {
      at(g, 0, -7, 0, 1, () => {
        g.scale(1, lies);
        disc(g, brass, 0, 7, 7, 0.7);
        line(g, brassDark, 0.8, "M-3.6 7a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0");
      });
    }
  };
  /** One of the five from the shoes to the collar, `bends` from 0 to 1 over the hands. */
  const body = (g: Pen, { x, chin, coat, legs, skirt, wide }: Somebody) => {
    for (const side of [-1, 1]) {
      line(g, skirt ? legs.shade : legs.cloth, skirt ? 4.4 : 7.6, `M${x + side * 5} -22V-4.4`);
      shoe(g, dark, x + side * 4.6 - (side < 0 ? 0 : 1), 0, side);
    }
    const low = skirt ? -12 : -19;
    const flare = skirt ? 3.4 : 0;
    fill(g, coat.cloth, `M${x - wide - flare} ${low}C${x - wide - 0.6} -30 ${x - wide - 1.4} ${chin + 10} ${x - 6.6} ${chin + 1.4}H${x + 6.6}C${x + wide + 1.4} ${chin + 10} ${x + wide + 0.6} -30 ${x + wide + flare} ${low}Q${x} ${low + 2.6} ${x - wide - flare} ${low}Z`);
    line(g, coat.shade, 1.1, `M${x} ${chin + 12}V${low + 1}`);
    fill(g, white, `M${x - 4.4} ${chin + 1.6}H${x + 4.4}L${x} ${chin + 9}Z`);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const [x, wide, high] of [[-300, 54, 30], [-244, 50, 38], [-190, 52, 32], [-136, 50, 40], [44, 52, 34], [100, 50, 40], [214, 52, 36]] as const) fill(g, pale, `M${x - wide / 2} 0V${-high}L${x} ${-high - wide * 0.36}L${x + wide / 2} ${-high}V0Z`);
          // Larger than all of them together.
          fill(g, light ? tone(0.34, ink.SLATE) : near, `M${GREAT.x - GREAT.r - 6} 0V${GREAT.y}a${GREAT.r + 6} ${GREAT.r + 6} 0 0 1 ${2 * GREAT.r + 12} 0V0Z`);
          oval(g, light ? "#f6f8fc" : tone(0.42, [252, 226, 176]), GREAT.x, GREAT.y, GREAT.r);
          for (let i = 0; i < 60; i++) at(g, GREAT.x, GREAT.y, (i / 60) * TAU, 1, () => line(g, tone(light ? 0.72 : 0.5, light ? ink.SLATE : [26, 30, 50]), i % 5 ? 0.7 : 2.6, i % 5 ? "M0 -41.4V-43" : i % 15 ? "M0 -36V-42.4" : "M0 -33V-42.4"));
        }, [-330, 300]);
        street(g);
        shade(g, 126, -0.6, 84);
        for (const who of five) body(g, who);
        // The child has shoes, too.
        shade(g, 26, -0.6, 13);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => {
          // It has been right all the time.
          const { hour, minute, seconds } = townTime(look);
          const steel = tone(light ? 0.9 : 0.62, light ? ink.SLATE : [22, 26, 46]);
          for (const [turn, long, wide] of [[hour, 0.5, 4.4], [minute, 0.78, 3]] as const) at(g, GREAT.x, GREAT.y, turn, 1, () => line(g, steel, wide, `M0 7V${-GREAT.r * long}`));
          at(g, GREAT.x, GREAT.y, ((Math.floor(seconds) % 60) / 60) * TAU, 1, () => line(g, steel, 1, `M0 11V${-GREAT.r * 0.84}`));
          oval(g, steel, GREAT.x, GREAT.y, 3.6);
        }, [-330, 300]);

        // Who asks this time: first the one on the right, then the one on the left, then the child.
        const time = Math.floor(t / ROUND);
        const asks = momentOf(s, [ASKS], 1.5, 0.3);
        const asking = [4, 0, -1][time];

        /** How far out each watch is, and how far open. All of them are on time, but the third one is always a little later. */
        const outAt = (i: number) => (s < ROUND / 2 ? 1 - smooth((s - AWAY - (i % 2) * 0.12) / 0.8) : smooth((s - OUT - [0.1, 0.25, 0.5, 0, 0.2][i]) / 0.8));
        const openAt = (i: number) => (s < ROUND / 2 ? 1 - smooth((s - SHUT) / 0.24) : smooth((s - BENT + 0.3 - [0.1, 0.2, 0.5, 0, 0.15][i]) / 0.25));
        const nods = momentOf(s, [SHUT + 0.4], 1, 0.3) * Math.sin((s - SHUT - 0.4) * 9);

        // ── The child ──
        const cx = 26;
        const looksUp = momentOf(s, [17.4 - ROUND, 1.6, 9.6, 17.4], 3, 0.4);
        const childBob = 0.4 * often(12);
        // Out of school, with the satchel on its back.
        plate(g, satchel, `M${cx - 14} ${-33 + childBob}Q${cx - 14} ${-36 + childBob} ${cx - 11} ${-36 + childBob}H${cx + 11}Q${cx + 14} ${-36 + childBob} ${cx + 14} ${-33 + childBob}V-17H${cx - 14}Z`, 0.7);
        for (const side of [-1, 1]) {
          line(g, small.skin.shade, 3.8, `M${cx + side * 4} -14V-4.6`);
          line(g, white, 4.2, `M${cx + side * 4} -8V-4.6`);
          line(g, cloths.iron.cloth, 6.2, `M${cx + side * 4} -17V-13`);
          shoe(g, dark, cx + side * 3.6, 0, side);
        }
        fill(g, cloths.green.cloth, `M${cx - 9.4} -15C${cx - 9.6} -24 ${cx - 9} -32 ${cx - 5} ${-35 + childBob}H${cx + 5}C${cx + 9} -32 ${cx + 9.6} -24 ${cx + 9.4} -15Q${cx} -13.4 ${cx - 9.4} -15Z`);
        fill(g, white, `M${cx - 4.4} ${-35 + childBob}H${cx + 4.4}L${cx} ${-29 + childBob}Z`);
        for (const side of [-1, 1]) line(g, satchelDark, 2, `M${cx + side * 5.4} ${-34.6 + childBob}Q${cx + side * 7.4} -28 ${cx + side * 8.4} -20`);
        const childAsks = asking < 0 ? asks : 0;
        const hold: Place = mix([cx + 9.4, -18], [cx + 17, -31], Math.max(childAsks, 0.9 * momentOf(s, [5], 1.4, 0.4)));
        arm(g, cloths.green.shade, 4.6, small.skin, [cx + 7, -30], elbow([cx + 7, -30], hold, 7, [0.6, 1]), hold);
        arm(g, cloths.green.shade, 4.6, small.skin, [cx - 7, -30], [cx - 11, -24], [cx - 9.4, -17.4]);
        at(g, cx, -36 + childBob, -0.12 * looksUp, 1.06, () => redHead(g, { gaze: mix([0.95, -0.4], [-0.95, -0.95], looksUp), open: blinks(t, 5.4), says: Math.max(0.35 * looksUp, 0.9 * childAsks), brows: 1.6 * looksUp }));

        // ── The five ──
        for (const [i, who] of five.entries()) {
          const [out, open] = [outAt(i), openAt(i)];
          const isAsking = asking === i ? asks : 0;
          const { x, chin, coat, wide } = who;
          const bob = 0.35 * often(13, i * 1.7);
          const reading = out;
          const at_: Place = [x + (i === 0 ? 3 : i === 4 ? -3 : 0), chin + 19.4 + bob];
          const pocket: Place = [x + 7, chin + 27];
          const held = mix(pocket, at_, out);
          // Chain and watch, and the two hands.
          line(g, brass, 1, `M${x - 7} ${chin + 22}Q${(x - 7 + held[0]) / 2} ${Math.max(chin + 29, held[1] + 9)} ${held[0]} ${held[1] + 9}`);
          if (out > 0.04) {
            g.save();
            g.globalAlpha *= smooth(out * 5);
            at(g, ...held, 0, 0.96, () => watch(g, open));
            g.restore();
          }
          const right: Place = mix([x + wide + 1, chin + 28], [held[0] + 7, held[1] + 3], smooth(out * 1.4));
          const asksWith: Place = [x + (i === 4 ? -1 : 1) * (wide + 6), chin + 13];
          const left = mix(mix([x - wide - 1, chin + 28], [held[0] - 7, held[1] + 3], out), asksWith, i === 4 ? isAsking : 0);
          const rightHand = mix(right, asksWith, i === 4 ? 0 : isAsking);
          for (const [side, hand] of [[-1, left], [1, rightHand]] as const) {
            const shoulder: Place = [x + side * (wide - 3.4), chin + 9];
            arm(g, coat.shade, 6, who.head.skin, shoulder, elbow(shoulder, hand, 10.6, [side, 0.8]), hand);
          }
          // Between two questions they have a little time to look about. Then all turn to whoever asks.
          const toAsker = i < asking || (i === asking && i === 0) ? 0.95 : -0.95;
          const about = waypoints([[0, 0, 0], [AWAY + 0.4, 0, 0], [AWAY + 1, i % 2 ? 0.6 : -0.6, -0.1], [AWAY + 2.6, i % 2 ? 0.6 : -0.6, -0.1], [AWAY + 3.2, i % 2 ? -0.5 : 0.6, 0], [ASKS, i % 2 ? -0.5 : 0.6, 0], [ASKS + 0.4, toAsker, 0.1], [OUT + 0.3, toAsker, 0.1], [OUT + 1, 0, 0], [ROUND, 0, 0]])(s);
          const mood: Mood = { gaze: mix(about, [i === 0 ? 0.3 : i === 4 ? -0.3 : 0, 1.4], reading), open: Math.min(blinks(t + i * 3.1, 8.6), 1 - 0.42 * reading), says: isAsking * (0.6 + 0.4 * Math.sin(s * 9)), brows: 0.9 * isAsking };
          at(g, x + (at_[0] - x) * 0.3 * reading, chin + bob + 4.6 * reading + 1.4 * nods, 0.05 * reading * (i < 2 ? 1 : i > 2 ? -1 : 0), 1.2, () => head(g, who.head, mood));
        }
      },
    },
  };
};
