import type { MakeOwnPage } from "../../costume";
import { elbow, reachOf } from "../../joints";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { FLOOR, grownOver } from "./grownOver";

/** Three times a minute it buys a nut. The minute begins when the nut lies in the open flap. */
const [ROUND, BEGINS] = [20, 22];
/** In a round, which goes from its second 10 to its second 30: when the nut is thrown and when it is through the funnel, when the crank goes round, when the nut comes, when it is taken out, and from when to when it is leapt for. */
const [THROWS, THROUGH, CRANKS, COMES, TAKES, LEAPS, HUGS] = [13.35, 14.25, 17, 20.6, 23, 24.6, 26.6];
/** The machine: its middle, the middle and the size of its glass ball, its crank as high as the breast of a squirrel, the foot of the flap beside that, and the mouth of its funnel. */
const [MACHINE, BALL, R]: [number, Place, number] = [82, [82, -64], 21];
const [CRANK, DOOR, FUNNEL]: [Place, Place, Place] = [[68.6, -21], [87.4, -11.6], [51, -60]];
/** How far from its middle the crank has its knob. */
const KNOB = 5;
/** Where the squirrel is: a little way off with its nut, close by at the crank, and right before the flap. */
const PATH = waypoints([[15.6, 22, 0], [16.4, 49.6, 0], [20.8, 49.6, 0], [21.2, 48.6, 0], [22.2, 48.6, 0], [22.6, 61, 0], [23.6, 61, 0], [24.6, 22, 0]]);
/** Where it lets go of the nut that it throws, counted from its feet. */
const LETS_GO: Place = [14, -30];
/** How large the squirrel is, and how large its nut. */
const [SIZE, NUT] = [1.04, 1.8];

