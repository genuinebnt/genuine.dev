import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, type Pen, type Rgb } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { quietQuay } from "./quietQuay";

/** From left to right: the badger, the place that is free, the table and the goose. */
const [BADGER, FREE, TABLE, GOOSE] = [-62, -21, 26, 96];
/** Seconds at which one of the two has a sip. */
const SIPS = { badger: [6, 34], goose: [19, 47] } as const;
/** How long each half of a foreleg is. */
const ARM = 7.9;

/** Guestbook: a bowl of hot punch, a badger and a goose, three cups and a stool that is still free. */
export const warmPunch: MakeOwnPage = (look) => {
  const { light } = look;
  const { quay, litter, pick, rose, blue } = quietQuay(look);
  const dark = pick("#34323a", "#1d1c24");
  const china = pick("#fffdf8", "#e6dfd2");
  const edge = pick("rgba(84,98,130,.6)", "rgba(20,24,40,.4)");
  const solid = (ink: Rgb, k = 1) => `rgb(${ink.map((v) => Math.round(v * k * (light ? 1 : 0.9)))})`;

  const outlined = (g: Pen, ink: string, path: string) => {
    fill(g, ink, path);
    if (light) line(g, edge, 0.6, path);
  };
  const cup = (g: Pen, x: number, y: number) => at(g, x, y, 0, 1, () => {
    line(g, light ? edge : china, 1, "M3.4 -5.4 q3.6 .2 2.6 2.6 q-1 1.6 -3 1.2");
    fill(g, china, "M-4 -6.6 H4 L3.2 0 H-3.2 Z");
    line(g, solid(blue), 1.2, "M-3.7 -4.4 H3.7");
    if (light) line(g, edge, 0.5, "M-4 -6.6 H4 L3.2 0 H-3.2 Z");
  });
  /** Sitting up and looking to the right, 47 high, with a cup in its paw. */
  const badger = (g: Pen, sips: number, open: number) => {
    const [coat, white] = [pick("#8f939f", "#747987"), pick("#fbf8f2", "#dfdad2")];
    fill(g, coat, "M-10 -6 C-18 -4 -25 -6 -26 -10 C-22 -13 -15 -13 -10 -12 Z");
    fill(g, coat, "M-12 0 C-17 -12 -11 -27 0 -31 C10 -29 14 -18 12 -8 C12 -4 12.6 -2 13 0 Z");
    fill(g, dark, "M4 -29.6 C11 -26 13.4 -16 10.6 -5 C5.6 -9 2.4 -20 4 -29.6 Z");
    line(g, dark, 4.4, "M-1 -2 H12.6");
    outlined(g, white, "M-9 -36.4 C-9 -43.6 -3 -47 4 -46.2 C10 -45.6 13 -42.4 16.4 -39.6 L23 -36.4 C24.4 -35 23.6 -33 21.4 -32.8 C15 -31 9 -29 2 -29.6 C-5 -30.2 -9 -32 -9 -36.4 Z");
    fill(g, dark, "M21.4 -36.8 C14.6 -38.6 10 -43 2 -44 C-4 -44.6 -8 -41.4 -8.9 -37 C-6 -33.8 -1 -33.6 4 -35.4 C10 -37.6 15 -36 21.4 -35.4 Z");
    fill(g, dark, "M-7.4 -43 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0 M21 -35.8 a2 1.7 0 1 0 4 0 a2 1.7 0 1 0 -4 0");
    line(g, white, 1.3, "M-6.2 -45 q1.8 -1.6 3.6 0");
    line(g, dark, 0.7, "M17.4 -33 Q15 -31.6 12.6 -32.4");
    eyes(g, [[8.4, -39.6]], 1.7, open, "#17151b", pick("#fbf3e2", "#e6dcc8"));
    line(g, solid(blue), 3.6, "M-6.6 -29.4 Q1 -25.6 9 -28.6");
    line(g, solid(blue, 0.86), 3.2, "M-5 -28.8 Q-9 -24 -7.6 -18.6");
    const [px, py] = [17 + sips * 2, -19 - sips * 11];
    // Its breast is as dark as its foreleg: a paler edge shows where the leg begins and where it goes.
    const foreleg = `M3 -23L${elbow([3, -23], [px - 2, py], ARM, [0, 1])}L${px - 2} ${py}`;
    line(g, coat, 6.2, foreleg);
    line(g, dark, 4.6, foreleg);
    at(g, px + 1.6, py + 2.6, -0.5 * sips, 1, () => cup(g, 0, 0));
  };
  /** Standing and looking to the right, 57 high. `dips` is how far its beak goes down to the cup. */
  const goose = (g: Pen, dips: number, open: number) => {
    const [white, wing] = [pick("#ffffff", "#e2e2e4"), pick("#dfe4ec", "#bfc3cd")];
    const orange = pick("#e39a45", "#cf8c45");
    line(g, orange, 1.8, "M-4 -7 V-.6 M4 -7 V-.6");
    fill(g, orange, "M-5.4 .6 L-3.6 -1.6 L3 .6 Z M2.6 .6 L4.4 -1.6 L11 .6 Z");
    // It holds its cup on the tip of the wing that is further from us, and that one comes from behind its breast.
    at(g, 32.8, -19.6, 0, 1, () => cup(g, 0, 0));
    outlined(g, wing, "M4 -25 C15 -26.4 27 -23 35 -19.4 C34 -17.4 31 -16.8 28 -17.2 C27 -14.8 23.6 -14.2 20.6 -15 C18 -12.6 10 -12.6 4 -16 Z");
    const body = "M-26 -21 C-20 -24 -10 -28 1 -26 C7 -25 9.6 -28 9 -34 L17.6 -34 C17 -28 21 -21 18 -14 C15 -7 6 -5 -3 -5.6 C-13 -6 -22 -12 -26 -21 Z";
    outlined(g, white, body);
    fill(g, wing, "M-23 -19.6 C-14 -25 -2 -24.4 5 -19 C6 -12.6 -2 -9.4 -9 -10.6 C-15 -12 -20 -15 -23 -19.6 Z");
    line(g, white, 1, "M-15 -14.6 C-10 -12.8 -5 -12.8 0 -14.6 M-17.4 -18 C-11 -16.4 -5 -16.4 1.6 -18.4");
    at(g, 13.2, -33, dips * 0.92, 1, () => {
      const head = "M-4.2 2 C-5.6 -5 -5.4 -12 -4.4 -16 C-3 -22 3 -24.6 8 -22.6 C12.6 -20.6 13 -14.6 9.4 -11.6 C6 -9.4 4 -5 4.4 2 Z";
      fill(g, orange, "M9.8 -19 L20.6 -14.6 Q21 -12.6 18.6 -12.4 L9 -11.4 Z");
      line(g, pick("#b3702c", "#94612f"), 0.6, "M10.6 -14.2 L19.4 -13.6");
      outlined(g, white, head);
      eyes(g, [[5.2, -17]], 1.5, open, dark);
      line(g, solid(rose), 4, "M-5 -1.6 Q0 1.6 5.4 -1.4");
      line(g, solid(rose, 0.88), 3.4, "M-4 -1 Q-9 3 -8.4 9");
    });
  };
  const table = (g: Pen) => {
    line(g, pick("#7d5d44", "#57453b"), 2.4, "M-23 0 L-20 -23 M23 0 L20 -23");
    fill(g, pick("#a5805f", "#7d6350"), "M-29 -26.4 H29 L28 -22.4 H-28 Z");
    // The bowl and its ladle.
    line(g, pick("#8a93a6", "#a3abbd"), 1.4, "M4 -42 L12 -54");
    fill(g, solid(rose, 0.8), "M-14.4 -44 a14.4 2.6 0 0 1 28.8 0 a14.4 2.6 0 0 1 -28.8 0");
    fill(g, china, "M-15 -44 C-10 -41.4 10 -41.4 15 -44 C15 -34 9.4 -29.4 5 -29 L6 -26.4 H-6 L-5 -29 C-9.4 -29.4 -15 -34 -15 -44 Z");
    line(g, solid(blue), 1.6, "M-13.8 -38.4 C-8 -36.2 8 -36.2 13.8 -38.4");
    if (light) line(g, edge, 0.5, "M15 -44 C15 -34 9.4 -29.4 5 -29 L6 -26.4 H-6 L-5 -29 C-9.4 -29.4 -15 -34 -15 -44");
  };
  const stool = (g: Pen) => {
    line(g, pick("#6b4f3a", "#4b3c34"), 2, "M-7 .6 L-5 -11 M7 .6 L5 -11 M-6.2 -4.6 H6.2");
    fill(g, solid(rose), "M-10 -11 C-10.6 -15.6 10.6 -15.6 10 -11 Q0 -9.4 -10 -11 Z");
    line(g, solid(rose, 0.8), 0.7, "M-9.6 -11.2 Q0 -9.8 9.6 -11.2");
  };

  return {
    beside: {
      view: (g) => {
        quay(g, [], [], { lit: [-112, 1] });
        litter(g, 150, 50, 8, blue);
        at(g, TABLE, 0, 0, 1, () => {
          table(g);
          cup(g, -21, -26.4);
        });
        at(g, FREE, 0.6, 0, 1.1, () => stool(g));
      },
      moves: (g, t) => {
        // Steam from the bowl: three slow curls, one behind the other.
        for (let i = 0; i < 3; i++) {
          const u = ((t / 60) * 9 + i / 3) % 1;
          const x = TABLE - 7 + i * 7;
          line(g, `rgba(${light ? [150, 164, 190] : [226, 226, 232]},${Math.sin(u * Math.PI) * (light ? 0.6 : 0.42)})`, 1.5 + u, `M${x} ${-48 - u * 18} q3 -3 0 -6 q-3 -3 0 -6`);
        }
        at(g, BADGER, 0, 0, 1, () => badger(g, momentOf(t, SIPS.badger, 1.4, 0.6), blinks(t)));
        at(g, GOOSE, 0, 0, 1, () => {
          g.scale(-1, 1);
          goose(g, momentOf(t, SIPS.goose, 1.2, 0.6) + 0.04 * Math.sin((t / 60) * TAU * 6), blinks(t, 14));
        });
      },
    },
  };
};
