import type { Paints } from "./paint";
import { TAU, type Pen, type Rgb } from "./look";

/** How somebody stands: `lean` forward in parts of a turn, the arms from hanging down (0) to straight ahead (1) and up (2), a step from 0 to 1. Whoever is `up` on a ladder or in the air has no ground under their feet. */
export type Pose = { lean?: number; near?: number; far?: number; step?: number; sits?: boolean; up?: boolean };
export type Hat = "cap" | "hood" | "helmet" | "straw" | "visor" | "bun" | "bobble" | "pointed" | "top" | "chef" | "party";
export type Clothes = {
  coat: Rgb;
  legs?: Rgb;
  hair?: Rgb;
  skin?: Rgb;
  hat?: Hat;
  /** The colour of a hat, of a stripe round the coat, and of a visor's glass. */
  hatInk?: Rgb;
  stripe?: Rgb;
  scarf?: Rgb;
  /** A coat or a dress down to the knees, and an apron over it. */
  skirt?: true;
  apron?: Rgb;
};

const HAIR: Rgb = [60, 44, 40];
const STRAW: Rgb = [226, 198, 132];
/** How tall somebody is in their own units. */
const TALL = 30;
/** From the ground to the hips. Who sits is 4 lower. */
const [HIPS, SITS] = [12.6, 4];

/** An arm that is stretched so far, counted from the hips: the elbow, the wrist, and the hand. */
const armTo = (reach: number) => {
  const turn = reach * Math.PI * 0.5;
  const [ex, ey] = [Math.sin(turn * 0.7) * 4.6, -9 + Math.cos(turn * 0.7) * 4.6];
  const [dx, dy] = [Math.sin(turn), Math.cos(turn)];
  return { elbow: [ex, ey], wrist: [ex + dx * 4.4, ey + dy * 4.4], hand: [ex + dx * 5.2, ey + dy * 5.2] } as const;
};

/** Where the hand of somebody is, counted from their feet, so that what they hold is really in it. */
export const handOf = (s: number, reach: number, { lean = 0, sits = false }: Pick<Pose, "lean" | "sits"> = {}): readonly [x: number, y: number] => {
  const [x, y] = armTo(reach).hand;
  const [cos, sin] = [Math.cos(lean * TAU), Math.sin(lean * TAU)];
  return [((x * cos - y * sin) * s) / TALL, ((x * sin + y * cos - HIPS + (sits ? SITS : 0)) * Math.abs(s)) / TALL];
};

