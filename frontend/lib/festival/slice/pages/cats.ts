import type { Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Holidays } from "./holidays";

/** What a cat looks like: its fur, what is lighter on it, and the marks on its back and on its forehead. */
export type Coat = { fur: string; light: string; marks?: string; patch?: string; eye: string; collar?: string };
/** What a cat does: where its head looks, 0 at us and a quarter turn to the side, how wide its eyes are open, how far down it looks, how an ear and its tail move. */
export type Manner = { looks: number; open: number; down?: number; ear?: number; tail: number };

/** Half of a head is so wide. */
const R = 9.4;

/** The cats of the town. They sit, 46 high with their ears, and their feet are at 0, 0. */
export function cats({ inked, inside, round, pipe, rim, soft, pick, burns }: Holidays) {
  const nose = pick("#e08a8c", "#c97f86");
  const inEar = pick("#f3c3bd", "#a97f8a");
  const pupil = pick("#2c2a38", "#14151f");

  /** A head that turns, for every part of it lies on a ball. */
  const head = (g: Pen, { fur, light, marks, patch, eye }: Coat, { looks, open, down = 0, ear = 0 }: Manner) => {
    const across = (from: number, r = R) => Math.sin(looks + from) * r;
    const faces = (from: number) => Math.cos(looks + from);
    const seen = faces(0);
    for (const side of [-1, 1]) {
      const x = across((side * Math.PI) / 2, R * 0.66);
      const own = side > 0 ? ear : 0;
      const wide = 4.6 - 1 * Math.abs(across(0, 1));
      const tip = x * 1.24 + across(0, 1.4) + own * 1.6;
      inked(g, patch && side < 0 ? patch : fur, `M${x - wide} -5.4L${tip} ${-15.4 + Math.abs(own)}L${x + wide} -5.4Z`, 0.8);
      if (seen > 0.1) fill(g, inEar, `M${x - wide * 0.5 + across(0, 0.6)} -6.4L${tip} -12.6L${x + wide * 0.5 + across(0, 0.6)} -6.4Z`);
    }
    // From the side the muzzle stands out: it is one with the head, and only round both of them there is a line.
    const muzzle = across(0, R * 0.86);
    round(g, light, muzzle, 3.7 + down, 3.7, 3.1, 0, 0.9);
    const shape = `M${-R} -.6C${-R} -8.6 ${-R * 0.5} -9 0 -9C${R * 0.5} -9 ${R} -8.6 ${R} -.6C${R} 5 5 7.6 0 7.6C-5 7.6 ${-R} 5 ${-R} -.6Z`;
    inked(g, fur, shape, 0.9);
    inside(g, shape, () => {
      if (patch) oval(g, patch, across(-0.8), -5, 6.4 * Math.max(0.4, faces(-0.8)), 6);
      oval(g, light, muzzle, 5 + down, 5.4 * Math.max(0.6, seen), 4.2);
      fill(g, light, `M${muzzle - 1.6} 3L${across(0, R * 0.96)} -7L${muzzle + 1.6} 3Z`);
      if (marks) for (const from of [-0.34, 0, 0.34]) if (faces(from) > 0.1) line(g, marks, 1.2, `M${across(from, R * 0.8)} -9.4L${across(from, R * 0.72)} -5.6`);
      if (marks) for (const side of [-1, 1]) for (const y of [0.6, 3.2]) if (faces(side * 1.2) > 0) line(g, marks, 1, `M${across(side * 1.5)} ${y - 0.6}L${across(side * 1.05)} ${y}`);
    });
    line(g, rim, 0.9, shape);
    oval(g, light, muzzle, 3.7 + down, 3.3, 2.7);
    for (const side of [-1, 1]) {
      // The far one goes behind the head before it reaches its edge.
      const wide = (faces(side * 0.44) - 0.25) / 0.7;
      if (wide <= 0.04) continue;
      const [x, y] = [across(side * 0.44), -1 + down];
      if (open < 0.25) { line(g, rim, 0.9, `M${x - 2.2 * wide} ${y}q${2.2 * wide} 1.5 ${4.4 * wide} 0`); continue; }
      at(g, x, y, 0, 1, () => {
        g.scale(wide, open);
        oval(g, rim, 0, 0, 3, 3);
        oval(g, eye, 0, 0, 2.5, 2.5);
        oval(g, pupil, 0.3 * Math.sin(looks), 0, burns ? 1.8 : 1.1, 2.2);
        oval(g, "#ffffff", 0.7, -0.9, 0.6);
      });
    }
    const tip = across(0, R * 1.16);
    const wide = Math.max(0.6, seen);
    fill(g, nose, `M${tip - 1.5 * wide} ${2 + down}H${tip + 1.5 * wide}L${tip} ${3.6 + down}Z`);
    line(g, rim, 0.7, `M${tip} ${3.6 + down}v1`);
    for (const side of [-1, 1]) {
      if (faces(side * 0.5) < 0.34) continue;
      const corner = across(side * 0.3, R * 0.96);
      line(g, rim, 0.7, `M${tip} ${4.6 + down}Q${(tip + corner) / 2} ${6.2 + down} ${corner} ${5 + down}`);
      const from = across(side * 0.4, R * 0.98);
      line(g, soft, 0.5, `M${from} ${3.8 + down}L${from + side * 8.6} ${2.6 + down}M${from} ${4.8 + down}L${from + side * 8} ${5.6 + down}`);
    }
  };
  /** The tail lies on the ground, and only its tip has an opinion. */
  const tail = (g: Pen, { fur, light }: Coat, path: string, tip: string) => { pipe(g, fur, 3.6, path + tip.replace("M", "L"), 1.6); pipe(g, light, 3.6, tip, 0); };
  const collarOf = (g: Pen, colour: string | undefined, y: number, x = 0) => { if (colour) { line(g, rim, 3, `M${x - 6} ${y}q6 3 12 0`); line(g, colour, 1.7, `M${x - 6} ${y}q6 3 12 0`); } };

  /** One from the side, looking to the right. */
  const fromTheSide = (g: Pen, coat: Coat, manner: Manner) => {
    const lift = manner.tail;
    tail(g, coat, "M-11 -2.4Q-18 -.6 -22 -2.6", `M-22 -2.6Q-26 ${-3 - 3 * lift} ${-26 - lift} ${-4.4 - 6 * lift}`);
    const body = "M-13.6 0C-18 -10 -12 -20 -3 -29H6C10.6 -22 10.6 -12 9.6 0H4.6L2.6 -6L-1 0Z";
    inked(g, coat.fur, body);
    inside(g, body, () => {
      oval(g, coat.light, 9, -19, 5, 11, -0.1);
      oval(g, coat.light, 7.4, 0, 4, 3);
      if (coat.marks) for (const [x, y] of [[-6, -23], [-10, -17], [-13, -10.6]] as const) line(g, coat.marks, 1.5, `M${x - 3} ${y - 1}Q${x + 2} ${y} ${x + 5} ${y + 5}`);
    });
    line(g, rim, 0.9, body);
    line(g, soft, 0.8, "M-1 -1Q3 -11 -5 -13Q-11 -13 -13 -7");
    collarOf(g, coat.collar, -28, 2);
    at(g, 3, -34, 0, 1, () => head(g, coat, manner));
  };
  /** One that has us in front of it. */
  const fromTheFront = (g: Pen, coat: Coat, manner: Manner) => {
    const lift = manner.tail;
    const body = "M-12 0C-16 -9 -10 -20 -6.6 -29H6.6C10 -20 16 -9 12 0Q0 1.4 -12 0Z";
    inked(g, coat.fur, body);
    inside(g, body, () => { if (coat.patch) { oval(g, coat.patch, -10, -12, 7, 9); oval(g, coat.marks ?? coat.patch, 11, -17, 6, 7); } oval(g, coat.light, 0, -22, 5, 8); });
    line(g, rim, 0.9, body);
    for (const side of [-1, 1]) inked(g, coat.light, `M${side * 0.6} -15V-1.6Q${side * 0.6} .4 ${side * 3} .4Q${side * 6} .4 ${side * 5.6} -2L${side * 5} -15`, 0.8);
    tail(g, coat, "M12 -2.4Q15 -.4 6 .2", `M6 .2Q1 ${0.8 - lift} -3 ${-0.6 - 2.4 * lift}`);
    collarOf(g, coat.collar, -28);
    at(g, 0, -34, 0, 1, () => head(g, coat, manner));
  };
  return { fromTheSide, fromTheFront };
}
