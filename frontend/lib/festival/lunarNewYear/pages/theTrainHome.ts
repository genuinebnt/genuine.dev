import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks } from "../../small";
import { RIGHT } from "../../vista";
import { elbow } from "../../joints";
import { mix, people, type Place } from "../../people";
import { quietCourt } from "./quietCourt";
import { shapesOf } from "./signs";

/** The last carriage of the train, from end to end, and the middles of its three windows. */
const [TAIL, HEAD] = [-46, 134];
const [SLEEPER, GOOSE, NOSE] = [-13, 44, 101];
/** The upper and the lower edge of a window, and half its width. */
const [TOP, SILL, HALF] = [-59, -29, 22];
/** The country goes by in two layers. Each comes round again after so much of it, and in a minute the train has gone exactly that far; the sleepers of the track go fastest. */
const [HILLS, LAND, TRACK, SLEEPERS] = [300, 640, 880, 22];
const [FROM, SHORE] = [-330, -484];
const ROUND = 20;
/** What a finger draws on a pane that somebody has breathed on: two eyes, and a mouth. */
const MIST = [10, -46] as const;
const FACE: readonly Place[] = [[8, -48], [12, -48.2], ...Array.from({ length: 9 }, (_, i): Place => [7 + i * 0.75, -45.2 + 2.6 * Math.sin((i / 8) * Math.PI)])];
const between = (s: number, from: number, to: number, slow = 0.5) => smooth((s - from) / slow) * (1 - smooth((s - to) / slow));

