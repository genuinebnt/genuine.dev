import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { waypoints } from "../../waypoints";
import { aloft } from "./aloft";

/** Three in the minute, one behind the other: a sleeper comes into sight long before it is at the tower, so there is always one to be seen. */
const [ROUND, COMES, GOES] = [20, 12.4, 11];
/** So many seconds what it has breathed out hangs in the air. */
const STAYS = 4.4;
/** The tower, and the sill of the window in it from which somebody leans. */
const [TOWER, SILL] = [103, -58];
/** How long the pole is that the cushion is on. */
const POLE = 66;
/** Where a sleeper is, counted from the second at which its head sinks into the cushion. It keeps its height; only that what is nearer to us is a little lower. */
const PLACE = [[-COMES, -156, -66], [-9, -112, -63], [-6, -72, -58], [-3, -20, -52], [0, 34, -45], [2, 74, -39], [4, 114, -38], [6, 160, -43], [GOES, 304, -62]] as const;
/** The cushion when nobody lies on it: it waits on the left, and comes back from the right round the front of the tower. */
const WAITS = waypoints([[-ROUND / 2, 66, -53], [3, 66, -53], [3.1, 142, -56], [5.4, 142, -56], [7.4, 104, -40], [9.4, 66, -53], [ROUND, 66, -53]]);

/** A smooth way through all of the places, without a stop at any of them: only machines stop. */
const glide = (t: number): Place => {
  const i = Math.min(PLACE.length - 2, Math.max(0, PLACE.findIndex(([when]) => when > t) - 1));
  const [a, b, c, d] = [PLACE[Math.max(0, i - 1)], PLACE[i], PLACE[i + 1], PLACE[Math.min(PLACE.length - 1, i + 2)]];
  const [long, k] = [c[0] - b[0], (t - b[0]) / (c[0] - b[0])];
  const along = (axis: 1 | 2) => {
    const [from, to] = [((c[axis] - a[axis]) / (c[0] - a[0] || 1)) * long, ((d[axis] - b[axis]) / (d[0] - b[0] || 1)) * long];
    return (2 * k ** 3 - 3 * k ** 2 + 1) * b[axis] + (k ** 3 - 2 * k ** 2 + k) * from + (3 * k ** 2 - 2 * k ** 3) * c[axis] + (k ** 3 - k ** 2) * to;
  };
  return [along(1), along(2)];
};
/** How large a sleeper looks from here. */
const sizeOf = (k: number) => 0.32 + 0.86 * smooth((k + COMES) / (COMES + 1.4));
/** The middle of its head. */
const headOf = (k: number): Place => {
  const [[x, y], size] = [glide(k), sizeOf(k)];
  return [x + 19 * size, y - 4.4 * size];
};

