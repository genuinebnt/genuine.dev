import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { elbow } from "../../joints";
import { mix, people, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { quietCourt } from "./quietCourt";

/** Where the lettuce hangs, on a string from the tip of a pole; whoever holds the pole; and the basket on the ground with the next ones. */
const GREENS = { x: -40, y: -58 };
const [TIP, HOLDER, BASKET] = [[-40, -93] as Place, -103, -44];
/** On the pole hangs a lantern as well: this far down from the tip. */
const LANTERN: Place = [-69, -67];
/** One round of the dance, and the second of it at which the page opens: the leaves are just flying. */
const [ROUND, OPENS] = [20, 13];
/** In a round: it creeps up, looks, snaps, has it, spits the leaves out, is glad, and goes back; meanwhile the next one comes down. */
const [LOOKS, SNAPS, HAS, SPITS, CALMS, NEXT] = [5.6, 10.2, 10.75, 12.2, 17, 16.2];
/** Once in the minute the one behind has to have air: from here, so long. */
const [BREATHES, LONG] = [23.6, 4.6];
/** The leaves it spits out: how far each gets to the side and how high, and its turn. */
const LEAVES = [[-50, 26, 1], [-36, 38, 2.4], [-22, 44, 4], [-62, 14, 0.4], [-8, 40, 5.4], [-44, 48, 3.2], [-29, 20, 1.8]] as const;

/** The stalls of the fair: where each begins and how wide it is. */
const STALLS = [[-250, 54], [-186, 54]] as const;

/** Discover: the lion is after the lettuce with the red envelope in it. It spits the leaves out, so that everybody gets some of the luck, and keeps the envelope. */
export const lionDance: MakeOwnPage = (look) => {
  const { court, redPaper, pick, dark, dye, red, deep, gold, jade, gilt, lamp, burns, shed, silk: lantern, wood } = quietCourt(look);
  const { skins, head: headOf, arm } = people(pick);
  const { pale, near, hint, window, behind } = farAway(look, { day: [140, 112, 96], night: [190, 160, 158] });
  const [silk, shade] = [dye(red), dye(deep)];
  const [white, edge] = [pick("#ffffff", "#ece6de"), pick("#d9b9a0", "#a98e80")];
  const [green, greenDark] = [pick("#8fbf5c", "#76a052"), pick("#5f9447", "#51783f")];

  /** White fur: one tuft beside the other. */
  const fur = (g: Pen, tufts: readonly (readonly [x: number, y: number, r: number])[]) => {
    for (const [x, y, r] of tufts) oval(g, edge, x, y, r + 0.5);
    for (const [x, y, r] of tufts) oval(g, white, x, y, r);
  };
  /** The red envelope, hung or held at the middle of its upper edge. */
  const envelope = (g: Pen) => {
    fill(g, silk, "M-5 0 H5 V14 H-5 Z");
    fill(g, shade, "M-5 0 H5 L0 4.4 Z");
    oval(g, gilt, 0, 8.6, 2.1);
  };
  /** The string from the tip of the pole, its end `down` under the place where the lettuce hangs, with the lettuce or, once that is gone, without; `size` is how far the next one has come out of the basket. */
  const greens = (g: Pen, down: number, swing: number, size: number) => at(g, ...TIP, swing, 1, () => {
    const end = GREENS.y - TIP[1] + down;
    line(g, dye(red), 0.9, `M0 0 V${end - 8 * size}`);
    if (!size) return;
    at(g, 0, end, 0, 1.12 * size, () => {
      fill(g, greenDark, "M-9 0 C-14 -7 -6 -11 0 -9 C6 -11 14 -7 9 0 C13 7 6 12 0 10 C-6 12 -13 7 -9 0 Z");
      fill(g, green, "M-6.4 -1 C-10 -7 -3 -9.4 0 -7 C3 -9.4 10 -7 6.4 -1 C10 5 4 9 0 7 C-4 9 -10 5 -6.4 -1 Z");
      line(g, pick("#e3f0c0", "#c0d49a"), 1, "M0 7 V-4 M0 2 L-4 -2 M0 2 L4 -2");
      at(g, 1, 6, 0.1, 1, () => envelope(g));
    });
  });
  const basket = (g: Pen) => at(g, BASKET, 0, 0, 1, () => {
    for (const [x, r] of [[-5, 4.4], [4.6, 4.8]] as const) oval(g, x < 0 ? greenDark : green, x, -9, r, r * 0.86);
    fill(g, pick("#c9a063", "#a3835a"), "M-11 -8 H11 L8.6 1 H-8.6 Z");
    line(g, pick("#a37a42", "#82663f"), 1, "M-10.6 -7.4 H10.6 M-9.6 -3.4 H9.6");
  });
  /** Half an arm of whoever holds the pole. */
  const HALF_ARM = 13.4;
  /** Whoever holds the pole, 64 high, and `pulls` at the string, from 0 to 1 and back. */
  const holder = (g: Pen, pulls: number, laughs: number, looks: Place, open: number, breath: number) => {
    const along = (far: number): Place => [TIP[0] - 0.677 * far, TIP[1] + 0.736 * far];
    at(g, HOLDER, 0, 0.03, 1, () => {
      fill(g, pick("#4a4656", "#4c4a60"), "M-7 -22 H7 L6.4 -2 H1 L0 -14 L-1.2 -2 H-6.6 Z");
      fill(g, dark, "M-7.4 1 v-1.4 q.4 -2.4 3 -2.4 h2 q1.8 .2 2.2 3.8 Z M.6 1 v-1.4 q.4 -2.4 3 -2.4 h2 q3.4 .4 3.8 3.8 Z");
      fill(g, pick("#4b7f9a", "#4f7a92"), `M-10 -18 C${-11.4 - breath * 0.4} -30 -10 -42 -4 -45.4 H4 C10 -42 ${11.4 + breath * 0.4} -30 10 -18 Q0 -15.4 -10 -18 Z`);
      line(g, pick("#396579", "#3e6276"), 1, "M0 -45 V-17");
      at(g, 0.6, -46, 0.06, 1, () => headOf(g, { skin: skins.tan, hair: "short", ink: pick("#3a3038", "#4a4250") }, { gaze: looks, laughs, open }));
      line(g, dye(gold), 3.4, "M-4.6 -44.6 Q0 -42 5 -44.6");
    });
    // The pole goes past in front of the coat, so that one sees what both hands hold.
    line(g, pick("#b99a4c", "#a48c56"), 2.4, `M${TIP.join(" ")} L${along(104).join(" ")}`);
    at(g, ...LANTERN, 0.05 * breath, 1, () => {
      line(g, wood, 0.8, "M0 5 V-4");
      lantern(g, 0, 11, 0.72);
    });
    at(g, HOLDER, 0, 0.03, 1, () => {
      const on = ([x, y]: Place): Place => [x - HOLDER, y];
      const [far, near] = [on(along(62 - 5 * pulls)), on(along(84 + 4 * pulls))];
      arm(g, pick("#5c92ae", "#5e8aa3"), 6, skins.tan, [6, -40], elbow([6, -40], far, HALF_ARM, [0.4, 1]), far);
      arm(g, pick("#5c92ae", "#5e8aa3"), 6.2, skins.tan, [-6, -40], elbow([-6, -40], near, HALF_ARM, [-0.6, 1]), near);
    });
  };
  const trainer = (g: Pen, x: number, y: number, isUndone: boolean, lace: number) => at(g, x, y, 0, 1.12, () => {
    fill(g, pick("#4a78a8", "#5d86ad"), "M-6.4 0 C-6.6 -3 -3 -4 -1 -5 H4.4 V0 Z");
    line(g, pick("#ffffff", "#e3e6ee"), 1.8, "M-6 .2 H4.2");
    line(g, pick("#ffffff", "#e3e6ee"), 0.9, "M-2.8 -3.6 l1.4 1.5 M-.8 -4.6 l1.4 1.5");
    if (isUndone) line(g, pick("#ffffff", "#e3e6ee"), 0.9, `M-3 -3.4 C-7 -5 -8 ${-2 + lace} -10.6 ${0.4 - Math.max(0, lace)} M-3 -3.4 C-5 -1.4 -7.4 -2.4 -8 .8`);
  });
  /** A leg in fringed trousers: from the hip under the cloth to the foot at x, y. The one behind has come in ordinary trainers, and the `lace` of one is undone. Who `stands` up under the cloth shows more of it: the knee is higher, and one sees the whole shin. */
  const leg = (g: Pen, hip: number, x: number, y: number, shoe?: "tied" | "undone", lace = 0, stands = 0) => {
    const knee = (hip + x) / 2 - 3 + y * 0.3;
    line(g, silk, 7.6, `M${hip} ${-20 - 4 * stands} L${by(knee, (hip + x) / 2 - 4.4, stands)} ${-11 + y * 0.8 - 4.6 * stands} L${x + 1} ${-4.6 + y}`);
    fur(g, [[x - 2, -5.6 + y, 2.1], [x + 1, -5 + y, 2.1], [x + 4, -5.6 + y, 2.1]]);
    if (shoe) return trainer(g, x, y, shoe === "undone", lace);
    fill(g, dye(gold), `M${x - 7} ${y + 0.6} C${x - 7} ${y - 3.6} ${x - 2} ${y - 4} ${x - 1} ${y - 4.4} H${x + 4.4} V${y + 0.6} Z`);
    line(g, white, 1.2, `M${x - 6.6} ${y + 0.4} H${x + 4}`);
  };
  const by = (from: number, to: number, k: number) => from + (to - from) * k;
  /** The edge of the cloth from the head, whose neck is at `x`, to the tail, `u` from 0 to 1. `lifts` is how far it is up over the one behind. */
  const edgeAt = (x: number, lifts: number, u: number): Place => {
    const [front, tail]: [Place, Place] = [[by(62, 41, lifts), by(-16, -19, lifts)], [by(101, 103, lifts), by(-17, -24, lifts)]];
    if (u < 0.4) {
      const k = u / 0.4;
      return [(1 - k) ** 2 * (x + 8) + 2 * k * (1 - k) * by(40, 32, lifts) + k * k * front[0], (1 - k) ** 2 * -15 + 2 * k * (1 - k) * -20 + k * k * front[1]];
    }
    const k = (u - 0.4) / 0.6;
    const on = (i: 0 | 1, c: number, d: number) => (1 - k) ** 3 * front[i] + 3 * k * (1 - k) ** 2 * c + 3 * k * k * (1 - k) * d + k ** 3 * tail[i];
    return [on(0, by(74, 38, lifts), by(87, 102, lifts)), on(1, by(-14, -64, lifts), by(-14.3, -58, lifts))];
  };
  const SHARES = Array.from({ length: 41 }, (_, i) => i / 40);
  /** The other side of the cloth, which one sees when this one is up, with its own white edge. */
  const inside = (g: Pen, x: number, lifts: number) => {
    const behindIt = SHARES.filter((u) => u >= 0.4).map((u) => edgeAt(x, lifts, u));
    const [from, to] = [behindIt[0][0], behindIt[behindIt.length - 1][0]];
    fill(g, pick("#8c3230", "#6c2c2d"), `M${behindIt.map((spot) => spot.join(" ")).join(" L")} L${to} -17 H${from} Z`);
    fur(g, Array.from({ length: 12 }, (_, i) => [from + 2 + (i * (to - from - 4)) / 11, -17 + (i % 2) * 0.7, 2.4] as const));
  };
  /** Half an arm of the one behind. */
  const HALF_SLEEVE = 10;
  const [shirt, shirtLight, shirtDark] = [pick("#4a78a8", "#5d86ad"), pick("#6b9ac6", "#7a9fc2"), pick("#38597c", "#4a6c90")];
  const sleeve = (g: Pen, shoulder: Place, hand: Place, to: Place) => {
    const joint = elbow(shoulder, hand, HALF_SLEEVE, to);
    arm(g, shirtDark, 6.4, skins.fair, shoulder, joint, hand);
    arm(g, shirtLight, 5, skins.fair, shoulder, joint, hand);
  };
  /** The one behind, who holds the cloth up with one hand and has air at last: on both feet, bent forward from the hip, the other hand on the knee. */
  const underIt = (g: Pen, hem: Place, puffs: number) => {
    sleeve(g, [78, -35], hem, [1, 0.3]);
    line(g, shirt, 13.6, "M84.4 -25 L76.6 -29.6");
    line(g, skins.fair.shade, 5.4, "M73.4 -31.6 L70.4 -34");
    at(g, 69.6, -33.4 - 0.5 * puffs, -0.06, 0.88, () => {
      headOf(g, { skin: { ...skins.fair, blush: pick("rgba(224,70,60,.6)", "rgba(210,70,60,.55)") }, hair: "crop", ink: pick("#4a3a3c", "#5a4a4e") }, { gaze: [-0.3, 0.1], laughs: 0.6 + 0.35 * puffs, isMerry: true, brows: 0.6 });
      fill(g, pick("#8fc0de", "#8fb4d0"), "M9.4 -15 q2.2 3 0 4 q-2.2 -1 0 -4 Z");
    });
  };
  /** The cloth over both of them, from the head to the tail. `back` is how high the one behind holds it, `lifts` how far its edge goes up there. */
  const cloth = (g: Pen, [x, y]: readonly [number, number], back: number, wag: number, lifts: number) => {
    at(g, 104, -35 - back - 2 * lifts, wag, 1, () => {
      line(g, silk, 5, "M-6 2 Q2 0 6 -8");
      fur(g, [[4, -8, 3], [8, -11, 3.4], [5, -14, 3.4], [9, -17, 2.8]]);
    });
    const top = `M${x} ${y - 14} C${x + 16} ${y - 22} 44 ${-46 - back * 0.4 - 7 * lifts} 60 ${-47 - back * 0.7 - 9 * lifts} C78 ${-52 - back - 9 * lifts} 98 ${-50 - back - 8 * lifts} 104 ${-34 - back - 2 * lifts}`;
    const hem = SHARES.map((u) => edgeAt(x, lifts, u)).reverse();
    const body = `${top} L${hem.map((spot) => spot.join(" ")).join(" L")} Z`;
    fill(g, silk, body);
    g.save();
    g.clip(new Path2D(body));
    // Scales of gold thread, larger where the back is.
    line(g, gilt, 1.1, [0, 1, 2].flatMap((row) => Array.from({ length: 9 }, (_, i) => `M${x + 12 + i * 11 + (row % 2) * 5.5} ${-42 + row * 9.4 - back * (0.5 + i * 0.05) - 9 * lifts * smooth(i / 4)} q5.5 8 11 0`)).join(" "));
    line(g, shade, 9 - 3 * lifts, `M${hem.map((spot) => spot.join(" ")).join(" L")}`);
    g.restore();
    line(g, gilt, 2.6, top);
    // One tuft beside the other, however long the edge is just now.
    const until = [0];
    for (let i = 1; i < hem.length; i++) until.push(until[i - 1] + Math.hypot(hem[i][0] - hem[i - 1][0], hem[i][1] - hem[i - 1][1]));
    fur(g, Array.from({ length: 19 }, (_, tuft) => {
      const goes = (until[until.length - 1] * tuft) / 18;
      const next = Math.max(1, until.findIndex((far) => far >= goes - 0.001));
      const [px, py] = mix(hem[next - 1], hem[next], (goes - until[next - 1]) / (until[next] - until[next - 1]));
      return [px, py - 0.4 + (tuft % 2) * 0.8, 3 + 0.8 * lifts] as const;
    }));
  };
  /** Its head, 46 wide, that looks to the left. `mouth` is how far it is open, `lids` how far the eyes, `ears` how much they beat, `up` whether it looks up, and `holds` how far the envelope hangs out of it. */
  const head = (g: Pen, { mouth, lids, ears, up, holds }: { mouth: number; lids: number; ears: number; up: number; holds: number }) => {
    const jaw = 5 + 12 * mouth;
    fill(g, shade, `M-19 3 H17 L15 ${jaw + 4} Q-2 ${jaw + 11} -17 ${jaw + 4} Z`);
    if (mouth > 0.15) fill(g, pick("#ee8f86", "#c97670"), `M-10 ${jaw + 4} Q-2 ${jaw - 5 * mouth} 7 ${jaw + 4} Q-2 ${jaw + 8} -10 ${jaw + 4} Z`);
    fill(g, silk, `M-19 ${jaw} Q-2 ${jaw + 9} 17 ${jaw} L15.4 ${jaw + 6} Q-2 ${jaw + 14} -17 ${jaw + 6} Z`);
    fur(g, Array.from({ length: 9 }, (_, i) => [-17 + i * 4, jaw + 7 + 3.6 * Math.sin((i / 8) * Math.PI), 2.7] as const));
    if (holds > 0) {
      g.save();
      g.clip(new Path2D(`M-30 ${jaw + 2} H30 V60 H-30 Z`));
      at(g, -5, jaw + 2 - 15 * (1 - holds), 0.12, 1.1, () => envelope(g));
      g.restore();
    }
    for (const side of [-1, 1]) at(g, side * 19 - 1, -13, side * (0.3 + 0.5 * ears), 1, () => {
      g.scale(side, 1);
      fill(g, silk, "M-3 4 C-3 -7 5 -13 12 -11 C13 -4 8 4 1 7 Z");
      fill(g, gilt, "M0 2 C0 -4 5 -8 9 -7.4 C9 -3 6 1 2 3 Z");
    });
    fur(g, Array.from({ length: 17 }, (_, i) => {
      const a = Math.PI * (0.93 + (1.14 * i) / 16);
      return [-1 + Math.cos(a) * 21, -4 + Math.sin(a) * 20, 3.3] as const;
    }));
    fill(g, silk, "M-21 4 C-24 -14 -14 -24 -1 -24 C12 -24 22 -14 19 4 Q14 8 8 5 Q-2 0 -12 5 Q-17 8 -21 4 Z");
    // A horn, a mirror that keeps bad luck off, and brows like flames.
    fill(g, gilt, "M-6 -22 C-6 -29 -2 -31 -3 -36 C4 -34 6 -28 4 -22 Z");
    oval(g, dye(jade), -3, -36, 2.7);
    fill(g, gilt, "M-2 -11 C-4 -16 -9 -16 -11 -19 C-13 -16 -18 -16 -19 -11 C-14 -14 -8 -13 -2 -8 C4 -13 10 -14 15 -11 C14 -16 9 -16 8 -19 C6 -16 0 -16 -2 -11 Z");
    oval(g, gilt, -2, -18, 3.6);
    oval(g, pick("#f3f6fa", "#dfe6ee"), -2, -18, 2.5);
    for (const x of [-11.6, 6.6]) {
      oval(g, gilt, x, -4, 7.4, 7.4);
      oval(g, "#ffffff", x, -4, 6.3, 6.3);
      oval(g, dark, x - 1.7, -4 - 1.8 * up, 3.5, 3.7);
      oval(g, "#ffffff", x - 0.6, -5.6 - 1.8 * up, 1.2, 1.2);
      if (lids < 0.98) {
        g.save();
        g.beginPath();
        g.arc(x, -4, 6.8, 0, TAU);
        g.clip();
        const y = -4 - 6.8 + 13.6 * (1 - lids);
        fill(g, silk, `M${x - 8} -13 H${x + 8} V${y} Q${x} ${y + 2.4} ${x - 8} ${y} Z`);
        g.restore();
        line(g, white, 2, `M${x - 6 * Math.sqrt(Math.max(0.1, 1 - ((y + 4) / 7) ** 2))} ${y + 0.6} Q${x} ${y + 3} ${x + 6 * Math.sqrt(Math.max(0.1, 1 - ((y + 4) / 7) ** 2))} ${y + 0.6}`);
      }
    }
    for (const x of [-18, 14]) oval(g, pick("#f3a35c", "#d68d50"), x, 3.4, 2.8);
    fill(g, dye(jade), "M-8 1.6 C-8 -3.4 4 -3.4 4 1.6 C4 5 -8 5 -8 1.6 Z");
    oval(g, dark, -4.6, 1.8, 1);
    oval(g, dark, 0.6, 1.8, 1);
    fur(g, Array.from({ length: 11 }, (_, i) => [-20 + i * 3.8, 6.2 - 2.6 * Math.sin((i / 10) * Math.PI), 2.4] as const));
  };

  /** The street of the fair: stalls, a high house, and lanterns on a string from its eaves. */
  const fair = (g: Pen) => {
    for (const [x, w, h] of [[178, 42, 62]] as const) {
      fill(g, pale, `M${x} 0 V${-h} h${w} V0 Z`);
      fill(g, near, `M${x - 7} ${-h + 1} q7 -3 11 -10 h${w - 8} q4 7 11 10 Z M${x - 5} ${-h * 0.5} h${w + 10} l-3 -4 h${-w - 4} Z M${x + w / 2 - 6} 0 v-22 h12 V0 Z`);
      fill(g, burns ? window(lamp, 0.4) : near, `M${x + 8} ${-h + 10} h9 v11 h-9 Z M${x + w - 17} ${-h + 10} h9 v11 h-9 Z`);
    }
    for (const [x, w] of STALLS) {
      fill(g, pale, `M${x + 3} 0 V-30 h2.4 V-13 H${x + w - 5.4} V-30 h2.4 V0 Z`);
      fill(g, near, `M${x} -13.6 h${w} v3 h${-w} Z`);
      const strip = w / 6;
      for (let i = 0; i < 6; i++) fill(g, i % 2 ? pale : near, `M${x + 3 + (i * (w - 6)) / 6} -39 h${(w - 6) / 6} L${x + (i + 1) * strip} -28 a${strip / 2} ${strip / 2} 0 0 1 ${-strip} 0 Z`);
      for (let i = 0; i < 5; i++) oval(g, near, x + w * (0.18 + 0.16 * i), -15.6, 3.4, 2.6);
    }
  };
  /** Where the string hangs at `share` of its way. */
  const onString = (share: number) => [118 + 60 * share, -62 - 3 * share + 30 * share * (1 - share)] as const;
  const string = (g: Pen, beat: number) => {
    line(g, near, 2, "M118 0 V-64");
    line(g, near, 1, `M${Array.from({ length: 13 }, (_, i) => onString(i / 12).join(" ")).join(" L")}`);
    for (let i = 0; i < 3; i++) at(g, ...onString((i + 0.7) / 3.4), 0.13 * Math.sin(beat * 9 - i * 0.8) + 0.05 * Math.sin(beat * 16 + i), 1, () => {
      oval(g, hint(red, 0.42), 0, 7.6, 6, 5);
      line(g, near, 1.4, "M0 0 V2.4 M-2.6 2.8 h5.2 M-2.6 12.6 h5.2 M0 13 v4");
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => fair(g));
        court(g, { end: "open" });
        basket(g);
        redPaper(g, 26, 90, 9);
        redPaper(g, -78, 30, 4);
      },
      moves: (g, t) => {
        const c = (t + OPENS) % ROUND;
        const near = smooth(c / LOOKS) * (1 - smooth((c - CALMS) / (ROUND - CALMS)));
        const looksUp = smooth((c - LOOKS) / 0.9) * (1 - smooth((c - HAS) / 0.6));
        const snap = smooth((c - SNAPS) / 0.5) * (1 - smooth((c - HAS - 0.3) / 1.1));
        const joy = smooth((c - SPITS) / 0.5) * (1 - smooth((c - CALMS + 0.6) / 1.2));
        const beat = (t / 60) * TAU;
        behind(g, () => string(g, beat));
        // While it creeps, its head goes from side to side, low over the ground.
        const creeps = (1 - joy) * (1 - looksUp) * (1 - snap);
        const sways = Math.sin(beat * 24);
        const shakes = Math.sin(beat * 66) * joy;
        const hops = Math.abs(Math.sin(beat * 33 + 1.1)) * joy;
        const place = [10 - 9 * near + sways * 2.4 * creeps - 30 * snap, -34 + 3 * creeps - 5 * looksUp - 13 * snap - 6 * joy - 5 * hops + shakes] as const;
        const back = 1 + sways * 1.4 * creeps + 5 * hops - 2 * snap;
        // The string goes down to the basket and comes up with the next one.
        const size = c < HAS ? 1 : smooth((c - NEXT + 0.5) / 0.5);
        const down = (36 + 11 * (1 - size)) * smooth((c - HAS - 2.6) / (NEXT - HAS - 3)) * (1 - smooth((c - NEXT) / 3));
        const pulls = momentOf(c, [NEXT], 2.6, 0.5) * (0.5 + 0.5 * Math.sin(c * 5));
        shed(g, LANTERN[0], LANTERN[1] + 14, 42, 0.5);
        holder(g, pulls, Math.max(joy, snap) * 0.9, [0.9, -0.2 + 0.5 * near], blinks(t, 8.4), Math.sin(beat * 15));
        greens(g, down, 0.03 * Math.sin(beat * 15) + 0.05 * momentOf(c, [HAS], 0.7, 0.4), size);
        const isOnItsWay = near > 0.01 && near < 0.99;
        const step = (phase: number) => (isOnItsWay ? Math.max(0, Math.sin(beat * 48 + phase)) * creeps * Math.min(1, near * 12, (1 - near) * 12) : 0);
        const lifts = smooth((t - BREATHES) / 0.6) * (1 - smooth((t - BREATHES - LONG) / 0.5));
        /** Where the one behind holds the edge, from its own feet. */
        const shifts = -4 * near;
        const held = edgeAt(place[0], lifts, 0.76);
        const hem: Place = [held[0] - shifts, held[1]];
        if (lifts > 0) {
          inside(g, place[0], lifts);
          at(g, shifts, 0, 0, 1, () => underIt(g, hem, 0.5 + 0.5 * Math.sin(t * 7)));
        }
        for (const [hip, x, phase] of [[88, 91, 0], [72, 70, Math.PI]] as const) leg(g, by(hip, 83 + shifts, lifts), x - 4 * near, -4 * step(phase) - 4 * hops, phase ? "tied" : "undone", Math.sin(beat * 48) * step(phase) * 3, lifts);
        for (const [hip, x, phase] of [[30, 33, Math.PI], [16, 14, 0]] as const) leg(g, hip - 6 * near - 7 * snap, x - 7 * near - 11 * snap, -4 * step(phase) - 7 * hops * (phase ? 0.6 : 1));
        if (lifts > 0) at(g, shifts, 0, 0, 1, () => sleeve(g, [81, -29.4], [73.4, by(-22, -16, smooth(lifts * 1.6))], [1, 0.2]));
        cloth(g, place, back, 0.24 * Math.sin(beat * 30) * (0.5 + 0.5 * joy) + 0.3 * shakes, lifts);
        if (lifts > 0) oval(g, skins.fair.skin, held[0], held[1], 3 * smooth(lifts * 3), 2.8 * smooth(lifts * 3));
        const chews = smooth((c - HAS - 0.4) / 0.3) * (1 - smooth((c - SPITS + 0.2) / 0.2));
        const spits = momentOf(c, [SPITS - 0.1], 1.3, 0.3);
        at(g, ...place, 0.1 * sways * creeps + 0.24 * looksUp - 0.16 * snap + 0.13 * shakes, 1, () => head(g, {
          mouth: 0.12 + 0.1 * creeps * (0.5 + 0.5 * sways) + 0.88 * momentOf(c, [SNAPS - 0.6], 0.6, 0.35) + 0.2 * chews * (0.5 + 0.5 * Math.sin(beat * 120)) + 0.8 * spits + joy * (1 - spits) * (0.3 + 0.2 * Math.sin(beat * 33)),
          lids: 1 - 0.9 * momentOf(c, [1.8, 2.5, 7, 7.6, 8.2, 11.5, 14.6, 16.2], 0.12, 0.16),
          ears: 0.3 * sways * (1 - joy) + joy * Math.sin(beat * 66 + 1),
          up: looksUp,
          holds: smooth((c - HAS) / 0.3) * (1 - smooth((c - CALMS - 0.4) / 1.2)),
        }));
        const flies = (c - SPITS) / 3.6;
        if (flies > 0 && flies < 1) for (const [aside, high, turn] of LEAVES) {
          const u = Math.min(1, flies * 1.25);
          g.globalAlpha = smooth(flies / 0.05) * (1 - smooth((flies - 0.84) / 0.16));
          at(g, -6 + aside * (1 - (1 - u) ** 2), Math.min(-1.4, -32 - high * 4 * u * (1 - u) + 31 * u * u), turn + u * 5, 1.15, () => {
            fill(g, green, "M-4.4 0 C-3 -3.6 3 -3.6 4.6 0 C3 2.4 -3 2.6 -4.4 0 Z");
            line(g, greenDark, 0.5, "M-4 0 H3");
          });
          g.globalAlpha = 1;
        }
      },
    },
  };
};
