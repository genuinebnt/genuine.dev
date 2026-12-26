import type { MakeOwnPage } from "../../costume";
import { GROUND_ENDS } from "../../ground";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { RIGHT } from "../../vista";
import { outOfSight } from "./outOfSight";

/** The boards, from the left to the right: where the first one begins, how broad each is, and how many of them somebody has to cross. */
const BOARDS = { x: -14, wide: 21, many: 6 };
/** The front edge of the floor, and how low the blind hangs: down to the knee. */
const [FLOOR, BLIND] = [-13, -48];
/** The guard's lamp; and the guard lies from here to there, first the feet and last the head. */
const [LAMP, GUARD] = [121, { feet: 146.4, chin: 200, y: FLOOR + 3 }];
/** One board every five seconds, there and back again, and at each end he turns round. A page opens just after a note. */
const [BEAT, LANDS] = [5, 1.9];
/** On which board each foot is after each of the twelve steps, and which foot it was: over there and back. */
const STEPS = [[0, 1], [2, 1], [2, 3], [4, 3], [4, 5], [4, 5], [4, 5], [4, 3], [2, 3], [2, 1], [0, 1], [0, 1]] as const;
/** So long the guard takes for one breath. */
const SNORE = 4;
/** Every fourth board is out of tune. */
const isFalse = (step: number) => step % 4 === 0;
/** How high each board sings. */
const NOTES = [0, 2, 4, 1, 3, 5] as const;

