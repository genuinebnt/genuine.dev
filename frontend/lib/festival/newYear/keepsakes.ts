import { kit } from "../kit";
import { TAU, type Look, type Pen, type Rgb } from "../look";
import type { OnCards, Standing } from "../standing";
import { partyInks } from "./inks";
import type { people } from "./people";

const GLASS: Rgb = [76, 122, 92];
const STEEL: Rgb = [126, 144, 172];
const LEAF: Rgb = [92, 152, 98];
const CLAY: Rgb = [190, 108, 76];

/**
 * What the last evening of the year has left on a card here and there: a bottle on ice with a glass, a calendar at its last leaf, an alarm clock at
 * five to twelve, a crate of rockets, a paper hat with a blower, a clover for luck and sparklers in a jar. Each has its foot at x, 0.
 */
export function keepsakes(look: Look, { rockets, hat, sparks, popper }: Pick<ReturnType<typeof people>, "rockets" | "hat" | "sparks" | "popper">) {
  const { light, tone } = look;
  const { gold, rose, blue, mint, cream, lamp } = partyInks(look);
  const { wash, form, draw, disc, plate, at, label, lamp: glowing } = kit(look, light ? [66, 62, 82] : [182, 184, 206]);
  const paper = light ? "#fffdf6" : tone(0.86, cream);
  const clear = light ? "rgba(214,228,242,.6)" : "rgba(170,196,228,.26)";

  /** A bottle in a bucket of ice, and a glass that bubbles. */
  const bubbly: Standing = (g, x, on, since) =>
    at(g, x - 2, 0, 1, () => {
      at(g, -1, -9, 1, () => {
        form(g, "M-3 0 V-9 Q-3 -11.4 -1.4 -12.6 V-18 H1.4 V-12.6 Q3 -11.4 3 -9 V0 Z", wash(GLASS, 0.86), 0.45);
        form(g, "M-1.7 -14.4 V-19 Q0 -20.4 1.7 -19 V-14.4 Z", wash(gold, 0.95), 0.4);
        plate(g, -2.7, -8.4, 5.4, 4.6, 0.4, wash(gold, 0.7), 0);
      }, 0.2);
      for (const [dx, y] of [[-5.4, -11.4], [-2, -12.2], [3.4, -12], [6, -11]]) plate(g, dx - 1.5, y, 3.4, 3, 0.7, clear, 0.4);
      form(g, "M-8 -11 H8 L5.8 0 H-5.8 Z", wash(STEEL, light ? 0.5 : 0.62), 0.5);
      form(g, "M-8.6 -12 H8.6 V-10 H-8.6 Z", wash(STEEL, 0.8), 0.4);
      draw(g, "M-5 -8 L-4 -2", 1, light ? "#fff" : tone(0.86, [214, 226, 244]));
      at(g, 13, 0, 1, () => {
        form(g, "M-1.7 -13 H1.7 L1.3 -7.4 Q0 -5.4 -1.3 -7.4 Z", clear, 0.45);
        form(g, "M-1.5 -10.4 H1.5 L1.3 -7.4 Q0 -5.4 -1.3 -7.4 Z", wash(gold, 0.8), 0);
        draw(g, "M0 -6 V-.4 M-2 -.3 H2", 0.6);
        for (let i = 0; on && i < 4; i++) {
          const p = (since * 0.7 + i / 4) % 1;
          g.globalAlpha = on * Math.sin(p * Math.PI);
          disc(g, Math.sin(p * 9 + i) * 0.9, -8 - p * 11, 0.5, wash(gold, 1), 0);
        }
        g.globalAlpha = 1;
      });
    });

  /** The year's last leaf. It comes off, and there is the first. */
  const calendar: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      form(g, "M-9 0 L-7 -4 H7 L9 0 Z", wash(STEEL, 0.7), 0.4);
      plate(g, -8.6, -21, 17.2, 19, 1.4, paper, 0.5);
      const turned = on ? Math.min(1, since / 0.9) * on : 0;
      if (turned > 0.02) label(g, "1", 0, -9.4, 9.4, wash(gold, 1), "700 {} ui-sans-serif, sans-serif");
      g.save();
      g.translate(0, -16.6);
      g.scale(1, Math.cos(turned * Math.PI * 0.5));
      if (turned < 0.99) {
        plate(g, -8, 0, 16, 14, 0.8, paper, 0.4);
        label(g, "31", 0, 7.2, 9.4, wash(rose, 1), "700 {} ui-sans-serif, sans-serif");
      }
      g.restore();
      form(g, "M-8.6 -16.6 V-19.6 Q-8.6 -21.2 -7 -21.2 H7 Q8.6 -21.2 8.6 -19.6 V-16.6 Z", wash(rose, 0.92), 0.45);
      draw(g, "M-4.4 -19 V-23.2 M4.4 -19 V-23.2", 1.2, wash(STEEL, 1));
    });

  /** An alarm clock. Its hands come together at the top, and it rings. */
  const alarm: Standing = (g, x, on, since) => {
    const there = on * Math.min(1, since / 0.8);
    const shake = there > 0.95 ? Math.sin(since * 46) * 0.07 : 0;
    at(g, x, 0, 1, () => {
      draw(g, "M-5 -3.4 L-7.4 -.2 M5 -3.4 L7.4 -.2", 1.6, wash(STEEL, 1));
      for (const side of [-1, 1]) at(g, side * 5.6, -19.6, 1, () => form(g, "M-4 1.4 A4 4 0 0 1 4 1.4 Z", wash(gold, 0.9), 0.45), side * 0.62);
      draw(g, "M0 -19 V-22.6 M-2 -22.8 H2", 1, wash(STEEL, 1));
      if (!light) glowing(g, 0, -10.6, 0.4, lamp, 0.7 + on * 0.3, 20);
      disc(g, 0, -10.6, 9.2, wash(blue, 0.86), 0.5);
      disc(g, 0, -10.6, 7.2, light ? "#fffdf6" : "#fff0cc", 0.4);
      const ink = "#33405a";
      for (let i = 0; i < 12; i++) {
        const [c, s] = [Math.cos((i / 12) * TAU), Math.sin((i / 12) * TAU)];
        g.strokeStyle = ink;
        g.lineWidth = i % 3 ? 0.4 : 0.9;
        g.beginPath();
        g.moveTo(c * 6.4, -10.6 + s * 6.4);
        g.lineTo(c * 5.3, -10.6 + s * 5.3);
        g.stroke();
      }
      for (const [from, long, width] of [[-0.04, 3.6, 1.1], [-0.52, 5.2, 0.75]]) {
        const a = from * (1 - there);
        g.strokeStyle = ink;
        g.lineWidth = width;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(0, -10.6);
        g.lineTo(Math.sin(a) * long, -10.6 - Math.cos(a) * long);
        g.stroke();
      }
      disc(g, 0, -10.6, 0.8, wash(rose, 1), 0);
    }, shake);
  };

  /** A crate of rockets. One fuse is alight. */
  const crate: Standing = (g, x, on, since) =>
    at(g, x, -0.6, 0.78, () => {
      rockets(g);
      if (on > 0.05) sparks(g, -0.4, -20.6, 5 * on, Math.floor(since * 9), { shine: 14 });
    });

  /** A blower lying with its mouthpiece at 0, 0: striped paper, `out` from 0 to 1 of it rolled out and the rest in a coil at its end. */
  const blower = (g: Pen, out: number) => {
    const long = 8 + out * 6;
    const R = 3 - out * 1.4;
    const Y = -1.4;
    plate(g, 3, Y - 1.4, long, 2.8, 0, wash(blue, 0.84), 0.4);
    for (let s = 1.2; s < long - 1; s += 2.6) plate(g, 3 + s, Y - 1.4, 1.1, 2.8, 0, light ? "#fff6e6" : tone(0.86, cream), 0);
    disc(g, 3 + long, Y + 1.4 - R, R, wash(blue, light ? 0.5 : 0.62), 0.4);
    g.strokeStyle = wash(rose, 0.95);
    g.lineWidth = 0.8;
    g.beginPath();
    for (let u = 0; u <= 1; u += 0.03) {
      const turn = Math.PI / 2 - u * 1.9 * TAU;
      g.lineTo(3 + long + Math.cos(turn) * R * (0.82 - u * 0.72), Y + 1.4 - R + Math.sin(turn) * R * (0.82 - u * 0.72));
    }
    g.stroke();
    form(g, `M-2.4 ${Y - 0.7} L3.4 ${Y - 1.9} V${Y + 1.4} L-2.4 ${Y + 0.7} Z`, wash(gold, 0.95), 0.4);
  };
  /** A paper hat, and a blower that rolls out. */
  const hatAndBlower: Standing = (g, x, on, since) => {
    at(g, x - 8.4, 0, 1, () => hat(g, 19));
    at(g, x + 1, 0, 1, () => blower(g, on * (0.5 + 0.5 * Math.sin(since * 5 - 1.5))));
  };

  /** A ladybird seen from above, for luck. */
  const ladybird = (g: Pen, x: number, y: number, turn: number) =>
    at(g, x, y, 1.15, () => {
      disc(g, 0, -1.9, 1.1, "#33303c", 0);
      disc(g, 0, 0, 2.1, wash(rose, 1), 0.35);
      draw(g, "M0 -1.9 V2", 0.45, "#33303c");
      for (const [dx, dy] of [[-1, -0.5], [1, -0.5], [-0.8, 0.9], [0.8, 0.9]]) disc(g, dx, dy, 0.42, "#33303c", 0);
    }, turn);
  /** A four-leaved clover in a pot with a penny by it, for luck, and a ladybird that climbs. */
  const clover: Standing = (g, x, on, since) =>
    at(g, x - 2, 0, 1, () => {
      const leaf = (X: number, Y: number, size: number, turn: number) =>
        at(g, X, Y, size, () => {
          for (let i = 0; i < 4; i++)
            at(g, 0, 0, 1, () => {
              form(g, "M0 0 C-4.2 -1.4 -4.4 -5.4 -1.9 -5.6 Q-.6 -5.7 0 -4.4 Q.6 -5.7 1.9 -5.6 C4.4 -5.4 4.2 -1.4 0 0 Z", wash(LEAF, 0.86), 0.4);
              draw(g, "M-1.4 -2.6 Q0 -3.5 1.4 -2.6", 0.45, tone(light ? 0.4 : 0.98, LEAF));
            }, turn + (i * TAU) / 4);
        });
      const sway = Math.sin(since * 2.2) * on * 0.7;
      draw(g, "M-1 -7 Q-5 -8 -8.4 -11.6 M1 -7 Q5 -8 8 -10", 0.9, wash(LEAF, 1));
      g.strokeStyle = wash(LEAF, 1);
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(0, -7);
      g.quadraticCurveTo(-0.6, -14, sway, -20);
      g.stroke();
      leaf(-9, -12.4, 0.62, 0.3);
      leaf(8.8, -10.8, 0.56, 0.6);
      leaf(sway, -21.4, 1.36, 0.78);
      form(g, "M-5 -6.4 H5 L3.8 0 H-3.8 Z", wash(CLAY, 0.84), 0.45);
      plate(g, -5.8, -7.8, 11.6, 2.4, 0.6, wash(CLAY, 0.96), 0.4);
      ladybird(g, -0.4 + on * 0.5, -3 - on * Math.min(5, since * 1.6), 0.5 - on * 0.4);
      at(g, 10.4, -3.6, 1, () => {
        disc(g, 0, 0, 3.6, wash(gold, 0.95), 0.45);
        disc(g, 0, 0, 2.5, wash(gold, 0.7), 0.35);
        draw(g, "M-.7 -.9 L.2 -1.5 V1.4", 0.7, wash([140, 96, 30], light ? 0.9 : 1));
      });
    });

  /** Two sparklers in a jar. They burn at night, and by day when a reader comes near. */
  const jar: Standing = (g, x, on, since) =>
    at(g, x, 0, 1, () => {
      const lit = light ? on : 1;
      const beat = Math.floor(since * 9);
      draw(g, "M-1.4 -2 L-5 -19 M1.6 -2 L4.6 -22", 0.7, wash(STEEL, 1));
      draw(g, "M-3.4 -11.6 L-5 -19 M3 -12 L4.6 -22", 1.7, wash([120, 116, 128], 0.9));
      form(g, "M-4.6 0 Q-5.4 0 -5.4 -1.2 V-8 Q-5.4 -9.4 -4 -10 H4 Q5.4 -9.4 5.4 -8 V-1.2 Q5.4 0 4.6 0 Z", clear, 0.55);
      form(g, "M-4.8 -.5 V-4 Q0 -4.8 4.8 -4 V-.5 Z", wash([222, 196, 142], light ? 0.8 : 0.6), 0);
      draw(g, "M-3.8 -8 V-3", 0.9, light ? "#fff" : "rgba(255,255,255,.5)");
      plate(g, -4.8, -11.4, 9.6, 1.6, 0.7, wash(rose, 0.8), 0.35);
      if (lit < 0.05) return;
      sparks(g, -5, -19, 4.6 * lit, beat, { shine: 12 });
      sparks(g, 4.6, -22, 5.6 * lit, beat + 4, { shine: 15 });
    });

  /** How far a popper leans to lie along the ground on its side, and how high its middle is then. */
  const LYING = { lean: Math.atan2(14, 3.4), up: 1.36 };
  /** A popper that has gone off, on its side, with what is left of its confetti before it. */
  const emptyPopper = (g: Pen, i: number) => {
    at(g, -7, -LYING.up * 0.76, 0.76, () => popper(g, [gold, blue, rose][i % 3]), LYING.lean);
    draw(g, "M4.6 -3.6 q1.8 -2.6 3 -.4 t2.6 .2", 0.9, wash([rose, gold, blue][i % 3], 1));
    for (const [dx, y, ink] of [[6, -0.9, blue], [8.4, -1, rose], [11, -0.8, gold]] as const) plate(g, dx - 0.9, y - 0.6, 1.8, 1.3, 0, wash(ink === [gold, blue, rose][i % 3] ? mint : ink, 0.95), 0);
  };
  /** On what is too small to hold more: a hat somebody took off, or a popper. */
  const trifle = (g: Pen, x: number, i: number, { size = 1, y = 0 } = {}) => {
    if (i % 2) return at(g, x - 1, y, size, () => emptyPopper(g, i >> 1));
    at(g, x, y, size, () => hat(g, 10));
  };
  const onCards: OnCards = { things: [bubbly, calendar, alarm, crate, hatAndBlower, clover, jar], half: 17, tall: 30, trifle };
  return { onCards, trifle };
}