/** Discover: a machine full of nuts, and what does one pay with? With a nut. In it goes, round goes the crank, and out comes a nut. It has won again! */
export const nutsFromTheMachine: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, black, plate, rod, shade, meadow, grass, shine, glass, eye, often, near, pale, behind, pick, farTree, fern } = grownOver(look);
  const [fur, furDark, furLight, belly] = [wash([206, 116, 66], 0.95, 0.8), wash([164, 86, 52], 0.95, 0.7), wash([228, 152, 100], 0.95, 0.8), wash([250, 226, 192], 0.95, 0.8)];
  const [shell, shellDark, cap] = [wash([184, 120, 70], 0.96, 0.82), wash([146, 90, 54], 0.96, 0.7), wash([226, 192, 142], 0.96, 0.84)];
  const [enamel, enamelDark, chrome, chromeDark] = [wash(ink.red, 0.9, 0.82), wash([164, 60, 50], 0.92, 0.72), pick("#dfe5e6", "#8c989c"), pick("#a9b6b9", "#66747a")];
  const q = seeded(7);

  const nut = (g: Pen, x: number, y: number, turn: number, size = 1) => at(g, x, y, turn, size, () => {
    plate(g, shell, "M-3.7 -.6C-3.6 -3.4 -1.2 -3.6 0 -5C1.2 -3.6 3.6 -3.4 3.7 -.6C3.8 2 2 3.6 0 3.6C-2 3.6 -3.8 2 -3.7 -.6Z", 0.6);
    fill(g, cap, "M-3 1.6Q0 .4 3 1.6Q2 3.4 0 3.4Q-2 3.4 -3 1.6Z");
    line(g, shellDark, 0.5, "M-1 -2.4Q-1.6 -.8 -1.2 .8");
  });
  /** What lies in the ball, in rows from below, as nuts lie. */
  const heap = ([[14.2, 10, 2], [7, 8.8, 4], [-0.4, 7.8, 5], [-6.6, 7.6, 3]] as const).flatMap(([y, apart, many]) =>
    Array.from({ length: many }, (_, i) => ({ x: (i - (many - 1) / 2) * apart + 1.4 * (q() - 0.5), y: y + 1.6 * (q() - 0.5), turn: TAU * q() })));

  /** The squirrel, sitting up and looking to the right, its feet at 0, 0. */
  const squirrel = (g: Pen, hands: readonly [Place, Place], { flicks, nods, open, laughs }: { flicks: number; nods: number; open: number; laughs: number }, holds: () => void) => {
    at(g, -6, -4, -0.16 * flicks, 1, () => {
      plate(g, furDark, "M2 1C-10 6 -24 0 -23 -16C-22 -32 -10 -40 -2 -34C4 -28 -4 -24 -6 -18C-8 -11 -2 -8 3 -6Z", 0.9);
      fill(g, fur, "M0 -1C-9 3 -20 -3 -19.6 -16C-19 -29 -9 -36 -3.6 -32C0 -28 -7 -25 -9.4 -18C-11 -10 -5 -6 0 -4Z");
      line(g, furLight, 1.2, "M-15.6 -8Q-17 -20 -9.4 -28M-11.6 -4Q-15 -12 -12.4 -20");
    });
    const arm = (from: Place, wanted: Place, colour: string, half: number) => {
      const to = reachOf(from, wanted, 2 * half);
      const joint = elbow(from, to, half, [-0.4, 1]);
      line(g, rim, 4.8, `M${from}L${joint}L${to}`);
      line(g, colour, 3.6, `M${from}L${joint}L${to}`);
      oval(g, rim, ...to, 2.4);
      oval(g, colour, ...to, 1.9);
    };
    // The far one is a little shorter, as what is further away: so its elbow stays behind the breast, and what one sees of it comes out from there.
    arm([4, -16], hands[0], fur, 7.8);
    plate(g, fur, "M-9 -4C-11.4 -15 -5 -25 3 -25C9.6 -25 11.4 -14 10 -6C9.4 -1 6 0 0 0C-5 0 -8.4 0 -9 -4Z", 0.9);
    fill(g, belly, "M5.4 -21C9.4 -18 10.4 -11 9.2 -5.4C8.4 -1.6 5.6 -1 3 -1.2C1.4 -7 1.8 -16 5.4 -21Z");
    plate(g, fur, "M-8 -1.2C-9.6 -9 -1 -11.6 2.4 -6.4C4 -3.6 3.4 -1.6 6.6 -1.6Q9 -1.4 8.6 .4H-5Q-7.6 .4 -8 -1.2Z", 0.8);
    at(g, 4, -26, 0.3 * nods, 1, () => {
      plate(g, furDark, "M-4 -7L-6 -17L.4 -9.6Z", 0.7);
      plate(g, fur, "M-7.4 .6C-8.4 -6.4 -3.4 -10.4 1.6 -10C6 -9.6 8 -6 11 -4C13.6 -2 12.6 1.6 9 2.6C4 4 -6.6 5 -7.4 .6Z", 0.9);
      plate(g, fur, "M-1.4 -8.4L-1 -18.4L4.4 -9Z", 0.8);
      fill(g, belly, "M4.6 -.4C8 -2.6 12 -2 11.8 -.2C11 2 6 3.4 3 3Z");
      eye(g, 3.6, -4, 1.7, open, [0.5, -0.4]);
      oval(g, black, 11.6, -2.8, 1.3, 1.1);
      g.globalAlpha = Math.min(1, laughs);
      oval(g, wash([232, 148, 120], 0.7, 0.4), 2.4, 0.4, 2, 1.4);
      g.globalAlpha = 1;
      if (laughs > 0.15) plate(g, wash([150, 60, 56], 0.95, 0.7), `M5.6 .2Q8 .8 10.6 -.8Q10.6 ${0.6 + 3 * laughs} 8 ${0.8 + 3 * laughs}Q5.8 ${0.8 + 2 * laughs} 5.6 .2Z`, 0.6);
      else line(g, black, 0.7, "M10.4 -.6q-1.6 1.2 -3.4 .6");
    });
    holds();
    arm([1, -16.6], hands[1], furLight, 9.2);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The shops of the street. In every window stands a small wood.
          for (const [x, wide, high, isNear] of [[-302, 76, 70, false], [-218, 66, 84, true], [-144, 84, 62, false], [-52, 62, 76, true], [122, 64, 80, false], [192, 60, 66, true]] as const) {
            const [front, inside] = isNear ? [near, pale] : [pale, near];
            fill(g, front, `M${x} -4V${-high}H${x + wide}V-4Z`);
            fill(g, inside, `M${x + 6} -12V-44H${x + wide - 6}V-12Z`);
            fill(g, inside, `M${x - 3} -48L${x + 4} -57H${x + wide - 4}L${x + wide + 3} -48Z`);
          }
        });
        meadow(g, 31, 18);
        grass(g, [[96, 13], [104, 9], [132, 12], [-30, 9], [-78, 12], [-128, 10], [176, 11]], 28);
        fern(g, 112, FLOOR + 1, 17, 0.9);
      },
      moves: (g, t) => {
        behind(g, () => {
          for (const [x, high, isNear] of [[-284, 27, true], [-262, 22, true], [-240, 26, true], [-198, 25, false], [-174, 28, false], [-124, 26, true], [-102, 22, true], [-78, 28, true], [-34, 26, false], [-10, 23, false], [140, 24, true], [164, 28, true], [208, 26, false]] as const) {
            at(g, x, -12, 0.035 * often(t, 6, x), 1, () => farTree(g, 0, 0, high, isNear ? pale : near));
          }
        });
        const u = 10 + ((t + BEGINS - 10) % ROUND);
        const [mx, [cx, cy], [fx, fy]] = [MACHINE, BALL, FUNNEL];
        const x = PATH(u)[0];
        // It hops: once to the crank, back again, and then for joy.
        const hop = (from: number, long: number, many: number) => (u > from && u < from + long ? Math.abs(Math.sin((Math.PI * many * (u - from)) / long)) : 0);
        const up = 5 * hop(15.6, 0.8, 2) + 3 * hop(20.8, 0.4, 1) + 2 * hop(22.2, 0.4, 1) + 5 * hop(23.6, 1, 3) + 8 * hop(LEAPS, 1.95, 3);
        const joy = smooth((u - LEAPS + 0.3) / 0.3) * (1 - smooth((u - HUGS + 0.4) / 0.5));
        const hugs = smooth((u - HUGS + 0.4) / 0.5) + (1 - smooth((u - 10) / 0.6));
        /** There it lies, and it can hardly believe it. */
        const marvels = smooth((u - COMES - 0.1) / 0.3) * (1 - smooth((u - TAKES + 0.1) / 0.3));
        const crouches = momentOf(u, [THROWS - 0.7], 0.4, 0.25);
        /** With every leap it tosses the nut into the air and catches it again. */
        const tossed = hop(LEAPS, 1.95, 3);
        /** Where its hands hold the nut, counted from its feet: at its cheek, out before it, and low to throw it. */
        const held: Place = mix(mix(mix(mix([15.4, -21], [11.6, -18], hugs), [15, -22 - 3 * tossed], joy), [15, -9], crouches), LETS_GO, smooth((u - THROWS + 0.16) / 0.16) * (1 - smooth((u - 18) / 1)));
        const taken = Math.max(0, Math.min(1, (u - TAKES) / 0.4));
        const flies = (u - THROWS) / (THROUGH - THROWS);
        const has = taken >= 1 || u < THROWS;

        // The nut in the air, on its way up into the funnel.
        if (flies >= 0 && flies < 1) {
          const from: Place = [x + LETS_GO[0] * SIZE, FLOOR + LETS_GO[1] * SIZE];
          const k = Math.min(1, flies / 0.86);
          const drops = Math.max(0, (flies - 0.86) / 0.14);
          nut(g, from[0] + (fx - from[0]) * k, from[1] + (fy - 1 - from[1]) * k - 4 * 22 * k * (1 - k) + 10 * drops, TAU * k, NUT);
        }

        // The machine. Its foot, its pole, its box.
        shade(g, mx, 25);
        plate(g, chrome, `M${mx - 18} ${FLOOR + 1}Q${mx - 17} ${FLOOR - 4} ${mx - 5} ${FLOOR - 5}H${mx + 5}Q${mx + 17} ${FLOOR - 4} ${mx + 18} ${FLOOR + 1}Z`, 0.8);
        rod(g, chrome, 5, `M${mx} ${FLOOR - 5}V-14`);
        plate(g, enamel, `M${mx - 20} -10Q${mx - 22} -10 ${mx - 22} -12L${mx - 18} -44H${mx + 18}L${mx + 22} -12Q${mx + 22} -10 ${mx + 20} -10Z`, 0.9);
        fill(g, enamelDark, `M${mx + 14} -10.4H${mx + 20}Q${mx + 21.6} -10.4 ${mx + 21.6} -12L${mx + 17.6} -43.6H${mx + 12.6}Z`);
        fill(g, `rgba(255,255,255,${light ? 0.35 : 0.16})`, `M${mx - 16.4} -42h2.4l-3.4 28h-2.4Z`);
        // What it costs: one nut.
        plate(g, pick("#fffaf0", "#b9bdb6"), `M${mx - 1} -42.4H${mx + 12}V-30.4H${mx - 1}Z`, 0.8);
        nut(g, mx + 5.5, -35.8, 0, 1.2);
        // The funnel, from which a pipe goes into the ball.
        rod(g, chrome, 11, `M${fx} ${fy + 10}Q${fx + 1} ${fy + 14} ${cx - R + 3} ${cy + 10}`);
        plate(g, chromeDark, `M${fx - 10} ${fy}Q${fx} ${fy - 3} ${fx + 10} ${fy}Q${fx} ${fy + 3} ${fx - 10} ${fy}Z`, 0.7);
        plate(g, chrome, `M${fx - 10} ${fy}Q${fx} ${fy + 4} ${fx + 10} ${fy}L${fx + 6} ${fy + 12}H${fx - 6}Z`, 0.8);
        // The glass ball, and what lies in it.
        shine(g, cx, cy, 52, 1, FLOOR);
        oval(g, rim, cx, cy, R + 0.8);
        oval(g, glass(pick("#eef6f6", "#eef6f6"), tone(0.34, [255, 214, 142])), cx, cy, R);
        g.save();
        g.beginPath();
        g.arc(cx, cy, R, 0, TAU);
        g.clip();
        // The new one rolls in and is lost among the others.
        const rolls = (u - THROUGH - 0.2) / 0.6;
        if (rolls > 0 && rolls < 1) nut(g, cx - R - 4 + 20 * rolls, cy + 4 + 10 * rolls * rolls, 5 * rolls, NUT * 0.9);
        const shaken = momentOf(u, [CRANKS + 0.4], 2.2, 0.3) + 0.8 * momentOf(u, [THROUGH + 0.6], 0.3, 0.12);
        for (const [i, { x, y, turn }] of heap.entries()) nut(g, cx + x + 0.6 * shaken * Math.sin(t * 19 + i), cy + y + 0.7 * shaken * Math.sin(t * 15 + i * 2), turn, 1.34);
        g.restore();
        g.strokeStyle = `rgba(255,255,255,${light ? 0.85 : 0.35})`;
        g.lineWidth = 2;
        g.lineCap = "round";
        g.beginPath();
        g.arc(cx, cy, R - 4, 3.7, 4.5);
        g.stroke();
        plate(g, enamel, `M${cx - 19} -42H${cx + 19}V-46H${cx - 19}Z`, 0.8);
        plate(g, enamel, `M${cx - 11} ${cy - R + 4.4}Q${cx - 11} ${cy - R - 3} ${cx} ${cy - R - 4}Q${cx + 11} ${cy - R - 3} ${cx + 11} ${cy - R + 4.4}Q${cx} ${cy - R + 1.4} ${cx - 11} ${cy - R + 4.4}Z`, 0.8);
        oval(g, rim, cx, cy - R - 5.4, 2.6);
        oval(g, chrome, cx, cy - R - 5.4, 2);
        // The crank, and the small door under it.
        const turned = 0.35 + 2 * TAU * smooth((u - CRANKS) / (COMES - CRANKS - 0.4));
        oval(g, rim, ...CRANK, 6.8);
        oval(g, chrome, ...CRANK, 6.2);
        oval(g, chromeDark, ...CRANK, 4);
        at(g, ...CRANK, turned, 1, () => {
          rod(g, chrome, 2.6, `M${-KNOB} 0H6`);
          oval(g, rim, -KNOB, 0, 3);
          oval(g, enamelDark, -KNOB, 0, 2.4);
        });
        // The flap falls open, and there it lies.
        const opens = momentOf(u, [COMES - 0.3], TAKES - COMES + 0.7, 0.2);
        const [flap, foot] = DOOR;
        plate(g, pick("#fbf1dc", "#b8ab8c"), `M${flap - 9} ${foot - 16.6}H${flap + 9}V${foot}H${flap - 9}Z`, 0.8);
        const drops = (u - COMES) / 0.4;
        const lies: Place = [flap, foot - 5.4 - 18 * Math.max(0, 1 - drops * drops) - (drops > 1 ? 2.4 * hop(COMES + 0.4, 0.3, 1) : 0)];
        if (drops > 0 && taken <= 0) {
          g.save();
          g.beginPath();
          g.rect(flap - 9, foot - 16.4, 18, 18);
          g.clip();
          nut(g, ...lies, 0.16, NUT);
          g.restore();
        }
        at(g, flap, foot, 0, 1, () => {
          // Closed it stands before the opening, open it lies before it like a small table.
          const top = -16.6 + 21 * opens;
          plate(g, chrome, `M-9 0H9L${9 + 2 * opens} ${top}H${-9 - 2 * opens}Z`, 0.8);
          line(g, chromeDark, 1.6, `M-3.4 ${0.72 * top}h6.8`);
        });
        // Into its hands.
        if (taken > 0 && !has) nut(g, lies[0] + (x + held[0] * SIZE - lies[0]) * taken, lies[1] + (FLOOR + held[1] * SIZE - lies[1]) * taken - 14 * taken * (1 - taken), 0.16 * (1 - taken), NUT);

        const cranking = smooth((u - 16.6) / 0.3) * (1 - smooth((u - COMES + 0.3) / 0.3));
        const reaches = smooth((u - TAKES + 0.4) / 0.4) * (1 - smooth((u - TAKES - 0.4) / 0.1));
        /** With nothing in them they are held before its breast, and hope. */
        const hopes = smooth((u - THROWS - 0.5) / 0.4) * (1 - smooth((u - TAKES - 0.4) / 0.01));
        const leans = 0.1 * cranking - 0.08 * joy;
        const [kx, ky] = [(CRANK[0] - KNOB * Math.cos(turned) - x) / SIZE, (CRANK[1] - KNOB * Math.sin(turned) - FLOOR + up) / SIZE];
        const knob: Place = [kx * Math.cos(leans) + ky * Math.sin(leans), ky * Math.cos(leans) - kx * Math.sin(leans)];
        // Of the far arm her breast hides all but the paw. So that one stays close beside the other: further out it would hang in the air alone.
        const holding: [Place, Place] = [[held[0] + 4.2 - 3.6 * tossed, held[1] + 3], [held[0] - 3.4, held[1] + 4.6]];
        const empty: [Place, Place] = [mix(mix(mix([15, -16.4], [11.6, -22], marvels), knob, cranking), [19, -11], reaches), mix(mix(mix([12, -14.6], [8.6, -20.6], marvels), [7.4, -13], cranking), [17, -9], reaches)];
        const thinks = momentOf(u, [11.2], 1.3, 0.3);
        shade(g, x, 17 - 0.5 * up);
        at(g, x, FLOOR - up, leans, SIZE, () => squirrel(g, [mix(holding[0], empty[0], hopes), mix(holding[1], empty[1], hopes)], {
          flicks: 0.5 * often(t, 14) + joy * Math.sin(u * 9) + momentOf(u, [11, 15, 21.2, 22], 0.3, 0.12), nods: 0.8 * thinks - 0.8 * joy + 0.5 * hugs + 0.6 * marvels - 0.5 * momentOf(u, [THROWS], 1, 0.2), open: Math.min(blinks(t, 11), 1 - joy, 1 - 0.95 * hugs), laughs: Math.max(joy, 0.3 * hugs, 0.8 * marvels),
        }, () => {
          if (has) nut(g, held[0], held[1] - 15 * tossed, 0.12 * Math.sin(u * 2.4), NUT / SIZE);
        }));
      },
    },
  };
};
