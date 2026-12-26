import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { quietEve } from "./quietEve";

const X = 32;
/** Seconds of every twenty: a sigh, and a feeler that comes down because of it; it is blown up, comes down again, and is shaken off. */
const [SIGHS, FALLS, BLOWS, AGAIN, SHAKES] = [2, 5.4, 8.7, 10.2, 13.4] as const;

/** One topic: the dog goes as a bee. Nobody has asked it. */
export const dogAsABee: MakeOwnPage = (look) => {
  const { light } = look;
  const { eve, pick, ink, lamp, glass, burns, shine } = quietEve(look);
  const { pale, near, behind } = farAway(look, { day: [96, 108, 104], night: [140, 152, 168] });
  const [fur, furDark, furLight] = [pick("#dcb78e", "#c29f7b"), pick("#bd9269", "#9f7c5c"), pick("#edd2b0", "#d6b793")];
  const [mask, maskLight] = [pick("#4b3b3a", "#40333a"), pick("#6b5652", "#5d4b50")];
  const [yellow, yellowDark, black] = [ink(0.98, 0.86, [246, 190, 52]), ink(0.96, 0.8, [214, 152, 40]), pick("#3b3136", "#2e2730")];

  /** The gate of the park: two pillars, a fence of iron, and old trees that are still half full. */
  const park = (g: Pen) => {
    fill(g, pale, "M-330 1V-30C-326 -46 -312 -48 -306 -44C-300 -66 -270 -70 -262 -52C-250 -58 -240 -46 -242 -36L-236 -20L-150 -14L46 -8V1Z");
    fill(g, pale, "M-205 1L-203 -30C-216 -26 -226 -33 -223 -42C-236 -46 -233 -62 -220 -62C-222 -76 -206 -84 -196 -77C-188 -88 -170 -82 -171 -70C-158 -68 -156 -53 -166 -48C-164 -38 -176 -32 -184 -37C-188 -32 -193 -30 -197 -31L-196 1Z");
    let rods = "";
    for (let x = -318; x < 40; x += 7) if (x < -148 || x > -84) rods += `M${x} 0V-24L${x + 0.1} -26`;
    line(g, near, 1.1, `${rods}M-322 -20H-150M-322 -5H-150M-82 -20H42M-82 -5H42`);
    for (const x of [-148, -84]) {
      fill(g, near, `M${x - 6} 1V-38H${x + 6}V1ZM${x - 8} -38H${x + 8}V-42H${x - 8}Z`);
      oval(g, near, x, -46, 4.4);
    }
  };
  /** One wing of the gate, which nobody has closed: it goes a little to and fro. */
  const wing = (g: Pen, open: number) => {
    const wide = 25 * open;
    const rods = [0.2, 0.4, 0.6, 0.8].map((k) => `M${-142 + wide * k} -2V${-30 - 7 * k}`).join("");
    line(g, near, 1.2, `M-142 -2V-30Q${-142 + wide * 0.6} -32 ${-142 + wide} -40V-2ZM-142 -14H${-142 + wide}${rods}`);
  };

  const body = "M-12 1C-19 -8 -16 -30 -9 -37H9C16 -30 19 -8 12 1Z";
  const sits = (g: Pen, breath: number) => {
    // A tail like a snail's shell.
    line(g, furDark, 4.4, "M14 -9C22 -8 25 -15 21 -18.4C17 -20.6 14.6 -16 18 -14.4");
    // Wings of gauze, on wire.
    for (const side of [-1, 1]) at(g, side * 11, -31, side * (0.95 - 0.1 * breath), 1, () => {
      for (const [x, y, rx, ry] of [[side * 1, -13, 7, 12.6], [side * 7, -7, 4.6, 8.6]] as const) {
        g.globalAlpha = light ? 0.9 : 0.5;
        oval(g, light ? "#e4ebf4" : "#c4cce0", x, y, rx, ry, side * 0.2);
        g.globalAlpha = 1;
        const wire = new Path2D();
        wire.ellipse(x, y, rx, ry, side * 0.2, 0, TAU);
        g.strokeStyle = pick("#9aa5b8", "#8e96ac");
        g.lineWidth = 0.8;
        g.stroke(wire);
      }
    });
    for (const side of [-1, 1]) {
      oval(g, fur, side * 12.4, -8, 8, 9);
      line(g, furDark, 0.8, `M${side * 7} -13Q${side * 5.4} -6 ${side * 9} -1.6`);
      oval(g, furLight, side * 15, -1.4, 5, 2.5);
    }
    at(g, 0, 0, 0, 1, () => {
      g.scale(1 + 0.03 * breath, 1 + 0.035 * breath);
      fill(g, fur, body);
      g.save();
      g.clip(new Path2D("M-24 -40H24V-13Q0 -8 -24 -13Z"));
      fill(g, yellow, body);
      g.clip(new Path2D(body));
      for (const y of [-30, -21, -12]) line(g, black, 4.4, `M-20 ${y - 2}Q0 ${y + 4} 20 ${y - 2}`);
      g.globalAlpha = 0.5;
      fill(g, yellowDark, "M9 -37C16 -30 19 -8 12 1H9C13 -10 12 -26 6 -37Z");
      g.restore();
    });
    for (const x of [-5, 5]) {
      line(g, furDark, 7, `M${x} -13V-3`);
      line(g, fur, 6, `M${x} -13V-3`);
      oval(g, furLight, x, -1.4, 4.4, 2.6);
      line(g, furDark, 0.6, `M${x - 1.4} -2V0M${x + 1.4} -2V0`);
    }
  };
  /** The light on its collar, so that one sees it in the dark. */
  const collar = (g: Pen, swings: number) => {
    line(g, black, 3, "M-11 -36.4Q0 -31 11 -36.4");
    at(g, 0, -33, swings, 1, () => {
      line(g, pick("#8c8794", "#8c8794"), 1, "M0 0V2");
      oval(g, pick("#8c8794", "#a88a5c"), 0, 5, 4);
      oval(g, glass("#f3ead8", "#ffe6a6"), 0, 5, 3);
    });
  };
  const eye = (g: Pen, x: number, [gx, gy]: readonly [number, number], lid: number) => at(g, x, -4, 0, 1, () => {
    g.save();
    const round = new Path2D();
    round.ellipse(0, 0, 4, 4, 0, 0, TAU);
    g.clip(round);
    fill(g, pick("#fbf4ea", "#efe4d8"), "M-5 -5H5V5H-5Z");
    oval(g, "#6e452c", 1.7 * gx, 0.4 + 1.6 * gy, 3.5);
    oval(g, "#1d1518", 1.7 * gx, 0.4 + 1.6 * gy, 2.5);
    oval(g, "#ffffff", 1.7 * gx + 1, -0.8 + 1.6 * gy, 0.8);
    const lower = -4.6 + 8.8 * lid;
    fill(g, fur, `M-5 -5H5V${lower - 0.5}Q0 ${lower + 1} -5 ${lower - 0.5}Z`);
    line(g, mask, 1.1, `M-5 ${lower - 0.5}Q0 ${lower + 1} 5 ${lower - 0.5}`);
    g.restore();
  });
  /** A feeler: a spring with a ball of wool. At 0 it stands up, and at 1 it hangs into the eye. */
  const feeler = (g: Pen, side: -1 | 1, down: number, wobble: number) => {
    const angle = side * (0.26 + 2.62 * down) + wobble;
    const [x, y] = [side * 4.6, -15.4];
    const [tx, ty] = [x + 14.6 * Math.sin(angle), y - 14.6 * Math.cos(angle)];
    const bend = side * (0.1 + 1.5 * down) + wobble * 0.3;
    line(g, black, 1.1, `M${x} ${y}Q${x + 8.4 * Math.sin(bend)} ${y - 8.4 * Math.cos(bend)} ${tx} ${ty}`);
    oval(g, yellow, tx, ty, 3.5);
    oval(g, pick("#fbd987", "#f2cd7c"), tx - 0.9, ty - 1, 1.2);
  };
  type Face = { gaze: readonly [number, number]; lids: readonly [number, number]; droops: number; blows: number; brows: number };
  const head = (g: Pen, { gaze, lids, droops, blows, brows }: Face) => {
    const [x, y] = [1.6 * gaze[0], 0.8 * gaze[1]];
    fill(g, fur, "M-14.6 -4C-15.6 -18.6 15.6 -18.6 14.6 -4C14.6 6 8.6 10.6 0 10.6S-14.6 6 -14.6 -4Z");
    for (const side of [-1, 1]) at(g, side * 10.6, -13.4, side * 0.22 * droops, 1, () => fill(g, mask, `M${side * -4} -1.4Q${side * 1} -5 ${side * 5} -.6Q${side * 7.4} 5 ${side * 4.6} 10Q${side * 1} 6 ${side * -4} -1.4Z`));
    line(g, furDark, 0.8, `M${-4 + x} ${-11.4 - brows}Q${x} ${-9.6 - brows} ${4 + x} ${-11.4 - brows}M${-2.6 + x} ${-8.8 - brows * 0.5}Q${x} ${-7.4 - brows * 0.5} ${2.6 + x} ${-8.8 - brows * 0.5}`);
    // The dark muzzle, with its folds, and corners of the mouth that hang.
    fill(g, mask, `M${x} ${-5 + y}C${6 + x} ${-5 + y} ${10.4 + x} 0 ${9.4 + x * 0.8} 5C${8 + x * 0.6} 9.6 ${3 + x * 0.4} 9.6 ${x * 0.4} 8.4C${-3 + x * 0.4} 9.6 ${-8 + x * 0.6} 9.6 ${-9.4 + x * 0.8} 5C${-10.4 + x} 0 ${-6 + x} ${-5 + y} ${x} ${-5 + y}Z`);
    line(g, maskLight, 0.8, `M${x - 3.4} ${-2.6 + y}Q${x} ${-4.6 + y} ${x + 3.4} ${-2.6 + y}`);
    fill(g, "#171216", `M${x - 2.8} ${-1.6 + y}Q${x} ${-3 + y} ${x + 2.8} ${-1.6 + y}Q${x + 1.8} ${0.8 + y} ${x} ${0.9 + y}Q${x - 1.8} ${0.8 + y} ${x - 2.8} ${-1.6 + y}Z`);
    line(g, "#1a1418", 1, `M${x} ${1 + y}V${2.8 + y}M${x * 0.8 - 5.6} 6.4Q${x - 3.4} ${2.4 + y} ${x} ${2.9 + y}Q${x + 3.4} ${2.4 + y} ${x * 0.8 + 5.6} 6.4`);
    if (blows > 0.05) {
      oval(g, maskLight, x - 6, 4.4, 3 * blows, 2.4 * blows);
      oval(g, "#1a1418", x - 4.4, 2.4, 1.3 * blows);
    }
    eye(g, -8 + x * 0.6, gaze, lids[0]);
    eye(g, 8 + x * 0.6, gaze, lids[1]);
    for (const side of [-1, 1]) oval(g, furLight, side * 6.6 + x * 0.6, -10.6 - brows, 1.7, 1.1, side * 0.4);
    line(g, black, 2.4, "M-11.6 -12.2Q0 -18.4 11.6 -12.2");
  };
  /** A small cloud of breath that thins out as it goes from x, y along dx, dy. */
  const breathOf = (g: Pen, since: number, [x, y, dx, dy]: readonly number[]) => {
    if (since <= 0 || since > 1.9) return;
    const k = since / 1.9;
    haze(g, x + dx * k, y + dy * k, 5 + 9 * k, 3 + 4 * k, 0, light ? "rgb(196,204,220)" : "rgb(214,220,236)", 0.55 * Math.min(1, k * 6) * (1 - k));
  };
  /** What is left of a jolt that long ago. */
  const rings = (since: number, much: number) => (since < 0 ? 0 : much * Math.min(1, since * 8) * Math.exp(-since * 1.5) * Math.sin(since * 15));

  return {
    beside: {
      view: (g) => {
        behind(g, () => park(g));
        eve(g, [], [], [-150, 210, 26]);
      },
      moves: (g, seconds) => {
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        behind(g, () => wing(g, 0.8 + 0.14 * often(5)));
        const t = seconds % 20;
        const breath = 0.3 * often(17) + 1.2 * smooth((t - SIGHS) / 1.3) * (1 - smooth((t - SIGHS - 1.5) / 0.7)) - 0.7 * momentOf(t, [SIGHS + 1.8], 1.6, 0.6) + 0.8 * momentOf(t, [BLOWS - 0.5], 0.3, 0.25);
        const sighs = momentOf(t, [SIGHS + 1.4], 1.6, 0.4);
        const falls = (from: number, until: number) => smooth((t - from) / 0.42) * (1 - smooth((t - until) / 0.2)) * (1 - 0.1 * Math.max(0, rings(t - from - 0.42, 1)));
        const down = falls(FALLS, BLOWS + 0.12) + falls(AGAIN, SHAKES + 0.2);
        const shakes = momentOf(t, [SHAKES], 0.8, 0.12) * Math.sin((t - SHAKES) * 24);
        const squints = momentOf(t, [FALLS + 0.8], BLOWS - FALLS - 0.5, 0.3);
        const jolts = rings(t - SIGHS - 1.5, 0.34) + rings(t - BLOWS - 0.2, 0.42) + rings(t - SHAKES - 0.9, 0.5);
        const aside = momentOf(t, [16], 2.4, 0.4);
        // It has given in, so its lids are never quite up.
        const shut = 1 - blinks(t, 12.2) + (1 - blinks(t, 18.9));
        const lid = Math.min(1, 0.34 + 0.6 * sighs + 0.5 * Math.abs(momentOf(t, [SHAKES], 0.8, 0.12)) - 0.24 * squints + shut);
        const sinks = -1.4 * breath;
        shine(g, X, -28, 46, 0.9, 1 + 0.05 * often(11));
        at(g, X, 0, 0, 1.14, () => {
          sits(g, breath);
          collar(g, 0.1 * often(13) + 0.5 * shakes);
          at(g, 0.6 * shakes, -45 + sinks + 1.2 * sighs, 0.02 * often(7) + 0.12 * shakes - 0.03 * aside, 1, () => {
            head(g, {
              gaze: [-0.75 * squints - 0.9 * aside, -0.1 * squints + 0.5 * sighs],
              lids: [Math.max(lid, 0.62 * Math.min(1, down)), lid],
              droops: sighs + Math.abs(shakes) - 0.4 * squints,
              blows: momentOf(t, [BLOWS], 0.4, 0.16),
              brows: 1 - 1.3 * sighs + 0.8 * squints,
            });
            feeler(g, 1, 0, 0.05 * often(23) - jolts + 0.5 * shakes);
            feeler(g, -1, down, (0.05 * often(23, 1) + jolts + 0.5 * shakes) * (1 - 0.7 * Math.min(1, down)));
          });
          if (burns) haze(g, 0, -38, 12, 5, 0, `rgb(${lamp})`, 0.2);
          breathOf(g, t - SIGHS - 1.5, [6, -40, 22, 3]);
          breathOf(g, t - BLOWS - 0.05, [-6, -45, -7, -20]);
        });
      },
    },
  };
};
