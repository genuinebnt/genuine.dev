import type { MakeOwnPage } from "../../costume";
import { TAU, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { workday, type Place } from "./workday";

/** Where the horse is tied, where the hobby horse, and where the post with the lantern stands. */
const [HORSE, HOBBY, LAMP] = [64, 149, 214];
/** How high the rail is, and which of its posts has the hat on it. */
const [RAIL, HAT] = [-23, 186];
/** Where the large bucket stands, and how far over it goes when it is offered. */
const [OATS, OFFERED] = [HORSE + 49, HORSE + 65];
/** What the horse does in a round, as how far its head is down and how far the bucket is over there: it looks at the other one, goes down to its bucket, pushes it over, waits for an answer, fetches it back, and eats. */
const NOSE = waypoints([[0, 0, 0], [2.6, 0, 0], [4, 1, 0], [4.8, 1, 0], [7, 1, 1], [8.4, 0, 1], [13, 0, 1], [14.2, 1, 1], [14.6, 1, 1], [16.4, 1, 0], [18.4, 1, 0], [19.8, 0, 0], [20, 0, 0]]);

/** Topics: in front of the inn everybody ties up what they came on. One came on a horse, and one, who is smaller and has a pointed hat, on a stick with the head of a horse. That is no reason for the horse not to share its oats. */
export const tiedToTheRail: MakeOwnPage = (look) => {
  const { light, inks, wash, edge, soft, dark, inked, round, limb, inside, ground, grass, shine, lantern, pale, near, behind, smoke } = workday(look);
  const [coat, coatDark, mane, hoof, muzzle] = [wash([184, 132, 92], 0.94), wash([148, 102, 72], 0.94), wash([92, 66, 52], 0.94), wash([84, 66, 56], 0.94), wash([220, 188, 160], 0.94)];
  const [post, rope, stick] = [wash([170, 130, 92], 0.94), wash([206, 176, 124], 0.94), wash([214, 170, 112], 0.96)];
  const [red, blue, cloth, clothDark, oats] = [wash([192, 84, 74], 0.94), wash([78, 104, 142], 0.94), wash([238, 226, 200], 0.96), wash([206, 188, 156], 0.96), wash([232, 200, 130], 0.96)];

  /** The head of the horse looks to the left; 0, 0 is where it sits on the neck. */
  const horseHead = (g: Pen, { eye, ear, open, chews }: { eye: number; ear: number; open: number; chews: number }) => {
    at(g, 1.4, -8.4, 0.24, 1, () => inked(g, coatDark, "M-2.4 2C-3 -3 -1 -8 1 -10.6C3 -7 3 -2 2.4 2Z"));
    inked(g, coat, "M6 -6C3 -10 -3 -10.6 -7 -7.4L-21.4 6.4C-24.4 9.6 -23.6 14 -20 15.4Q-16 16 -13 13.4L-4 9.6Q2 8 5 3Z");
    fill(g, muzzle, "M-17.4 2.6L-21.4 6.4C-24.4 9.6 -23.6 14 -20 15.4Q-16 16 -13 13.4Q-14.4 7.6 -17.4 2.6Z");
    line(g, edge, 0.9, "M-17.4 2.6L-21.4 6.4C-24.4 9.6 -23.6 14 -20 15.4Q-16 16 -13 13.4");
    oval(g, dark, -21, 8.6, 0.8, 1.1);
    line(g, dark, 0.7, `M-20.8 ${12.6 + 0.3 * chews}Q-18.4 ${12.2 + 0.5 * chews} -16 ${11 + 0.3 * chews}`);
    // The halter.
    line(g, blue, 1.7, "M-15.4 .8Q-12.6 6 -11.6 12.4M-13.6 5.6Q-6 3.4 3 -7.4");
    round(g, wash(inks.gold), -13.4, 5.8, 1.2, 1.2, 0, 0.6);
    if (open > 0.3) {
      oval(g, light ? "#fbf3e6" : "#cfc4b2", -7, -1.6, 2.5, 2.6 * open);
      oval(g, dark, -7.4 + 1.6 * eye, -1.6 + 0.2 * eye, 1.5, 1.7 * open);
      oval(g, "#ffffff", -7.8 + 1.6 * eye, -2.2, 0.45);
      line(g, edge, 0.8, "M-9.8 -2.6Q-7.6 -5.4 -4.6 -3");
    } else line(g, dark, 0.8, "M-9 -1.6q2 1.4 4 0");
    // The near ear goes round to whatever it hears.
    at(g, 4.4, -7.4, -0.12 + 1.1 * ear, 1, () => { inked(g, coat, "M-2.8 2C-3.6 -4 -1.4 -9 .6 -11.4C3 -8 3.6 -3 2.8 2Z"); line(g, soft, 1.2, "M.2 -8Q-.8 -4 0 -1"); });
    inked(g, mane, "M2 -9.4C-2 -12 -6 -10 -8 -5Q-4 -5.6 -2.6 -3.4Q1.6 -5 2 -9.4Z", 0.7);
  };

  /** A stick with the head of a horse, 62 high, that looks to the left; 0, 0 is its foot. */
  const hobbyHorse = (g: Pen) => {
    limb(g, stick, 2.4, "M0 -2V-44");
    round(g, red, 0, -2, 3, 3);
    // Its mane is wool, its eye a button, its nose is sewn on.
    for (const [x, y] of [[3.4, -60], [6.6, -56.4], [7.8, -51.6], [7, -46.6]] as const) round(g, red, x, y, 3.2, 3, 0, 0.7);
    inked(g, clothDark, "M-1.4 -60C-3 -64 -1.6 -67.6 0 -69C1.6 -66.4 2 -63 1.4 -59.6Z", 0.8);
    inked(g, cloth, "M-3.4 -41C-3 -45 -2.4 -47 -4.4 -48.6L-12 -46.4C-15.6 -45.6 -17.4 -48.6 -15.8 -51.4L-7 -59C-3 -63.4 4.4 -62.4 6 -56C7.4 -50.6 5.6 -46 5 -41Q1 -39.4 -3.4 -41Z");
    fill(g, clothDark, "M-12 -46.4C-15.6 -45.6 -17.4 -48.6 -15.8 -51.4L-12.8 -54Q-10 -51 -10.4 -46.9Z");
    line(g, soft, 0.7, "M-12.6 -53.6Q-10 -51 -10.4 -47.4");
    line(g, dark, 0.7, "M-15 -48.4Q-13.4 -47.8 -12 -48.6");
    line(g, blue, 1.4, "M-9 -57Q-6.4 -52.6 -6.8 -48.2M-7.6 -53.6Q-1 -53.4 5.8 -57");
    line(g, blue, 2, "M-3.6 -41.8Q1 -40 5 -41.8");
    round(g, dark, -5, -56.4, 1.6, 1.6, 0, 0.5);
    oval(g, "#ffffff", -5.4, -56.9, 0.5);
  };
  /** A pointed hat that has seen some weather, 27 high; its brim is at 0, 0. `tip` is how far it bends its point. */
  const pointedHat = (g: Pen, tip: number) => {
    const cone = `M-9.4 0C-7.6 -7 -5.6 -12.4 -3.4 -16.4C-2.4 -20 ${-4.6 - tip} ${-21.4 + 0.4 * tip} ${-11.4 - tip} ${-20.4 + tip}C${-7 - tip} -27.4 3.4 -26 4.6 -18.4Q6.6 -8 9.4 0Z`;
    inked(g, blue, cone);
    inside(g, cone, () => { fill(g, wash([54, 74, 108], 0.94), "M3 -28Q4 -10 3.4 1H12V-28Z"); line(g, red, 3.2, "M-12 -2.6Q0 .6 12 -2.6"); });
    line(g, soft, 0.7, "M-3.4 -16.4Q0 -15 2 -16.4");
    star(g, 0.6, -10, 2.7);
    inked(g, blue, "M-14 .6Q-12 -2.6 -9 -1.4Q0 1.6 9 -1.4Q12 -2.6 14 .6Q8 4.4 0 4.2T-14 .6Z");
  };
  /** A star with five points. */
  const star = (g: Pen, x: number, y: number, r: number) => fill(g, wash(inks.gold), `M${Array.from({ length: 10 }, (_, i) => { const [a, far] = [(i / 10) * TAU - TAU / 4, i % 2 ? 0.45 * r : r]; return `${x + far * Math.cos(a)} ${y + far * Math.sin(a)}`; }).join("L")}Z`);
  /** A wooden bucket with oats in it, 17 high at size 1. */
  const bucket = (g: Pen, x: number, y: number, size: number) => at(g, x, y, 0, size, () => {
    fill(g, oats, "M-9 -14Q-5 -20 1 -18.6Q7 -18 9 -14Z");
    line(g, edge, 0.8 / Math.sqrt(size), "M-9 -14Q-5 -20 1 -18.6Q7 -18 9 -14");
    inked(g, post, "M-10 -14.6H10L7.8 0H-7.8Z", 0.9 / Math.sqrt(size));
    line(g, soft, 0.7, "M-4 -14L-3.2 0M3.4 -14L2.8 0");
    line(g, wash([98, 96, 102], 0.96), 1.6, "M-9.4 -10.6H9.4M-8.4 -4H8.4");
  });

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // A small town inside its wall, and the road that goes to its gate.
          fill(g, pale, "M-330 0V-16Q-230 -28 -140 -24Q-20 -18 90 -22Q180 -26 230 -18V0Z");
          fill(g, pale, "M-196 -30V-46L-188 -54L-180 -46V-52L-171 -62L-162 -52V-42H-150V-60L-146 -72L-142 -60V-44H-128V-50L-119 -59L-110 -50V-30Z");
          fill(g, near, "M-212 -20V-40H-209V-37H-205V-40H-201V-37H-197V-40H-193V-37H-189V-40H-185V-37H-181V-46H-178V-43H-174V-46H-170V-43H-166V-46H-162V-37H-158V-40H-154V-37H-150V-40H-146V-37H-142V-40H-138V-37H-134V-40H-130V-37H-126V-40H-122V-37H-118V-40H-114V-37H-110V-40H-106V-37H-102V-40H-98V-20Z");
          fill(g, pale, "M-177 -20V-30Q-171.6 -36 -166 -30V-20Z");
          fill(g, near, "M-330 0V-12Q-220 -22 -110 -18Q20 -10 120 -12Q190 -14 230 -10V0Z");
          fill(g, pale, "M-176 -20H-167Q-170 -12 -120 -9Q-80 -6 -84 0H-122Q-116 -5 -150 -8Q-186 -12 -176 -20Z");
        });
        ground(g);
        for (const [x, wide, seed] of [[-92, 16, 3], [-34, 10, 8], [172, 14, 5]] as const) grass(g, x, 0.6, wide, seed);

        // The inn's own lantern hangs at the end of the rail, over whoever comes.
        inked(g, post, `M${LAMP - 2.4} .8V-86Q${LAMP} -89 ${LAMP + 2.4} -86V.8Z`);
        line(g, edge, 1.6, `M${LAMP - 2} -78H${LAMP - 17}M${LAMP - 2} -68Q${LAMP - 7} -69 ${LAMP - 11} -78`);
        line(g, edge, 0.8, `M${LAMP - 14} -78V-75`);
        lantern(g, LAMP - 14, -55, false);
        shine(g, LAMP - 14, -63, 58, 0.4);
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          smoke(g, -187, -54, t, 24);
          smoke(g, -120, -58, t + 20, 20);
        });
        // When the bucket is over there it asks with its nose whether that is all right, and what it thinks of the answer one sees from its look at us.
        const [down, over] = NOSE(since);
        const sniffs = momentOf(since, [9], 1.5, 0.5);
        const looks = momentOf(since, [11.4], 1.6, 0.25);
        const nods = Math.sin((since - 0.8) * 7) * momentOf(since, [0.8], 1.1, 0.3);
        const eats = momentOf(since, [16.8], 1.8, 0.2) * Math.sin(since * 11);
        const shifts = 0.6 * often(5) - 3 * down - 7 * down * over;

        // The horse stands behind the rail and looks to the right.
        const tail = 0.2 * often(9) + 0.12 * often(16, 1);
        at(g, HORSE, 0, 0, 1, () => {
          g.scale(-1, 1);
          for (const [x, y] of [[-6, -1.4], [28, -1.8]] as const) { limb(g, coatDark, 4.4, `M${x + shifts} -24Q${x - 1} -14 ${x - 0.6} -4`); inked(g, hoof, `M${x - 3} ${y - 2}H${x + 1.8}L${x + 2.6} ${y + 2}H${x - 4}Z`, 0.7); }
          at(g, 37 + shifts, -43, tail, 1, () => { inked(g, mane, "M-2 -3C6 -6 9 4 8 16Q8.6 26 5 31Q0 28 -.6 18Q0 8 -3 3Z"); line(g, soft, 0.7, "M3 1Q5 14 3.6 26"); });
          for (const [x, y] of [[-12, 0], [21, 0.4]] as const) { limb(g, coat, 4.8, `M${x + shifts} -26Q${x + 0.6} -14 ${x} -4`); inked(g, hoof, `M${x - 2.8} ${y - 3.4}H${x + 2.4}L${x + 3.4} ${y + 0.6}H${x - 3.8}Z`, 0.7); }
          const body = `M${-14 + shifts} -46C${-8 + shifts} -52 4 -49 14 -48.6C24 -50 36 -52 ${38 + shifts} -42C${40 + shifts} -32 34 -23 27 -22Q12 -17.6 -2 -21C${-12 + shifts} -24 ${-19 + shifts} -34 ${-14 + shifts} -46Z`;
          inked(g, coat, body);
          inside(g, body, () => { fill(g, coatDark, "M-20 -24Q8 -26 40 -28V-14H-20Z"); line(g, soft, 0.7, `M${26 + shifts} -46Q23 -38 26 -28M-4 -42Q0 -34 -4 -27`); });
        });

        // The rail.
        for (const x of [36, 98, HAT]) inked(g, post, `M${x - 2.6} .8V${RAIL - 5}Q${x} ${RAIL - 7.4} ${x + 2.6} ${RAIL - 5}V.8Z`);
        inked(g, post, `M28 ${RAIL - 1.8}Q109 ${RAIL - 3} ${LAMP} ${RAIL - 1.8}V${RAIL + 2.2}Q109 ${RAIL + 1.2} 28 ${RAIL + 2.2}Z`);
        line(g, soft, 0.6, `M44 ${RAIL + 0.4}Q66 ${RAIL - 0.4} 90 ${RAIL}M108 ${RAIL}H138`);

        at(g, HORSE, 0, 0, 1, () => {
          g.scale(-1, 1);
          // The neck goes over the rail, and the mane lies on it.
          const [x, y] = [-30 + shifts * 1.3 - 6.4 * sniffs - (4.6 + (OFFERED - OATS - 8.9) * over) * down, -63 + 0.8 * often(12) * (1 - down) - 1.4 * looks + 7 * sniffs + 1.6 * nods + 26 * down + 0.8 * eats];
          fill(g, coat, `M${x + 6} ${y - 5}C${x + 14} ${y + 1 - 10 * down} ${-6 + shifts} ${-52 + 2 * down} ${2 + shifts} -46L${-10 + shifts} -28C${-17 + shifts} ${-36 + 7 * down} ${x + 6 + 4 * down} ${y + 18 - 8 * down} ${x + 1} ${y + 7}Z`);
          line(g, edge, 0.9, `M${x + 6} ${y - 5}C${x + 14} ${y + 1 - 10 * down} ${-6 + shifts} ${-52 + 2 * down} ${2 + shifts} -48.6M${-11.4 + shifts} -29C${-17 + shifts} ${-36 + 7 * down} ${x + 6 + 4 * down} ${y + 18 - 8 * down} ${x + 1} ${y + 7}`);
          inked(g, mane, `M${x + 3} ${y - 9}C${x + 14} ${y - 6 - 8 * down} ${-10 + shifts} -58 ${4 + shifts} -49Q${2 + shifts} -45 ${-2 + shifts} -44Q${-3 + shifts} -46 ${-6 + shifts} -46Q${-9 + shifts} -46 ${-9 + shifts} -49Q${x + 17} ${y + 11 - 13 * down} ${x + 13} ${y + 10 - 9 * down}Q${x + 13} ${y + 5 - 4 * down} ${x + 9} ${y + 4 - 2 * down}Q${x + 9} ${y} ${x + 5} ${y - 1}Z`, 0.8);
          const [headX, headY] = [x + 1, y];
          // What he is tied with hangs down to the rail.
          const turned = 0.02 * often(12, 1) + 0.05 * looks + 0.16 * sniffs - 0.12 * nods - 0.74 * down;
          const halter: Place = [headX - 13.4 * Math.cos(turned) - 6.6 * Math.sin(turned), headY - 13.4 * Math.sin(turned) + 6.6 * Math.cos(turned)];
          const hangs = `M${halter[0]} ${halter[1]}Q${headX + 2 + 8 * down} ${-20 + 12 * down} -8 ${RAIL + 1}`;
          line(g, edge, 2, hangs);
          line(g, rope, 1, hangs);
          at(g, headX, headY, turned, 1, () => horseHead(g, { eye: looks, ear: 0.5 * looks, open: blinks(t, 6.4) * blinks(t, 17.6), chews: Math.max(looks, sniffs, down) > 0.1 ? 0 : often(48) }));
        });
        for (const x of [HORSE + 8, HOBBY + 14]) { line(g, edge, 3.6, `M${x} ${RAIL - 2.4}V${RAIL + 2.6}`); line(g, rope, 2.2, `M${x} ${RAIL - 2.4}V${RAIL + 2.6}`); line(g, rope, 1.1, `M${x + 0.8} ${RAIL + 3}q1.6 3 .6 6`); }

        // The other one leans on the rail from this side, and has its own hat over it. It says no thank you; or it was the wind.
        const answers = momentOf(since, [10], 1.3, 0.4);
        const sways = 0.012 * often(7) + 0.07 * sniffs + 0.035 * Math.sin((since - 10) * 8) * answers;
        at(g, HAT, RAIL - 6, 0.04 * often(7, 1), 1, () => pointedHat(g, 0.8 * often(9) + 2.4 * answers));
        for (const [i, [dx, dy]] of ([[-15, -26], [-7, -32], [4, -30]] as const).entries()) {
          const k = (since - 10 - 0.25 * i) / 1.5;
          if (k <= 0 || k >= 1) continue;
          g.save();
          g.globalAlpha *= Math.sin(Math.PI * k);
          star(g, HAT + dx, RAIL - 6 + dy - 3 * k, 2);
          g.restore();
        }
        at(g, HOBBY, 0, 0.05 + sways, 1, () => hobbyHorse(g));
        const top: Place = [HOBBY + 6.6 + 44 * sways, -47];
        line(g, edge, 2, `M${top[0]} ${top[1]}Q${HOBBY + 16} -40 ${HOBBY + 14} ${RAIL + 1}`);
        line(g, rope, 1, `M${top[0]} ${top[1]}Q${HOBBY + 16} -40 ${HOBBY + 14} ${RAIL + 1}`);

        // Oats for each of them.
        bucket(g, OATS + (OFFERED - OATS) * over, 0.8, 1);
        bucket(g, HOBBY + 13, 0.8, 0.5);
      },
    },
  };
};
