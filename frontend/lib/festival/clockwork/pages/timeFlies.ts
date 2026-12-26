import type { MakeOwnPage } from "../../costume";
import { along } from "../../ground";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Head, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { woundUp } from "./woundUp";

/** Three times a minute it sits down on the rim of the net, gets its breath back, and is off again. */
const ROUND = 20;
const [TIRED, SITS, LEAVES] = [8.6, 10.6, 16.4];
/** How high the rim is held on which it sits. */
const RIM = -52;
/** Two times the net comes down on nothing. */
const SWIPES = [2.2, 6] as const;

/** Glossary: what it means when time flies. An alarm clock with small tin wings, ringing, and after it somebody with a butterfly net and no breath left. */
export const timeFlies: MakeOwnPage = (look) => {
  const kit = woundUp(look);
  const { ink, light, tone, pick, wash, cloths, plate, disc, shade, dial, hands, faintly, pale, near, behind, veil, wood, woodDark, brass, brassDark, brassLight, steel, steelDark, white, metal, skins, head, arm, shoe, dark } = kit;
  const runner: Head = { skin: skins.warm, hair: "bob", ink: pick("#5b3a35", "#50383a") };
  const blade = wash([104, 146, 104], 0.92, 0.56);

  /** A wing of tin: three feathers on a hinge at 0, 0, `up` from -1 to 1. */
  const wing = (g: Pen, side: number, up: number, colour: string) => at(g, side * 11, -20, side * (-0.62 * up - 0.1), 1, () => {
    g.scale(side, 1);
    for (const [i, long] of [15, 19, 22].entries()) at(g, 0, 0, 0.42 - 0.36 * i, 1, () => {
      plate(g, colour, `M0 -2.6C${long * 0.5} -6 ${long} -4.4 ${long + 1} 0C${long * 0.8} 3 ${long * 0.4} 3 0 2.4Z`, 0.7);
      line(g, steelDark, 0.6, `M3 0H${long - 3}`);
    });
    disc(g, brass, 0, 0, 2.2, 0.6);
  });
  /** The alarm clock, 44 high with its bells, its feet at 0, 0. `rings` shakes the hammer. */
  const clock = (g: Pen, { left, right, rings, t }: { left: number; right: number; rings: number; t: number }) => {
    wing(g, -1, left, steel);
    line(g, brassDark, 2.2, "M-9 -4.6L-11.4 0M9 -4.6L11.4 0");
    for (const side of [-1, 1]) oval(g, brassDark, side * 11.6, 0, 1.9, 1.3);
    line(g, brassDark, 1.6, "M-6 -33.6L-8 -37M6 -33.6L8 -37M0 -34V-39");
    for (const side of [-1, 1]) at(g, side * 8.4, -36.6, side * 0.42, 1, () => {
      plate(g, brass, "M-6.6 1C-6.6 -6.6 6.6 -6.6 6.6 1Z", 0.7);
      line(g, brassLight, 0.9, "M-4.2 -1.4Q-3.4 -3.6 -1 -4");
    });
    at(g, 0, -37, 0.4 * rings * Math.sin((t / 60) * TAU * 420), 1, () => {
      line(g, steelDark, 1.2, "M0 0V-6");
      oval(g, steelDark, 0, -6.6, 2);
    });
    disc(g, cloths.ruby.cloth, 0, -19, 15.6, 0.9);
    dial(g, 0, -19, 12, brass);
    hands(g, 0, -19, 12);
    wing(g, 1, right, steel);
  };
  /** The net on its stick: the ring at 0, 0, and where the end of its bag is. */
  const net = (g: Pen, bag: Place) => {
    const [bx, by] = bag;
    fill(g, pick("rgba(206,216,232,.6)", "rgba(150,164,200,.3)"), `M-15 0C-14 ${by * 0.5} ${bx - 6} ${by} ${bx} ${by}C${bx + 6} ${by} 14 ${by * 0.5} 15 0Z`);
    line(g, pick("#93a2bc", "#8390ae"), 0.7, [-9, -3, 3, 9].map((x) => `M${x} 0Q${x * 0.9 + bx * 0.2} ${by * 0.6} ${bx + x * 0.34} ${by * 0.96}`).join("") + `M-14 ${by * 0.26}Q0 ${by * 0.36} 14 ${by * 0.26}M${-11 + bx * 0.3} ${by * 0.56}Q${bx * 0.5} ${by * 0.68} ${11 + bx * 0.3} ${by * 0.56}`);
    g.strokeStyle = kit.rim;
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(0, 0, 15.4, 4, 0, 0, TAU);
    g.stroke();
    g.strokeStyle = steel;
    g.lineWidth = 1.8;
    g.stroke();
  };
  /** A wind pump over there: a thin tower, its wheel `turn`ed. */
  const pump = (g: Pen, x: number, high: number, turn: number, colour: string) => {
    line(g, colour, 1.3, `M${x - 7} 0L${x - 1.4} ${-high}M${x + 7} 0L${x + 1.4} ${-high}M${x - 5} ${-high * 0.3}L${x + 3.4} ${-high * 0.52}M${x + 5} ${-high * 0.3}L${x - 3.4} ${-high * 0.52}`);
    for (let i = 0; i < 8; i++) at(g, x, -high, turn + (i / 8) * TAU, 1, () => fill(g, colour, "M-1 -3L-3 -13H3L1 -3Z"));
    fill(g, colour, `M${x + 3} ${-high - 1}H${x + 17}L${x + 21} ${-high - 5}V${-high + 5}L${x + 17} ${-high + 1}H${x + 3}Z`);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The wall of the town, and the gardens that lie before it.
          fill(g, pale, `M-330 0V-30H-296V-48h6v5h5v-5h6v5h5v-5h6V-30H-120V-40h5v4h5v-4h5v4h5v-4h5V-30H240V0Z`);
          for (const [x, wide] of [[-226, 30], [-160, 26], [-60, 34], [30, 28], [206, 30]] as const) fill(g, near, `M${x - wide / 2} 0V-13L${x} -23L${x + wide / 2} -13V0Z`);
          pump(g, -190, 54, 0.2, near);
          pump(g, 22, 46, 0.1, near);
        });
        veil(g, -80, -1, 210, 5, 0.7);
        fill(g, along(g, [134, 168, 126], light ? 0.7 : 0.4), "M-440 1C-300 -1.4 -200 -.6 -90 -2.2C0 -3 90 -2.6 240 -2V1Z");
        for (const [x, h] of [[-122, 6], [-64, 7], [-22, 6], [14, 8], [66, 6], [116, 7], [168, 8], [214, 7]] as const) line(g, blade, 1.3, `M${x} -1q-1 ${-h * 0.6} -3 ${-h}M${x + 1.6} -1q.6 ${-h * 0.7} .4 ${-h - 2}M${x + 3} -1q1.6 ${-h * 0.5} 3.6 ${-h + 1}`);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => pump(g, -106, 62, (t / 60) * TAU * 7, near));

        // ── Where everybody is ──
        const stands = smooth((s - TIRED) / 0.8) * (1 - smooth((s - LEAVES - 0.5) / 0.7));
        const runs = 1 - stands;
        const x = waypoints([[0, 92, 0], [2.4, 106, 0], [4.4, 82, 0], [6.4, 104, 0], [TIRED + 0.6, 96, 0], [LEAVES + 0.6, 96, 0], [ROUND, 92, 0]])(s)[0];
        const strides = (t / 60) * TAU * 105;
        const jump = 2.4 * Math.abs(Math.sin(strides)) * runs;
        const pants = stands * often(60);
        const swipe = momentOf(s, SWIPES, 0.7, 0.35);

        /** It goes in loops, always a hand's breadth from the net, and to sit down it comes in from above. */
        const flight = waypoints([
          [0, 180, -52], [1.2, 188, -38], [2.1, 194, -34], [2.6, 196, -53], [3.6, 180, -53], [4.8, 176, -40], [5.9, 190, -33], [6.4, 196, -53], [7.6, 192, -54], [8.8, 180, -54], [SITS - 0.3, 152, -54.6],
          [SITS, 152, RIM], [LEAVES, 152, RIM], [LEAVES + 0.9, 177, -54], [LEAVES + 2.2, 192, -46], [ROUND, 180, -52],
        ])(s);
        const isSitting = smooth((s - SITS + 0.2) / 0.3) * (1 - smooth((s - LEAVES) / 0.3));
        const flaps = often(180);
        const fly: Place = [flight[0], flight[1] + (1 - isSitting) * (2.4 * often(33) - 1.6 * flaps)];

        // ── The one who runs ──
        shade(g, x, -0.8, 17 - 3 * jump);
        const lean = 0.2 * runs;
        const hip: Place = [x, -27 - jump];
        const leg = (late: number, colour: string) => {
          const a = strides + late;
          const running: Place = [x + 13 * Math.cos(a), -Math.max(0, 11 * Math.sin(a)) - jump * 0.4];
          const foot = mix(running, [x + (late ? -6 : 6), 0], stands);
          const ankle: Place = [foot[0] - 0.6, foot[1] - 4];
          line(g, colour, 6.4, `M${hip}L${elbow(hip, ankle, 13.4, [1, -0.1])}L${ankle}`);
          shoe(g, dark, ...foot, 1, -0.5 * runs * Math.max(0, -Math.cos(a)) + 0.4 * runs * Math.max(0, Math.sin(a)));
        };
        leg(Math.PI, cloths.slate.shade);
        leg(0, cloths.slate.cloth);
        const up = (dx: number, dy: number): Place => [hip[0] + dx * Math.cos(lean) - dy * Math.sin(lean), hip[1] + dx * Math.sin(lean) + dy * Math.cos(lean)];
        const chest = up(0, -24 - 0.7 * pants);

        // The stick is held with both hands, over the shoulder, and comes down where it was a moment ago.
        const running: Place = [x + 40, -78 + 4 * Math.sin(strides)];
        const down: Place = [x + 38, -28];
        const ring = mix(mix(running, down, swipe), [150, RIM + 1.3 * isSitting], stands);
        const grip: Place = mix(up(13, -12), [x + 17, -34], stands);
        const second: Place = mix(up(5, -7), [x + 9, -30], stands);
        const stickFrom = mix(grip, ring, -0.42);
        const behindArm = up(-7, -22);
        arm(g, cloths.ochre.shade, 6.4, skins.warm, behindArm, elbow(behindArm, second, 12.6, [-0.6, 1]), second);

        at(g, ...hip, lean, 1, () => {
          fill(g, cloths.ochre.cloth, `M-11 3C-12.6 -10 -12 -20 -7 ${-25 - 0.7 * pants}H7C12 -20 12.6 -10 11 3Q0 5.6 -11 3Z`);
          line(g, cloths.ochre.shade, 1.1, "M-10.6 -.6Q0 2 10.6 -.6");
          for (const y of [-6, -13]) oval(g, white, 2, y, 1.1);
        });
        const puffs = Math.max(0, often(60));
        at(g, chest[0], chest[1] - 1.4, lean * 0.4 + 0.05 * stands, 1.26, () => {
          const [dx, dy] = [fly[0] - chest[0], fly[1] - 20 - chest[1] + 10];
          const far = Math.hypot(dx, dy) || 1;
          head(g, runner, { gaze: [dx / far, (dy / far) * 1.1], open: isSitting > 0.5 ? 1 : blinks(t, 4.4), says: isSitting > 0.6 ? 0.3 : 0.55 + 0.5 * puffs, brows: 1.6 * isSitting });
        });
        // A scarf that has trouble to keep up.
        const [cx, cy] = chest;
        line(g, metal.ruby, 4.4, `M${cx - 6.4} ${cy + 0.6}Q${cx} ${cy + 3} ${cx + 6.4} ${cy + 0.6}`);
        line(g, metal.ruby, 4, `M${cx - 6} ${cy + 1}Q${cx - (12 + 5 * runs)} ${cy + 8 - 9 * runs + 2 * often(84) * runs} ${cx - (9 + 16 * runs)} ${cy + 15 - 12 * runs + 3 * often(84, -1) * runs}`);

        // ── The net, and what sits on it or does not ──
        const swings: Place = [mix([-13, 0], [1.4 * often(20), 0], stands)[0] - 4 * swipe, 24 + 2 * often(48) * runs];
        const lies = Math.atan2(ring[1] - grip[1], ring[0] - grip[0]);
        line(g, woodDark, 3.2, `M${stickFrom}L${ring[0] - 14 * Math.cos(lies)} ${ring[1] - 5 * Math.sin(lies)}`);
        line(g, wood, 2, `M${stickFrom}L${ring[0] - 14 * Math.cos(lies)} ${ring[1] - 5 * Math.sin(lies)}`);
        at(g, ...ring, 0.1 * runs, 1, () => net(g, swings));
        const front = up(7, -22);
        arm(g, cloths.ochre.shade, 6.4, skins.warm, front, elbow(front, grip, 11.6, [-1, 0.4]), grip);

        const rings = 1 - isSitting;
        at(g, ...fly, 0.16 * rings * often(21) + 0.05 * rings * often(420) + 0.07 * isSitting * often(27), 1, () => {
          clock(g, { left: isSitting > 0.5 ? -0.9 : flaps, right: mix([flaps, 0], [-0.9, 0], isSitting)[0], rings, t });
        });
        faintly(g, rings * 0.9, () => {
          for (const side of [-1, 1]) line(g, tone(light ? 0.8 : 0.74, ink.BRASS), 1.5, `M${fly[0] + side * 19} ${fly[1] - 42 + often(420)}l${side * 4} -3M${fly[0] + side * 20} ${fly[1] - 36}l${side * 5} -.6`);
        });
        // Two drops, for it has been going on since this morning.
        for (const i of [0, 1]) {
          const u = (s / 1.25 + i * 0.5) % 1;
          faintly(g, (1 - isSitting) * Math.sin(Math.PI * u), () => oval(g, pick("#8fc0dc", "#8fb4d0"), cx - (13 + 6 * u), cy - 17 - 5 * u + 14 * u * u + i * 4, 1.2, 1.7));
        }
      },
    },
  };
};
