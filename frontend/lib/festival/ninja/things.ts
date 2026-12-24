import { kit } from "../kit";
import { TAU, glow, type Look, type Pen, type Rgb } from "../look";
import { EVENING_LAMP } from "../twilight";

function ninjaInks({ light }: Look) {
  const pick = (day: Rgb, night: Rgb) => (light ? day : night);
  return {
    line: pick([64, 72, 88], [204, 212, 232]),
    sky: pick([168, 202, 206], [44, 58, 112]),
    dusk: pick([244, 222, 196], [112, 104, 164]),
    cliff: pick([126, 142, 148], [84, 96, 134]),
    moss: pick([116, 150, 120], [78, 124, 116]),
    pine: pick([66, 112, 100], [66, 122, 116]),
    bamboo: pick([134, 170, 96], [118, 164, 116]),
    roof: pick([72, 88, 118], [84, 98, 154]),
    wall: pick([242, 232, 212], [206, 196, 196]),
    wood: pick([150, 106, 78], [150, 116, 106]),
    red: pick([196, 76, 66], [232, 104, 88]),
    cloth: pick([58, 66, 96], [70, 80, 124]),
    plum: pick([128, 92, 132], [156, 124, 184]),
    gold: pick([210, 164, 82], [246, 208, 132]),
    water: pick([124, 186, 200], [110, 164, 216]),
    lamp: [255, 214, 142],
  } satisfies Record<string, Rgb>;
}

