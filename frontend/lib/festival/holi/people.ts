import { TAU, seeded, type Look, type Pen } from "../look";
import { at, fill, line } from "../pen";
import { holiInks, type Powder } from "./inks";
import { powder } from "./powder";

type Spot = readonly [x: number, y: number];
/** Shoulder, elbow and hand, or hip, knee and foot. */
type Joints = readonly [Spot, Spot, Spot];
type Hair = "short" | "bun" | "braid" | "turban";

/** The people in front: about 46 high with their feet at 0, drawn flat. By day their white has stopped being white; the night before, nobody has thrown anything yet. */
export function people(look: Look) {
  const { light, tone } = look;
  const inks = holiInks(look);
  const { full, deep, bright, syringe, brass, brassLit, brassDeep } = powder(look);
  const white = light ? "#fffdf8" : tone(0.8, [232, 228, 236]);
  const cream = light ? "#f4ecdf" : tone(0.68, [226, 218, 220]);
  const seam = tone(light ? 0.5 : 0.36, light ? [128, 108, 112] : [120, 112, 140]);
  const skin = tone(light ? 0.92 : 0.66, inks.skin);
  const skinDeep = tone(light ? 0.96 : 0.5, light ? [112, 72, 52] : inks.skin);
  const hair = light ? "rgb(46,34,36)" : tone(0.16, [120, 100, 108]);

  /** An arm or a leg, thinner towards its end, in one colour or with an edge round it. */
  const limb = (g: Pen, [a, b, c]: Joints, w: number, end: number, ink: string, edge?: string) => {
    const mid = (w + end) / 2;
    const pass = (more: number, colour: string) => {
      g.fillStyle = colour;
      for (const [[x0, y0], [x1, y1], w0, w1] of [[a, b, w, mid], [b, c, mid, end]] as const) {
        const turn = Math.atan2(y1 - y0, x1 - x0);
        const [nx, ny] = [-Math.sin(turn), Math.cos(turn)];
        const [r0, r1] = [w0 / 2 + more, w1 / 2 + more];
        g.beginPath();
        g.moveTo(x0 + nx * r0, y0 + ny * r0);
        g.lineTo(x1 + nx * r1, y1 + ny * r1);
        g.arc(x1, y1, r1, turn + Math.PI / 2, turn - Math.PI / 2, true);
        g.lineTo(x0 - nx * r0, y0 - ny * r0);
        g.arc(x0, y0, r0, turn - Math.PI / 2, turn + Math.PI / 2, true);
        g.fill();
      }
    };
    if (edge) pass(0.3, edge);
    pass(0, ink);
  };
  /** A bare arm to the hand, with a sleeve as far as just past the elbow. */
  const arm = (g: Pen, joints: Joints, sleeve: string, bangles = false) => {
    const [a, b, c] = joints;
    limb(g, joints, 2.2, 1.5, skin);
    g.fillStyle = skin;
    g.beginPath();
    g.arc(c[0], c[1], 1.25, 0, TAU);
    g.fill();
    const cuff: Spot = [b[0] + (c[0] - b[0]) * 0.32, b[1] + (c[1] - b[1]) * 0.32];
    if (bangles) {
      limb(g, [a, [a[0] + (b[0] - a[0]) * 0.3, a[1] + (b[1] - a[1]) * 0.3], [a[0] + (b[0] - a[0]) * 0.5, a[1] + (b[1] - a[1]) * 0.5]], 2.9, 2.6, sleeve);
      const turn = Math.atan2(c[1] - b[1], c[0] - b[0]);
      for (const u of [0.74, 0.84]) at(g, b[0] + (c[0] - b[0]) * u, b[1] + (c[1] - b[1]) * u, turn, 1, () => line(g, brassLit, 0.55, "M0 -1 V1"));
    } else limb(g, [a, b, cuff], 3.3, 2.9, sleeve, seam);
  };
  const leg = (g: Pen, joints: Joints, cloth: string, faces: 1 | -1) => {
    const [, , [x, y]] = joints;
    g.fillStyle = skinDeep;
    g.beginPath();
    g.ellipse(x + faces * 1.1, y + 0.5, 2.3, 0.95, 0, 0, TAU);
    g.fill();
    limb(g, joints, 4.8, 2.5, cloth, seam);
  };
  /** A head looking to the right, its middle at x, y; `smear` is the colour somebody put on its cheek. */
  const head = (g: Pen, x: number, y: number, tilt: number, kind: Hair, smear: Powder | null, faces: 1 | -1 = 1) => {
    g.save();
    g.translate(x, y);
    g.scale(faces, 1);
    g.rotate(tilt);
    if (kind === "braid") line(g, hair, 1.7, "M-2.4 0 C-5 3 -4.6 7 -6.6 11");
    if (kind === "bun") fill(g, hair, "M-2 -1.6 C-5.6 -3 -6.2 1.6 -3.4 1.8 C-2.4 1.8 -1.8 .6 -2 -1.6 Z");
    fill(g, skinDeep, "M-1.3 2 h2.4 v3.6 h-2.6 z");
    fill(g, skin, "M-2.7 -1.4 C-2.6 -4 2.6 -4.2 2.9 -1.2 L3.5 .5 L2.9 .9 C3 2.6 2 3.6 .7 3.5 C-1.4 3.4 -2.8 1.4 -2.7 -1.4 Z");
    if (smear && light) {
      g.globalAlpha = 0.92;
      fill(g, full[smear], "M-1.3 1.2 C-.8 .5 .4 .6 .7 1.2 C.9 2 .2 2.6 -.5 2.3 C-1.2 2.1 -1.7 1.7 -1.3 1.2 Z");
      g.globalAlpha = 1;
    }
    if (kind === "turban") {
      fill(g, deep.orange, "M-3 -1.6 C-6 0 -5.6 4.4 -7.2 7 L-4.8 7.4 C-3.6 4.6 -3.4 1.4 -2.2 -.4 Z");
      fill(g, full.orange, "M-3.5 -1.2 C-4.8 -5.4 -1.4 -7 .6 -6.6 C3.6 -6.4 4.6 -3.6 3.6 -1.6 C1.4 -2.8 -1.4 -2.6 -3.5 -1.2 Z");
      line(g, bright.orange, 0.55, "M-3.4 -2.6 C-1.6 -5 1.6 -5.4 3.8 -3.4 M-2.6 -4.4 C-.6 -6.2 1.8 -6.2 3 -5");
      line(g, hair, 0.8, "M1.4 1.5 Q2.4 1.1 3 1.6");
    } else fill(g, hair, "M-2.9 .8 C-4.4 -3.6 -1.4 -5.2 .6 -4.8 C2.8 -4.6 3.6 -2.8 3 -1.3 C1.6 -2.9 .2 -2.7 -.8 -2.2 C-1.6 -1.6 -1.4 .2 -2.9 .8 Z");
    g.restore();
  };
  /** Colour that landed on a piece of clothing: a few soft-edged prints and the grains round them, only on the cloth. */
  const stained = (g: Pen, cloth: Path2D, stains: readonly (readonly [number, number, number, Powder])[], seed: number) => {
    if (!light) return;
    const q = seeded(seed * 13 + 1);
    g.save();
    g.clip(cloth);
    for (const [x, y, r, ink] of stains) {
      g.fillStyle = full[ink];
      for (let i = 0; i < 9; i++) {
        g.globalAlpha = 0.62;
        g.beginPath();
        g.arc(x + (q() - 0.5) * r * 1.7, y + (q() - 0.5) * r * 1.7, r * (0.24 + q() * 0.3), 0, TAU);
        g.fill();
      }
      g.globalAlpha = 0.9;
      for (let i = 0; i < 26; i++) {
        const a = q() * TAU;
        const d = q() ** 0.5 * r * 1.9;
        g.beginPath();
        g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.18 + q() * 0.26, 0, TAU);
        g.fill();
      }
    }
    g.restore();
  };
  /** A long shirt from the shoulders at `top` down to `hem`, leaning by `lean`. */
  const kurta = (g: Pen, top: number, hem: number, lean: number, flare: number, cloth: string, stains: Parameters<typeof stained>[2], seed: number) => {
    const s = lean;
    const body = new Path2D(`M${s - 4.4} ${top + 0.8} Q${s} ${top - 1.6} ${s + 4.4} ${top + 0.8} C${s + 4.4} ${top + 7} ${3.8 + s * 0.3} ${hem - 9} ${flare} ${hem - 0.6} Q0 ${hem + 1.6} ${-flare} ${hem} C${-3.8 + s * 0.3} ${hem - 9} ${s - 4.2} ${top + 7} ${s - 4.4} ${top + 0.8} Z`);
    g.fillStyle = cloth;
    g.fill(body);
    stained(g, body, stains, seed);
    g.strokeStyle = seam;
    g.lineWidth = 0.55;
    g.stroke(body);
    line(g, seam, 0.4, `M${s + 0.6} ${top} L${s * 0.8 + 0.7} ${top + 7} M${-flare * 0.4} ${hem - 8} L${-flare * 0.55} ${hem + 0.4} M${flare * 0.5} ${hem - 7} L${flare * 0.62} ${hem}`);
  };

  /** A drummer with a dhol slung in front; `beat` moves the sticks and `sway` the body. */
  const drummer = (g: Pen, beat: number, sway: number) => {
    leg(g, [[-2, -20], [-4.2, -11], [-4.6, -1.2]], cream, -1);
    leg(g, [[2, -20], [5, -11.4], [5.8, -1.2]], cream, 1);
    g.save();
    g.rotate(sway * 0.03);
    kurta(g, -35, -14, 0, 6.8, white, [[-3, -30, 2.6, "rose"], [3.6, -17, 2.6, "teal"], [-4, -16, 2, "yellow"]], 1);
    line(g, full.orange, 1.7, "M-4 -34.6 L7 -23");
    arm(g, [[4.6, -33], [10.6, -28.6], [13, -24.4 - Math.max(0, -beat) * 3.4]], white);
    at(g, 0.4, -21.4, -0.13, 1, () => {
      const G = g.createLinearGradient(0, -6.6, 0, 6.6);
      G.addColorStop(0, tone(light ? 0.86 : 0.6, [200, 112, 66]));
      G.addColorStop(1, tone(light ? 0.96 : 0.4, [138, 66, 44]));
      g.fillStyle = G;
      const barrel = new Path2D("M-9.4 -4.8 Q0 -8 9.4 -4.8 V4.8 Q0 8 -9.4 4.8 Z");
      g.fill(barrel);
      line(g, light ? "#fbeed8" : tone(0.66, [240, 224, 200]), 0.55, "M-9 -4.6 L-5.6 6 L-2 -6.4 L1.8 6.6 L5.4 -6 L9 4.8 M-9 4.6 L-5.6 -6 L-2 6.4 L1.8 -6.6 L5.4 6 L9 -4.8");
      line(g, brass, 1.1, "M-8.6 -5 V5 M8.6 -5 V5");
      g.fillStyle = light ? "#f6e6cb" : tone(0.7, [236, 220, 196]);
      for (const x of [-9.6, 9.6]) {
        g.beginPath();
        g.ellipse(x, 0, 1.5, 4.9, 0, 0, TAU);
        g.fill();
      }
      line(g, brassDeep, 0.5, "M-9.6 -4.9 A1.5 4.9 0 0 0 -9.6 4.9 M9.6 -4.9 A1.5 4.9 0 0 1 9.6 4.9");
    });
    arm(g, [[-4.6, -33], [-10.8, -28], [-13.4, -23.4 - Math.max(0, beat) * 3.6]], white);
    line(g, skinDeep, 0.9, `M-14.4 ${-24.6 - Math.max(0, beat) * 4.6} Q-13 -20 -10.4 -19.4 M14.2 ${-25.6 - Math.max(0, -beat) * 4.4} L10.8 -22.6`);
    head(g, 0.4, -40.6, -0.08 + sway * 0.05, "turban", "rose");
    g.restore();
  };

  /** A dancer in a wide skirt with one hand above her head; `turn` swings the hem and the scarf after it. */
  const dancer = (g: Pen, turn: number) => {
    const s = turn * 2.4;
    const scarf = `M7 -46.4 C${15 + s} -44 ${13 + s} -36 5 -33 C-3 -30.6 ${-12 - s} -31 ${-19 - s} ${-21 + s} L${-14.6 - s} ${-19.6 + s} C${-9 - s} -26.6 -1 -28 5.6 -30.6 C${16 + s} -34.4 ${18 + s} -45 8 -47.6 Z`;
    fill(g, full.yellow, scarf);
    line(g, deep.yellow, 0.45, `${scarf} M${10 + s} -42 C${13.4 + s} -38 10 -34 4 -31.8 M-4 -30 C${-10 - s} -28.6 ${-14 - s} -25 ${-16.8 - s} ${-20.4 + s}`);
    g.fillStyle = skinDeep;
    for (const [x, y] of [[-3, -0.6], [4.6, -1]]) {
      g.beginPath();
      g.ellipse(x, y, 2.3, 0.95, 0, 0, TAU);
      g.fill();
    }
    fill(g, skin, "M-2.7 -30.4 h5.4 l.4 5.4 h-6 z");
    const skirt = new Path2D(`M-3.2 -26.4 C-5 -18 ${-11 - s} -10 ${-15 - s} -5.4 Q${-10 - s} -1.6 ${-6 - s * 0.6} -3.6 Q${-1.4 - s * 0.4} -.4 ${3.4 - s * 0.3} -3 Q${8.4 - s * 0.6} -.2 ${15.4 - s} -4.8 C${11 - s * 0.7} -10 5 -18 3.2 -26.4 Z`);
    g.fillStyle = full.rose;
    g.fill(skirt);
    stained(g, skirt, [[-7 - s, -8, 2.6, "yellow"], [6, -11, 2.4, "teal"]], 4);
    g.save();
    g.clip(skirt);
    line(g, deep.rose, 0.6, `M-1.8 -26 C-3 -17 ${-7 - s} -9 ${-10 - s} -2 M-.6 -26 C-1 -17 ${-3 - s} -8 ${-4.4 - s} -2 M.6 -26 C1.2 -17 ${2 - s} -8 ${1.6 - s} 0 M1.8 -26 C3.4 -17 ${7 - s} -9 ${8.6 - s} 0`);
    line(g, brassLit, 1.1, `M${-15.6 - s} -7.4 Q${-10 - s} -3.6 ${-6 - s * 0.6} -5.6 Q${-1.4 - s * 0.4} -2.4 ${3.4 - s * 0.3} -5 Q${8.4 - s * 0.6} -2.2 ${15.4 - s} -7`);
    line(g, brassLit, 0.4, `M${-14.4 - s} -9 Q${-9.4 - s} -5.4 ${-5.6 - s * 0.6} -7.2 Q${-1.4 - s * 0.4} -4 ${3.2 - s * 0.3} -6.6 Q${8 - s * 0.6} -4 ${14 - s} -8.6`);
    g.restore();
    line(g, brass, 0.9, "M-3.2 -26.2 Q0 -25 3.2 -26.2");
    fill(g, full.teal, "M-4 -34.8 Q0 -36.4 4 -34.8 L3.1 -29.6 Q0 -28.8 -3.1 -29.6 Z");
    line(g, brassLit, 0.5, "M-3.1 -29.8 Q0 -29 3.1 -29.8 M-1.8 -35.4 Q0 -33.6 1.8 -35.4");
    arm(g, [[-3.6, -34], [-9.8, -34.6 - turn], [-13.6, -40.4 - turn]], full.teal, true);
    arm(g, [[3.6, -34], [9.4, -39.4], [6.8, -46.4]], full.teal, true);
    head(g, 0.2, -40.4, -0.14 - turn * 0.06, "braid", "yellow", -1);
  };

  /** Someone leaning back with an arm flung up, looking left; `up` is how far the arm has gone. */
  const thrower = (g: Pen, up: number) => {
    leg(g, [[1.6, -20], [5.4, -11], [8, -1.2]], cream, -1);
    arm(g, [[6, -33], [11.2, -28.4], [9, -22.6]], white);
    leg(g, [[-0.6, -20], [-4.4, -11.4], [-4.4, -1.2]], cream, -1);
    kurta(g, -35, -14.6, 1.8, 6, white, [[1, -29, 2.8, "yellow"], [-3, -18, 2.6, "violet"], [4.6, -20, 2, "rose"]], 7);
    arm(g, [[-1.8, -33.4], [-8 + (1 - up) * 1.6, -31 - up * 7], [-9 - up * 2.6, -26 - up * 19]], white);
    head(g, 1.4, -40.6, -0.24, "short", "teal", -1);
  };
  /** Where the thrower's hand lets go. */
  const RELEASE: Spot = [-12, -46];

  /** A child with a brass syringe, aiming up and to the right. */
  const squirter = (g: Pen) => {
    leg(g, [[-1, -18], [-6, -10.4], [-11, -1.2]], cream, 1);
    arm(g, [[3.4, -31.6], [8.4, -26.6], [13.4, -30.4]], full.yellow);
    leg(g, [[0.6, -18], [7, -12.2], [6.4, -1.2]], cream, 1);
    kurta(g, -33.4, -14.4, 2, 5.6, bright.yellow, [[0, -20, 2.6, "rose"], [3.4, -28, 2.2, "teal"]], 9);
    at(g, 14.4, -30.6, -0.46, 1, () => {
      g.scale(-0.4, 0.44);
      syringe(g);
    });
    arm(g, [[0.8, -31.4], [1, -24.4], [6, -26.4]], full.yellow);
    head(g, 3, -38.8, -0.16, "short", "rose");
  };
  /** The end of the syringe. */
  const NOZZLE: Spot = [25.4, -36];

  /** Two friends: one has just reached the other's cheek. */
  const friends = (g: Pen) => {
    leg(g, [[-9.4, -20], [-9.4, -10.6], [-10.6, -1.2]], cream, 1);
    leg(g, [[-7.4, -20], [-5.6, -11], [-5, -1.2]], cream, 1);
    arm(g, [[-10.6, -33.2], [-13, -26.6], [-10.6, -21]], white);
    g.save();
    g.translate(-8, 0);
    kurta(g, -35, -14.4, 0.8, 5.6, white, [[2, -28, 2.8, "orange"], [-2.4, -18, 2.8, "blue"]], 12);
    g.restore();
    leg(g, [[8, -18], [8.6, -10], [8.2, -1.2]], full.yellow, -1);
    leg(g, [[10.4, -18], [12.4, -10], [13.4, -1.2]], full.yellow, -1);
    g.save();
    g.translate(9.4, 0);
    kurta(g, -33.6, -10.6, 1, 6.4, bright.green, [[-2, -25, 2.4, "rose"], [3, -14, 2.6, "yellow"]], 15);
    g.restore();
    fill(g, full.rose, "M7 -33.4 C9 -31 12 -31 14.2 -33 C16.6 -28 16.4 -20 18.4 -14 L15.6 -13.4 C14 -19 14.4 -25 12.6 -29.4 C10.4 -28.8 8 -30 7 -33.4 Z");
    arm(g, [[6.6, -31.6], [2.2, -27.4], [0.6, -31.6]], bright.green, true);
    head(g, 10.6, -39.2, -0.2, "bun", null, -1);
    head(g, -7, -40.6, 0.06, "short", "yellow");
    arm(g, [[-4.6, -33.2], [0.6, -33.6], [6.8, -38.4]], white);
    g.globalAlpha = 0.95;
    fill(g, full.rose, "M6.4 -39.6 C7.8 -40.6 9.6 -39.8 9.8 -38.6 C9.6 -37 7.8 -36.8 6.8 -37.4 C6 -38 5.8 -39 6.4 -39.6 Z");
    g.globalAlpha = 1;
  };
  /** Someone standing by the fire with a child in front of them, looking left, their scarf in one colour and the child in another. */
  const watching = (g: Pen, scarf: Powder, small: Powder) => {
    leg(g, [[1, -18], [0.8, -10], [0.4, -1.2]], full[scarf], -1);
    leg(g, [[3.4, -18], [4.4, -10], [5, -1.2]], full[scarf], -1);
    kurta(g, -34.6, -9.6, 1.4, 6.4, white, [], 3);
    fill(g, full[scarf], "M-2.6 -34 C0 -31.6 3.6 -31.8 5.8 -34 C8.4 -28 7.6 -20 9.6 -13 L6.4 -12.6 C5.4 -19 5.8 -25 4 -30 C1.4 -29.6 -1.4 -31 -2.6 -34 Z");
    head(g, 0.8, -40.2, 0, "bun", null, -1);
    at(g, -8, 0, 0, 0.66, () => {
      leg(g, [[-1, -18], [-1.4, -10], [-1.6, -1.2]], cream, -1);
      leg(g, [[1.4, -18], [2.4, -10], [2.8, -1.2]], cream, -1);
      kurta(g, -34, -14.4, 0, 5.6, full[small], [], 5);
      arm(g, [[-3.6, -32], [-8.4, -31], [-12, -34.6]], full[small]);
      head(g, 0, -39.8, -0.12, "short", null, -1);
    });
    arm(g, [[-1.8, -32.6], [-4.4, -26.6], [-6.8, -22]], white);
  };
  return { drummer, dancer, thrower, squirter, friends, watching, RELEASE, NOZZLE };
}
