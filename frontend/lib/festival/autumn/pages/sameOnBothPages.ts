import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, haze, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { quietWood } from "./quietWood";

const [MUSHROOM, BOOK] = [40, 98];
/** How long each half of his arms is: of the one under his chin, and of the one that points. */
const ARMS = { props: 14.4, points: 12.6 };
/** Seconds of every twenty at which he looks at the book, and when he looks up, no wiser than before. */
const [READS, SIGHS] = [[4.4, 10.6], 15.6];

/** Wiki: is it this one? In the book there are two of them, one may be eaten and one must not, and they look exactly the same. It stays where it is. */
export const sameOnBothPages: MakeOwnPage = (look) => {
  const { light, ground, leavesLie, lamp, glass, burns, shed, sleeve, pick, ink, pale, near, behind, skinOf, hairOf, face, warmEdge } = quietWood(look);
  const own = skinOf("light");
  const hair = hairOf([84, 58, 44]);
  // The back is a tone darker than the sleeves, for both arms lie in front of it.
  const back = ink(0.9, 0.56, [68, 112, 95]);
  // The far arm is darker still, so that nobody takes the two for one.
  const [farJacket, farJacketDark] = [ink(0.94, 0.46, [46, 84, 72]), ink(0.96, 0.38, [32, 60, 52])];
  const [jacket, jacketDark, trousers, boot, sole] = [ink(0.9, 0.64, [84, 132, 112]), ink(0.92, 0.52, [54, 96, 82]), ink(0.84, 0.52, [98, 96, 126]), ink(0.88, 0.54, [120, 82, 60]), ink(0.94, 0.5, [72, 52, 48])];
  const [wool, woolDark] = [ink(0.94, 0.72, [226, 160, 62]), ink(0.94, 0.58, [184, 120, 40])];
  const [cap, capDark, stem, stemDark] = [ink(0.96, 0.76, [184, 96, 54]), ink(0.96, 0.62, [142, 66, 40]), pick("#f3e6cc", "#c9bb9f"), pick("#dcc7a2", "#a5957a")];
  const [paper, paperDark, print] = [pick("#fffaf0", "#d3cbbd"), pick("#d9c9ae", "#8f8676"), pick("#b7aa96", "#847a6c")];

  /** The mushroom, 34 high: a fat stem and a brown cap. */
  const mushroom = (g: Pen) => {
    fill(g, stem, "M-6 -20C-6.4 -12 -10.4 -6 -8.6 1H8.6C10.4 -6 6.4 -12 6 -20Z");
    fill(g, stemDark, "M2 -20C3 -10 6 -6 4 1H8.6C10.4 -6 6.4 -12 6 -20Z");
    fill(g, stemDark, "M-15 -18.4Q0 -13.4 15 -18.4V-20H-15Z");
    fill(g, cap, "M-18.4 -19.6C-19 -39 19 -39 18.4 -19.6Q0 -15.6 -18.4 -19.6Z");
    fill(g, capDark, "M8 -33.4C16 -30 18.6 -25 18.4 -19.6Q12 -18 4 -17.6C10 -22 11 -28 8 -33.4Z");
    line(g, pick("rgba(255,240,220,.7)", "rgba(255,226,190,.34)"), 1.8, "M-11.6 -27.4Q-9 -31 -4.6 -32");
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The trunks of the wood, in two rows; above they are lost in the mist.
          const rises = (ink_: string) => {
            const up = g.createLinearGradient(0, 0, 0, -96);
            for (const [at_, alpha] of [[0, 1], [0.5, 0.8], [1, 0]] as const) up.addColorStop(at_, `rgba(${ink_.slice(4, -1)},${alpha})`);
            return up;
          };
          for (const [x, wide] of [[-286, 10], [-232, 13], [-196, 9], [-128, 12], [-84, 9], [122, 9], [162, 12], [214, 10]] as const) fill(g, rises(pale), `M${x - wide * 0.7} 0L${x - wide / 2} -96H${x + wide / 2}L${x + wide * 0.7} 0Z`);
          for (const [x, wide] of [[-258, 17], [-162, 19], [188, 16]] as const) fill(g, rises(near), `M${x - wide * 0.8} 0Q${x - wide * 0.5} -10 ${x - wide / 2} -96H${x + wide / 2}Q${x + wide * 0.5} -10 ${x + wide * 0.8} 0Z`);
        });
        ground(g, light ? [184, 172, 126] : [70, 66, 46]);
        leavesLie(g, 136, 204, 5);
        leavesLie(g, -150, -96, 4);
        if (!light) haze(g, 44, 0, 84, 5, 0, `rgb(${lamp})`, 0.24);
        at(g, MUSHROOM, 1, -0.03, 0.94, () => mushroom(g));
        // The book leans against a stone, and on both its pages there is the same picture.
        fill(g, pick("#c9c4bb", "#4f4b48"), `M${BOOK - 12} 1C${BOOK - 14} -14 ${BOOK + 6} -28 ${BOOK + 22} -26C${BOOK + 38} -23 ${BOOK + 42} -10 ${BOOK + 42} 1Z`);
        at(g, BOOK, 1, 0.04, 1, () => {
          fill(g, capDark, "M-29.6 -34.6L0 -31L31.6 -35.6V-.6L0 1.6L-29.6 -.2Z");
          for (const side of [-1, 1]) {
            const page = `M0 -31.4Q${side * 12} -37.4 ${side * 28.6} -35.4V-2.4Q${side * 12} -4 0 0Z`;
            fill(g, paper, page);
            line(g, paperDark, 0.6, page);
            at(g, side * 14.6 - 6, -14.2, 0, 0.4, () => mushroom(g));
            line(g, print, 0.9, `M${side * 4} -8.8L${side * 25} -9.8M${side * 4} -5.6L${side * 20} -6.6`);
          }
          // The one may be eaten, and the other one must not.
          line(g, ink(0.96, 0.74, [70, 146, 84]), 2.8, "M-11.8 -21.6L-8.4 -17.2L-2.8 -27.4");
          line(g, ink(0.96, 0.78, [206, 56, 50]), 2.8, "M17.4 -27L25.6 -17.8M25.6 -27.4L17.4 -17.4");
        });
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => haze(g, -170 + 34 * often(1), -26 + 3 * often(2), 90, 9, 0, light ? "rgb(255,255,255)" : "rgb(150,140,124)", light ? 0.8 : 0.16));
        const reads = momentOf(since, READS, 3.2, 0.5);
        const sighs = momentOf(since, [SIGHS], 2.6, 0.5);
        const breath = 0.6 * often(15);
        // Down to the mushroom, up to the book; and in between he looks at nobody, for it cannot be.
        const passes = 4 * reads * (1 - reads);
        const [hx, hy] = [1.6 - 1.4 * reads - 1.6 * sighs, -27.6 - 5.2 * reads - 0.4 * breath - 3 * sighs];
        // The lamp on his forehead shines on whatever he looks at.
        const shines = 8.4 * (0.62 + 0.3 * reads - 0.4 * passes - 0.5 * sighs);
        if (burns) shed(g, hx + shines + 5, hy - 5, 66, 0.4);
        // He lies on his front, his boots in the air.
        for (const [x, late, shift] of [[-76, 0, -3], [-72, 1.5, 0]] as const) {
          const swing = 0.3 * often(9, late);
          const [fx, fy] = [x + 9 * Math.sin(swing), -7 - 21 * Math.cos(swing)];
          sleeve(g, trousers, jacketDark, 9.4, `M-36 ${-8 + shift}L${x} -6L${fx} ${fy}`);
          at(g, fx, fy, swing, 1, () => {
            fill(g, boot, "M-5.6 3.4V-3.4Q-14 -4 -14 -8.6H5.6V3.4Z");
            fill(g, sole, "M-14.6 -8H6V-11H-12Q-14.6 -10.6 -14.6 -8Z");
          });
        }
        fill(g, trousers, "M-60 .4L-62 -12.4Q-50 -15.8 -40 -15.4L-28 -13V1Z");
        // Between the collar and the beard there is a neck, for he lifts his head to look at the book.
        line(g, own.shade, 7, `M-3 -16L${hx - 0.6} ${hy + 5}`);
        // The chin is on the far fist, whose elbow is on the ground on the other side of him. When he lifts his head, there is nothing left to prop, and the fist sinks to the ground.
        const [fistX, fist] = [4.6 + 5 * reads, -17 - 0.4 * breath * (1 - reads) + 12 * reads - 0.8 * sighs];
        const farShoulder = [-3, -14] as const;
        sleeve(g, farJacket, farJacketDark, 6.2, `M${farShoulder}L${elbow(farShoulder, [fistX, fist + 1.6 * (1 - reads)], ARMS.props, [0.3, 1])}L${fistX} ${fist + 1.6 * (1 - reads)}`);
        fill(g, back, `M-40 1C-44 -13 -36 ${-17 - breath} -26 ${-18.6 - breath}C-16 -22 -4 -23 2 -17Q4 -8 -2 1Z`);
        line(g, jacketDark, 0.9, "M-36 -1Q-20 -5 -4 -2");
        at(g, hx, hy, 0.34 - 0.44 * reads - 0.36 * sighs, 1, () => {
          oval(g, hair, -1.8, -0.6, 10, 9.6);
          const { x, wide, mouth } = face(g, own, hair, { turn: 0.62 + 0.38 * reads - 0.42 * passes - 0.5 * sighs, down: 1.5 - 1.2 * reads - 2 * sighs, open: blinks(t, 9), lift: 0.4 + 0.8 * reads, smile: 0.1 - 0.7 * sighs, r: 1.6 });
          const cx = x * 0.6;
          const front = Math.min(8.3, cx + 8);
          fill(g, hair, `M${cx - 8} 1.6C${cx - 8} 8 ${cx - 4} 11 ${cx} 11C${cx + 4} 11 ${front} 8 ${front} 1.6C${front - 1.6} 4.6 ${x + 3.6} 3.6 ${x + 2.6} ${mouth - 1.4}Q${x} ${mouth - 2.6} ${x - 2.6} ${mouth - 1.4}C${x - 3.6} 3.6 ${cx - 6} 4.6 ${cx - 8} 1.6Z`);
          line(g, own.shade, 1, `M${x - 1.8 * wide} ${mouth + 0.7}Q${x} ${mouth + 1 - 0.9 * sighs} ${x + 1.8 * wide} ${mouth + 0.7}`);
          fill(g, wool, "M-10.4 -3.4C-11.6 -14.6 10.4 -15 9.4 -4Q-.4 -7.4 -10.4 -3.4Z");
          line(g, woolDark, 2.8, "M-10.2 -3.8Q-.4 -7.6 9.4 -4.2");
          warmEdge(g, 1, 9.6, 9.4, -1.4);
          fill(g, sole, `M${shines - 3.6} -10.4h5.6q1.4 0 1.4 1.4v3.6q0 1.4 -1.4 1.4h-5.6Z`);
          oval(g, glass("#e9eef2", "#fff0c4"), shines + 2.4, -7.2, 1.7, 2.7);
        });
        oval(g, own.skin, fistX + 0.6 + 0.8 * reads, fist, 3.3, 2.8);
        // The near arm lies before him from its own shoulder on, and one finger points at what he means: this one here.
        const [px, py] = [13.4 - 0.6 * reads, -6.6 - 7 * reads + 0.4 * often(33)];
        sleeve(g, jacket, jacketDark, 6.4, `M-11 -13L${elbow([-11, -13], [px, py], ARMS.points, [0.2, 1])}L${px - 0.8} ${py + 0.4}`);
        oval(g, own.skin, px, py, 2.9, 2.6);
        line(g, own.skin, 1.9, `M${px} ${py - 0.6}l5.4 ${-0.8 - 1.4 * reads}`);
      },
    },
  };
};