/** What the village is built from, and the people who are hard to spot in it. `on` from 0 to 1 is how awake one is, `since` the seconds it has been. */
export function ninjaThings(look: Look) {
  const { light, tone, isLit } = look;
  const ink = ninjaInks(look);
  const pens = kit(look, ink.line);
  const { line, wash, form, draw, inside, disc, plate, at, label } = pens;
  const white = light ? "#ffffff" : tone(0.76, [232, 232, 244]);
  const dark = light ? tone(0.88, ink.cloth) : "#141826";
  const skin = light ? "#f0c9a4" : "#cfa483";

  // ── The people: hoods, no faces but the eyes ──
  type Pose = "stand" | "sit" | "leap" | "cling";
  /** Sizes as if about 24 tall; the feet (or, hanging, the rope's foot) at x, y. */
  const figure = (g: Pen, x: number, y: number, s: number, colour: Rgb, pose: Pose = "stand", tail = 0, blink = 0) =>
    at(g, x, y, s, () => {
      const cloth = wash(colour, 0.86);
      const band = wash(ink.red, 0.9);
      const head = (hy: number) => {
        form(g, `M4 ${hy - 3}C10 ${hy - 5 + tail} 12 ${hy + tail * 1.4} 17 ${hy - 3 + tail * 2}L16 ${hy + tail * 2}C12 ${hy + 2 + tail} 9 ${hy - 2 + tail} 4 ${hy - 1}Z`, band, 0.45);
        form(g, `M-5.4 ${hy}C-6 ${hy - 7.4} 6 ${hy - 7.4} 5.4 ${hy}C5.4 ${hy + 4.6} -5.4 ${hy + 4.6} -5.4 ${hy}Z`, cloth, 0.6);
        plate(g, -4.6, hy - 2, 9.2, 3.2, 1.5, skin, 0.4);
        plate(g, -5.4, hy - 3.8, 10.8, 1.9, 0.8, band, 0.4);
        for (const dx of [-2, 2.2]) disc(g, dx, hy - 0.4, 0.75, dark, 0, Math.max(0.12, 0.95 - blink));
      };
      if (pose === "sit") {
        form(g, "M-4.4-3C-5-9-3.8-12.8 0-12.8C3.8-12.8 5-9 4.4-3Z", cloth, 0.6);
        draw(g, "M-1.8-12.2L2.2-6.6M1.8-12.2L-2.2-6.6", 0.45);
        draw(g, "M-4.4-5.6L4.4-5.6", 1.1, band);
        // One shin over the other, and a hand on each knee.
        for (const side of [1, -1]) {
          form(g, `M${side * 10.6}-1.4C${side * 11}-4.4 ${side * 7}-5.4 ${side * 3.4}-4C${side * -1}-2.6 ${side * -5}-1.6 ${side * -6.4}-.8C${side * -6.8} 0 ${side * -5} 0 ${side * -4} 0L${side * 8.6} 0C${side * 10} 0 ${side * 10.5}-.6 ${side * 10.6}-1.4Z`, cloth, 0.55);
          disc(g, side * -5.6, -0.9, 1.2, skin, 0.4);
          const arm = `M${side * 3.8}-11C${side * 7.4}-10 ${side * 8.4}-7.6 ${side * 8}-5`;
          draw(g, arm, 2.8, line);
          draw(g, arm, 1.9, wash(colour, 1));
          disc(g, side * 8, -4.2, 1.3, skin, 0.4);
        }
        head(-16);
        return;
      }
      if (pose === "leap") {
        // One knee up, the other leg and both arms behind.
        form(g, "M-1-9.6L-9.6-3.4L-12.6-4.4L-11.8-2L-8.4-1.2L2-6.2Z", cloth, 0.55);
        form(g, "M-1-9C2-10 7-10.6 8-8.4C8.6-6.6 6.4-4.6 5-2L2.8-2.4C3-4.4 4-6 3.6-7L-.6-5.8Z", cloth, 0.55);
        form(g, "M-3.4-7.6C-3-13 0-16.6 3.4-15.6C6.4-14.4 5.4-10 2.6-6.4Z", cloth, 0.6);
        draw(g, "M-3-8.6L3-7", 1.2, band);
        draw(g, "M1-14.4C-3-14.6-6-13-9.4-13.8M2-13C-2-12.4-5-10.6-8.6-10.8", 1.7, wash(colour, 1));
        at(g, 3.6, 0, 1, () => head(-19));
        return;
      }
      if (pose === "cling") {
        // Knees up, hands and feet round a stem on their left.
        const limbs = "M-2.6-13.4C-5-13-6.6-14.4-8.4-15.6M3-12.6C0-10.6-5-10.4-8.4-11M-1.6-6.6C1-4.6-3-5.4-8.4-6.4M2.4-6.8C5.4-1.6-2-2-8.4-2.6";
        draw(g, limbs, 3, line);
        draw(g, limbs, 2.1, wash(colour, 1));
        form(g, "M-4-5.6C-4.8-12-3.6-15.6 0-15.6C3.6-15.6 4.8-12 4-5.6Z", cloth, 0.6);
        draw(g, "M-4.2-8L4.2-8", 1.2, band);
        head(-19);
        return;
      }
      form(g, "M-3.6-9L-4-.6L-1-.6L-.2-6L.2-6L1-.6L4-.6L3.6-9Z", cloth, 0.55);
      form(g, "M-4.4-7.6C-5-13-3.6-15.6 0-15.6C3.6-15.6 5-13 4.4-7.6Z", cloth, 0.6);
      draw(g, "M-4.4-8.4L4.4-8.4", 1.2, band);
      draw(g, "M-2-15L2.4-9M2-15L-2.4-9", 0.45);
      draw(g, "M-3.8-13.6C-7-11-6-8.6-3.6-8M3.8-13.6C7-11 6-8.6 3.6-8", 1.7, wash(colour, 1));
      head(-19);
    });
  const upsideDown = (g: Pen, x: number, y: number, s: number, colour: Rgb, tail = 0) =>
    at(g, x, y, s, () => {
      const cloth = wash(colour, 0.86);
      const band = wash(ink.red, 0.9);
      form(g, "M-1.6-1L-4.6 6L-3 11L3 11L4.6 6L1.6-1L.4 1L.6 7L-.6 7L-.4 1Z", cloth, 0.55);
      form(g, "M-4.2 10C-5 15-3.6 17.6 0 17.6C3.6 17.6 5 15 4.2 10Z", cloth, 0.6);
      draw(g, "M-4.2 10.6L4.2 10.6", 1.2, band);
      draw(g, "M-3.6 15.6C-7 14-6 10 -1.4 6M3.6 15.6C7 14 6 10 1.4 6", 1.6, wash(colour, 1));
      form(g, `M3 24.6C5 28 ${6 + tail} 30 ${4.6 + tail * 2} 34L${7 + tail * 2} 33C${9 + tail} 29 7 26 5 23Z`, band, 0.45);
      form(g, "M-5.4 21C-6 28.4 6 28.4 5.4 21C5.4 16.4-5.4 16.4-5.4 21Z", cloth, 0.6);
      plate(g, -4.6, 19.8, 9.2, 3.2, 1.5, skin, 0.4);
      plate(g, -5.4, 22.9, 10.8, 1.9, 0.8, band, 0.4);
      for (const dx of [-2, 2.2]) disc(g, dx, 21.4, 0.75, dark, 0, 0.95);
    });
  const steel = light ? tone(0.56, ink.cliff) : tone(0.7, ink.line);
  const star = (g: Pen, x: number, y: number, r: number, turn = 0) =>
    at(g, x, y, r / 5, () => {
      form(g, "M0-5.4L1.3-1.3L5.4 0L1.3 1.3L0 5.4L-1.3 1.3L-5.4 0L-1.3-1.3Z", steel, 0.5);
      disc(g, 0, 0, 0.8, light ? "#fff" : dark, 0.35);
    }, turn);
  /** One that was thrown and went in at x, one of its points deep in the edge. */
  const stuckStar = (g: Pen, x: number, r: number) =>
    at(g, x, 0.2, 1, () => inside(g, "M-14-20L14-20L14 0L-14 0Z", () => star(g, 0, -r * 0.56, r * 1.1, 0.14)));
  /** A throwing knife that lies where it fell, 25 long. */
  const kunai = (g: Pen, x: number) =>
    at(g, x, -1.7, 1, () => {
      disc(g, -11.4, 0, 1.7, "rgba(0,0,0,0)", 1.1);
      plate(g, -9.6, -1.1, 7.4, 2.2, 0.5, wash(ink.red, 0.9), 0.4);
      draw(g, "M-8-1.1L-7 1.1M-6-1.1L-5 1.1M-4-1.1L-3 1.1", 0.5);
      form(g, "M-2.2-.8L1.6-2.3L12.6 0L1.6 2.1L-2.2 .8Z", steel, 0.5);
      draw(g, "M-2 0L12 0", 0.4);
    });
  const lantern = (g: Pen, x: number, y: number, s: number, on: boolean, word?: string) =>
    at(g, x, y, s, () => {
      // One that has been hung up is seen by day too; it burns after dark, each from its own minute on.
      const burns = on && isLit(x);
      if (burns) glow(g, 0, 5, light ? 11 : 15, light ? EVENING_LAMP : ink.lamp, 0.5);
      draw(g, "M0-2.4L0 0", 0.6);
      const skinColour = burns ? (light ? "#ffbe4e" : "#ffcf88") : on && light ? tone(0.74, ink.gold) : tone(light ? 0.12 : 0.3, ink.wall);
      form(g, "M-2.2.8C-5 2.6-5 8.4-2.2 10L2.2 10C5 8.4 5 2.6 2.2.8Z", skinColour, 0.55);
      if (burns || (on && light)) disc(g, 0, 5.6, 2.2, light ? "rgba(255,255,255,.7)" : "rgba(255,246,214,.85)", 0, 3);
      draw(g, "M-3.8 3.2L3.8 3.2M-4.2 5.4L4.2 5.4M-3.8 7.6L3.8 7.6", 0.3);
      plate(g, -2.4, -0.2, 4.8, 1.3, 0.3, dark, 0.3);
      plate(g, -2.4, 9.8, 4.8, 1.3, 0.3, dark, 0.3);
      draw(g, "M0 11L0 14", 0.7, wash(ink.red, 1));
      if (word) label(g, word, 0, 5.6, 2.9, light ? line : "#5a3524");
    });
  const cane = (g: Pen, x: number, y: number, h: number, lean: number, k = 0.6) => {
    const bend = (u: number): [number, number] => [x + lean * u * u, y - h * u];
    const n = Math.max(3, Math.round(h / 9));
    for (let i = 0; i < n; i++) {
      const [a, b] = [bend(i / n), bend((i + 1) / n)];
      g.lineCap = "round";
      for (const [w, colour] of [[2.5, line], [1.8, tone(light ? k : k * 0.9, ink.bamboo)]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(a[0], a[1]);
        g.lineTo(b[0], b[1] + 0.8);
        g.stroke();
      }
      if (i > n * 0.4) for (const side of i % 2 ? [-1] : [1, -1]) for (const [dx, dy] of [[8, 2.6], [6.6, 5.2]]) form(g, `M${b[0].toFixed(1)} ${b[1].toFixed(1)}q${side * dx * 0.5} ${dy * 0.1 - 1} ${side * dx} ${dy}q${side * -dx * 0.6} ${-0.4} ${side * -dx} ${-dy}Z`, tone(light ? k * 1.1 : k, ink.bamboo), 0.25);
    }
  };
  const pine = (g: Pen, x: number, y: number, s: number, k = 0.6) =>
    at(g, x, y, s, () => {
      form(g, "M-2 0C-1-8-6-12-4-20C-3-26 4-28 3-36L4.6-36C6-28 0-25-.6-19C-1-12 3-8 2.4 0Z", tone(light ? k : k * 0.9, ink.wood), 0.5);
      draw(g, "M-3-19C-8-21-11-20-14-22M2-29C8-29 11-27 15-28", 1.2, tone(light ? k : k * 0.9, ink.wood));
      for (const [dx, dy, w] of [[-14, -23, 10], [14, -29, 10], [3, -38, 12], [-4, -30, 7]]) {
        form(g, `M${dx - w} ${dy + 2}C${dx - w} ${dy - 2} ${dx - w * 0.5} ${dy - 3} ${dx - w * 0.4} ${dy - 3.4}C${dx - w * 0.2} ${dy - 6.6} ${dx + w * 0.3} ${dy - 6.4} ${dx + w * 0.4} ${dy - 3.4}C${dx + w * 0.8} ${dy - 3.4} ${dx + w} ${dy - 1} ${dx + w} ${dy + 2}Z`, tone(light ? k : k * 0.9, ink.pine), 0.45);
        for (let u = -w + 2; u < w; u += 2.4) draw(g, `M${dx + u} ${dy + 1}l.6 -2.6`, 0.3);
      }
    });
  /** A house of paper walls under a curved roof. `floors` tall. */
  const house = (g: Pen, x: number, y: number, w: number, floors: number, colour: Rgb, warm: number) => {
    let top = y;
    for (let f = 0; f < floors; f++) {
      const wide = w * (1 - f * 0.2);
      const h = f ? 10 : 13;
      const [a, b] = [x - wide / 2, x + wide / 2];
      plate(g, a, top - h, wide, h, 0, tone(light ? 0.34 : 0.4, ink.wall), 0.55);
      const panes = Math.max(2, Math.round(wide / 8));
      for (let i = 0; i < panes; i++) {
        const px = a + 1.6 + (i * (wide - 3.2)) / panes;
        const pw = (wide - 3.2) / panes - 1.2;
        // Behind some screens the lamp itself stands, the others only let its light through.
        const isWarm = (i + f) % 3 === warm;
        const isOn = isLit(x + f * 5 + Number(isWarm));
        if (isOn && light && isWarm) glow(g, px + pw / 2, top - h / 2, 13, EVENING_LAMP, 0.7);
        const screen = light ? (isOn ? (isWarm ? "#ffc75c" : "#ffe7b0") : isWarm ? "#fff6da" : "#ffffff") : isOn ? `rgba(${ink.lamp},${isWarm ? 0.9 : 0.42})` : tone(0.3, ink.wall);
        plate(g, px, top - h + 2.6, pw, h - (f ? 4 : 2.6), 0.2, screen, 0.4);
        draw(g, `M${px + pw / 2} ${top - h + 2.6}l0 ${h - (f ? 4 : 2.6)}M${px} ${top - h / 2}l${pw} 0`, 0.28);
      }
      const r = wide * 0.16 + 5;
      const eave = top - h;
      const roof = `M${a - r} ${eave + 1}C${a - r * 0.3} ${eave + 0.6} ${a + wide * 0.1} ${eave - 3} ${a + wide * 0.22} ${eave - (f === floors - 1 ? 11 : 6)}L${b - wide * 0.22} ${eave - (f === floors - 1 ? 11 : 6)}C${b - wide * 0.1} ${eave - 3} ${b + r * 0.3} ${eave + 0.6} ${b + r} ${eave + 1}L${b + r - 1} ${eave - 1.8}C${b + r * 0.6} ${eave + 3} ${a - r * 0.6} ${eave + 3} ${a - r + 1} ${eave - 1.8}Z`;
      form(g, roof, tone(light ? 0.66 : 0.56, colour), 0.6);
      inside(g, roof, () => {
        for (let u = -0.6; u <= 0.6; u += 0.08) draw(g, `M${(x + u * wide * 0.6).toFixed(1)} ${eave - 12}L${(x + u * wide * 1.7).toFixed(1)} ${eave + 3}`, 0.3, light ? "rgba(255,255,255,.5)" : "rgba(10,12,26,.5)");
      });
      if (f === floors - 1) {
        plate(g, a + wide * 0.2, eave - 12.6, wide * 0.6, 2.2, 0.8, tone(light ? 0.8 : 0.66, colour), 0.5);
        for (const side of [-1, 1]) draw(g, `M${x + side * wide * 0.3} ${eave - 12}q${side * 3} -.4 ${side * 3.4} -3.4`, 1, line);
      }
      top = eave - (f === floors - 1 ? 11 : 5.4);
    }
  };
  const puff = (g: Pen, x: number, y: number, r: number, alpha: number) => {
    if (alpha <= 0) return;
    g.globalAlpha = alpha;
    for (const [dx, dy, k] of [[-0.7, 0, 0.62], [0.7, 0.1, 0.62], [0, -0.5, 0.8], [-0.3, 0.4, 0.6], [0.4, 0.5, 0.56]]) disc(g, x + dx * r, y + dy * r, r * k, light ? "#fff" : tone(0.6, ink.wall), 0.5);
    for (const [dx, dy, k] of [[-0.4, 0, 0.5], [0.4, 0, 0.5], [0, 0.3, 0.5]]) disc(g, x + dx * r, y + dy * r, r * k, light ? "#fff" : tone(0.6, ink.wall), 0);
    g.globalAlpha = 1;
  };

  // ── What stands on cards ──
  type Awake = (g: Pen, x: number, on: number, since: number) => void;
  /** Somebody stands there; point, and there is only a log. */
  const gone: Awake = (g, x, on, since) => {
    const swap = on ? Math.min(1, since / 0.26) : 0;
    if (swap < 0.5) figure(g, x, 0.4, 1.1, ink.cloth, "stand", Math.sin(since * 3) * 0.6);
    else
      at(g, x, 0.4, 1, () => {
        plate(g, -5, -20, 10, 20, 1.4, wash(ink.wood, 0.7), 0.65);
        disc(g, 0, -20, 5, wash(ink.wood, 0.36), 0.6, 1.8);
        disc(g, 0, -20, 2.4, "rgba(0,0,0,0)", 0.4, 0.9);
        draw(g, "M-3-16L-3-8M0-17L0-11M3-14L3-4M-2-6L-2-2", 0.4);
        draw(g, "M5-12C9-13 9-16 12-17", 1.1, wash(ink.wood, 0.9));
        plate(g, -4, -14, 8, 6.4, 0.4, white, 0.4);
        label(g, "404", 0, -10.8, 3.6);
      });
    if (on) puff(g, x, -10, 9 + since * 9, Math.max(0, 0.95 - since * 0.9));
  };
  /** A straw figure to practise on. */
  const target: Awake = (g, x, on, since) => {
    const throws = on ? Math.min(3, Math.floor(since / 0.5) + 1) : 1;
    at(g, x + 2, 0.4, 1, () => {
      const shake = on * Math.sin(since * 34) * Math.max(0, 0.05 - (since % 0.5) * 0.2);
      at(g, 0, 0, 1, () => {
        draw(g, "M0 0L0-28M-11-17L11-17", 1.7, wash(ink.wood, 0.9));
        const straw = wash(ink.gold, 0.62);
        form(g, "M-5-4C-6.4-10-6-17-4-20L4-20C6-17 6.4-10 5-4Z", straw, 0.6);
        form(g, "M-4-20.6C-6-27 6-27 4-20.6Z", straw, 0.6);
        for (const s of [-1, 1]) form(g, `M${s * 5} -19L${s * 13} -19.4L${s * 14.4} -17L${s * 13} -14.6L${s * 5} -15Z`, straw, 0.5);
        draw(g, "M-5-15L5-15M-5.6-9L5.6-9M-4-20.4L4-20.4", 1.1, wash(ink.red, 0.9));
        draw(g, "M-3-13L-3.4-5M0-14L0-5M3-13L3.4-5M-4-4L-5-1M-1-4L-1-1M2-4L3-1", 0.35);
        disc(g, 0, -12, 3.2, white, 0.45);
        disc(g, 0, -12, 1.4, wash(ink.red, 0.9), 0);
      }, shake);
      for (const [i, [sx, sy]] of [[1.4, -12.6], [-3.4, -17], [2.8, -7]].entries()) if (i < throws) {
        const u = on && i > 0 ? Math.min(1, (since - i * 0.5) / 0.14) : 1;
        star(g, sx - (1 - u) * 34, sy - (1 - u) * 4, 3.2, u * 6 + i);
      }
    });
  };
  /** A scroll of what should not be tried at home. */
  const scroll: Awake = (g, x, on) =>
    at(g, x, 0.4, 1, () => {
      const w = 17 + on * 13;
      plate(g, -w / 2, -16, w, 14.6, 0, light ? "#fffaf0" : tone(0.76, ink.wall), 0.55);
      g.save();
      g.beginPath();
      g.rect(-w / 2, -17, w, 17);
      g.clip();
      label(g, "unsafe {", 0, -11.6, 4.6, light ? line : dark);
      label(g, "}", -8.4, -5.6, 4.6, light ? line : dark);
      disc(g, 7, -5.6, 2, wash(ink.red, 0.9), 0);
      g.restore();
      for (const side of [-1, 1]) {
        const rx = (side * w) / 2;
        plate(g, rx - 2.2, -17.4, 4.4, 17.4, 1.6, wash(ink.plum, 0.7), 0.6);
        plate(g, rx - 1.2, -19.6, 2.4, 2.4, 0.6, wash(ink.gold, 0.9), 0.4);
        plate(g, rx - 1.2, -0.6, 2.4, 1, 0.4, wash(ink.gold, 0.9), 0.3);
      }
      draw(g, `M${w / 2 + 2} -8q4 1 3.4 5t3 2.6`, 0.9, wash(ink.red, 0.9));
    });
  /** Someone deep in thought, who rises a little when looked at. */
  const calm = (g: Pen, x: number, on: number, since: number, tail = Math.sin(since * 2) * 0.8 * on) => {
    at(g, x, 0.4, 1, () => {
      form(g, "M-10 0C-11-3.6-6-6 0-6C7-6 11-4 10.4 0Z", tone(light ? 0.36 : 0.4, ink.cliff), 0.6);
      form(g, "M-8-3.4C-5-6 0-6.4 4-5.6C1-4-4-3-8-3.4Z", tone(light ? 0.5 : 0.46, ink.moss), 0);
      const up = on * (6 + Math.sin(since * 1.8) * 1.6);
      if (on) for (const k of [0, 1]) {
        const u = (since * 0.5 + k / 2) % 1;
        g.strokeStyle = `rgba(${ink.water},${on * (1 - u)})`;
        g.lineWidth = 1;
        g.beginPath();
        g.ellipse(0, -6, 6 + u * 9, 1.4 + u * 2, 0, 0, TAU);
        g.stroke();
      }
      figure(g, 0, -5.4 - up, 0.98, ink.plum, "sit", tail, 0.8);
    });
  };
  /** A tanuki in a travelling hat, with a flask of tea. */
  const tanuki: Awake = (g, x, on, since) =>
    at(g, x, 0.4, 1, () => {
      const fur = wash(ink.wood, 0.62);
      const deep = wash(ink.wood, 1);
      const wag = Math.sin(since * 7) * 2 * on;
      form(g, `M6-3C12-1 ${16 + wag} -4 ${15 + wag} -10C${14 + wag} -14 10-11 9-8Z`, fur, 0.6);
      draw(g, `M${12.4 + wag * 0.8} -11l3 1.6M11.4 -6.6l4 1.4`, 1.5, deep);
      form(g, "M-8 0C-10-8-6-14 0-14C6-14 10-8 8 0Z", fur, 0.65);
      form(g, "M-5 0C-6-6-3-10 0-10C3-10 6-6 5 0Z", light ? "#f8ecd8" : tone(0.6, ink.wall), 0.45);
      form(g, "M-7.4-16C-8.6-22-4-24 0-24C4-24 8.6-22 7.4-16C6-11.4-6-11.4-7.4-16Z", fur, 0.65);
      for (const side of [-1, 1]) {
        form(g, `M${side * 6.4} -18.4C${side * 3} -19.6 ${side * 1} -17 ${side * 1.6} -15C${side * 4} -13.6 ${side * 7} -15 ${side * 6.4} -18.4Z`, deep, 0.35);
        disc(g, side * 3.2, -16.8, 0.8, "#fff", 0);
      }
      form(g, "M-2.4-14.6C-2-12.6 2-12.6 2.4-14.6C1.6-16-1.6-16-2.4-14.6Z", light ? "#f8ecd8" : tone(0.6, ink.wall), 0.35);
      disc(g, 0, -15, 0.9, dark, 0, 0.7);
      at(g, 0, -20 - on * (1 + Math.sin(since * 5)) * 1.4, 1, () => {
        form(g, "M-13 0C-8-3-4-8 0-9C4-8 8-3 13 0C6 2.4-6 2.4-13 0Z", wash(ink.gold, 0.56), 0.6);
        draw(g, "M0-9L-6.6-.6M0-9L0 1.2M0-9L6.6-.6M-7-3.4C-3-2 3-2 7-3.4", 0.35);
      });
      at(g, -10, 0, 1, () => {
        form(g, "M-3 0C-4.4-4-2-5.6-1.4-7.6L1.4-7.6C2-5.6 4.4-4 3 0Z", wash(ink.water, 0.6), 0.5);
        label(g, "T", 0, -2.6, 3.4);
      });
    });
  const brush = (g: Pen, path: (u: number) => readonly [number, number], wide: number, colour: string, from = 0, to = 1) => {
    // A stroke of a brush: thick where it starts, dry and split where it ends.
    const n = 60;
    g.fillStyle = colour;
    g.beginPath();
    const [upper, lower]: [[number, number][], [number, number][]] = [[], []];
    for (let i = 0; i <= n; i++) {
      const u = from + ((to - from) * i) / n;
      const [x, y] = path(u);
      const [x2, y2] = path(u + 0.004);
      const a = Math.atan2(y2 - y, x2 - x) + Math.PI / 2;
      const v = i / n;
      const w = wide * (0.35 + 0.65 * Math.min(1, v * 9)) * (1 - v * 0.42) * (0.96 + 0.04 * Math.sin(i * 0.8));
      upper.push([x + (Math.cos(a) * w) / 2, y + (Math.sin(a) * w) / 2]);
      lower.unshift([x - (Math.cos(a) * w) / 2, y - (Math.sin(a) * w) / 2]);
    }
    for (const [x, y] of [...upper, ...lower]) g.lineTo(x, y);
    g.closePath();
    g.fill();
  };
  return { ink, pens, white, dark, skin, figure, upsideDown, star, stuckStar, kunai, lantern, cane, pine, house, puff, gone, target, scroll, calm, tanuki, brush };
}
export type NinjaThings = ReturnType<typeof ninjaThings>;
