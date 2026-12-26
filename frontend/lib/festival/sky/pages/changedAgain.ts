import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { aloft, reaches, type Puff } from "./aloft";

/** The same cloud three times: every part of it goes from its place in one of them to its place in the next. */
const TEAPOT: readonly Puff[] = [[0, 4, 13, 10.5], [-7, 4, 8, 8], [7, 4, 8, 8], [0, 8, 11, 6], [0, -6, 7.4, 4.4], [0, -12, 3, 2.8], [-14, 3, 4.4, 4.4], [-18.4, -1, 3.4, 3.6], [-21.8, -5, 3, 3.2], [-24.6, -8.6, 3.2, 2.4], [14, -3.4, 3.4, 2.6], [19, -4.2, 3.2, 2.6], [22.6, 0, 2.6, 3.8], [21.4, 5.8, 2.7, 3.4], [16, 8.8, 3.8, 2.7], [0, -3.4, 9.6, 3.4]];
const DUCK: readonly Puff[] = [[3, 5, 14.5, 9], [-5, 6, 10, 8.6], [10, 4, 9, 7.6], [0, 10, 13, 4.6], [-9.4, -4, 5.2, 6], [-9.4, -11.6, 5.6, 5.4], [-9, 3, 7, 8], [-10.8, -10, 6.9, 6.4], [-18.4, -8.6, 4.6, 2], [-22, -8, 2.7, 1.5], [17, -0.6, 5, 4.6], [20.8, -4.4, 3.8, 3.4], [23.6, -8, 2.3, 2.5], [12, 7, 8, 5], [6, 9, 8, 4], [5, -2.6, 8, 3.6]];
const WHALE: readonly Puff[] = [[-9, 3, 14, 10.4], [3, 4.4, 13, 8.8], [12, 6, 9.4, 6], [-4, 8, 14, 5.4], [-5, -2, 10, 6], [-9, -11, 1.9, 3.2], [-20, 5.4, 5, 5.4], [-12.8, -15.4, 3, 2.4], [-5, -15.6, 3, 2.4], [-9, -14, 2, 2], [19.4, 3.4, 5, 4.4], [22.6, -1.4, 3.4, 4], [23, -5, 2.8, 3], [17.6, -8.4, 5, 2.9], [28.2, -8.4, 5, 2.9], [3, 13, 5.4, 2.7]];
const SHAPES = [TEAPOT, DUCK, WHALE] as const;
/** Twenty seconds for each: she sees it, leafs, has found it, and by then the cloud is on its way to the next one. */
const [ROUND, LEAFS, LEAVES, CHANGES, SEES] = [20, 3.4, 1.5, 10.4, 15.6];
/** The platform, the back of the book with the size of a page, and where she stands. */
const [FLOOR, BOOK, SHE] = [-8, { x: -3, y: -17, wide: 31, high: 30 }, 47];
/** How long her upper arm is, and as long is the lower one. */
const UPPER = 10.4;

