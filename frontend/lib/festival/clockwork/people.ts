import type { Pen } from "../look";
import { IRON, ROSE, SLATE, WOOD, ENAMEL, n, type ClockThings } from "./things";

/** Who lives in the town. The feet are at 0, 0; the lamplighter is 27 tall, the others about 20. */
export function clockPeople({ light, pick, hue, near: k, metal }: ClockThings) {
  const skin = pick("rgb(232,190,164)", "rgb(196,150,116)");
  const scarf = pick(hue(ROSE), "rgb(168,100,84)");
  const outlined = (g: Pen, d: string, width: number, colour: string) => (k.draw(g, d, width + 0.8, k.line), k.draw(g, d, width, colour));

  /** The lamplighter reaches up to the lamp on the left with a long pole, whose tip is at `tipX`, `tipY`. */
  const lamplighter = (g: Pen, tipX: number, tipY: number) => {
    const coat = pick(hue(SLATE, 0, 0.16), "rgb(70,80,110)");
    const boots = pick(hue(IRON, 0, 0.3), "rgb(40,42,54)");
    const [hx, hy] = [-3.4, -19.2];
    const [dx, dy] = [tipX - hx, tipY - hy];
    k.form(g, "M1.4-9.6L1.8-1.4L4.6-1.4L4.8-9.6Z", hue(IRON, 0, 0.12), 0.4);
    k.form(g, "M1.4-2L1.2 0L5.4 0L4.8-2Z", boots, 0.4);
    k.form(g, "M-2.4-9.6L-2.6-1.4L0.4-1.4L1.4-9.6Z", hue(IRON), 0.4);
    k.form(g, "M-2.7-2L-4.4-0.6L-4.4 0L0.6 0L0.4-2Z", boots, 0.4);
    outlined(g, `M${n(hx - dx * 0.34)} ${n(hy - dy * 0.34)}L${n(tipX)} ${n(tipY)}`, 0.7, pick(hue(WOOD), "rgb(158,118,80)"));
    k.plate(g, tipX - 0.9, tipY - 0.4, 1.8, 2.8, 0.4, metal.brass, 0.35);
    // The far arm, the coat with its split, and the bag.
    outlined(g, `M1.6-18.6L-1.4-20.4L${n(hx + dx * 0.1)} ${n(hy + dy * 0.1)}`, 1.7, pick(hue(SLATE, 0, 0.32), "rgb(52,60,86)"));
    k.form(g, "M-1.8-19.8C-0.4-20.8 3-20.8 4.2-19.6C5.4-17 5.6-11 6.2-7.4C3.6-6.6-1-6.6-3.4-7.4C-2.8-11-3-17-1.8-19.8Z", coat, 0.5);
    k.draw(g, "M-0.8-19L-1.4-7.2", 0.3);
    k.draw(g, "M4-19.6L-2.4-13.4", 0.5, hue(WOOD, 0, 0.3));
    k.plate(g, 2, -14.4, 4.8, 4.4, 0.8, pick(hue(WOOD, 0, 0.1), "rgb(122,92,66)"), 0.4);
    k.draw(g, "M2-12.6L6.8-12.6", 0.35);
    outlined(g, `M3-18.6L0.4-15.6L${n(hx)} ${n(hy)}`, 2, coat);
    k.disc(g, hx, hy, 0.95, skin, 0.35);
    k.disc(g, hx + dx * 0.1, hy + dy * 0.1, 0.85, skin, 0.35);
    // The head is turned up to the lamp.
    k.at(g, 1, -23, 1, () => {
      k.form(g, "M-2.2-1.6C-2.6-0.6-3-0.2-2.5 0.1C-2.6 1.6-1.6 2.2-0.4 2.2C1.6 2.2 2.4 0.8 2.2-1Z", skin, 0.4);
      k.form(g, "M0.4-1.4C0.6 0.2 1.2 1.2 1.8 1.4C2.6 0.6 2.8-0.6 2.4-1.8Z", pick("rgb(122,86,64)", "rgb(84,60,48)"), 0.3);
      k.form(g, "M-3.8-1.6C-3-2-2.6-3.6-0.2-3.8C2.2-3.9 3.3-2.6 2.8-1C1-1.5-2-1.6-3.8-1.6Z", pick(hue(ROSE, 0, 0.24), "rgb(122,76,66)"), 0.4);
    }, 0.24);
    k.form(g, "M-1.8-20.6C-0.6-19.6 2.6-19.6 3.8-20.8L3.9-19.2C2.4-18-0.8-18.2-1.9-19Z", scarf, 0.35);
    k.form(g, "M3-19.4L6.4-17.2L5.4-15.4L2.6-18.4Z", scarf, 0.35);
  };
  /** The lamplighter's dog sits and looks up too. `wag` is how fast its tail has gone, in radians. */
  const dog = (g: Pen, wag = 0) => {
    const fur = pick("rgb(214,190,156)", "rgb(128,110,90)");
    k.at(g, 4.2, -1.2, 1, () => k.draw(g, "M0 0C2.4 .2 3-1.4 2.4-2.8", 1.1, fur), Math.sin(wag) * 0.4);
    k.form(g, "M-2.2 0L-1.9-5.4C-1.6-7.4 0.2-7.6 1.4-6C3.4-4.6 5-2.6 4.6 0Z", fur, 0.4);
    k.draw(g, "M-0.6 0L-0.6-3.4M1.6 0C1.4-1.8 2.8-2.6 3.8-2", 0.35);
    k.form(g, "M-4.4-7.8C-3.8-9.4-1.8-10-0.4-9C0.8-8 0.6-6-0.8-5.6C-2.2-5.4-3-6.2-4.4-6.6Z", fur, 0.4);
    k.form(g, "M-0.8-9C0.8-9.4 1.6-7.8 1-6C0-6.2-0.6-7.4-0.8-9Z", pick("rgb(150,112,84)", "rgb(88,70,56)"), 0.3);
    k.disc(g, -4.3, -7.5, 0.45, k.line, 0);
    k.disc(g, -2.1, -7.9, 0.35, k.line, 0);
    k.draw(g, "M-2-5.6L0.8-5.8", 0.8, scarf);
  };
  const shirt = pick(hue(ENAMEL), "rgb(176,158,128)");
  const apron = pick(hue(WOOD, 0, 0.1), "rgb(118,86,60)");
  const trousers = pick(hue(SLATE, 0, 0.2), "rgb(64,74,102)");
  const shoes = pick(hue(IRON, 0, 0.3), "rgb(40,38,46)");
  const maker = (g: Pen, arm: () => void) => {
    k.form(g, "M1.2-8.6L2.6-1.2L4.8-1.2L4.4-8.6Z", trousers, 0.35);
    k.form(g, "M-1.8-8.6L-2-1.2L0.2-1.2L1.4-8.6Z", trousers, 0.35);
    for (const x of [-2.2, 2.4]) k.form(g, `M${n(x + 2.3)}-1.6L${x}-1.6L${n(x - 1.2)}-0.5L${n(x - 1.2)} 0L${n(x + 2.4)} 0Z`, shoes, 0.3);
    k.form(g, "M-3-16.4C-2-17.6 1.4-17.4 2.4-16.2C3.6-13.4 4.4-10 4.6-7.4L-2-7C-2-10-3.4-13.4-3-16.4Z", shirt, 0.4);
    k.form(g, "M-3.2-14.4L-1-14.6C0.4-12 1.6-9.6 2-5.4L-2.4-5.2C-2.4-8.6-3.2-11.4-3.2-14.4Z", apron, 0.35);
    k.draw(g, "M-1.4-14.6L0.8-17M-1.2-10.4L4.2-10.2", 0.5, apron);
    arm();
    k.disc(g, -1.8, -19.4, 2.1, skin, 0.4);
    k.form(g, "M-1.2-21.6C0.8-21.6 1-19 0-17.6C-0.6-18-0.8-19-0.8-19.8C-1.6-20-2.6-20.6-3-21C-2.6-21.8-1.8-21.8-1.2-21.6Z", pick("rgb(226,226,226)", "rgb(176,174,176)"), 0.3);
    k.disc(g, -3, -19.6, 0.55, "rgba(255,255,255,.4)", 0.3);
  };
  /** The clockmaker leans over with the oil can: the drop falls at `tx`, `ty`. */
  const oiling = (g: Pen, tx: number, ty: number) =>
    maker(g, () => {
      const [hx, hy] = [-7.4, -17.6];
      k.draw(g, `M${n(hx - 1.4)} ${n(hy - 1.4)}L${n(tx + 1.4)} ${n(ty)}L${n(tx)} ${n(ty + 0.8)}`, 0.7, metal.deep);
      k.form(g, "M-9.6-16.2L-9-19.4L-6.6-19.4L-6-16.2Z", metal.brass, 0.35);
      outlined(g, "M-1.4-15.4L-4.4-14.4L-6.4-17.2", 1.7, shirt);
      k.disc(g, hx + 1, hy + 0.2, 0.8, skin, 0.3);
    });
  /** The clockmaker thinks, one hand at the chin. */
  const wondering = (g: Pen) =>
    maker(g, () => {
      outlined(g, "M0.6-15.4L-0.4-11.4L-3.2-16.4", 1.7, shirt);
      k.disc(g, -3.2, -17, 0.9, skin, 0.3);
    });
  /** The clockmaker holds something in front, at -7, -13: a handle, or a drawer. */
  const holding = (g: Pen) =>
    maker(g, () => {
      outlined(g, "M-0.6-15.4L-3.4-12.6L-6.4-13", 1.7, shirt);
      k.disc(g, -6.8, -13, 0.9, skin, 0.3);
    });
  /** Somebody waits with the paper. The seat is at 0, 0. */
  const passenger = (g: Pen) => {
    const coat = pick(hue(ROSE, 0, 0.14), "rgb(118,78,72)");
    const hair = pick("rgb(112,82,66)", "rgb(84,64,56)");
    k.form(g, "M-1.8-1.6L6.4-1.8C7.6-1.6 7.8-0.6 7.6 0.6L8 5.4L5.6 5.4L5 1.4L-1.6 1.4Z", pick(hue(IRON, 0, 0.05), "rgb(52,58,78)"), 0.4);
    k.form(g, "M5.5 5.2L8 5.2L10 6.4L10 7L5.4 7Z", shoes, 0.35);
    k.form(g, "M-2.2-10.4C-1-11.4 1.2-11.4 2.2-10.2C3-7.6 3.2-3 3.4 0.4L-2.4 0.6C-2.8-3-3-7.6-2.2-10.4Z", coat, 0.45);
    k.form(g, "M4-9.8L11-11.2L11.6-4.2L4.8-2.8Z", pick("#fbfaf4", "rgb(172,164,150)"), 0.4);
    k.draw(g, "M7.4-10.5L8-3.5M5-8.4l2-.4M5.2-7l2-.4M5.3-5.6l2-.4M8.6-9.2l2-.4M8.8-7.8l2-.4M8.9-6.4l2-.4", 0.3);
    outlined(g, "M0.4-9.4L1.6-5.6L5-6", 1.8, coat);
    k.disc(g, 5.4, -6, 0.8, skin, 0.3);
    k.disc(g, 0.6, -13.4, 2.1, skin, 0.4);
    k.form(g, "M-1.9-12.4C-2.3-16 0.4-16.6 2-15.4C1-14.8 0-14.4-0.2-12Z", hair, 0.35);
    k.disc(g, -1.9, -14.8, 1.1, hair, 0.3);
  };
  /** Somebody in the lower town, 1.75 metres tall where a metre is `s` pixels. */
  const passerBy = (g: Pen, x: number, y: number, s: number, coat: readonly number[], way: 1 | -1, away = 0.2) =>
    k.at(g, x, y, way * s * 0.175, () => {
      const ink = hue(IRON, away, 0.1);
      k.draw(g, "M-.4-4.4L-1.4 0M.4-4.4L1.6 0", 1.2, ink);
      k.form(g, "M-1.5-7.8C-.8-8.6 .8-8.6 1.4-7.8L1.9-3.4L-1.9-3.4Z", hue(coat, away), 0);
      k.disc(g, 0.2, -9.2, 0.95, light ? "rgb(196,158,138)" : "rgb(150,118,98)", 0);
      k.form(g, "M-.9-9.4C-.8-10.6 1-10.6 1.2-9.6Z", ink, 0);
    });
  return { lamplighter, dog, oiling, wondering, holding, passenger, passerBy };
}
export type ClockPeople = ReturnType<typeof clockPeople>;
