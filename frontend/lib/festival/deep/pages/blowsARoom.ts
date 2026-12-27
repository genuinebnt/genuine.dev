import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks } from "../../small";
import { waypoints } from "../../waypoints";
import { diverOf } from "./diver";
import { seabed } from "./seabed";

/** Where the bed for the night is, how large the room over it gets, and how high its middle is then. */
const ROOM = { x: 156, R: 41, y: -37 };
/** Where the diver stands to blow, and how much further back to look at it. */
const [BLOWS, LOOKS] = [76, -11];
/** A page opens when the room has just gone. */
const OPENS = 3.8;
/** Seconds of every twenty: the first breath of the next room, how long each of the five takes, and when the finished room lets go. */
const [FIRST, BREATH, LETS_GO] = [6.6, 1.9, 1.4];
const BREATHS = 5;
/** The hips of the diver over the time: to the pipe, and two steps back. */
const STEPS = waypoints([[0, LOOKS, 0], [5, LOOKS, 0], [6.4, 0, 0], [16.4, 0, 0], [17.8, LOOKS, 0]]);
/** How large the room is, from 0 to 1: it grows only while he blows. */
const grown = (s: number) => {
  const breaths = Math.max(0, Math.min(BREATHS, (s - FIRST) / BREATH));
  const [done, part] = [Math.floor(breaths), breaths % 1];
  return ((done + smooth((part - 0.42) / 0.58)) / BREATHS) ** 0.62;
};