/** Wiki: in the great book of clouds she has found it at last, there it is, the whale. Only that the cloud is a teapot by now. */
export const changedAgain: MakeOwnPage = (look) => {
  const { ink, light, tone, pick, wash, rim, plate, cloud, bank, keel, floor, stands, pale, near, behind, skins, head } = aloft(look);
  const [back, front] = [bank(17, 14, false), bank(4, 7, true)];
  const own = skins.brown;
  const clothes = { coat: wash(ink.coral, 0.86, 0.72), coatDark: wash(ink.coral, 1, 0.56), legs: wash(ink.line, 0.8, 0.4), shoes: wash(ink.line, 1, 0.56) };
  const [paper, paperDark, print] = [light ? "#fffdf6" : tone(0.8, [226, 220, 206]), light ? "#e9e2d0" : tone(0.6, [206, 198, 182]), light ? tone(0.6, ink.sky) : tone(0.66, [62, 92, 160])];

  /** A picture in the book, its middle at 0, 0: the blue of a sky, and on it what is meant. */
  const plateOf = (g: Pen, shape: readonly Puff[]) => {
    fill(g, print, "M-13 -11.4H13V11H-13Z");
    at(g, -0.6, -0.4, 0, 0.42, () => {
      g.fillStyle = light ? "#ffffff" : tone(0.94, [232, 238, 250]);
      for (const [x, y, wide, high = wide] of shape) {
        g.beginPath();
        g.ellipse(x, y, wide, high, 0, 0, TAU);
        g.fill();
      }
    });
  };
  const { x: bx, y: by, wide, high } = BOOK;
  /** One page from the back of the book, `k` of its width to the right, or to the left if that is less than 0. `lifts` is how far its outer edge is up. */
  const page = (g: Pen, k: number, lifts: number, colour: string) => {
    const [ex, ey] = [bx + wide * k, by - lifts];
    plate(g, colour, `M${bx} ${by}Q${bx + wide * k * 0.5} ${by - 3 - lifts} ${ex} ${ey}V${ey - high}Q${bx + wide * k * 0.5} ${by - 3 - lifts - high} ${bx} ${by - high}Z`, 0.55);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // A weather hut on a small rock.
          fill(g, pale, "M-196 -26Q-190 -29 -160 -28.6Q-128 -29 -124 -26Q-136 -16 -146 -14Q-150 -4 -158 2Q-164 -6 -170 -12Q-184 -16 -196 -26Z");
          fill(g, near, "M-184 -28.6V-45H-181.6V-28.6ZM-160.4 -28.6V-45H-158V-28.6ZM-188 -45V-50L-171 -57.4L-154 -50V-45Z");
          line(g, near, 1, "M-181 -41H-161M-181 -37H-161M-181 -33H-161M-138 -28.6V-58");
        });
        back(g);
        keel(g, `M-54 ${FLOOR + 3}Q-20 0 34 2H70Q130 0 158 ${FLOOR + 3}Z`, FLOOR + 6, -30, 134);
        floor(g, -62, 166, FLOOR);
        // A rail, for it goes down a long way here.
        line(g, rim, 1.2, `M94 ${FLOOR}V-32M121 ${FLOOR}V-32M148 ${FLOOR}V-32M161 ${FLOOR}V-32`);
        line(g, rim, 1.8, "M92 -32H161Q165 -32 165 -27V-10");
        line(g, rim, 0.7, "M94 -20H161");
        // The desk on which the book lies: it was not made to be carried.
        plate(g, wash(ink.teal, 0.5, 0.5), `M${bx - 5} ${by + 1}H${bx + 5}L${bx + 7} ${FLOOR}H${bx - 7}Z`);
        plate(g, wash(ink.teal, 0.78, 0.62), `M${bx - wide - 3} ${by + 0.4}Q${bx} ${by + 5} ${bx + wide + 3} ${by + 0.4}V${by + 3}Q${bx} ${by + 7.6} ${bx - wide - 3} ${by + 3}Z`);
      },
      moves: (g, t) => {
        const s = t % ROUND;
        const turn = Math.floor((t % 60) / ROUND);
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        // Its cups turn, and the hut takes that down.
        for (let i = 0; i < 3; i++) {
          const a = (t / 60) * TAU * 10 + (i * TAU) / 3;
          const x = -138 + 9 * Math.cos(a);
          line(g, near, 0.9, `M-138 -58L${x} ${-58 + 1.4 * Math.sin(a)}`);
          fill(g, near, `M${x} ${-60.4 + 1.4 * Math.sin(a)}a2.4 2.4 0 0 ${Math.sin(a) > 0 ? 1 : 0} 0 4.8Z`);
        }

        // Above: every part of it goes its own way, and none of them hurries.
        const [is, next] = [SHAPES[turn], SHAPES[(turn + 1) % 3]];
        const parts = is.map(([x, y, w, h = w], i): Puff => {
          const [nx, ny, nw, nh = nw] = next[i];
          const k = smooth((s - CHANGES - 0.12 * i) / 3.4);
          const swells = 1 + 0.05 * often(9 + (i % 4), i * 1.7) + 0.12 * Math.sin(k * Math.PI);
          return [x + (nx - x) * k + 0.4 * often(7, i), y + (ny - y) * k + 0.5 * often(8, i * 2.1), (w + (nw - w) * k) * swells, (h + (nh - h) * k) * swells];
        });
        at(g, 4 + 2 * often(2), -73.6 + 0.8 * often(5), 0, 1.16, () => cloud(g, parts));

        // Below: the book, in which there is always the one before.
        const before = SHAPES[(turn + 2) % 3];
        const cover = wash(ink.coral, 0.9, 0.62);
        fill(g, cover, `M${bx - wide - 1.6} ${by + 1.6}H${bx + wide + 1.6}V${by - high - 1}H${bx - wide - 1.6}Z`);
        page(g, 1, 0.6, paperDark);
        page(g, 0.97, 0, paper);
        page(g, -1, 0.6, paperDark);
        page(g, -0.97, 0, paper);
        const leafs = (s - LEAFS) / LEAVES;
        const flips = Math.min(2, Math.max(-1, Math.floor(leafs)));
        const pictureOf = (n: number) => (n < 0 ? before : n === 2 ? is : SHAPES[(turn + 1) % 3]);
        // The left page shows what was turned over last.
        const [px, py] = [bx - wide / 2, by - high / 2 - 1.8];
        const turning = leafs >= 0 && leafs < 3 ? leafs - flips : 1;
        const shown = turning < 1 ? flips - 1 : leafs < 0 ? -1 : 2;
        at(g, px, py, 0, 1, () => plateOf(g, pictureOf(shown)));
        const lines = (much: number) => line(g, paperDark, 1.2, [0, 1, 2, 3, 4].map((i) => `M${bx + 5} ${by - high + 6 + i * 5}h${(i === 4 ? 12 : 21) * much}`).join(""));
        lines(1);
        if (turning < 1) {
          const k = Math.cos(smooth(turning) * Math.PI);
          const lifts = 5 * Math.sqrt(1 - k * k);
          page(g, k * 0.97, lifts, paper);
          // What is written on the leaf goes up with it.
          if (k > 0.04) {
            g.save();
            g.translate(bx, -lifts * 0.8);
            g.scale(k, 1);
            g.translate(-bx, 0);
            lines(1);
            g.restore();
          }
          if (k < -0.08) {
            g.save();
            g.translate(bx + (wide * k) / 2, by - high / 2 - 1.8 - lifts * 0.8);
            g.scale(-k, 1);
            plateOf(g, pictureOf(flips));
            g.restore();
          }
        }
        line(g, rim, 0.6, `M${bx} ${by}V${by - high}`);

        // She has found it, and then she looks up.
        const looksUp = s < LEAFS ? 1 - smooth((s - LEAFS + 0.9) / 0.6) : smooth((s - SEES) / 0.4);
        const wonders = s < 2.6 ? 1 - smooth((s - 1.8) / 0.6) : smooth((s - SEES - 0.3) / 0.3);
        const isGlad = momentOf(s, [8.2], 6.6, 0.3);
        const nods = 1.2 * momentOf(s, [9.4, 10.6], 0.2, 0.25);
        at(g, SHE, FLOOR, 0, 0.94, () => {
          stands(g, clothes, -9);
          line(g, clothes.coatDark, 0.8, "M0 -31V-10");
          // It hangs down nearly straight, or its elbow would be in front of her buttons.
          const shrugs: Place = mix([12.4, -8.4], [18.6, -25], wonders);
          const [elbow, hand] = reaches([7.4, -28], shrugs, UPPER, 1);
          line(g, clothes.coatDark, 6.4, `M7.4 -28L${elbow}L${mix(hand, elbow, 0.26)}`);
          line(g, clothes.coat, 5.4, `M7.4 -28L${elbow}L${mix(hand, elbow, 0.26)}`);
          oval(g, own.skin, hand[0] + 0.8 * wonders, hand[1], 2.7 + 0.8 * wonders, 2.7 - 0.6 * wonders, -0.5 * wonders);
          at(g, 0, -32.6 + nods, 0.07 * looksUp - 0.04, 1, () =>
            head(g, { skin: own, hair: "bob", ink: pick("#3b2f3c", "#4b4050"), glasses: wash(ink.gold, 1, 0.8) }, { gaze: mix([-0.8, 0.8], [-0.7, -1], looksUp), open: blinks(t, 7), laughs: 0.55 * isGlad, says: 0.7 * wonders, brows: 1.4 * wonders }));
          // The hand that turns the pages, and rests on them.
          const leaf = turning < 1 ? Math.cos(smooth(turning) * Math.PI) : 1;
          const rests: Place = [(bx + wide * 0.86 - SHE) / 0.94, (by - 8 - FLOOR) / 0.94];
          const wish: Place = turning < 1 ? [rests[0] - 8 * (1 - Math.max(0, leaf)), rests[1] - 7 * Math.sqrt(1 - leaf * leaf)] : rests;
          const [joint, holds] = reaches([-7.4, -28], wish, UPPER, 1);
          line(g, clothes.coatDark, 6.4, `M-7.4 -28L${joint}L${mix(holds, joint, 0.24)}`);
          line(g, clothes.coat, 5.4, `M-7.4 -28L${joint}L${mix(holds, joint, 0.24)}`);
          oval(g, own.skin, holds[0] - 0.6, holds[1], 3.4, 2.4, 0.1);
        });
        front(g, 5 * often(1));
      },
    },
  };
};
