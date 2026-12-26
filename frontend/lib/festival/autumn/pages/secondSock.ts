import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { quietWood } from "./quietWood";

/** The chair, the stool the feet lie on, the basket with the wool, and the stove. */
const [CHAIR, STOOL, BASKET, STOVE] = [-20, 25, 15, 116];
/** Where the two heels lie on the stool, side by side: the nearer one, in its sock, and the bare one behind it. */
const [SOCK, BARE] = [[50, -22.6], [35, -30.4]] as const;
/** Seconds between two pulls at the thread. */
const PULL = 5;

/** Follow: one sock is ready and on its foot. The other foot is cold, waits, and is rubbed warm by the first. */
export const secondSock: MakeOwnPage = (look) => {
  const { light, ground, shine, sleeve, pick, ink, pale, near, dusk, behind, woodDark, wood, skinOf, face, warmEdge } = quietWood(look);
  const own = skinOf("tan");
  const [chair, chairDark, chairLight] = [ink(0.92, 0.62, [92, 124, 104]), ink(0.94, 0.52, [62, 92, 78]), ink(0.88, 0.68, [124, 156, 130])];
  const [wool, stripe, stripeDark] = [ink(0.96, 0.8, [232, 172, 74]), ink(0.96, 0.72, [204, 78, 62]), ink(0.96, 0.6, [160, 52, 46])];
  const [trousers, trousersFar, trousersDark, sleeveInk, sleeveDark] = [ink(0.92, 0.6, [98, 92, 116]), ink(0.92, 0.54, [82, 77, 101]), ink(0.92, 0.46, [60, 56, 78]), ink(0.92, 0.7, [150, 110, 140]), ink(0.92, 0.56, [114, 78, 106])];
  const [grey, greyDark, steel] = [pick("#cbc7ce", "#b4aeb8"), pick("#b9b4be", "#9d97a3"), pick("#8d8a99", "#c4c0cc")];
  const [iron, ironLight, ironDark] = [pick("#565260", "#4a4656"), pick("#767282", "#625e70"), pick("#3c3944", "#322f3c")];
  const [embers, flame] = [light ? "#ec7e3a" : "#d9803c", light ? "#ffd27a" : "#fff0c8"];

  /** A foot that lies on its heel, the toes up. The heel is at 0, 0. */
  const foot = (g: Pen, toes: number, sock: boolean) => {
    if (sock) {
      const shape = new Path2D("M-22 -7.4L-4 -8Q-1.4 -9 -1 -14Q-.6 -20.4 3.2 -20.4Q7 -20.4 6.8 -14L6 -3Q5.6 1.4 1 1.4Q-4 1.4 -8 .4L-22 1.6Z");
      g.save();
      g.clip(shape);
      fill(g, wool, "M-26 -26H12V6H-26Z");
      line(g, stripe, 2.6, "M-19 -12V6M-13.4 -12V6M-7.8 -12V6M-4 -11.4L10 -9.4M-4 -16L10 -14.4");
      fill(g, stripe, "M-3 -25H10V-17.6L-3 -18.6Z");
      oval(g, stripe, 2.6, 0.6, 5, 4);
      g.restore();
      line(g, stripeDark, 0.7, "M-21.6 -9V2.4");
      return;
    }
    fill(g, own.skin, "M-12.4 -7L-4 -7.4Q-1.6 -8 -1.2 -13L6.4 -13L6 -3Q5.6 1.4 1 1.4Q-4 1.4 -8 .2L-13 .4Z");
    line(g, own.shade, 0.7, "M-1.6 -7.4Q-.4 -4.6 -2 -2.4");
    // The toes, the big one next to us, and they do not keep still.
    for (const [x, y, late] of [[7.4, -13, -0.8], [5.6, -14.6, 0.6], [3.6, -15.8, -0.4]] as const) at(g, x, y, 0.3 + 0.24 * toes * late, 1, () => oval(g, own.shade, 0, -1, 1.7, 2.8));
    at(g, 1.4, -13, 0.34 * toes, 1, () => {
      oval(g, own.skin, 0, -3, 3, 4.6);
      line(g, own.shade, 0.7, "M-1.6 -6Q0 -7.4 1.6 -6");
    });
  };

  /** The head of whoever knits. `glances` from 0 to 1: up from the needles to the foot that waits. */
  const head = (g: Pen, t: number, glances: number) => {
    oval(g, greyDark, -8.6, -6.4, 5, 4.6);
    line(g, grey, 0.8, "M-12 -7.4Q-9 -9.6 -5.6 -7.4M-11.6 -5Q-9 -7 -6 -5");
    oval(g, grey, -1.8, -1.6, 9.8, 9.8);
    const { sights, y } = face(g, own, greyDark, { turn: 0.84 + 0.16 * glances, down: 1.9 - 1.3 * glances, open: blinks(t, 12), lids: 0.42 * (1 - glances), lift: 0.5 + 1.1 * glances, smile: 0.5 + 0.9 * glances, blush: 0.3, r: 1.4 });
    fill(g, grey, "M-8.6 3.4C-11.4 -11 3 -14.4 7.4 -5.9C3 -8 -1.4 -7 -4 -3.8C-5.4 -2 -5.4 1 -6 3.2Z");
    line(g, steel, 0.8, sights.map(({ x, wide }) => `M${x - 2.9 * wide} ${y + 0.4}a${2.9 * wide} 2.7 0 1 0 ${5.8 * wide} 0a${2.9 * wide} 2.7 0 1 0 ${-5.8 * wide} 0`).join("") + `M${sights[0].x + 2.9 * sights[0].wide} ${y}L${sights[1].x - 2.9 * sights[1].wide} ${y}M${sights[0].x - 2.9 * sights[0].wide} ${y}L-6 ${y - 1}`);
    warmEdge(g, 1, 9.6, 9.4, -0.6);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          const pane = "M-176 -84H-118V-34H-176Z";
          fill(g, pale, pane);
          dusk(g, pane, [-84, -34]);
          line(g, near, 3, `${pane}M-147 -84V-34M-176 -59H-118`);
          fill(g, near, "M-183 -34H-111V-29.6H-183Z");
          // The curtains, and a chest with a clock on it at the other end of the room.
          fill(g, near, "M-190 -90H-104V-87H-190ZM-188 -88H-172Q-172 -50 -184 -24H-190ZM-122 -88H-106L-104 -24H-110Q-122 -50 -122 -88Z");
          fill(g, pale, "M170 0V-36H216V0Z");
          line(g, near, 1.4, "M172 -24H214M172 -12H214M190 -30H196M190 -18H196M190 -6H196");
          fill(g, pale, "M184 -36V-48Q193 -58 202 -48V-36Z");
        });
        ground(g, light ? [200, 172, 146] : [102, 82, 70]);
        shine(g, STOVE, -20, 82);
        // The stove.
        line(g, ironDark, 3.4, `M${STOVE - 12} -8L${STOVE - 14} 0M${STOVE + 12} -8L${STOVE + 14} 0`);
        line(g, ironDark, 7, `M${STOVE + 4} -50V-72Q${STOVE + 4} -78 ${STOVE + 10} -78H${STOVE + 22}`);
        line(g, ironLight, 7.6, `M${STOVE + 4} -62V-63`);
        fill(g, ironLight, `M${STOVE + 25} -84H${STOVE + 28}V-72H${STOVE + 25}Z`);
        fill(g, iron, `M${STOVE - 17} -8V-46Q${STOVE} -51 ${STOVE + 17} -46V-8Q${STOVE} -4.6 ${STOVE - 17} -8Z`);
        fill(g, ironLight, `M${STOVE - 19} -46Q${STOVE} -53 ${STOVE + 19} -46V-43Q${STOVE} -49 ${STOVE - 19} -43Z`);
        fill(g, ironDark, `M${STOVE - 12} -37H${STOVE + 12}V-15H${STOVE - 12}Z`);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // It rains outside.
          g.save();
          g.clip(new Path2D("M-174 -82H-148.6V-60.6H-174ZM-145.4 -82H-120V-60.6H-145.4ZM-174 -57.4H-148.6V-36H-174ZM-145.4 -57.4H-120V-36H-145.4Z"));
          for (let i = 0; i < 12; i++) {
            const down = (t * (0.9 + (i % 3) * 0.15) * (20 / 21) + i * 0.37) % 1;
            line(g, near, 1, `M${-176 + i * 5.4 - 3 * down} ${-92 + 62 * down}l-1 7`);
          }
          g.restore();
        });
        // The fire behind the bars of its door.
        g.globalAlpha = 0.86 + 0.08 * often(31) + 0.06 * often(47, 1);
        fill(g, embers, `M${STOVE - 10} -35H${STOVE + 10}V-17H${STOVE - 10}Z`);
        fill(g, flame, `M${STOVE - 9.4} -17Q${STOVE - 8} ${-25 - 3 * often(26)} ${STOVE - 5} -20Q${STOVE - 2} ${-31 - 2 * often(37, 2)} ${STOVE + 1.4} -20Q${STOVE + 5} ${-27 + 3 * often(29, 1)} ${STOVE + 9.4} -17Z`);
        g.globalAlpha = 1;
        line(g, ironDark, 1.6, `M${STOVE - 5} -36V-16M${STOVE} -36V-16M${STOVE + 5} -36V-16`);

        const since = t % 20;
        const rubs = momentOf(since, [2, 10.4, 16.8], 2.2, 0.4);
        const rub = rubs * Math.sin((t / 60) * TAU * 66);
        const knits = Math.sin((t / 60) * TAU * 54);
        const k = (t % PULL) / PULL;
        const pulls = Math.sin(smooth(k / 0.16) * (1 - smooth((k - 0.16) / 0.16)) * Math.PI * 0.5);
        const rocks = 0.4 * often(14);
        const glances = momentOf(since, [6], 2.4, 0.4);
        // The back of the chair on the far side, whoever sits in it, the legs, the arm of the chair.
        at(g, CHAIR, 0, 0, 1, () => {
          line(g, woodDark, 3.6, "M-22 -8L-25 0M22 -8L23 0");
          fill(g, chairDark, "M-22 -10C-28 -40 -26 -70 -20 -79C-15 -85 -3 -85 0 -78C3 -70 1 -62 4 -56L6 -10Z");
          fill(g, sleeveInk, "M-8 -30C-9 -48 -6 -58 2 -59.6Q10 -60 12.4 -52Q15 -40 13 -30Z");
          line(g, sleeveDark, 2.6, "M-1 -58.8Q4 -55.4 9 -58.2");
          at(g, 5.4 + rocks * 0.5 + 0.8 * glances, -67.6 + rocks * 0.4 - 0.6 * glances, 0.3 - 0.26 * glances, 1, () => head(g, t, glances));
        });
        /** One leg: where its heel is, and whether its sock is ready. The one behind lies a little higher, so that one sees all of both. */
        const leg = ([x, y]: Place, toes: number, ready: boolean, turn: number) => {
          sleeve(g, ready ? trousers : trousersFar, trousersDark, 9.6, `M${CHAIR + 8} ${ready ? -28 : -34}Q${CHAIR + 26} ${(ready ? -37 : -45) + rocks * 0.3} ${x - (ready ? 21 : 13.6)} ${y - 3.4}`);
          at(g, x, y, turn, 1, () => foot(g, toes, ready));
          if (!ready) line(g, trousersDark, 1.8, `M${x - 12} ${y - 8.6}L${x - 14.4} ${y + 1}`);
        };
        fill(g, wood, `M${STOOL - 18} -17H${STOOL + 30}V-13.6H${STOOL - 18}Z`);
        line(g, woodDark, 3, `M${STOOL - 13} -13.6L${STOOL - 16} 0M${STOOL + 25} -13.6L${STOOL + 28} 0`);
        fill(g, chair, `M${STOOL - 19} -17V-23H${STOOL + 31}V-17Z`);
        fill(g, chairLight, `M${STOOL - 19} -22Q${STOOL - 18} -31 ${STOOL - 10} -31H${STOOL + 22}Q${STOOL + 30} -31 ${STOOL + 31} -22Q${STOOL + 6} -20 ${STOOL - 19} -22Z`);
        const wriggles = momentOf(since, [6, 14, 19.6], 1.4, 0.2) * Math.sin((t / 60) * TAU * 90);
        leg(BARE, wriggles, false, 0.04 * wriggles);
        leg([SOCK[0] - 7.4 * rubs + 1.8 * rub, SOCK[1] - 2.4 * rubs], 0, true, 0.05 * rub - 0.12 * rubs);
        at(g, CHAIR, 0, 0, 1, () => {
          fill(g, chair, "M-24 -8C-30 -40 -29 -70 -23 -79C-19 -84 -9 -83 -7 -76C-5 -66 -9 -52 -6 -40H22Q29 -40 29 -33Q29 -28 25 -27L26 -8Q0 -5 -24 -8Z");
          line(g, chairDark, 1.1, "M-6 -40Q-5 -32 2 -31H22M-19 -72Q-24 -44 -19 -14");
          line(g, chairLight, 1.6, "M-3 -37.6H21");
        });
        // The hands over the arm of the chair, the second sock, and the thread down to the ball.
        const [hx, hy] = [CHAIR + 26, -49 + 0.5 * knits - 2.6 * pulls];
        const ball = [BASKET + 0.6 * pulls, -13 - 3.4 * pulls] as const;
        line(g, stripe, 0.9, `M${hx + 1} ${hy + 2}Q${hx - 2 + 5 * (1 - pulls)} ${(hy + ball[1]) / 2 + 6 * (1 - pulls)} ${ball[0] + 3} ${ball[1] - 4}`);
        sleeve(g, sleeveInk, sleeveDark, 7, `M${CHAIR + 2} -54Q${CHAIR + 8} -43 ${hx - 4} ${hy + 0.6}`);
        fill(g, wool, `M${hx - 2.6} ${hy + 1}H${hx + 8.6}L${hx + 8} ${hy + 10}H${hx - 2}Z`);
        line(g, stripe, 2.2, `M${hx - 2} ${hy + 5}H${hx + 8}M${hx - 1.6} ${hy + 9.4}H${hx + 7.6}`);
        line(g, steel, 1.2, `M${hx - 7} ${hy - 6 - knits}L${hx + 11} ${hy + 1.6}M${hx + 13} ${hy - 6 + knits}L${hx - 3} ${hy + 1.6}`);
        oval(g, own.shade, hx + 7.4, hy + 0.4 - 0.7 * knits, 2.8, 2.5);
        oval(g, own.skin, hx - 1.6, hy + 0.6 + 0.7 * knits, 3, 2.7);
        // The basket.
        at(g, ball[0], ball[1], 0.7 * Math.floor(t / PULL) + 0.7 * smooth(k / 0.3), 1, () => {
          oval(g, stripe, 0, 0, 6.6);
          line(g, stripeDark, 0.8, "M-5.4 -2.6Q0 -5 5.4 -2.4M-6 1Q0 -2 6.2 1.4M-4 4.6Q-1 0 1 -6");
        });
        oval(g, wool, BASKET - 7, -11, 5);
        fill(g, wood, `M${BASKET - 14} -11H${BASKET + 12}L${BASKET + 9} 0H${BASKET - 11}Z`);
        line(g, woodDark, 0.9, `M${BASKET - 13} -7.4H${BASKET + 11}M${BASKET - 12} -3.8H${BASKET + 10}M${BASKET - 7} -11L${BASKET - 6} 0M${BASKET - 1} -11V0M${BASKET + 5} -11L${BASKET + 4} 0`);
      },
    },
  };
};
