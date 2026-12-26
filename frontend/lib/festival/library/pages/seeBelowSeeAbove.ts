import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks } from "../../small";
import { waypoints } from "../../waypoints";
import { quietRoom } from "./quietRoom";
import { volumes } from "./volumes";

/** The pile: how many books lie on each other, how thick each is, where the steps at its left begin, and how far each is behind the one under it. */
const [BOOKS, THICK, FOOT, STEP] = [6, 8.4, 98, 9];
const TOP = -BOOKS * THICK;
/** The way of the snail, from the lower book to the upper one, and how long each stretch of it is. */
const WAY: readonly Place[] = [[87, 0], [FOOT - 3, 0], [FOOT + BOOKS * STEP - 5, TOP], [158, TOP]];
/** Every fifteen seconds it is at the other end: how far it has come, and how far it is inside its house. */
const LEG = 15;
const walk = waypoints([[0, 0, 0], [1.6, 0, 0], [2.4, 0, 1], [2.9, 0, 1], [3.9, 0, 0], [4.2, 0, 0], [13.2, 1, 0], [LEG, 1, 0]]);

/** Graph: see below, says the book at the top. See above, says the one on the floor. A snail does what it is told. */
export const seeBelowSeeAbove: MakeOwnPage = (look) => {
  const room = quietRoom(look);
  const { ink, light, wash, rim, soft, inked, round, inside, floor, shine, glass, white, dark, pick, dusk, pale, near, behind } = room;
  const { open, writing, lying } = volumes(room);
  const [skin, skinDark] = [pick("#d9bd8c", "#ab9470"), pick("#b9995f", "#8d7650")];
  const [shell, shellLight] = [pick("#c0703f", "#a35f3a"), pick("#e2a56a", "#c08d5c")];
  const silver = light ? "rgba(126,170,190,.85)" : "rgba(196,220,234,.72)";
  const arrow = wash(ink.oxblood, 0.92, 0.86);
  const ARCHES = [-196, -146, -96, -46].map((x) => `M${x} -14V-66Q${x} -90 ${x + 19} -90Q${x + 38} -90 ${x + 38} -66V-14Z`);

  /** An open book that says only which way, with a very large arrow on its right page. */
  const signpost = (g: Pen, x: number, y: number, cloth: Parameters<typeof open>[3], down: boolean) => at(g, x, y, 0, 1, () => open(g, 58, 37, cloth, (h, w) => {
    writing(h, 5, 8, w - 9, 3, 4.4, down ? 3 : 6, 1.2);
    writing(h, 5, 25, w - 9, 2, 4.4, down ? 4 : 9, 1.2);
  }, (h, w, high) => at(h, w / 2 + 0.6, high / 2, down ? 0 : Math.PI, 1, () => inked(h, arrow, "M-4 -14H4V0H10L0 14L-10 0H-4Z", 0.8))));

  /** Where the snail is on its way, `k` from 0 to 1, and how steep it is there. */
  const lengths = WAY.slice(1).map((to, i) => Math.hypot(to[0] - WAY[i][0], to[1] - WAY[i][1]));
  const whole = lengths.reduce((a, b) => a + b, 0);
  const on = (far: number): Place => {
    let left = Math.max(0, Math.min(whole, far));
    for (const [i, long] of lengths.entries()) { if (left <= long) return mix(WAY[i], WAY[i + 1], left / long); left -= long; }
    return WAY[WAY.length - 1];
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // An arcade, and the garden in the middle of the house on its other side.
          dusk(g, ARCHES.join(""), [-90, -14]);
          g.fillStyle = pale;
          g.fill(new Path2D(`M-240 2V-122H40V2Z${ARCHES.join("")}`), "evenodd");
          for (const x of [-202, -152, -102, -52, -2]) fill(g, near, `M${x - 1} -66H${x + 7}V-62H${x + 5.6}V-18H${x + 7}V-14H${x - 1}V-18H${x + 0.4}V-62H${x - 1}Z`);
          fill(g, near, "M-240 -14H40V-10H-240ZM-240 -102H40V-98.6H-240Z");
          // The bowl of the fountain.
          fill(g, near, "M-140 -14L-136 -22H-118L-114 -14ZM-129 -22V-31H-125V-22ZM-135 -31H-119Q-121 -26 -127 -26Q-133 -26 -135 -31Z");
        }, [-250, 34]);
        floor(g, "stone");
        // The pile, every book a little shorter than the one under it.
        for (let i = 0; i < BOOKS; i++) lying(g, FOOT + i * STEP, -0.4 - i * THICK, 216 - i * 1.4 - (FOOT + i * STEP), THICK, [ink.navy, ink.ochre, ink.moss, ink.plum, ink.slate, ink.leather][i]);
        signpost(g, 184, TOP - 0.6, ink.oxblood, true);
        signpost(g, 31, -1, ink.moss, false);
        // Its trail has been over every step, up and down, for as long as anybody can remember.
        const steps = Array.from({ length: BOOKS }, (_, i) => `V${-i * THICK - THICK + 0.4}H${FOOT + (i + 1) * STEP + (i === BOOKS - 1 ? 20 : -0.6)}`).join("");
        line(g, silver, 1.9, `M64 -.4H${FOOT - 0.6}${steps}`);
        line(g, light ? "rgba(255,255,255,.9)" : "rgba(255,255,255,.5)", 0.7, `M68 -.9H${FOOT - 1.2}${steps}`);
        // The lantern beside the lower book.
        shine(g, -16, -12, 48, -1);
        at(g, -8, 0, 0, 1, () => {
          inked(g, wash(ink.brass, 0.9, 0.8), "M-17 .2V-3H1V.2ZM-15.6 -21.6H-.4L-3 -26H-13Z", 0.9);
          inked(g, glass(light ? "#f4f6f6" : "#fff", "#ffe2a0"), "M-14.6 -3Q-16.6 -12 -14 -21.6H-2Q.6 -12 -1.4 -3Z", 0.9);
          inked(g, glass("#fdfaf0", "#fffbe6"), "M-9.6 -5V-10H-6.4V-5Z", 0.6);
          if (room.burns) fill(g, light ? "#f0a040" : "#ffb648", "M-8 -10.4Q-10.6 -13 -8 -17.4Q-5.4 -13 -8 -10.4Z");
          line(g, rim, 1, "M-13 -26Q-13 -34 -8 -34Q-3 -34 -3 -26");
        });
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // The tree in the garden, which has wind of its own, and the water.
          for (const [x, y, r, late] of [[-76, -60, 15, 0], [-64, -52, 13, 1.4], [-88, -50, 12, 2.6], [-75, -44, 13, 3.4]] as const) oval(g, near, x + 1.6 * often(9, late), y + 0.8 * often(7, late), r, r * 0.86);
          fill(g, near, "M-78 -14Q-75 -30 -77 -44H-73Q-75 -28 -71 -14Z");
          for (const side of [-1, 1]) line(g, near, 1.1, `M-127 -31Q${-127 + side * (4 + 0.6 * often(24, side))} ${-41 + often(18)} ${-127 + side * 8} -31`);
        }, [-250, 34]);

        // It is halfway up when the minute begins.
        const now = (t + 8.7) % (2 * LEG);
        const isUp = now < LEG;
        const [gone, hidden] = walk(now % LEG);
        const far = (isUp ? gone : 1 - gone) * whole;
        // It goes as snails go: it stretches, and then the rest of it comes after.
        const pushes = Math.sin(now * 4.4) * smooth((gone - 0.01) / 0.03) * smooth((0.99 - gone) / 0.03);
        const facing = (now % LEG < 2.65) !== isUp ? 1 : -1;
        const [back, front] = [on(far - 11), on(far + 11)];
        const middle = mix(mix(back, front, 0.5), on(far), 0.4);
        const slope = Math.atan2(front[1] - back[1], front[0] - back[0]);
        /** How much it has its nose in one of the two books. */
        const reads = 1 - smooth(((now % LEG) - 1.4) / 0.5) + smooth(((now % LEG) - 12.8) / 0.6);
        const out = 1 - hidden;
        at(g, middle[0], middle[1], slope, 1.06, () => {
          g.scale(facing, 1);
          if (out > 0.03) {
            const [tail, head] = [-8 - (13 - pushes) * out, 6 + (13 + pushes) * out];
            const lifts = 9 * out + 1.6 * reads;
            const body = `M${tail} .4Q${tail * 0.6} -5.6 -5 -6L6 -6Q${head - 7} -5 ${head - 6} ${-lifts}Q${head - 4} ${-lifts - 6} ${head + 2} ${-lifts - 4}Q${head + 5} ${-lifts} ${head + 2} ${-3}Q${head + 1} .4 ${head - 4} .4Z`;
            const nods = 0.8 * reads * Math.sin(now * 2.6);
            const eyes: readonly Place[] = [[head + 3.6 + 1.4 * reads, -lifts - 14 * out - nods], [head - 2.6 + 1.4 * reads, -lifts - 15.4 * out - nods]];
            for (const [i, [x, y]] of eyes.entries()) { const stalk = `M${head + 0.6 - i * 3} ${-lifts - 3}Q${head + 1 - i * 3} ${-lifts - 8 * out} ${x} ${y + 1}`; line(g, rim, 3.4, stalk); line(g, skin, 1.9, stalk); }
            inked(g, skin, body);
            line(g, skinDark, 0.9, `M${tail + 5} -1.6q3 -1.6 6 0t6 0t6 0t6 0`);
            for (const [x, y] of eyes) {
              const wide = Math.min(1, out * 1.4);
              round(g, white, x, y, 2.9 * wide, 2.9 * wide, 0, 0.7);
              if (wide < 0.9) continue;
              if (blinks(t, 6.5) < 0.3) line(g, dark, 0.9, `M${x - 2.4} ${y}q2.4 1.6 4.8 0`);
              else oval(g, dark, x + 0.9, y + 0.2 * (1 - reads) + 0.9 * reads * Math.sin(now * 2.6), 1.35, 1.5);
            }
            line(g, dark, 0.9, `M${head + 3.4} ${-lifts + 1.6}Q${head + 1.4} ${-lifts + 3.6} ${head - 1.4} ${-lifts + 2.4}`);
            oval(g, pick("rgba(214,110,84,.45)", "rgba(196,104,84,.4)"), head - 1.6, -lifts + 0.4, 1.5, 1.1);
          }
        });
        // Its house does not turn round with it.
        at(g, middle[0], middle[1], slope, 1.06, () => at(g, -2.4 * facing * out, -13.4 + 2.4 * hidden, 0.06 * pushes, 1, () => {
          const wall = "M-13 5.6C-16.6 -7 -8 -15 1.4 -14C11 -13 15.6 -4 13 5.6Q12 10.6 6 10.8H-7Q-12 10.6 -13 5.6Z";
          inked(g, shell, wall, 1);
          inside(g, wall, () => {
            line(g, shellLight, 3, "M-12 8C-14 -6 -5 -11.6 2 -10.4C10 -9 11.6 1 5.6 4.6C0 7.4 -6 3 -4 -1.6C-2.6 -5 2.6 -4.6 3 -1.4");
            line(g, soft, 0.8, "M-9.4 9C-11.4 -4 -4 -8.6 1.6 -7.8C7.4 -6.8 8.6 -.6 4.6 2.2C.6 4.6 -2.6 1.6 -1.6 -.8");
          });
          line(g, "rgba(255,255,255,.4)", 1.2, "M-9 -6Q-6 -10.6 -1 -11.6");
        }));
      },
    },
  };
};
