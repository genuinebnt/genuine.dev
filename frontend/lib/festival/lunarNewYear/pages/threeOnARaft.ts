import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, eyes } from "../../small";
import { RIGHT } from "../../vista";
import { elbow } from "../../joints";
import { quietCourt } from "./quietCourt";

/** Who is where on the raft, the lamp at its bow, where it ends, and how high its deck lies over the water. */
const [LAMP, ROOSTER, MONKEY, GOAT, STERN, DECK] = [-37, -11, 41, 100, 144, -14];
/** So far to the left the water goes, and so high it stands behind the raft and before it. */
const [SHORE, BEHIND, BEFORE] = [-484, -10.5, -6.4];
/** The near bank comes round again after so much of it, once in a minute. */
const BANK = 420;
const ROUND = 20;
const between = (s: number, from: number, to: number, slow = 0.5) => smooth((s - from) / slow) * (1 - smooth((s - to) / slow));

/** Wiki: why the goat, the monkey and the rooster stand side by side among the twelve animals of the years. None of them could have crossed the river alone; so they built a raft. */
export const threeOnARaft: MakeOwnPage = (look) => {
  const { light } = look;
  const { pick, dark, dye, red, jade, lamp, burns, shed, silk, wood } = quietCourt(look);
  const { pale, near, window, behind } = farAway(look, { day: [84, 122, 130], night: [128, 172, 190] });
  const cane = pick("#c9a357", "#a98d58");

  /** The mountains are so far away that they stay where they are. */
  const mountains = (g: Pen) => fill(g, pale, "M-286 0 C-262 -14 -246 -26 -226 -46 C-212 -60 -200 -62 -188 -48 C-176 -34 -164 -56 -146 -74 C-134 -84 -122 -70 -110 -50 C-96 -30 -78 -16 -50 0 Z M118 0 C138 -16 152 -34 170 -46 C184 -54 200 -34 236 0 Z");
  /** The bank they pass: a pavilion one has a good view from, some trees, a boat that lies there. Its left end goes on where its right end stops. */
  const bank = (g: Pen) => {
    fill(g, near, `M0 0 V-13 C30 -13 40 -18 62 -26 C84 -32 104 -30 122 -22 C142 -14 170 -13 200 -14 C240 -15 262 -20 290 -18 C330 -15 380 -13 ${BANK + 0.6} -13 V0 Z`);
    at(g, 88, -28.4, 0, 1, () => {
      fill(g, near, "M-13 0 h26 v-2.4 h-26 Z M-10 -1 v-13 h2 v13 Z M-1 -1 v-13 h2 v13 Z M8 -1 v-13 h2 v13 Z M-17.6 -13 C-11 -14 -6 -18 -3.4 -23 H3.4 C6 -18 11 -14 17.6 -13 L16.6 -11.4 H-16.6 Z M-1.2 -22 v-4.6 h2.4 v4.6 Z");
      if (burns) fill(g, window(lamp, 0.42), "M-7 -11 h5 v7 h-5 Z M2 -11 h5 v7 h-5 Z");
    });
    for (const [x, size] of [[36, 0.8], [226, 1], [246, 0.72], [334, 0.9]] as const) at(g, x, -13, 0, size, () => {
      line(g, near, 1.8, "M0 0 V-12");
      for (const [px, py, r] of [[0, -17, 7], [-5, -12, 5], [5, -12, 5]] as const) oval(g, near, px, py, r);
    });
  };
  const passing = (g: Pen, gone: number) => {
    for (let x = -330 + (((gone - 100) % BANK) + BANK) % BANK - BANK; x < RIGHT; x += BANK) at(g, x, 0, 0, 1, () => bank(g));
  };
  const across = (g: Pen, alpha: number) => {
    const ink = g.createLinearGradient(SHORE, 0, RIGHT, 0);
    for (const [share, much] of [[0, 0], [0.4, 0.7], [0.85, 1], [1, 0.5]] as const) ink.addColorStop(share, `rgba(${light ? "126,168,190" : "74,108,140"},${alpha * much})`);
    return ink;
  };
  /** The river from a height `y` down, its small waves a little further on at every `turn`. */
  const river = (g: Pen, y: number, alpha: number, turn: number) => {
    g.fillStyle = across(g, alpha);
    g.beginPath();
    g.moveTo(SHORE, 1);
    for (let x = SHORE; x <= RIGHT; x += 6) g.lineTo(x, y + 0.7 * Math.sin(x / 9 - turn) + 0.4 * Math.sin(x / 23 - turn * 0.5));
    g.lineTo(RIGHT, 1);
    g.fill();
  };
  const raft = (g: Pen) => {
    line(g, pick("#8f7038", "#77633f"), 5, `M-40 ${DECK + 5.4} H${STERN - 3}`);
    line(g, cane, 4.6, `M-43 ${DECK + 2.4} H${STERN}`);
    line(g, pick("#e3c37c", "#c0a46c"), 1, `M-42 ${DECK + 1} H${STERN - 1}`);
    for (const x of [-32, 6, 48, 90, 130]) line(g, pick("#7a4f35", "#694a3c"), 2.2, `M${x} ${DECK + 0.4} v7`);
  };
  /** It is the first evening of the year: a red lantern hangs at the bow. */
  const lantern = (g: Pen, swings: number) => {
    line(g, wood, 1.8, `M${LAMP + 2} ${DECK} C${LAMP + 2} -36 ${LAMP + 1} -52 ${LAMP - 9} -54`);
    at(g, LAMP - 9, -54, swings, 1, () => {
      line(g, wood, 0.8, "M0 0 V6");
      silk(g, 0, 14, 0.86);
    });
  };
  /** The rooster at the bow, who looks to the left. `looks` is its wing over its eyes, `calls` how far it stretches and crows, `flaps` how it keeps its feet. */
  const rooster = (g: Pen, calls: number, flaps: number, beats: number, sways: number, open: number) => {
    const [coat, wing, neck, beak] = [pick("#c56a3c", "#b0633f"), pick("#a4532d", "#8f4e33"), pick("#eeb04e", "#d9a451"), pick("#e6a23c", "#d3963f")];
    g.scale(-1, 1);
    line(g, beak, 2, "M-3 -9 V-.6 M5 -9 V-.6 M-6 -.3 H1 M2 -.3 H9");
    at(g, 0, -12, -0.16 * calls + 0.12 * flaps * Math.sin(beats * 9), 1, () => {
      at(g, -9, 0, sways * 0.05 + 0.1 * calls, 1, () => {
        fill(g, dye(jade), "M0 -2 C-9 -5 -15 -13 -12 -25 C-21 -19 -24 -4 -14 6 C-8 10 -1 6 0 -2 Z");
        fill(g, pick("#4f7f9a", "#5684a4"), "M1 -3 C-6 -9 -8 -19 -2 -29 C-12 -27 -18 -14 -12 -4 C-8 2 -2 3 1 -3 Z");
        fill(g, dye(red), "M0 1 C-8 3 -17 0 -24 -9 C-24 2 -17 9 -8 7 C-3 6 0 5 0 1 Z");
      });
      fill(g, coat, "M-12 -3 C-15 -12 -8 -21 2 -22 C12 -21 16 -12 13 -2 C10 5 -8 5 -12 -3 Z");
      at(g, 4, -16, -0.2 * calls, 1, () => {
        fill(g, dye(red), "M-4 -20 C-7 -25 -2.4 -28 -.4 -24.6 C.4 -29 5 -29 5.2 -24.6 C7.6 -27.6 11 -25 8.6 -20 Z");
        fill(g, neck, "M-6 -16 C-6 -21 -2 -23 2.6 -23 C7.6 -23 11 -19.6 11 -15.6 C11 -11 9 -9 9.4 -3 C9.6 1 11 3 11 6 L7 3.6 L4 7 L.4 3.4 L-4 6 L-5.6 2 L-10 3 C-6.6 -3 -6 -10 -6 -16 Z");
        fill(g, dye(red), "M9.4 -12 C12.4 -11 13 -5 10.4 -4 C8 -4.6 7.6 -9 9.4 -12 Z");
        fill(g, beak, `M10 -17.6 L18.4 ${-14.4 - 2.6 * calls} L10 -13.6 Z M10 -14.4 L17 ${-13 + 2.4 * calls} L10 -11.6 Z`);
        eyes(g, [[5, -16.4]], 1.8, open, dark);
      });
      // The wing: over its eyes, out in front, or up and down.
      const lifts = 1 - calls;
      at(g, -2, -14, (-1.32 * lifts - 0.34 * calls) * (1 - flaps) + flaps * (-0.5 + 0.8 * Math.sin(beats * 14)), 1, () => {
        g.scale(1, 0.7 + 0.3 * flaps);
        fill(g, wing, "M-4 -3 C2 -8 12 -7 19 -3.6 C23 -2 25 .4 25.6 2.4 C22 2.6 20.6 2 19.4 1.6 C19.6 3.6 18.6 4.8 17.4 5 C15.6 4.6 14.6 4 13.6 3.4 C9 7 -3 7 -4 -3 Z");
      });
    });
  };
  /** Half an arm of the monkey, who keeps to the measure of people. */
  const HALF_ARM = 11.6;
  /** The monkey, 52 high, both hands on the pole. The pole leans by `slant`, its `foot` stands in the water before the raft. */
  const monkey = (g: Pen, slant: number, lean: number, gaze: readonly [number, number], open: number, wide: number, foot: readonly [number, number]) => {
    const [fur, dim, skin] = [pick("#a9714a", "#97694b"), pick("#875637", "#74503d"), pick("#f5d3b0", "#dfba9a")];
    line(g, dim, 3.2, "M3 -10 C14 -3 24 -8 22 -18 C21 -23 15 -22 16 -18");
    fill(g, fur, "M-7 -13 L-7.6 -2 H-2.6 L-.4 -9 L2.4 -2 H7.4 L6.4 -13 Z");
    fill(g, skin, "M-10.6 .8 C-10.6 -3 -4 -3.4 -2.4 -1.6 V.8 Z M0 .8 C0 -3 6.6 -3.4 8.2 -1.6 V.8 Z");
    at(g, 0, -12, lean, 1, () => at(g, 0, 12, 0, 1, () => {
      fill(g, fur, "M-8.6 -12 C-10.6 -21 -6 -30 0 -30 C6 -30 10.6 -21 8.6 -12 C6 -7 -6 -7 -8.6 -12 Z");
      fill(g, skin, "M-6.6 -12.6 C-7.8 -19 -5.4 -24 -1.6 -24 C2.4 -24 4.6 -19 3.6 -12.6 C1.6 -9.6 -4.4 -9.6 -6.6 -12.6 Z");
      at(g, -1, -38, -0.04, 1, () => {
        for (const side of [-1, 1]) {
          oval(g, fur, side * 11.4 + 1, 0, 4.4, 4.8);
          oval(g, skin, side * 11.4 + 1, 0.2, 2.6, 3);
        }
        fill(g, fur, "M-11.6 0 C-12 -8.6 -7 -12.6 -1.6 -12.2 L0 -15 L1.8 -12.2 C7 -12.6 12 -8.6 11.6 0 C11.2 8 6 11.2 0 11.2 C-6 11.2 -11.2 8 -11.6 0 Z");
        at(g, gaze[0] * 1.6, gaze[1], 0, 1, () => {
          fill(g, skin, "M0 -4.6 C-2 -8 -8.6 -7.6 -8.8 -1.6 C-8.8 1.6 -7.6 2.6 -7.4 5 C-7 9 -3.6 10.4 0 10.4 C3.6 10.4 7 9 7.4 5 C7.6 2.6 8.8 1.6 8.8 -1.6 C8.6 -7.6 2 -8 0 -4.6 Z");
          line(g, dark, 0.9, "M-1.2 2.2 v.1 M1.2 2.2 v.1");
          if (wide > 0.1) oval(g, pick("#b2544a", "#93453f"), 0, 6.2, 1.7, 1 + 1.3 * wide);
          else line(g, dark, 0.9, "M-3.4 5.2 Q0 8.4 3.4 5.2");
          eyes(g, [[-4.2 + gaze[0], -1.4], [4.2 + gaze[0], -1.4]], 1.8 + 0.3 * wide, open, dark);
        });
      });
    }));
    const on = (far: number) => [foot[0] + Math.sin(slant) * far, foot[1] - Math.cos(slant) * far] as const;
    line(g, cane, 2.2, `M${on(0).join(" ")} L${on(80).join(" ")}`);
    line(g, pick("#8f7038", "#77633f"), 0.9, [16, 52, 68].map((far) => `M${on(far)[0] - 1.3} ${on(far)[1]} h2.6`).join(" "));
    for (const [sx, sy, far] of [[3, -25, 31], [-6, -26, 43]] as const) {
      const [shoulder, hand] = [[sx + lean * 14, sy], on(far)] as const;
      const arm = `M${shoulder.join(" ")} L${elbow(shoulder, hand, HALF_ARM, [0, 1]).join(" ")} L${hand.join(" ")}`;
      line(g, dim, 5.8, arm);
      line(g, fur, 4.4, arm);
      oval(g, skin, ...hand, 3, 2.9);
    }
  };
  /** The goat at the stern looks to the left as well. It stands with all its feet on the raft, and with one hind leg it `kicks` out behind, from 0 to 1, so that the raft gets on. */
  const goat = (g: Pen, kicks: number, nods: number, open: number, proud: number) => {
    const [fleece, shade, face, horn] = [pick("#fff8ea", "#e9e0d1"), pick("#e8dac4", "#bcb09d"), pick("#f0dcc2", "#d6c3ab"), pick("#a98a68", "#9c8264")];
    const edge = pick("rgba(130,104,86,.5)", "rgba(40,30,36,.3)");
    at(g, 19, -12, -1.05 * kicks, 1, () => {
      if (light) line(g, edge, 5, "M0 2 V10.6");
      line(g, face, 4, "M0 0 V11");
      line(g, horn, 3, "M-1 12 h2");
    });
    line(g, face, 4, "M-10 -10 V-1 M-4 -9 V-1 M13 -9 V-1");
    line(g, horn, 3, "M-11 0 h2 M-5 0 h2 M12 0 h2");
    const coat = "M-16 -16 C-18 -26 -9 -30 -2 -28 C2 -32 9 -32 13 -29 C20 -31 27 -25 25 -19 C28 -13 23 -7 17 -8 C12 -4.6 6 -5 3 -7 C-2 -4 -8 -5 -10 -8 C-15 -8 -18 -12 -16 -16 Z";
    fill(g, fleece, `${coat} M24 -25 q6 -4 5 2 q-1 3 -4 3`);
    if (light) line(g, edge, 0.6, `${coat} M24 -25 q6 -4 5 2 q-1 3 -4 3`);
    line(g, shade, 1.3, "M2 -20 q4 -3 5.6 1 q0 3 -3 2.6 M13 -20 q4 -3 5.6 1 q0 3 -3 2.6");
    at(g, -12, -25, 0.05 * nods + 0.16 * proud, 1.08, () => {
      fill(g, fleece, "M-6 2 C-8 -5 -4 -12 2 -12 C10 -11 12 0 9 8 L-3 9 Z");
      line(g, dye(red), 4.4, "M-5.4 1.6 Q1 6.6 10 2.6");
      line(g, dye(red, 0.86), 3.8, "M6 4 Q9 9 7.4 14");
      line(g, horn, 3.2, "M2 -17 C6 -26 17 -25 16 -16 C15 -11 9.6 -13 11.4 -16.6");
      fill(g, shade, "M4 -12 C10 -14 14.6 -12 17 -8 C12.6 -6 7 -6.4 4 -8 Z");
      fill(g, face, "M5.6 -12 C5 -18 -2 -20.6 -7 -18.6 C-12 -15 -17 -9 -19 -4.6 C-19.6 -1 -16 .6 -12.6 -.4 C-6 -1.4 5 -3.4 5.6 -12 Z");
      line(g, fleece, 2.8, "M-11.6 0 Q-10.6 4.6 -12.6 8.6");
      if (light) line(g, edge, 0.5, "M-13.2 .4 Q-12.4 5 -14 8.4 M-10.2 .2 Q-9 5 -11 8.8");
      line(g, dark, 0.8, `M-18.4 -3 Q-15 ${-2 + proud} -12.4 ${-4.4 - proud} M-17.8 -6.2 l1.2 .6`);
      oval(g, pick("rgba(226,110,90,.34)", "rgba(210,100,86,.3)"), -6.4, -6.8, 2, 1.4);
      fill(g, fleece, "M-8 -17 C-6 -23 3 -22.6 4.6 -17 C1 -14.6 -4 -14.4 -8 -17 Z");
      eyes(g, [[-6, -11.6]], 1.8, open, dark);
    });
  };

  return {
    beside: {
      view: (g) => behind(g, () => mountains(g)),
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        const s = t % ROUND;
        behind(g, () => passing(g, BANK * (t / 60)));
        // Mist draws along before the hills, one bank of it after the other.
        for (const i of [0, 1, 2]) {
          const goes = (t / 60 + i / 3) % 1;
          haze(g, -250 + 330 * goes, -18 - 5 * i, 62, 8, 0, light ? look.ground : near, 0.85 * Math.sin(goes * Math.PI));
        }
        river(g, BEHIND, light ? 0.5 : 0.55, beat * 14);

        // The rooster sees land and says so; the goat puts its back into it; and the rooster has to see how it stays up.
        const calls = between(s, 7, 9.8, 0.5);
        const heaves = between(s, 10.4, 10.9, 0.35);
        const jolts = between(s, 10.7, 12.6, 0.4);
        const gentle = Math.max(0, Math.sin(beat * 18)) ** 2 * (1 - between(s, 9.4, 12, 0.6));
        const kicks = Math.max(gentle * 0.6, heaves);
        const slide = -6 * between(s, 10.6, 13, 1.2);
        const rocks = 0.012 * Math.sin(beat * 13) + 0.05 * jolts * Math.sin((s - 10.7) * 5) * Math.exp(-(s - 10.7) * 0.7);

        // The pole is pushed along the raft, and on its way back to the front its end stays in the water.
        const stroke = (t / (60 / 9)) % 1;
        const pushes = stroke < 0.66 ? smooth(stroke / 0.66) : 1 - smooth((stroke - 0.66) / 0.34);
        const slant = -0.14 - 0.24 * pushes;
        const lifted = stroke < 0.66 ? 0 : 2.4 * Math.sin(((stroke - 0.66) / 0.34) * Math.PI);

        const floats = 0.8 * Math.sin(beat * 11);
        shed(g, LAMP - 9 + slide, -40, 48, 0.54 + 0.03 * Math.sin(beat * 33));
        at(g, 45 + slide, floats, rocks, 1, () => at(g, -45, 0, 0, 1, () => {
          at(g, GOAT, DECK, 0, 1.06, () => goat(g, kicks, Math.sin(beat * 18), blinks(t, 4), between(s, 11, 15, 0.6)));
          raft(g);
          lantern(g, 0.07 * Math.sin(beat * 16) + 0.3 * jolts * Math.sin(s * 6));
          at(g, ROOSTER, DECK - 3 * jolts * Math.abs(Math.sin(s * 7)), 0, 1, () => rooster(g, calls, jolts, s, Math.sin(beat * 14), blinks(t, 5.4)));
        }));
        // What the kick throws up behind them, and the wave that pushes them off.
        const [tail, since] = [STERN + 2 + slide, s - 10.7];
        for (let i = 0; i < 9; i++) {
          const age = (since - (i % 3) * 0.07) / (0.8 + (i % 4) * 0.12);
          if (age > 0 && age < 1) oval(g, pick("#9fc3d6", "#7fa4c2"), tail + (3 + i * 4.4) * age, -11 - (34 + ((i * 7) % 5) * 9) * age * (1 - age) * 2, (2.4 - (i % 3) * 0.4) * (1 - age * 0.6));
        }
        river(g, BEFORE, light ? 0.75 : 0.8, beat * 14 + 2);
        if (since > 0 && since < 3.4) {
          const k = since / 3.4;
          g.globalAlpha = smooth(k / 0.1) * (1 - k);
          fill(g, pick("#9fc3d6", "#6f94b4"), `M${tail - 6 + 60 * k} -5 q${8 + 10 * k} ${-10 * (1 - k)} ${22 + 12 * k} 0 Z`);
          g.globalAlpha = 1;
        }
        // The pole goes in in front of the raft; where it stands, there are rings.
        const pole = [-14 + 3 * pushes, 10.6 - lifted] as const;
        at(g, MONKEY + slide, DECK + floats, rocks, 1, () => monkey(g, slant, -0.06 - 0.24 * pushes, [-0.8 + 1.5 * between(s, 11.6, 14.4, 0.4), 0], blinks(t, 16), jolts, pole));
        for (const late of [0, 0.5]) {
          const k = (stroke + late) % 1;
          line(g, `rgba(${light ? "255,255,255" : "170,200,220"},${0.8 * Math.sin(k * Math.PI)})`, 0.8, `M${MONKEY + slide + pole[0] - 3 - 6 * k} ${DECK + 11} a${3 + 6 * k} ${0.9 + 1.1 * k} 0 1 0 ${6 + 12 * k} 0`);
        }

        for (let i = 0; i < 9; i++) {
          const goes = (t / 30 + i * 0.37) % 1;
          const x = -190 + i * 44 + 60 * goes;
          g.globalAlpha = Math.sin(goes * Math.PI) * (x < -150 ? 0.5 : 0.9);
          line(g, burns && Math.abs(x + 46) < 40 ? "#e7a963" : pick("#ffffff", "#8fb0cc"), 0.9, `M${x} ${-3.4 + (i % 3) * 1.3} h${6 + (i % 4) * 2}`);
        }
        g.globalAlpha = 1;
      },
    },
  };
};