/** TIL: the frigate bird sleeps while it flies. In the tower somebody knows that, holds out a cushion for its head, and leads it round. */
export const softlyPastTheTower: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, white, shade, plate, bank, glass, shine, burns, pale, near, hint, behind, skins, head } = aloft(look);
  const [back, front] = [bank(61, 13, false), bank(72, 8, true)];
  const [plume, plumeDark, plumeEdge] = [tone(light ? 0.78 : 0.62, light ? [66, 74, 104] : [142, 152, 188]), tone(light ? 0.94 : 0.46, light ? [58, 64, 92] : [128, 138, 176]), tone(light ? 0.55 : 0.8, light ? [92, 104, 142] : [164, 174, 210])];
  const breast = light ? "#f4efe9" : tone(0.8, [232, 228, 224]);
  const [cloth, clothDark] = [wash(ink.coral, 0.78, 0.74), wash(ink.coral, 1, 0.56)];
  const [coat, coatDark] = [wash(ink.gold, 0.8, 0.66), wash(ink.gold, 1, 0.5)];
  const wood = light ? tone(1, [146, 108, 72]) : tone(0.86, [140, 108, 78]);

  /** A wing from the shoulder: `up` is 1 when its tip is as high as it goes, and 0 when it lies level. */
  const wing = (g: Pen, up: number, colour: string) => {
    fill(g, colour, `M9 -3Q${13 - 2 * up} ${-6 - 13 * up} ${5 - 2 * up} ${-6 - 19 * up}Q${-6 - 2 * up} ${-6 - 27 * up} ${-25 + 4 * up} ${1 - 35 * up}Q${-14 + 3 * up} ${1 - 19 * up} ${-12 + 2 * up} ${2 - 11 * up}Q-9 2 -5 1.6Z`);
    line(g, plumeEdge, 0.7, `M${-18 + 3 * up} ${-1 - 28 * up}Q${-7 + 2 * up} ${-1 - 17 * up} ${-3 + up} ${-1 - 7 * up}M${-11 + 2 * up} ${-3 - 23 * up}Q${-2 + up} ${-2 - 14 * up} ${2 + up} ${-2 - 6 * up}`);
  };
  /** A frigate bird from the side, flying to the right: fast asleep, and well. `up` is how far its wings are up, `snores` how large the bubble is. */
  const sleeper = (g: Pen, up: number, nods: number, snores: number) => {
    at(g, 4, -1, 0.05, 0.92, () => wing(g, up, plumeDark));
    fill(g, plumeDark, "M-10 -2.4L-37 -6.4Q-28 -1.4 -24.6 .6Q-28 3.6 -35 8.4L-9 4.4Z");
    fill(g, plume, "M18 -8Q8 -8.4 -2 -6.6Q-12 -4.4 -18 0Q-10 6.8 2 7.4Q13 7.4 20 1Z");
    fill(g, breast, "M19 .4Q13 7.2 2 7.4Q-6 7 -11 4.6Q0 5 6 1.8Q12 -1 19 .4Z");
    wing(g, up, plume);
    at(g, 19, -4.4, nods, 1, () => {
      const bill = wash(ink.gold, 0.6, 0.66);
      fill(g, bill, "M4 -2.6Q14 -2.6 20 -1.4Q23.2 -.2 21.6 3.4Q20.4 1.4 18 1.4L5 4Z");
      oval(g, plume, 0, -0.4, 7.2, 6.8);
      oval(g, plumeEdge, 1.4, -0.6, 5, 4.8);
      // The corner of the bill goes up into the cheek, for it dreams of something nice.
      oval(g, wash(ink.coral, 0.6, 0.6), -1.4, 2.4, 2, 1.4);
      line(g, light ? "#7c5a1c" : "#4c3a1c", 0.8, "M19 1.2Q12 3 7.4 2");
      line(g, light ? "#1f2436" : "#10142a", 1, "M9 2.6Q4.4 3.8 2.2 .6");
      line(g, light ? "#1f2436" : "#10142a", 1.35, "M-1.8 -3.4Q1.2 .4 4.6 -3");
      const r = 1.4 + 3.4 * snores;
      oval(g, light ? "rgba(214,234,250,.9)" : "rgba(196,214,246,.7)", 20 + r * 0.7, -2.4 - r * 0.8, r);
      g.strokeStyle = light ? tone(0.9, ink.sky) : tone(0.9, [206, 220, 250]);
      g.lineWidth = 0.7;
      g.beginPath();
      g.arc(20 + r * 0.7, -2.4 - r * 0.8, r, 0, TAU);
      g.stroke();
      line(g, "#ffffff", 0.8, `M${20 + r * 0.2} ${-2.6 - r}q${r * 0.1} ${-r * 0.36} ${r * 0.44} ${-r * 0.42}`);
    });
  };
  /** The cushion, its middle at 0, 0: `pressed` is how deep a head lies in it, from 0 to 1. */
  const cushion = (g: Pen, pressed: number) => {
    const [w, h] = [12.4 + 2.2 * pressed, 10.4 + 0.4 * pressed];
    const sag = 2.4 + 1.4 * pressed;
    const cover = `M${-w} ${-h}Q0 ${-h + sag} ${w} ${-h}Q${w - 2.4} 0 ${w} ${h}Q0 ${h - 2.4} ${-w} ${h}Q${-w + 2.4} 0 ${-w} ${-h}Z`;
    fill(g, cloth, cover);
    line(g, clothDark, 0.8, cover);
    for (const [x, y] of [[-w, -h], [w, -h], [w, h], [-w, h]]) oval(g, wash(ink.gold, 0.96, 0.8), x, y, 1.6);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const [x, high] of [[-198, 58], [-146, 74], [-92, 50]] as const) {
            fill(g, pale, `M${x - 1.7} 4L${x - 0.7} ${-high}H${x + 0.7}L${x + 1.7} 4Z`);
            line(g, pale, 0.7, `M${x - 11} 2L${x} ${-high + 9}L${x + 11} 2`);
            oval(g, light && !burns ? near : hint(ink.lamp, 0.55), x, -high - 1.6, 1.6);
          }
        });
        back(g);
        // The tower, which is round and has been in their way for a hundred years.
        plate(g, white, `M${TOWER - 24} 4L${TOWER - 19.6} -83H${TOWER + 19.6}L${TOWER + 24} 4Z`);
        fill(g, shade, `M${TOWER + 14} 4L${TOWER + 13} -83H${TOWER + 19.4}L${TOWER + 23.8} 4Z`);
        plate(g, white, `M${TOWER - 23} -84.6H${TOWER + 23}V-81.2H${TOWER - 23}Z`);
        plate(g, wash(ink.teal, 0.66, 0.56), `M${TOWER - 18} -84.6Q${TOWER - 14} -96.4 ${TOWER} -97Q${TOWER + 14} -96.4 ${TOWER + 18} -84.6Z`);
        line(g, rim, 0.6, `M${TOWER - 7} -84.6Q${TOWER - 4} -94 ${TOWER} -97Q${TOWER + 4} -94 ${TOWER + 7} -84.6M${TOWER - 22.6} -28H${TOWER + 22.6}`);
        plate(g, light ? tone(0.3, ink.teal) : tone(0.2, ink.teal), `M${TOWER - 5} -10V-17Q${TOWER - 5} -22 ${TOWER} -22Q${TOWER + 5} -22 ${TOWER + 5} -17V-10Z`, 0.6);
        // The room behind the window.
        plate(g, glass(tone(light ? 0.5 : 0.3, ink.teal), `rgb(${ink.lamp})`), `M${TOWER - 12} ${SILL}V-71Q${TOWER - 12} -79.6 ${TOWER} -79.6Q${TOWER + 12} -79.6 ${TOWER + 12} -71V${SILL}Z`, 0.8);
      },
      moves: (g, t) => {
        const s = t % ROUND;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        // Others are asleep too. They go round the masts and do not know it.
        for (const [x, y, r, times, late] of [[-198, -44, 24, 1, 0.4], [-146, -60, 30, 1, 2.6], [-92, -40, 20, 2, 4.4]] as const) {
          const a = (t / 60) * TAU * times + late;
          const [bx, by, k] = [x + r * Math.cos(a), y + 5 * Math.sin(a), 1 + 0.2 * Math.sin(a)];
          line(g, near, 1.1, `M${bx - 6 * k} ${by - 1.6 * k}Q${bx - 2.4 * k} ${by - 2.4 * k} ${bx} ${by}Q${bx + 2.4 * k} ${by - 2.4 * k} ${bx + 6 * k} ${by - 1.6 * k}`);
        }

        const k = s < ROUND / 2 ? s : s - ROUND;
        // The cushion is where the head is for as long as the way round the tower takes. It is on a pole, the other end of which is in the room.
        const carries = smooth((k + 1.5) / 1.4) * (1 - smooth((k - 4.6) / 1));
        const [hx, hy] = headOf(Math.max(-2, Math.min(GOES, k)));
        const [cx, cy] = mix(WAITS(k), [hx + 2, hy + 1.6], carries);
        const holds: Place = [TOWER - 7, SILL - 1.6];
        const [sinks, juts] = [(cy - holds[1]) / Math.hypot(cx - holds[0], cy - holds[1]), (cx - holds[0]) / Math.hypot(cx - holds[0], cy - holds[1])];
        const grip: Place = [holds[0] + 7 * juts, holds[1] + 7 * sinks];
        const pole = `M${cx} ${cy}L${cx - POLE * juts} ${cy - POLE * sinks}`;
        // Somebody looks out: at the one that is coming, and then at us, who are to be quiet.
        const hush = smooth((k + 3.6) / 0.6) * (1 - smooth((k - 7) / 0.6));
        shine(g, TOWER, SILL - 10, 34);
        g.save();
        g.clip(new Path2D(`M${TOWER - 11.6} ${SILL}V-71Q${TOWER - 11.6} -79.2 ${TOWER} -79.2Q${TOWER + 11.6} -79.2 ${TOWER + 11.6} -71V${SILL}Z`));
        line(g, wood, 1.8, pole);
        plate(g, coat, `M${TOWER - 10} ${SILL + 2}Q${TOWER - 9.4} ${SILL - 5} ${TOWER - 3} ${SILL - 5.6}H${TOWER + 3}Q${TOWER + 9.4} ${SILL - 5} ${TOWER + 10} ${SILL + 2}Z`, 0.6);
        at(g, TOWER + 0.4, SILL - 4.4, -0.05 * (1 - hush), 0.82, () => {
          head(g, { skin: skins.tan, hair: "bun", ink: light ? "#8c8894" : "#8a8896" }, { gaze: mix([-1, 0.2], [-0.1, 0.1], hush), open: 1 - Math.max(0, 1 - Math.abs(s - 13.4) / 0.16), brows: 0.9 * hush });
        });
        g.restore();
        plate(g, white, `M${TOWER - 14.6} ${SILL}H${TOWER + 14.6}V${SILL + 3}H${TOWER - 14.6}Z`, 0.7);

        line(g, wood, 1.8, `M${holds}L${cx} ${cy}`);
        line(g, coatDark, 5.8, `M${TOWER - 8} ${SILL - 1}L${mix(grip, [TOWER - 8, SILL - 1], 0.3)}`);
        line(g, coat, 4.8, `M${TOWER - 8} ${SILL - 1}L${mix(grip, [TOWER - 8, SILL - 1], 0.3)}`);
        oval(g, skins.tan.shade, ...grip, 2.7);
        oval(g, skins.tan.skin, ...grip, 2.3);
        at(g, cx, cy, 0.03 * often(12), 1, () => cushion(g, carries));
        // The other elbow leans on the sill. The hand comes up under the chin, and one finger of it stands upright before the lips.
        const elbow: Place = [TOWER + 9.4, SILL + 1.6];
        const [fx, fy] = mix([TOWER + 7.6, SILL - 1], [TOWER + 0.4, SILL - 1.7], hush);
        const cuff = mix([fx, fy], elbow, 0.46);
        for (const [wide, colour] of [[3.8, skins.tan.shade], [3, skins.tan.skin]] as const) line(g, colour, wide, `M${cuff}L${fx} ${fy}`);
        line(g, coatDark, 5.8, `M${elbow}L${cuff}`);
        line(g, coat, 4.8, `M${elbow}L${cuff}`);
        const stands = 4.6 * smooth((hush - 0.3) / 0.6);
        for (const [more, colour] of [[0.4, skins.tan.shade], [0, skins.tan.skin]] as const) {
          oval(g, colour, fx, fy, 2.4 + more, 2.2 + more);
          line(g, colour, 1.5 + 2 * more, `M${fx - 0.5} ${fy - 1}L${fx - 0.6} ${fy - 1.2 - stands}`);
        }
        line(g, skins.tan.shade, 0.5, `M${fx - 0.8} ${fy - 0.3}q1.5 .7 2.6 -.3M${fx - 0.6} ${fy + 0.9}q1.2 .5 2.1 -.3`);

        // One after the other, and all of them fast asleep. When one leaves, the next is on its way.
        for (const since of [s, s - ROUND]) {
          if (since < -COMES || since > GOES + STAYS) continue;
          // What it breathes out stays where it was in the air, and the sleeper goes on.
          for (let i = Math.ceil((since - STAYS) / 1.5); i * 1.5 <= since - 0.2; i++) {
            const [born, age] = [i * 1.5, since - i * 1.5];
            const [zx, zy] = headOf(born);
            if (born < -COMES || born > GOES || (zx > TOWER - 34 && zx < TOWER + 18)) continue;
            const wide = (1.5 + 0.55 * age) * sizeOf(born);
            g.globalAlpha = Math.min(1, age * 1.4) * (1 - smooth((age - 2.6) / 1.8)) * 0.9;
            at(g, zx - 10 * sizeOf(born), zy - (13 + 4 * age) * sizeOf(born), 0.16 * Math.sin(i * 2.4), wide, () => line(g, light ? tone(0.86, ink.sky) : tone(0.86, [186, 202, 238]), 0.52, "M-1 -1H1L-1 1H1"));
          }
          g.globalAlpha = 1;
          if (since > GOES) continue;
          const [[x, y], size] = [glide(since), sizeOf(since)];
          const lies = since === k ? carries : 0;
          g.globalAlpha = smooth((since + COMES) / 1.4);
          // Slow and even, and level just where it passes the face in the window.
          at(g, x, y + 0.8 * often(12), 0, size, () => sleeper(g, 0.5 + 0.42 * Math.cos(((t / 60) * 24 + 0.12) * TAU), 0.1 * lies + 0.03 * often(15, 1.2), 0.5 + 0.5 * often(15)));
          g.globalAlpha = 1;
        }
        front(g, 5 * often(1));
      },
    },
  };
};