/** Series: old houses have a floor that sings under every step, so that nobody creeps in. By now it is a tune. */
export const floorThatSings: MakeOwnPage = (look) => {
  const kit = outOfSight(look);
  const { ink, light, tone, pick, wash, wood, woodDark, cloths, plate, shade, shine, paperLamp, sock, dusk, pale, near, behind, skins, head, TAU } = kit;
  const [board, boardDark, boardEnd] = [pick("#d9b691", "#6f5a55"), pick("#a87a56", "#4a3b3c"), pick("#c0956d", "#5a4848")];
  const [bamboo, bambooDark] = [pick("#e6dcae", "#5f5c48"), pick("#cbbd86", "#4a4838")];
  const place = (i: number) => BOARDS.x + (i + 0.5) * BOARDS.wide;
  const trousers = cloths.indigo;
  const farSkin = pick("#cd9670", "#ab7c60");
  const [linen, linenDark] = [pick("#fbf6ec", "#d8d2dc"), pick("#ddd3c4", "#aaa3b8")];

  /** One board of the floor with its front end to us, `dips` deep, and tilted a little where it is out of tune. */
  const oneBoard = (g: Pen, x: number, wide: number, dips: number, tilt = 0) => at(g, x, dips, tilt, 1, () => {
    fill(g, board, `M${-wide / 2} ${FLOOR}H${wide / 2}V-6H${-wide / 2}Z`);
    fill(g, boardEnd, `M${-wide / 2} -6.4H${wide / 2}V0H${-wide / 2}Z`);
    line(g, boardDark, 0.8, `M${-wide / 2} ${FLOOR}V0M${-wide / 2} -6.4H${wide / 2}`);
    line(g, boardDark, 0.6, `M${-wide * 0.28} -9.8h${wide * 0.34}M${-wide * 0.1} -3.2q3 -1.8 6 0`);
  });
  /** A note. One that is out of tune hangs askew. */
  const note = (g: Pen, colour: string, isTwo: boolean) => {
    if (isTwo) {
      line(g, colour, 1.3, "M-2.2 0V-11L6.2 -13V-2");
      line(g, colour, 2.4, "M-2 -11L6 -13");
      oval(g, colour, 4, -1.8, 2.9, 2.2, -0.35);
    } else {
      line(g, colour, 1.3, "M-2 0V-13");
      fill(g, colour, "M-2.6 -13.6C-1.6 -9.6 5.4 -9.4 3.2 -2.6C3 -6.4 -.4 -7.4 -2.6 -8.4Z");
    }
    oval(g, colour, -4.4, 0.2, 2.9, 2.2, -0.35);
  };
  /** The blind: bamboo beside bamboo, with two ribbons down it, and its hem. */
  const blind = (g: Pen, x0: number, x1: number, low: number) => {
    fill(g, bamboo, `M${x0} -140H${x1}V${low}H${x0}Z`);
    for (let y = -138; y < low; y += 3.1) line(g, bambooDark, 0.6, `M${x0} ${y}H${x1}`);
    const cloth = wash(ink.pine, 0.84, 0.56);
    for (const u of [0.16, 0.84]) fill(g, cloth, `M${x0 + (x1 - x0) * u - 3} -140h6V${low}h-6Z`);
    plate(g, cloth, `M${x0 - 1} ${low - 5}H${x1 + 1}V${low}H${x0 - 1}Z`, 0.7);
  };
  /** A bare foot of somebody who lies on their back, its heel at 0, 0 and its toes up, 11 high. The great toe `beats` from 0 to 1, and `spreads` is how far the others move away from it. */
  const foot = (g: Pen, isNear: boolean, beats: number, spreads: number) => {
    const { skin, shade: folds } = skins.tan;
    const colour = isNear ? skin : farSkin;
    for (const [i, r] of [1.1, 1.2, 1.3].entries()) at(g, 3 - i * 1.5 + (0.5 - i * 0.2) * spreads, -8.4 - i * 0.4, 0.2, 1, () => line(g, colour, 1.8 * r, "M0 0V-1.2"));
    fill(g, colour, "M9 -.2H.6C-2.6 -.2 -3.2 -3 -2.2 -5C-1.6 -6.4 -2.8 -8 -2 -9.6H3.4C4 -7 4.6 -5.6 9 -5.2Z");
    at(g, -1.2, -8.8, -0.06 - 0.34 * beats, 1, () => line(g, colour, 3.2, "M0 0V-1.8"));
    if (isNear) line(g, folds, 0.7, "M-.4 -3.4q1.6 .8 2.4 2.4");
  };

  const GARDEN = `M${GROUND_ENDS} -84H244V${FLOOR}H${GROUND_ENDS}Z`;
  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          dusk(g, GARDEN, [-84, -30]);
          // A garden wall, gravel that has been raked in rings, and three stones.
          fill(g, pale, "M-330 -26V-54H244V-26Z");
          fill(g, near, "M-330 -52V-58H244V-52Z");
          g.save();
          g.beginPath();
          g.rect(-330, -27, 574, 27);
          g.clip();
          fill(g, pale, `M-330 -26H244V${FLOOR}H-330Z`);
          for (const [x, y, r, count] of [[-150, -20, 20, 5], [-70, -19, 13, 4], [66, -19, 22, 5]] as const) for (let i = 1; i < count; i++) {
            g.strokeStyle = near;
            g.lineWidth = 0.9;
            g.beginPath();
            g.ellipse(x, y, r + i * 11, 2.4 + i * 2, 0, 0, TAU);
            g.stroke();
          }
          g.restore();
          fill(g, near, "M-171 -19C-172 -34 -160 -46 -149 -44C-136 -44 -128 -30 -129 -19ZM-84 -18C-85 -28 -76 -34 -68 -32C-59 -31 -56 -24 -57 -18ZM44 -18C44 -30 58 -36 68 -34C82 -34 88 -26 88 -18Z");
        }, [-330, 300]);
        for (let x = BOARDS.x - BOARDS.wide / 2; x > GROUND_ENDS; x -= BOARDS.wide) {
          // To the left the floor comes out of the page.
          g.globalAlpha = smooth((x - GROUND_ENDS) / 190);
          oneBoard(g, x, BOARDS.wide, 0);
        }
        g.globalAlpha = 1;
        for (let x = place(BOARDS.many); x < RIGHT + 20; x += BOARDS.wide) oneBoard(g, x, BOARDS.wide, 0);
        plate(g, wood, `M-36 ${FLOOR}V-140H-27V${FLOOR}Z`, 0.8);
        line(g, woodDark, 0.8, `M-29.6 ${FLOOR}V-140`);
        blind(g, -190, -42, -82);
        blind(g, -21, 244, BLIND);
        at(g, LAMP, FLOOR + 2, 0, 1, () => paperLamp(g, 14, 19));
        // The bed: a thin mattress on the boards, and a pillow.
        shade(g, 180, GUARD.y + 0.6, 46);
        fill(g, linenDark, `M136 ${GUARD.y}Q133.6 ${GUARD.y - 2} 136 ${GUARD.y - 4}H222Q224.4 ${GUARD.y - 2} 222 ${GUARD.y}Z`);
        fill(g, linen, `M136 ${GUARD.y - 1.4}Q134.6 ${GUARD.y - 3} 137 ${GUARD.y - 4.4}H221Q223.4 ${GUARD.y - 3} 222 ${GUARD.y - 1.4}Z`);
        fill(g, linenDark, `M200 ${GUARD.y - 3.4}C197 ${GUARD.y - 8} 199 ${GUARD.y - 10} 204 ${GUARD.y - 9.6}H217C223 ${GUARD.y - 10.6} 224.6 ${GUARD.y - 7} 222 ${GUARD.y - 3.4}Z`);
        fill(g, linen, `M201.4 ${GUARD.y - 5}C199.6 ${GUARD.y - 8.6} 201 ${GUARD.y - 9.6} 205 ${GUARD.y - 9}H216.4C221.6 ${GUARD.y - 9.8} 222.8 ${GUARD.y - 7.4} 221 ${GUARD.y - 5}Z`);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // The shadow of a branch goes over the wall and back.
          const sways = 5 * often(4);
          g.save();
          g.beginPath();
          g.rect(-330, -52, 544, 26);
          g.clip();
          line(g, near, 3, `M-196 -26Q-170 -44 ${-120 + sways} -46`);
          for (const [x, y] of [[-182, -38], [-166, -44], [-150, -40], [-138, -48], [-124, -43], [-112, -49]] as const) oval(g, near, x + sways * (1 + (x + 180) / 90), y, 8, 2.6, 0.5 + 0.1 * often(7, x));
          g.restore();
        }, [-330, 214]);
        const time = (t + LANDS + 1.1) % 60;
        const step = Math.floor(time / BEAT);
        const u = time - step * BEAT;
        const [from, to] = [STEPS[(step + 11) % 12], STEPS[step]];
        const wrong = isFalse(step);
        const sung = u - LANDS;
        // The board that sings, and how it sings.
        const moved = from[0] !== to[0] ? 0 : from[1] !== to[1] ? 1 : step === 5 || step === 11 ? 0 : 1;
        const sings = to[moved];
        for (let i = 0; i < BOARDS.many; i++) {
          const rings = i === sings ? smooth(sung / 0.12) * Math.exp(-1.6 * Math.max(0, sung)) : 0;
          oneBoard(g, place(i), BOARDS.wide, 2.4 * rings * Math.abs(Math.cos(sung * 9)), wrong ? 0.05 * rings * Math.sin(sung * 14) : 0);
        }

        // The lamp shines on the boards that move, too.
        shine(g, LAMP, FLOOR - 9, 52);

        // He goes to the right for half a minute, and then he goes back. At the ends each foot turns round by itself.
        const facing = (foot: number) => {
          const turnsBack = foot === 0 ? 5 : 6;
          const turnsAgain = foot === 0 ? 11 : 0;
          const half = 1 - 2 * smooth((u - 0.9) / 0.5);
          if (step === turnsBack) return half;
          if (step === turnsAgain) return -half;
          return foot === 0 ? (step > 5 && step < 11 ? -1 : 1) : step > 6 && step < 12 ? -1 : 1;
        };
        for (const foot of [1, 0]) {
          const isMoving = foot === moved;
          const k = isMoving ? smooth((u - 0.5) / (LANDS - 0.6)) : 1;
          const lift = isMoving ? smooth(u / 0.5) * (1 - smooth((u - LANDS + 0.35) / 0.35)) : 0;
          // Where it was out of tune the other foot has stopped in the air, and stays there until nobody has woken up.
          const freezes = wrong && !isMoving ? smooth((sung - 0.05) / 0.2) * (1 - smooth((sung - 2.1) / 0.5)) : 0;
          const x = place(from[foot]) + (place(to[foot]) - place(from[foot])) * k;
          const y = FLOOR - 9 * lift - 6 * freezes + (isMoving && sung > 0 ? 1.4 * Math.exp(-2 * sung) : 0);
          shade(g, x + 4 * (facing(foot) || 0), FLOOR + 1.2, 15, 1 - 0.7 * Math.max(lift, freezes));
          g.save();
          g.beginPath();
          g.rect(-110, BLIND, 350, 60);
          g.clip();
          at(g, x - 2, y + 0.6, 0, 1, () => {
            g.scale((facing(foot) || 0.01) * 1.12, 1.12);
            const colour = foot ? trousers.cloth : trousers.shade;
            const leans = -4 * lift;
            line(g, colour, 9.4, `M-2 -13L${-5 + leans} -48`);
            line(g, foot ? trousers.shade : trousers.cloth, 1.1, "M-6 -17l8 -1.4M-6.6 -21l8 -1.4M-7 -25l8 -1.4");
            // In the air the toes are up, or one could think that nobody stands on these feet.
            const inTheAir = Math.max(lift, freezes);
            at(g, -8, -6, -0.36 * inTheAir, 1, () => at(g, 8, 6, 0, 1, () => sock(g, colour, 0.16 * (1 - inTheAir))));
          });
          g.restore();
        }

        // Somebody lies asleep there on their back, from the pillow to the toes, and the quilt goes up and down. The toe beats time, and it has heard the wrong note as well.
        const waits = wrong ? smooth(sung / 0.12) * (1 - smooth((sung - 2.4) / 0.4)) : 0;
        const beats = (0.5 + 0.5 * often(60)) * (1 - waits) + 1.1 * waits;
        const breath = 0.5 - 0.5 * Math.cos((t / SNORE) * TAU);
        // Now and then one foot scratches the other. Nobody who is not alive does that.
        const itches = step % 4 === 2 ? smooth((u - 1) / 0.5) * (1 - smooth((u - 3.4) / 0.5)) : 0;
        const starts = waits * Math.exp(-3 * Math.max(0, sung)) * Math.sin(sung * 40);
        at(g, 0, GUARD.y - 4, 0, 1, () => {
          for (const isNear of [false, true]) {
            const rubs = isNear ? itches : 0;
            at(g, GUARD.feet - (isNear ? 0 : 6) - 3.6 * rubs, -(1.6 + 1.2 * Math.sin(u * 13)) * rubs, (isNear ? 0.06 : -0.12) - 0.16 * rubs + 0.06 * starts, 1, () =>
              foot(g, isNear, isNear ? beats : 1.1 * waits, waits));
          }
          // The neck and the collar of a night shirt, and the head on its pillow, its face to us.
          fill(g, linenDark, "M186 0V-15C192 -17 198 -15 201 -11L200 -2Z");
          at(g, GUARD.chin, -12.4 - 0.4 * breath, 1.36 + 0.02 * often(5), 0.76, () => head(g, { skin: skins.tan, hair: "short", ink: pick("#3d3440", "#4c4350"), whiskers: pick("#3d3440", "#4c4350") }, { open: 0, says: 0.5 * breath * (1 - waits), brows: 1.4 * waits }));
          const top = -17 - 3 * breath;
          const quilt = `C147.4 -8 149 -11 155 -11C162 -11 165 -13.6 170 ${top + 2.4}C176 ${top - 1.6} 186 ${top - 1} 192 -15.4Q196 -12.6 196.6 -6L195.6 3.6`;
          fill(g, cloths.plum.cloth, `M147.6 3.6${quilt}Z`);
          g.save();
          g.clip(new Path2D(`M147.6 3.6${quilt}Z`));
          fill(g, cloths.plum.shade, "M140 4V.4Q170 -3 200 .4V4Z");
          line(g, cloths.plum.shade, 1, `M160 -14Q157 -6 159 4M172 ${top}Q168 -8 170 4M184 ${top}Q183 -8 183 4`);
          g.restore();
          // The upper end of it is turned over.
          line(g, linen, 3.4, "M192.4 -14.6Q195.4 -11 195.4 -5L194.6 2");
        });
        // What one hears of it stops as well, until it is quiet again.
        for (let back = 0; back < 3; back++) {
          const age = t - (Math.floor(t / SNORE) - back + 0.55) * SNORE;
          if (age < 0 || age > 5) continue;
          const heard = (((t - age + LANDS + 1.1) % 60) + 60) % 60;
          if (isFalse(Math.floor(heard / BEAT)) && heard % BEAT > LANDS - 0.4) continue;
          g.save();
          g.globalAlpha = smooth(age / 0.4) * (1 - smooth((age - 3.4) / 1.6));
          at(g, GUARD.chin - 2 + 2.6 * age, BLIND - 7 - 6.4 * age, 0.16 * Math.sin(age + back), 0.9 + 0.32 * age, () => line(g, tone(light ? 0.9 : 0.92, light ? ink.cloth : ink.lamp), 1.5, "M-2.6 -2.8H2.6L-2.6 2.8H2.6"));
          g.restore();
        }

        // What has been sung goes up before the blind, one note after the other.
        for (let back = 0; back < 3; back++) {
          const [which, age] = [(step - back + 12) % 12, sung + back * BEAT];
          if (age < 0 || age > 7.4) continue;
          const [a, b] = [STEPS[(which + 11) % 12], STEPS[which]];
          const on = a[0] !== b[0] ? b[0] : a[1] !== b[1] ? b[1] : which === 5 || which === 11 ? b[0] : b[1];
          const flat = isFalse(which);
          g.save();
          g.globalAlpha = smooth(age / 0.25) * (1 - smooth((age - 5.6) / 1.6));
          at(g, place(on) + 9 + 3 * Math.sin(age * 1.4 + which), FLOOR - 25 - NOTES[on] * 2.6 - 26 * smooth(age / 6) + (flat ? 5 * smooth((age - 0.6) / 2) : 0), flat ? 0.34 * smooth(age / 0.3) + 0.06 * Math.sin(age * 24) * Math.exp(-age) : 0.08 * Math.sin(age * 2), flat ? 1.16 + 0.9 * smooth(age / 0.35) : 1.16, () =>
            note(g, flat ? wash(ink.red, 1, 0.96) : tone(light ? 0.9 : 0.92, light ? ink.cloth : ink.lamp), which % 2 === 1));
          g.restore();
        }
      },
    },
  };
};