/** Follow: the train home. All the country goes by, and in the windows are those who will be there tonight. */
export const theTrainHome: MakeOwnPage = (look) => {
  const { light } = look;
  const { pick, dark, dye, red, deep, gold, lamp, burns, glass } = quietCourt(look);
  const { skins, head } = people(pick);
  const { pale, near, hint, window, behind } = farAway(look, { day: [92, 112, 128], night: [138, 166, 200] });
  const [body, bodyDark, stripe, roof] = [pick("#42805f", "#3d6d55"), pick("#2f6248", "#2f5643"), pick("#ecc25a", "#d8ae58"), pick("#8791a0", "#626c7e")];
  const inside = glass("#fbf0da", "#ffd999");

  /** Draws something that repeats after `every` as often as it is needed, `gone` of it already past. */
  const passing = (g: Pen, every: number, gone: number, draw: () => void) => {
    for (let x = FROM - (((FROM + gone) % every) + every) % every; x < RIGHT; x += every) at(g, x, 0, 0, 1, draw);
  };
  const hills = (g: Pen) => fill(g, pale, "M0 0 V-14 C24 -18 38 -34 62 -46 C86 -56 104 -36 128 -26 C152 -18 166 -30 190 -32 C216 -32 232 -18 256 -15 C276 -13 288 -13 300.6 -14 V0 Z");
  const house = (g: Pen, x: number, size: number, isLit: boolean) => at(g, x, 0, 0, size, () => {
    fill(g, near, "M-15 0 V-17 H15 V0 Z M-20 -17 C-14 -18 -11 -22 -9 -27 H9 C11 -22 14 -18 20 -17 L19 -14.6 H-19 Z");
    if (isLit && burns) fill(g, window(lamp, 0.5), "M8 -12 h4.4 v4.4 h-4.4 Z");
  });
  /** Out here one house has its door open, and the light on. Somebody stands in it and has been looking down the line for a while. */
  const whereOneWaits = (g: Pen) => {
    fill(g, near, "M-24 0 V-24 H22 V0 Z M-31 -23.6 C-24 -25 -20 -30 -17 -37 H15 C18 -30 22 -25 29 -23.6 L27 -20.4 H-29 Z");
    fill(g, hint(red, 0.4), "M-10.6 -15 h2.4 v11 h-2.4 Z M6.2 -15 h2.4 v11 h-2.4 Z");
    fill(g, burns ? window(lamp, 0.86) : "rgba(252,252,253,.9)", "M-7 0 V-18 H5 V0 Z");
    fill(g, near, "M-4 0 C-4.4 -6 -3.6 -9.4 -1.4 -9.8 C1 -9.6 1.8 -6 1.4 0 Z M-3.4 -11.8 a2.2 2.4 0 1 0 4.4 0 a2.2 2.4 0 1 0 -4.4 0 Z M.2 -14 a1.2 1.2 0 1 0 2.4 0 a1.2 1.2 0 1 0 -2.4 0 Z");
  };
  const windmill = (g: Pen, x: number, size: number, turn: number) => at(g, x, -9, 0, size, () => {
    fill(g, near, "M-1.5 0 L-.8 -40 H.8 L1.5 0 Z");
    at(g, 0, -40, turn, 1, () => {
      for (const third of [0, 1, 2]) at(g, 0, 0, (third * TAU) / 3, 1, () => fill(g, near, "M-.8 0 C-1.8 -6 -1.4 -14 0 -20 C.8 -14 1 -6 .8 0 Z"));
      oval(g, near, 0, 0, 1.6);
    });
  });
  /** One round of the country: a village, an old pagoda on its hill, windmills of today, and the house where one waits. */
  const land = (g: Pen, beat: number) => {
    fill(g, near, "M0 0 V-8 C60 -11 110 -11 170 -8 C210 -8 230 -20 262 -23 C296 -24 312 -11 350 -8 C420 -5 480 -11 540 -10 C590 -9 610 -8 641 -8 V0 Z");
    for (const [x, size, isLit] of [[44, 1.1, true], [84, 1.3, false], [122, 1, true]] as const) at(g, 0, -6, 0, 1, () => house(g, x, size, isLit));
    at(g, 262, -21, 0, 0.9, () => {
      for (let i = 0; i < 5; i++) {
        const [y, w] = [-i * 11.4, 10 - i * 1.3];
        fill(g, near, `M${-w + 2} ${y} V${y - 9} H${w - 2} V${y} Z M${-w - 5} ${y - 8} C${-w - 1} ${y - 8.6} ${-w + 2} ${y - 10} ${-w + 3} ${y - 12.4} H${w - 3} C${w - 2} ${y - 10} ${w + 1} ${y - 8.6} ${w + 5} ${y - 8} L${w + 4} ${y - 6.6} H${-w - 4} Z`);
        if (burns && i % 2 === 0) fill(g, window(lamp, 0.5), `M-1.6 ${y - 5.6} h3.2 v4 h-3.2 Z`);
      }
      line(g, near, 1.4, "M0 -57 V-65");
    });
    for (const [x, size, ahead] of [[372, 1.3, 0], [398, 1, 0.9], [440, 1.16, 1.7]] as const) windmill(g, x, size, beat * 9 + ahead);
    at(g, 556, -8, 0, 1, () => whereOneWaits(g));
    at(g, 594, -7, 0, 1.1, () => {
      line(g, near, 1.8, "M0 0 C1 -8 -1 -14 0 -22");
      line(g, near, 1, "M0 -10 L-7 -20 M0 -14 L7 -24 M0 -20 L-4 -30 M0 -21 L4 -31 M-4 -16 L-10 -17 M4 -19.6 L10 -21");
    });
  };

  /** A window, the seat in it and whoever sits there, in the light of the carriage. */
  const windowAt = (g: Pen, x: number, who: () => void, onGlass?: () => void) => {
    const pane = `M${-HALF + 4} ${TOP} H${HALF - 4} Q${HALF} ${TOP} ${HALF} ${TOP + 4} V${SILL} H${-HALF} V${TOP + 4} Q${-HALF} ${TOP} ${-HALF + 4} ${TOP} Z`;
    at(g, x, 0, 0, 1, () => {
      fill(g, inside, pane);
      g.save();
      g.clip(new Path2D(pane));
      fill(g, pick("#7ba0b4", "#7e8f96"), `M-15 ${SILL} V-46 Q-15 -51 -10 -51 H10 Q15 -51 15 -46 V${SILL} Z`);
      // The little white curtains of the old carriages.
      fill(g, pick("#ffffff", "#f7e7cb"), `M${-HALF} ${TOP} h9 q-1 16 -5 24 h-4 Z M${HALF} ${TOP} h-9 q1 16 5 24 h4 Z`);
      who();
      onGlass?.();
      g.restore();
      line(g, stripe, 1.5, pane);
    });
  };
  const shoulders = (g: Pen, ink: string, y = -36) => fill(g, ink, `M-14 -24 C-14 ${y + 3} -9 ${y - 1} -3.4 ${y - 2} H3.4 C9 ${y - 1} 14 ${y + 3} 14 -24 Z`);

  const sleeper = (g: Pen, breath: number, nods: number) => {
    shoulders(g, pick("#5b6f96", "#5f7199"));
    at(g, -4 + 0.4 * nods, -37.4 + 0.6 * nods, -0.34 + 0.05 * nods, 0.94, () => {
      head(g, { skin: skins.tan, hair: "short", ink: pick("#3a3038", "#4a4250") }, { gaze: [-0.3, 0.2], open: 0, says: 0.5 + 0.5 * breath });
      line(g, dark, 1.1, "M-6.4 -7.8 q1.7 1.4 3.4 0 M1 -7.8 q1.7 1.4 3.4 0");
    });
  };
  /** She has a box with a ribbon on her knees, and what is in it would like to see something too. */
  const withGoose = (g: Pen, peeps: number, looks: number, laughs: number, open: number) => {
    at(g, 3, 0, 0, 1, () => shoulders(g, pick("#d8795c", "#c67258")));
    at(g, 8, -37.6, 0.03, 0.94, () => head(g, { skin: skins.warm, hair: "bun", ink: pick("#4a3630", "#5a4742"), glasses: pick("#7a4a44", "#6d4a48") }, { gaze: [-0.5 * peeps, 0.3 + 0.6 * peeps], laughs, open }));
    if (peeps > 0.02) at(g, -12, SILL + 14 - 23 * peeps, 0, 1, () => {
      line(g, pick("#ffffff", "#f3ead8"), 5, "M0 18 V-3");
      if (light) line(g, "rgba(84,98,130,.4)", 0.5, "M-2.6 18 V-3 M2.6 18 V-3");
      g.scale(looks, 1);
      oval(g, pick("#ffffff", "#f3ead8"), 0.4, -5, 4.2, 3.9);
      fill(g, pick("#ee9a3c", "#dd9040"), "M3.6 -7 C7 -6.4 9.6 -5 11 -3.6 C9 -2.6 6 -2.6 3.4 -3 Z");
      oval(g, dark, 1.6, -6, 0.9, 1);
    });
    fill(g, dye(red), `M-20 ${SILL + 1} v-8 h16 v8 Z`);
    line(g, dye(gold), 2, `M-12 ${SILL} v-7`);
    // The lid lies on its head, and goes up and down with it.
    at(g, -12, Math.min(SILL - 7, SILL + 5.8 - 23 * peeps), -0.12 * peeps, 1, () => {
      fill(g, dye(deep), "M-9 0 h18 v-2.6 h-18 Z");
      line(g, dye(gold), 2, "M0 -.6 v-1.2");
    });
  };
  /** Half an arm of the child, which would stand 52 high. */
  const HALF_ARM = 10;
  /** The child with its nose on the glass. Beside its face there is what it has breathed there, `mist` of it, and in that a finger draws `drawn` of a face that laughs. */
  const noseOnGlass = (g: Pen, gaze: Place, glad: number, open: number, mist: number, drawn: number) => {
    at(g, -5, 0, 0, 1, () => {
      shoulders(g, pick("#ecb24a", "#d9a551"), -33);
      at(g, 0, -33.4 - 1.4 * glad, 0.03 * gaze[0], 0.98, () => {
        head(g, { skin: skins.fair, hair: "bob", ink: pick("#4a3430", "#5a4540") }, { gaze, laughs: 0.9 * glad, open, brows: 0.8 * glad });
        oval(g, skins.fair.shade, 3 * gaze[0], -5.6 + 1.7 * gaze[1], 1.7, 1.2);
      });
    });
    if (mist > 0) {
      const breath = g.createRadialGradient(MIST[0], MIST[1], 1, MIST[0], MIST[1], 8);
      for (const [share, alpha] of [[0, 0.95], [0.6, 0.8], [1, 0]] as const) breath.addColorStop(share, `rgba(255,255,255,${alpha * mist})`);
      oval(g, breath, ...MIST, 8, 7);
    }
    const tip = FACE[Math.min(FACE.length - 1, Math.floor(drawn * FACE.length))];
    if (drawn > 0) {
      g.globalAlpha = smooth(mist * 2);
      line(g, pick("#c98f5c", "#b98352"), 1, [...FACE.slice(0, 2).filter((_, i) => drawn * FACE.length > i).map(([x, y]) => `M${x} ${y} h.1`), FACE.slice(2, Math.ceil(drawn * FACE.length)).map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ")].join(" "));
      g.globalAlpha = 1;
    }
    const draws = smooth(drawn * 8) * (1 - smooth((drawn - 0.94) / 0.06));
    const palm = mix([8.4, -36.4 - 3 * glad], [tip[0] + 1.6, tip[1] + 6.4], draws);
    for (const [[x, y], side] of [[[-18.4, -37 - 3 * glad], -1], [palm, 1]] as const) {
      // Its sleeves come up from behind the lower edge of the window.
      const [shoulder, wrist]: readonly [Place, Place] = [[-5 + side * 8.6, -29.6], [x - side * 0.3, y + 3]];
      line(g, pick("#d1962f", "#bd8a40"), 5, `M${shoulder.join(" ")} L${elbow(shoulder, wrist, HALF_ARM, [side * 0.4, 1]).join(" ")} L${wrist.join(" ")}`);
    }
    for (const [[x, y], side] of [[[-18.4, -37 - 3 * glad], -1], [palm, 1]] as const) at(g, x, y, side * 0.1 - 0.3 * draws * side, 1, () => {
      if (side > 0 && draws > 0.5) line(g, skins.fair.skin, 1.8, "M0 0 V-5.8");
      else line(g, skins.fair.skin, 1.7, "M-1.9 0 L-2.5 -4 M0 0 V-4.8 M1.9 0 L2.5 -4");
      oval(g, skins.fair.skin, 0, 0.6, 2.9, 2.7);
    });
  };

  const track = (g: Pen, gone: number) => {
    const across = (rgb: string, alpha: number) => {
      const ink = g.createLinearGradient(SHORE, 0, RIGHT, 0);
      for (const [share, much] of [[0, 0], [0.4, 0.7], [0.85, 1], [1, 0.5]] as const) ink.addColorStop(share, `rgba(${rgb},${alpha * much})`);
      return ink;
    };
    g.fillStyle = across(light ? "150,136,126" : "84,84,104", 0.8);
    for (let x = SHORE - (gone % SLEEPERS); x < RIGHT; x += SLEEPERS) g.fillRect(x, -1, 9, 2);
    g.fillStyle = across(light ? "112,116,130" : "128,138,166", 0.9);
    g.fillRect(SHORE, -2.4, RIGHT - SHORE, 1.4);
  };
  const wheels = (g: Pen, x: number, turn: number) => {
    fill(g, pick("#4a4656", "#454457"), `M${x - 17} -13 h34 l-3 6 h-28 Z`);
    for (const side of [-1, 1]) at(g, x + side * 9.6, -7.2, turn, 1, () => {
      oval(g, pick("#5d5b6e", "#595a70"), 0, 0, 4.9);
      line(g, pick("#a9adb8", "#8a90a4"), 0.9, "M-3 0 H3 M0 -3 V3");
    });
  };
  const carriage = (g: Pen) => {
    // The boxes under its floor.
    fill(g, pick("#4a4656", "#454457"), `M${TAIL + 47} -12 h32 v8 h-32 Z M${TAIL + 84} -12 h46 v9.4 h-46 Z`);
    fill(g, roof, `M${TAIL} -65 Q${TAIL + 1} -73 ${TAIL + 12} -73.4 H${HEAD - 12} Q${HEAD - 1} -73 ${HEAD} -65 Z`);
    fill(g, body, `M${TAIL} -66 H${HEAD} V-12 H${TAIL} Z`);
    fill(g, bodyDark, `M${TAIL} -18 H${HEAD} v6 H${TAIL} Z`);
    line(g, stripe, 1.8, `M${TAIL} -23 H${HEAD}`);
    fill(g, pick("#4a4656", "#454457"), `M${TAIL - 5} -58 h5 v42 h-5 Z M${HEAD} -58 h5 v42 h-5 Z M${HEAD} -11.4 h12 v2.6 h-12 Z`);
    oval(g, dye(red), TAIL + 4, -28, 1.9);
    // Red paper with the sign for good luck, between the windows.
    for (const x of [(SLEEPER + GOOSE) / 2, (GOOSE + NOSE) / 2]) at(g, x, -44, 0, 1, () => {
      fill(g, dye(red), "M0 -6 L6 0 L0 6 L-6 0 Z");
      at(g, 0, 0, 0, 0.062, () => {
        for (const path of shapesOf("luck")) fill(g, dye(gold), path);
      });
    });
  };

  return {
    beside: {
      view: () => {},
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        const gone = t / 60;
        const s = t % ROUND;
        behind(g, () => {
          passing(g, HILLS, HILLS * gone, () => hills(g));
          passing(g, LAND, LAND * gone + 452, () => land(g, beat));
        });
        track(g, TRACK * gone);

        const breath = Math.sin(beat * 13);
        const peeps = between(s, 6.6, 13.4, 0.7);
        const looks = Math.cos(smooth((s - 9.6) / 0.8) * Math.PI);
        // The child sees something go by, follows it, and looks for the next.
        const sight = (t * 0.4) % 1;
        const follows = sight < 0.78 ? 0.9 - 1.8 * (sight / 0.78) : -0.9 + 1.8 * smooth((sight - 0.78) / 0.22);
        const glad = between(s, 1.4, 5.4, 0.6);
        const rocks = 0.35 * Math.sin(beat * 44) + 0.25 * Math.sin(beat * 17);
        for (const x of [TAIL + 26, HEAD - 26]) wheels(g, x, beat * 28);
        carriage(g);
        // The carriage runs quietly. It is the heads that nod with every joint of the rails.
        const inIt = (draw: () => void) => () => at(g, 0, rocks, 0, 1, draw);
        windowAt(g, SLEEPER, inIt(() => sleeper(g, breath, Math.sin(beat * 17))));
        windowAt(g, GOOSE, inIt(() => withGoose(g, peeps, looks === 0 ? 0.01 : looks, between(s, 8, 14, 0.5) * 0.8, blinks(t, 4.6))));
        const mist = smooth((s - 6.2) / 1.2) * (1 - smooth((s - 14) / 3));
        const drawn = Math.min(1, Math.max(0, (s - 8.2) / 3.4));
        windowAt(g, NOSE, inIt(() => noseOnGlass(g, mix([follows, 0.2 - 0.5 * glad], [0.9, -0.5], between(s, 6, 11.8)), glad + between(s, 11.8, 14, 0.4) * 0.8, blinks(t, 15.4), mist, s < 17.4 ? drawn : 0)));
        if (!light) for (const x of [SLEEPER, GOOSE, NOSE]) haze(g, x, -0.6, 22, 2.4, 0, `rgb(${lamp})`, 0.34);
      },
    },
  };
};