/** One series: a diver blows a room for the night. It is ready, a chair and a lamp are in it, and just when one looks at it properly it goes up without them. */
export const blowsARoom: MakeOwnPage = (look) => {
  const kit = seabed(look);
  const { light, wash, rim, soft, outlined, tube, sea, bed, pebbles, breath, shine, burns, pale, near, behind, skins, window: lit, mouthInk, ...ink } = kit;
  const { leg, trunk, arm, head, metal } = diverOf(kit, skins.warm, wash(ink.coral, 0.92, 0.8));
  const [cloth, clothDark, wood] = [wash(ink.coral, 0.9, 0.78), wash([190, 76, 78], 0.92, 0.66), wash([176, 128, 82], 0.9, 0.72)];

  /** A bubble as large as a room: its skin has colours where it bends away, and one sees through it. */
  const skinOf = (g: Pen, x: number, y: number, r: number, wobble: number, much = 1) => {
    if (r < 1) return;
    at(g, x, y, 0, 1, () => {
      g.scale(1 + wobble, 1 - wobble);
      const film = g.createRadialGradient(0, 0, r * 0.62, 0, 0, r);
      const [thin, edge] = light ? ["rgba(150,214,226,0)", `rgba(120,196,214,${0.42 * much})`] : ["rgba(150,214,246,0)", `rgba(140,206,240,${0.24 * much})`];
      film.addColorStop(0, thin);
      film.addColorStop(1, edge);
      oval(g, film, 0, 0, r);
      g.globalAlpha = much;
      const arc = (colour: string, wide: number, share: number, from: number, to: number) => {
        [g.strokeStyle, g.lineWidth, g.lineCap] = [colour, wide, "round"];
        g.beginPath();
        g.arc(0, 0, r * share, from, to);
        g.stroke();
      };
      arc(light ? wash(ink.water, 0.9) : wash([170, 220, 250], 1, 0.6), 1, 1, 0, TAU);
      if (r > 9) {
        arc(light ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.55)", Math.min(2.6, r * 0.07), 0.86, 3.5, 4.3);
        arc(light ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.55)", Math.min(2.2, r * 0.06), 0.86, 4.5, 4.62);
        arc(light ? "rgba(226,130,170,.5)" : "rgba(246,148,196,.4)", 1.5, 0.93, 0.3, 1.2);
        arc(light ? "rgba(236,186,90,.5)" : "rgba(255,222,156,.4)", 1.3, 0.89, 0.42, 1);
      }
      g.globalAlpha = 1;
    });
  };
  /** Where he sleeps, if all goes well: a folding chair, and beside it a lamp on a box. */
  const furniture = (g: Pen) => at(g, ROOM.x, 0, 0, 1, () => {
    line(g, rim, 2.6, "M-17 .4L3 -17M1 .4L-15 -17M-15 -17L-22 -37");
    line(g, wood, 1.3, "M-17 .4L3 -17M1 .4L-15 -17M-15 -17L-22 -37");
    outlined(g, cloth, "M-22.6 -37.6L-19.6 -38.4C-16 -30 -15 -22 -11 -17.4C-6 -15.6 -1 -16.6 4 -18.4L4.6 -16C-1 -12.4 -9 -12 -13.4 -15.4C-18 -21 -20 -29 -22.6 -37.6Z");
    line(g, clothDark, 0.9, "M-20.6 -36C-17 -28 -16 -20 -12 -16.2C-7 -13.8 -1 -14.8 3.6 -16.8");
    outlined(g, wood, "M13 .2V-12H27V.2Z");
    line(g, soft, 0.7, "M13.6 -6H26.4M18 -5.6V-.4M22.6 -11.6V-6.4");
    line(g, rim, 1, "M16.4 -24.4Q20 -30 23.6 -24.4");
    outlined(g, metal, "M15.6 -12.2H24.4V-14.4H15.6ZM16 -23.4H24L22.4 -25.6H17.6Z", 0.8);
    outlined(g, burns ? "#ffe2a0" : light ? "#fdfcf4" : wash(ink.water, 1, 0.3), "M16.6 -14.4Q14.8 -19 16.6 -23.4H23.4Q25.2 -19 23.4 -14.4Z", 0.8);
    if (burns) oval(g, "#fff8e2", 20, -18, 1.8, 2.8);
    line(g, soft, 0.6, "M20 -23V-14.8");
  });

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          sea(g, [[-120, 22], [22, 30], [186, 20]]);
          fill(g, pale, "M-345 0V-20C-280 -34 -210 -30 -150 -18C-90 -8 -20 -8 60 -14C130 -20 200 -26 276 -22V0Z");
          fill(g, near, "M-345 0V-6C-240 -14 -140 -4 -40 -4C80 -4 160 -10 276 -6V0Z");
        });
        bed(g, 9);
        shine(g, ROOM.x + 20, -18, 56);
        pebbles(g, 24, 0.6, 46, 5);
        furniture(g);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = (t + OPENS) % 20;
        behind(g, () => {
          // Two who have managed it, each on its rope.
          for (const [x, y, r, late] of [[-128, -46, 15, 0], [-84, -36, 11, 2.4]] as const) {
            const [bx, by] = [x + 2 * often(2, late), y - 5 * often(late ? 2 : 3, late)];
            line(g, near, 0.9, `M${x} -8Q${x + 2} ${by / 2} ${bx} ${by + r}`);
            oval(g, pale, bx, by, r);
            line(g, near, 1, `M${bx - r} ${by}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`);
            fill(g, burns ? lit(ink.lamp, 0.6) : near, `M${bx - r * 0.3} ${by + r * 0.7}V${by + r * 0.1}Q${bx} ${by - r * 0.5} ${bx + r * 0.3} ${by + r * 0.1}V${by + r * 0.7}Z`);
          }
        });

        const [step] = STEPS(s);
        const back = step / LOOKS;
        // The finished room wobbles, lets go of the pipe and is off.
        const up = Math.max(0, s - LETS_GO);
        const isUp = s < FIRST + 1.8;
        const [rose, trembles] = [2.6 * up ** 2 + 3 * up, 0.035 * Math.sin(s * 7) * Math.exp(-up * 0.7) * smooth((s + 0.6) / 0.6)];
        const size = grown(s);
        const pipe: Place = [BLOWS + 50, -37];
        if (isUp) skinOf(g, ROOM.x + 3 * Math.sin(up * 1.6), ROOM.y - rose, ROOM.R, trembles, 1 - smooth((rose - 60) / 70));
        if (size > 0.01) {
          const r = ROOM.R * size;
          // It grows out of the pipe to the right, over the chair, until it stands on the sand.
          skinOf(g, pipe[0] - 11 + r, pipe[1], r, (0.012 * often(40) + 0.02 * often(27) * smooth((s - 18) / 1)) * (1 - smooth((s - 19.2) / 0.8)));
        }

        const inBreath = s > FIRST && s < FIRST + BREATHS * BREATH ? ((s - FIRST) / BREATH) % 1 : 0;
        const fills = s > 5.6 && s < FIRST + BREATHS * BREATH ? (s < FIRST + 0.42 * BREATH ? smooth((s - 5.6) / 1) : inBreath < 0.42 ? smooth(inBreath / 0.36) : 1 - smooth((inBreath - 0.5) / 0.5)) : 0;
        const awe = smooth((s - 1.5) / 0.6) * (1 - smooth((s - 5) / 0.6));
        const walks = Math.sin(Math.PI * back) ** 2;
        const breathes = 0.5 * often(16);
        at(g, BLOWS - 26 + step, 0, 0, 1, () => {
          const lean = -0.1 * fills + 0.06 * Math.sin(Math.PI * smooth((inBreath - 0.42) / 0.58)) - 0.05 * awe;
          const lift = 3.4 * walks;
          leg(g, [-3, -26], [-9 + 2 * walks, -2], 0, -1, true);
          at(g, 0, -26, lean, 1, () => trunk(g));
          leg(g, [3, -26], [6, -2 - lift], -0.2 * walks, -1);
          const [hx, hy] = [1.6 + 14 * -lean, -61 - breathes + 0.6 * fills];
          // The pipe goes from his mouth to the room; while he looks, it stands before him like a staff. It is as long as it is.
          const stands = 1 - smooth((s - 5) / 1.4) + smooth((s - 16.4) / 1.4);
          const [fromX, fromY] = [hx + 4.2, hy + 7.3];
          const half = Math.hypot(76 - fromX, -37 - fromY) / 2;
          const slope = Math.atan2(-37 - fromY, 76 - fromX) * (1 - stands) - 1.5 * stands;
          // He holds it with the near hand, and it turns round that one.
          const grip = 0.17 + 0.33 * stands;
          const holds = mix([fromX + (76 - fromX) * 0.17, fromY + (-37 - fromY) * 0.17], [15.5, -half - 0.6], stands);
          const [cx, cy] = [holds[0] + (1 - 2 * grip) * half * Math.cos(slope), holds[1] + (1 - 2 * grip) * half * Math.sin(slope)];
          const [ex, ey, mx, my] = [cx + half * Math.cos(slope), cy + half * Math.sin(slope), cx - half * Math.cos(slope), cy - half * Math.sin(slope)];
          const along = (k: number): Place => [mx + (ex - mx) * k, my + (ey - my) * k];
          arm(g, [6, -47], along(0.31 + 0.29 * stands), 1, true);
          at(g, hx, hy, 0.05 * awe * -1, 1, () => head(g, { turn: 1, down: 0.7 - 1.9 * awe, open: blinks(t, 14.2), cheeks: 0.9 * fills, says: 0.5 + 0.5 * awe - 0.3 * fills, brows: 1.4 * awe, gaze: 0.5 }));
          // It begins between his lips, which close round it, and lies before the cheek.
          const closes = smooth(1 - 9 * stands);
          if (closes > 0.02) oval(g, mouthInk, fromX - 0.3, fromY, 2.3 * closes, 2.5 * closes);
          tube(g, metal, 2, `M${mx} ${my}L${ex} ${ey}`);
          at(g, ex, ey, slope, 1, () => outlined(g, metal, "M-3 -2.2L3 -3.4V3.4L-3 2.2Z", 0.8));
          arm(g, [-3, -47], holds, 1);
        });
        breath(g, t, BLOWS - 26 + step - 12, -56, 40, { count: 3, rounds: 9, r: 1.2 });
      },
    },
  };
};
