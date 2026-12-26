import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { people } from "../../people";
import { blinks, momentOf } from "../../small";
import { RIGHT } from "../../vista";
import { quietMeadow } from "./quietMeadow";

const [DOG, BENCH, BASKET] = [0, 74, 68];
const SEAT = -21;
const DOOR = 152;
/** Birds that go round the tower, how far out, and how often in a minute. */
const [BIRDS, ROUNDS] = [7, 5] as const;
const TOWER = -104;

/** Topics: the basket that is taken to church to be blessed. Bread, eggs, a lamb of butter, and a sausage that somebody has not noticed at all. */
export const noseForSausage: MakeOwnPage = (look) => {
  const { light } = look;
  const { burns, lit, paints, grassland, daisies, shine, ink, pick, edge, dark, wood, woodDark, leaf, leafDark } = quietMeadow(look);
  const { pale, near, hint, behind } = farAway(look, { day: [122, 112, 100], night: [168, 162, 152] });
  const [fur, furDark, white] = [ink(0.88, 0.76, [190, 132, 84]), ink(0.9, 0.64, [142, 92, 60]), pick("#fbf3e8", "#ded4c8")];
  const [crust, crustDark] = [ink(0.9, 0.76, [206, 142, 76]), ink(0.92, 0.62, [166, 104, 54])];
  const string = pick("#f0e2c8", "#e0cfb0");
  const [meat, meatLight] = [ink(0.9, 0.78, [176, 78, 60]), ink(0.9, 0.84, [214, 124, 98])];
  const [butter, butterDark] = [pick("#fbe08a", "#ecd07c"), pick("#e5bf5a", "#c9a650")];
  const red = ink(0.92, 0.8, [204, 62, 62]);
  const straw = ink(0.86, 0.7, [214, 168, 104]);
  // By night it has to be seen before the sky.
  const nose = pick(dark, "#6a5254");
  const { skins, head: headOf, arm } = people(pick);
  const [dress, dressDark, apron] = [ink(0.86, 0.72, [86, 128, 140]), ink(0.88, 0.64, [64, 98, 112]), pick("#f4eee4", "#d9cdbc")];

  /** A wooden church as they stand in the Beskids, with an onion and a small cross on its tower. */
  const church = (g: Pen) => {
    fill(g, pale, `M-176 1V-22H-118V1ZM${TOWER - 13} 1L${TOWER - 10} -48H${TOWER + 10}L${TOWER + 13} 1Z`);
    fill(g, near, `M-184 -21L-170 -43H-116V-21ZM${TOWER - 14} -47L${TOWER - 9} -54H${TOWER + 9}L${TOWER + 14} -47Z`);
    fill(g, pale, `M${TOWER - 7} -54V-60H${TOWER + 7}V-54Z`);
    fill(g, near, `M${TOWER - 6} -60C${TOWER - 15} -66 ${TOWER - 9} -74 ${TOWER - 3} -77C${TOWER - 1} -79 ${TOWER - 0.6} -83 ${TOWER} -88C${TOWER + 0.6} -83 ${TOWER + 1} -79 ${TOWER + 3} -77C${TOWER + 9} -74 ${TOWER + 15} -66 ${TOWER + 6} -60Z`);
    line(g, near, 1.3, `M${TOWER} -86V-97M${TOWER - 2.8} -93.6H${TOWER + 2.8}`);
    for (const [x, y] of [[-162, -9], [-146, -9]]) fill(g, burns ? hint([255, 200, 116], 0.42) : near, `M${x} ${y}v-6.4q2.6 -3 5.2 0v6.4Z`);
    fill(g, near, `M${TOWER - 3.6} 1V-11Q${TOWER} -15 ${TOWER + 3.6} -11V1Z`);
    // Birches, and the fence round the churchyard.
    for (const [x, h] of [[-230, 40], [-206, 30]]) {
      line(g, near, 1.5, `M${x} 1Q${x + 1} ${-h * 0.5} ${x - 0.6} ${-h * 0.8}`);
      for (const [dx, dy, r] of [[0, -0.86, 0.2], [-0.13, -0.66, 0.17], [0.14, -0.62, 0.18], [0.02, -0.5, 0.15]]) oval(g, pale, x + dx * h, dy * h, r * h * 0.86, r * h * 1.16);
    }
    line(g, near, 1.1, "M-330 -7H-186M-88 -7H-40");
    let posts = "";
    for (let x = -324; x < 230; x += 9) if (x < -186 || (x > -88 && x < -40) ) posts += `M${x} 1V-10`;
    line(g, near, 1.7, posts);
  };
  const birds = (g: Pen, t: number) => {
    for (let i = 0; i < BIRDS; i++) {
      const a = (t / 60) * TAU * ROUNDS + i * 0.5 + 0.12 * Math.sin((t / 60) * TAU * 4 + i * 2);
      const [x, y] = [TOWER + Math.cos(a) * (32 + (i % 3) * 5), -73 + Math.sin(a) * 8 - (i % 4) * 3];
      // On its far side the tower hides them.
      if (Math.sin(a) < 0 && Math.abs(x - TOWER) < 9) continue;
      const beat = 1.4 + 1.5 * Math.sin((t / 60) * TAU * 130 + i * 1.7);
      line(g, hint(light ? [84, 76, 74] : [206, 200, 192], 0.5), 1, `M${x - 3.2} ${y - beat}Q${x - 1} ${y - beat * 0.5} ${x} ${y}Q${x + 1} ${y - beat * 0.5} ${x + 3.2} ${y - beat}`);
    }
  };

  /** The house door is open: they are just about to go. */
  const door = (g: Pen) => {
    const [frame, leafOf, leafEdge] = [pick("#f6f1ea", "#7f7a78"), pick("#ebe1d2", "#5d5655"), pick("#d6c8b5", "#474142")];
    // Of the house there is only this corner.
    for (const [colour, where] of [[light ? "242,234,222" : "50,47,53", `M${DOOR - 27} 1V-80H${RIGHT}V1Z`], [light ? "232,206,190" : "78,62,60", `M${DOOR - 34} -78L${DOOR - 30} -86H${RIGHT}V-78Z`]]) {
      const ends = g.createLinearGradient(DOOR + 20, 0, RIGHT, 0);
      ends.addColorStop(0, `rgba(${colour},1)`);
      ends.addColorStop(1, `rgba(${colour},0)`);
      fill(g, ends, where);
    }
    fill(g, edge, `M${DOOR - 17} -64H${DOOR + 17}V-3H${DOOR - 17}Z`);
    fill(g, frame, `M${DOOR - 16} -63H${DOOR + 16}V-3H${DOOR - 16}Z`);
    fill(g, lit("#ddcfbd", "#f6c878"), `M${DOOR - 12} -59H${DOOR + 12}V-3H${DOOR - 12}Z`);
    if (burns) fill(g, "#ffe2a4", `M${DOOR - 12} -46H${DOOR + 4}V-3H${DOOR - 12}Z`);
    fill(g, leafOf, `M${DOOR + 12} -59L${DOOR + 30} -63V1L${DOOR + 12} -3Z`);
    line(g, leafEdge, 1, `M${DOOR + 16} -53L${DOOR + 26} -55V-35L${DOOR + 16} -34ZM${DOOR + 16} -28L${DOOR + 26} -28V-7L${DOOR + 16} -8Z`);
    fill(g, ink(0.6, 0.5, [160, 154, 150]), `M${DOOR - 21} 1V-3H${DOOR + 21}V1Z`);
  };
  /** Somebody comes to the door and looks what the dog is doing. `there` is how far they have stepped into it. */
  const somebody = (g: Pen, there: number) => {
    if (there < 0.01) return;
    if (burns) haze(g, DOOR - 40, -0.6, 34, 3, 0, light ? "rgb(110,84,60)" : "rgb(0,0,0)", 0.5 * there);
    g.save();
    g.beginPath();
    g.rect(DOOR - 12, -59, 24, 56);
    g.clip();
    at(g, DOOR + 1 + 25 * (1 - there), -3, 0.03 * Math.sin(there * 9), 0.68, () => {
      fill(g, skins.warm.shade, "M-3 -56H3V-46H-3Z");
      // Her feet stand on the threshold.
      line(g, skins.warm.shade, 3.4, "M-4 -9V-3M4 -9V-3");
      for (const x of [-5, 4]) fill(g, dressDark, `M${x - 2.6} -4.4H${x + 3}Q${x + 3.8} 0 ${x + 2.8} .2H${x - 4.4}Q${x - 5} -2.4 ${x - 2.6} -4.4Z`);
      fill(g, dress, "M-9 -47Q0 -52 9 -47C11 -40 8.6 -34 9 -30C12 -22 12.6 -14 12.6 -7H-12.6C-12.6 -14 -12 -22 -9 -30C-8.6 -34 -11 -40 -9 -47Z");
      fill(g, apron, "M-5 -44H5L6 -30Q9.4 -20 9 -10.6H-9Q-9.4 -20 -6 -30Z");
      line(g, dressDark, 1, "M-8.4 -30.6Q0 -28.6 8.4 -30.6");
      // One hand on the hip. The other one has nothing to say to this.
      arm(g, dressDark, 5, skins.warm, [-8, -45], [-15.6, -36], [-7.6, -28.6]);
      arm(g, dressDark, 5, skins.warm, [8, -45], [11.6, -34], [10.6, -22]);
      at(g, 0, -53, -0.05, 1, () => headOf(g, { skin: skins.warm, hair: "kerchief", ink: red }, { gaze: [-0.9, 0.5], brows: 0.8 }));
    });
    g.restore();
  };
  const bench = (g: Pen) => {
    line(g, woodDark, 3.4, "M-38 -19L-41 1M38 -19L41 1");
    line(g, woodDark, 1.8, "M-39 -9H39");
    fill(g, wood, `M-48 ${SEAT}H50V${SEAT + 4.2}H-48Z`);
  };
  /** A lamb, cut out of butter, lies on top of everything. */
  const lamb = (g: Pen) => {
    for (const [x, y, r] of [[-5, -4, 4.4], [0, -5.4, 4.8], [5, -4.4, 4.4], [-2, -2, 4.4], [4, -2, 4.2]]) oval(g, butter, x, y, r);
    line(g, butterDark, 0.7, "M-5 -5q1.6 -2 3 0t3 0M0 -2q1.6 -2 3 0t3 -.4");
    // It looks at us: a woolly head, an ear on each side.
    for (const side of [-1, 1]) oval(g, butterDark, -6 + side * 5, -9.4, 2.8, 1.5, side * 0.4);
    oval(g, butterDark, -6, -8.4, 3.5, 4.1);
    for (const x of [-8.4, -6, -3.6]) oval(g, butter, x, -12, 2.1);
    for (const x of [-7.4, -4.6]) oval(g, dark, x, -8.8, 0.6);
    line(g, dark, 0.5, "M-6.8 -6.4L-6 -5.8L-5.2 -6.4");
  };
  const basket = (g: Pen) => {
    line(g, woodDark, 2.6, "M-21 -16C-20 -62 20 -62 21 -16");
    line(g, straw, 1.2, "M-21 -16C-20 -62 20 -62 21 -16");
    for (const [x, y, turn] of [[-15, -41, 0.7], [-10, -46.4, 0.4], [10, -46.4, -0.4], [15, -41, -0.7]]) at(g, x, y, turn, 1, () => fill(g, leaf, "M0 2Q-4 -1 -5 -5Q-1 -5 0 -1Q1 -5 5 -5Q4 -1 0 2Z"));
    fill(g, crust, "M-3 -14C-4 -32 3 -36.6 10 -36.6S22 -32 21 -14Z");
    line(g, crustDark, 1, "M3 -31.4q3 -3 6.4 -2.4M8.6 -27q4 -3 8.4 -1.6");
    for (const [x, y, colour] of [[11.6, -21.4, "y"], [5, -19.6, "p"], [18.6, -19.8, "b"]] as const) {
      oval(g, ink(0.94, 0.82, paints[colour]), x, y, 4.7, 6.2, (x - 11.6) * 0.03);
      line(g, white, 1, `M${x - 4} ${y - 0.4}q2 -1.6 4 0t4 0`);
    }
    at(g, -8, -17, 0, 1, () => lamb(g));
  };
  /** What hangs out over the rim, towards the dog. `swings` is how it hangs. */
  const sausage = (g: Pen, swings: number) => at(g, -20, -16.6, 0.16 * swings, 1, () => {
    // Three links: one lies over the rim, and two hang from it, each a little bent.
    const link = (x: number, y: number, turn: number) => at(g, x, y, turn, 1, () => {
      line(g, meat, 5.4, "M0 -4.6Q1.6 0 0 4.6");
      line(g, meatLight, 1.2, "M-1 -4.4Q.4 -1 -.4 2.6");
    });
    link(1.6, -3.4, 1.3);
    link(-7.8, 5.4, 0.12);
    at(g, -7.2, 13.6, 0.1 * swings, 1, () => {
      link(0.8, 7, -0.14);
      line(g, string, 1.1, "M0 -1V.4M1.4 13.6L.4 16.4M1.4 13.6L3 16");
    });
    line(g, string, 1.1, "M-4 -3.8Q-7.4 -3.6 -8 -1.6M-7.6 11.8L-7.2 13.4");
  });
  const wicker = (g: Pen) => {
    fill(g, straw, "M-25 -17H25L20 0H-20Z");
    for (const [y, half] of [[-12.6, 23.4], [-8, 22], [-3.6, 20.8]]) line(g, woodDark, 0.8, Array.from({ length: 7 }, (_, i) => `M${-half + (i * half * 2) / 7} ${y}q${half / 7} ${i % 2 ? 2.6 : -2.6} ${(half * 2) / 7} 0`).join(""));
    line(g, woodDark, 2.2, "M-25 -17H25");
    // The good cloth, embroidered by somebody's grandmother.
    const cloth = "M-14 -18.4Q4 -21 22 -18.4L21 -5.4Q18.6 -3.4 16.4 -5Q13 -2.6 10 -4.6Q6.6 -2 3.4 -4.4Q0 -2 -3.4 -4.6Q-6.4 -2.8 -9 -5Q-11.4 -3.6 -13.6 -5.8Z";
    fill(g, white, cloth);
    line(g, edge, 0.5, cloth);
    line(g, red, 0.9, "M-13.6 -8.6Q4 -6.4 21 -8.4M-13.8 -16Q4 -18.4 21.6 -16");
    for (let x = -10; x < 20; x += 7) at(g, x, -12.2, 0, 1, () => fill(g, red, "M0 -2.8L1.5 0L0 2.8L-1.5 0ZM-3.2 0L-1.6 -1L-1.6 1ZM3.2 0L1.6 -1L1.6 1Z"));
  };

  /** Its body sits, and does not move. Its head is another matter. */
  const body = (g: Pen, wags: number) => {
    line(g, fur, 4.4, `M-14 -4Q-24 -3 ${-26 - 2 * wags} ${-13 - 3 * wags}`);
    fill(g, fur, "M-17 1C-20 -13 -13 -26 -4 -33L9 -29C12 -18 11 -8 11 1Z");
    fill(g, white, "M5 -28C10 -22 12 -12 10 -6C6 -9 3 -18 2 -25Z");
    line(g, fur, 5.4, "M6 -14Q8 -6 7.6 -1");
    fill(g, white, "M4.6 1Q4 -4 8 -4Q14 -3.6 14 1Z");
    oval(g, fur, -9, -7.4, 9.4, 8.4);
    line(g, furDark, 0.8, "M-1 -11Q1.6 -5 -3 -1");
    fill(g, white, "M-8 1Q-8 -3 -3 -3.4Q3 -3 3 1Z");
  };
  /** `gaze` is where its eyes go, `licks` how far its tongue is out, `sniffs` lifts its nose. */
  const head = (g: Pen, [gazeX, gazeY]: readonly [number, number], licks: number, sniffs: number, open: number, brow: number) => {
    fill(g, fur, "M-11 1C-13 -10 -6 -15 1 -15C9 -15 13 -9 12 -2C11 6 5 9 0 9C-6 9 -10 7 -11 1Z");
    fill(g, white, "M4 -3C8 -8 14 -6 20 -5.6C25 -5 25 3 20 4.6C14 7.4 6 9 3 6C0 3 1 0 4 -3Z");
    if (licks > 0.03) fill(g, ink(0.94, 0.84, [232, 122, 122]), `M13 4.6C13 ${5 + 5 * licks} 18 ${6 + 5 * licks} 19 ${3.6 - 6 * licks}L17.6 3Z`);
    line(g, dark, 0.9, "M20.6 2.4Q15 6 9.4 3.6");
    oval(g, nose, 22, -4.6 - sniffs, 3.4, 2.7, 0.1);
    oval(g, "#ffffff", 21.2, -5.8 - sniffs, 0.8, 0.6);
    for (const [x, r] of [[1.6, 3], [8.8, 2.6]] as const) {
      oval(g, "#ffffff", x, -6.4, r, Math.max(0.2, r * 1.1 * open));
      if (open > 0.3) oval(g, dark, x + gazeX * r * 0.46, -6.4 + gazeY * r * 0.5, r * 0.5, r * 0.56);
      line(g, furDark, 1.2, `M${x - 2.4} ${-10.6 - brow}Q${x} ${-12.4 - brow} ${x + 2.2} ${-10.8 - brow}`);
    }
    // One ear stands up a little, for the look of it.
    fill(g, furDark, "M-4 -13C-12 -16 -17 -10 -17 -2C-17 4 -13 7 -11 3C-9.6 -1 -9 -6 -4 -13Z");
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => church(g));
        grassland(g);
        door(g);
        // An open door is no lamp: it lights the air before it only when it is dark.
        if (!light) shine(g, DOOR, -30, 62, 0.8);
        daisies(g, -44, 14, 2);
        at(g, BENCH, 0, 0, 1, () => bench(g));
        at(g, BASKET, SEAT, 0, 1, () => basket(g));
      },
      moves: (g, seconds) => {
        behind(g, () => birds(g, seconds));
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        const t = (seconds + 1) % 20;
        // Nearer and nearer, then suddenly somewhere else, and nearer again.
        const caught = momentOf(t, [8.6], 4.4, 0.4);
        somebody(g, smooth((t - 7.3) / 0.9) * (1 - smooth((t - 13.5) / 0.9)));
        const near = (1 - caught) * (0.55 + 0.45 * momentOf(t, [3.4], 5, 1.2) + 0.45 * momentOf(t, [-1, 19], 2, 0.8));
        const sniffs = (1 - caught) * Math.max(0, often(150)) * momentOf(t, [0, 4.2, 15.6], 2.4, 0.3);
        const wants = momentOf(t, [2.8, 6.4, 16.4], 1, 0.12);
        const gaze = [(1 - caught) * (wants * 1.5 - 0.75) - 0.9 * caught, (1 - wants) * -0.8 + 0.2 * wants] as const;
        at(g, BASKET, SEAT, 0, 1, () => {
          sausage(g, often(16) + 1.4 * momentOf(t, [7.6], 0.6, 0.2) * often(80));
          wicker(g);
        });
        at(g, DOG, 0, 0, 1, () => {
          body(g, often(90) * (1 - caught) * 0.8);
          line(g, fur, 11, `M0 -29L${-1 + 6 * near} -38`);
          line(g, leafDark, 2.6, "M-6.4 -29.4Q1 -24.6 8 -28.6");
          at(g, 2 + 8 * near, -40 - 3 * caught, 0.1 * near - 0.26 * caught, 1, () => head(g, gaze, momentOf(t, [5.6, 6.2], 0.24, 0.12), 0.9 * sniffs, blinks(t, 11), 0.6 + 1.2 * caught));
        });
      },
    },
  };
};