/** The people of every picture, drawn from the side and looking to the right. They are the measure for everything else. `line` is what shoes and the dark parts of a hat are made of. */
export function folk({ c, light, pens, shine }: Paints, { line, skin, glass }: { line: Rgb; skin: Rgb; glass: Rgb }) {
  const { form, draw, disc } = pens;
  const limb = (g: Pen, d: string, width: number, colour: string) => {
    draw(g, d, width + 1.1);
    draw(g, d, width, colour);
  };
  const tone = (colour: Rgb, k = 0.9) => c(colour, k, k * 0.86);
  const hats: Record<Hat, (g: Pen, look: { coat: Rgb; hair: Rgb; ink: Rgb }) => void> = {
    cap: (g, { ink }) => form(g, "M-2.4-16.6C-2.4-19.6 3-20.4 3.8-16.9L6.4-16.4L6.2-15.8L-2.4-16.2Z", tone(ink), 0.4),
    helmet: (g, { ink }) => form(g, "M-3-16C-3.2-20.6 4.4-20.8 4.4-16.2L5.6-15.8L-3-15.6Z", tone(ink), 0.45),
    straw: (g) => form(g, "M-6-15.6L.8-20.2L7.4-15.6C3-14.8-1.6-14.8-6-15.6Z", tone(STRAW), 0.45),
    bun: (g, { hair }) => disc(g, -2.4, -19, 1.5, tone(hair, 0.95), 0.35),
    hood: (g, { coat }) => form(g, "M-3-11.4C-4.6-16-3-20 .8-19.8C2.8-19.8 3.8-18.8 4-17.4C1.8-17.4.4-16-.2-11.2Z", tone(coat, 0.8), 0.45),
    visor: (g) => {
      draw(g, "M-2-15.8L4-15.8", 2, c(line, 0.9, 0.3));
      draw(g, "M.6-15.8L4-15.8", 1.2, light ? tone(glass) : shine(glass, 1));
    },
    bobble: (g, { ink }) => {
      form(g, "M-2.8-16C-3-20.8 4-21 4-16.4Z", tone(ink), 0.45);
      draw(g, "M-2.7-16.2L4-16.6", 1.5, tone([246, 242, 234]));
      disc(g, 0.4, -20.6, 1.4, tone([246, 242, 234]), 0.3);
    },
    // Its tip hangs down behind.
    pointed: (g, { ink }) => {
      form(g, "M-2.8-16C-2.6-20.4 1-22.4-1.6-23.4C-4.4-24-6.4-21.6-6.8-18.8C-5.2-21-3-21-2.8-20C1-22 4-19.6 4-16.4Z", tone(ink), 0.45);
      draw(g, "M-2.7-16.2L4-16.6", 1.6, tone([246, 242, 234]));
      disc(g, -6.8, -18.2, 1.2, tone([246, 242, 234]), 0.3);
    },
    top: (g, { ink }) => {
      form(g, "M-2-17L-2.6-23L3.8-23.4L3.4-17.4Z", tone(ink), 0.45);
      draw(g, "M-4-16.8L5.6-17.4", 1, tone(ink));
    },
    party: (g, { ink, coat }) => {
      form(g, "M-2.6-17L-1-25.4L4-17.6Z", tone(ink), 0.45);
      draw(g, "M-2-19.8L2.8-20.2M-1.5-22.4L1.2-22.6", 0.8, tone([250, 244, 230]));
      disc(g, -1, -25.8, 1.2, tone(coat), 0.3);
    },
    chef: (g) => {
      form(g, "M-2.2-17L-2.4-19.4C-5-20.4-3.6-23.6-1.2-23C0-25 3-24.6 3.4-22.8C5.6-22.4 5.4-19.8 3.6-19.4L3.6-17.2Z", tone([250, 248, 244]), 0.45);
    },
  };

  /** One of them, `s` high, with their feet at x, y. A negative `s` looks to the left. A child is only smaller. */
  const somebody = (g: Pen, x: number, y: number, s: number, { coat, legs = line, hair = HAIR, skin: own = skin, hat, hatInk = coat, stripe, scarf, skirt, apron }: Clothes, { lean = 0, near = 0.15, far = 0.1, step = 0.2, sits = false }: Pose = {}) => {
    g.save();
    g.translate(x, y);
    g.scale(s / TALL, Math.abs(s) / TALL);
    const trousers = tone(legs, light ? 0.8 : 0.42);
    const shoe = c(line, 0.95, 0.24);
    if (sits) {
      limb(g, "M-.6-9L5.6-8.6L5.8-1", 3, trousers);
      draw(g, "M5.2-.4L8.2-.4", 1.9, shoe);
      g.translate(0, SITS);
    } else {
      const [a, b] = [step * 5, -step * 5];
      limb(g, `M0-13L${b * 0.4}-7L${b - 0.4}-1`, 2.8, trousers);
      limb(g, `M0-13L${a * 0.6 + 0.8}-7L${a}-1`, 3, trousers);
      for (const at of [a, b - 0.4]) draw(g, `M${at - 0.6}-.5L${at + 2.4}-.5`, 1.8, shoe);
    }
    g.translate(0, -HIPS);
    g.rotate(lean * TAU);
    const arm = (reach: number, width: number, colour: string, isBehind = false) => {
      const { elbow, wrist, hand } = armTo(reach);
      limb(g, `M.2-9.4L${elbow}L${wrist}`, width, colour);
      // A hand that hangs behind the coat would look out under it, between the legs.
      if (!isBehind) disc(g, ...hand, 1.1, tone(own), 0.3);
    };
    arm(far, 2.1, tone(coat, 0.72), Math.abs(armTo(far).hand[0]) < 3.6);
    if (skirt && !sits) form(g, "M-3.2-1L3-1L5 7.4C2 8.6-2.4 8.6-5.2 7.4Z", tone(coat), 0.55);
    form(g, "M-3.4.6C-3.8-4-3.6-9-1.8-11.4C-.6-12.2 1.4-12.2 2.4-11.2C3.6-8.6 3.6-4 3.2.6Z", tone(coat), 0.55);
    if (apron) form(g, skirt && !sits ? "M0-9L3-9L3.4 0L4.8 7C3.4 7.8 1.4 7.8.4 7.4Z" : "M.4-9L3-9L3.2.4L.2.4Z", tone(apron), 0.35);
    if (stripe) draw(g, "M-3.4-4.4L3.4-4.4", 1.3, light ? tone(stripe) : `rgb(${stripe})`);
    arm(near, 2.3, tone(coat));
    // The head, with a face that looks where they are going.
    form(g, "M-.6-11.6L1.6-11.4L1.6-13.4L-.6-13.6Z", tone(own, 0.8), 0.3);
    disc(g, 0.7, -15.4, 2.9, tone(own), 0.5, 3.1);
    form(g, "M-2.2-14.2C-3.2-17.4-1.4-19.2 1-19C3-19 4-17.8 3.9-16.6C2.4-17.2.8-16.8-.2-16C-.4-14.8-1-13.8-2.2-14.2Z", tone(hair, 0.95), 0.35);
    if (hat) hats[hat](g, { coat, hair, ink: hatInk });
    if (scarf) {
      draw(g, "M-2.4-11.8L2.6-11.6", 2.2, tone(scarf));
      draw(g, "M-1.8-11.4L-4.4-7.6", 1.6, tone(scarf));
    }
    g.restore();
  };
  return { somebody, limb };
}
export type Folk = ReturnType<typeof folk>;
