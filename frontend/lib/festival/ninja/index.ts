import { SCENE, backdrop } from "../backdrop";
import type { MakeCostume } from "../costume";
import { kit } from "../kit";
import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { banks, fadeScene, worldCostume } from "../world";

const PERIOD = 60;
/** The way up through the village has one lantern for each finished post. */
export const LANTERNS = 16;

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

/** A village high in the mist whose people are hard to spot. Each finished post lights one more lantern on the way up. */
export const ninja: MakeCostume = (look, moving) => {
  const { light, tone, finished } = look;
  const ink = ninjaInks(look);
  const { line, wash, form, draw, inside, disc, plate, at, lamp, label } = kit(look, ink.line);
  const { aside, stamp, fadeLeft, stars } = backdrop(look);
  const white = light ? "#ffffff" : tone(0.76, [232, 232, 244]);
  const dark = light ? tone(0.88, ink.cloth) : "#141826";
  const skin = light ? "#f0c9a4" : "#cfa483";
  const lit = Math.min(LANTERNS, finished);

  // ── The people: hoods, no faces but the eyes ──
  type Pose = "stand" | "sit" | "hang";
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
        form(g, "M-8.4 0C-9.6-3-5-4.6 0-4.6C5-4.6 9.6-3 8.4 0Z", cloth, 0.6);
        form(g, "M-4.6-3C-5.4-9-4-12.6 0-12.6C4-12.6 5.4-9 4.6-3Z", cloth, 0.6);
        draw(g, "M-4-10.6C-6-7-3-5.6 0-6M4-10.6C6-7 3-5.6 0-6", 1.5, wash(colour, 1));
        draw(g, "M-4.6-4.4L4.6-4.4", 1.1, band);
        head(-16);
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
  const star = (g: Pen, x: number, y: number, r: number, turn = 0) =>
    at(g, x, y, r / 5, () => {
      form(g, "M0-5.4L1.3-1.3L5.4 0L1.3 1.3L0 5.4L-1.3 1.3L-5.4 0L-1.3-1.3Z", tone(light ? 0.56 : 0.66, ink.cliff), 0.5);
      disc(g, 0, 0, 0.8, light ? "#fff" : dark, 0.35);
    }, turn);
  const lantern = (g: Pen, x: number, y: number, s: number, on: boolean, word?: string) =>
    at(g, x, y, s, () => {
      if (on && !light) glow(g, 0, 5, 18, ink.lamp, 0.5);
      draw(g, "M0-2.4L0 0", 0.6);
      const skinColour = on ? (light ? tone(0.74, ink.gold) : "#ffcf88") : tone(light ? 0.12 : 0.3, ink.wall);
      form(g, "M-2.2.8C-5 2.6-5 8.4-2.2 10L2.2 10C5 8.4 5 2.6 2.2.8Z", skinColour, 0.55);
      if (on) disc(g, 0, 5.6, 2.2, light ? "rgba(255,255,255,.7)" : "rgba(255,246,214,.85)", 0, 3);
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
        plate(g, px, top - h + 2.6, pw, h - (f ? 4 : 2.6), 0.2, (i + f) % 3 === warm ? (light ? "#fff6da" : `rgba(${ink.lamp},.9)`) : light ? "#ffffff" : `rgba(${ink.lamp},.42)`, 0.4);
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
  const calm: Awake = (g, x, on, since) => {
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
      figure(g, 0, -5.4 - up, 0.98, ink.plum, "sit", Math.sin(since * 2) * 0.8 * on, 0.8);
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

  // ── The village ──
  const CLIFF_A = "M1050 200C1052 176 1046 160 1054 148C1058 138 1066 132 1080 131L1154 130C1166 131 1170 140 1168 152C1172 168 1166 180 1170 200Z";
  const CLIFF_B = "M1212 200C1214 170 1206 146 1214 122C1216 108 1226 101 1242 100L1344 98C1360 100 1366 110 1362 128C1368 150 1360 176 1366 200Z";
  const CLIFF_C = "M1386 200C1388 160 1380 120 1390 84C1394 72 1404 68 1420 67L1450 66L1450 200Z";
  /** The way up: along the first cliff, over a bridge, along the second, over another. */
  const way: readonly (readonly [number, number])[] = [
    [1060, 119], [1077, 118], [1132, 117], [1152, 117], [1172, 116], [1187, 114], [1202, 108], [1222, 90], [1240, 87], [1303, 85], [1324, 85], [1348, 85], [1366, 82], [1380, 73], [1396, 55], [1414, 53],
  ];
  const cliff = (c: Pen, d: string, k: number, seed: number, box: readonly [number, number, number]) => {
    form(c, d, tone(k, ink.cliff), 0.6);
    inside(c, d, () => {
      const q = seeded(seed);
      const [x1, x2, top] = box;
      c.fillStyle = tone(k * 1.3, ink.cliff);
      for (let i = 0; i < 16; i++) {
        const [x, y, w, h] = [x1 + q() * (x2 - x1), top + 12 + q() * 80, 5 + q() * 14, 14 + q() * 26];
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + w, y + 4 + q() * 4);
        c.lineTo(x + w * 0.7, y + h);
        c.lineTo(x - 2, y + h * 0.8);
        c.fill();
      }
      for (let i = 0; i < 12; i++) draw(c, `M${(x1 + q() * (x2 - x1)).toFixed(0)} ${(top + 14 + q() * 66).toFixed(0)}l${(3 + q() * 6).toFixed(0)} ${(8 + q() * 12).toFixed(0)}l-3 7`, 0.45);
      c.strokeStyle = tone(light ? 0.6 : 0.52, ink.moss);
      c.lineWidth = 9;
      c.stroke(new Path2D(d));
      for (let x = x1; x < x2; x += 7) form(c, `M${x} ${top - 1}q3.5 ${6 + q() * 9} 7 0Z`, tone(light ? 0.6 : 0.52, ink.moss), 0);
    });
    draw(c, d, 0.6);
  };
  const bridge = (c: Pen, x1: number, y1: number, x2: number, y2: number, sag: number) => {
    const path = (u: number, up: number): [number, number] => [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u + sag * 4 * u * (1 - u) - up];
    const n = Math.round((x2 - x1) / 4);
    for (let i = 0; i <= n; i++) {
      const [x, y] = path(i / n, 0);
      if (i % 2 === 0) draw(c, `M${x.toFixed(1)} ${y.toFixed(1)}l0 -8`, 0.4);
      if (i < n) plate(c, x + 0.4, y - 0.4, 3.2, 1.6, 0.3, wash(ink.wood, 0.8), 0.35);
    }
    for (const up of [0, 8]) {
      c.strokeStyle = line;
      c.lineWidth = 0.8;
      c.beginPath();
      for (let i = 0; i <= 20; i++) c.lineTo(...path(i / 20, up));
      c.stroke();
    }
    for (const [x, y] of [[x1, y1], [x2, y2]]) plate(c, x - 1.2, y - 12, 2.4, 13, 0.4, wash(ink.wood, 0.9), 0.5);
  };
  const FALL = { x: 1376, top: 74 };
  const still = (g: Pen) =>
    stamp(
      g,
      aside((c) => {
        const G = c.createLinearGradient(0, 0, 0, 200);
        G.addColorStop(0, tone(light ? 0.4 : 0.24, ink.sky));
        G.addColorStop(0.5, tone(light ? 0.18 : 0.3, light ? ink.sky : ink.dusk));
        G.addColorStop(1, tone(light ? 0.4 : 0.34, ink.dusk));
        c.fillStyle = G;
        c.fillRect(SCENE.left, 0, SCENE.width, 260);
        if (!light) {
          stars(c, 90);
          glow(c, 1180, 48, 66, [236, 240, 255], 0.22);
          disc(c, 1180, 48, 25, tone(0.9, [240, 240, 236]), 0);
          for (const [dx, dy, r] of [[-8, -6, 5], [7, 3, 6.4], [-3, 10, 3.6]]) disc(c, 1180 + dx, 48 + dy, r, tone(0.8, [226, 226, 230]), 0);
        }
        // Far peaks, each behind its own mist.
        for (const [d, k, my] of [
          ["M880 160L930 92L958 118L1000 56L1034 100L1060 84L1110 146L1160 104L1210 140L1270 62L1312 104L1352 40L1400 96L1444 60L1444 210L880 210Z", 0.14, 132],
          ["M880 180L920 134L960 150L1000 110L1046 150L1100 120L1160 160L1230 116L1290 150L1360 104L1444 150L1444 210L880 210Z", 0.24, 158],
        ] as const) {
          form(c, d, tone(light ? k : k * 1.1, ink.cliff), 0);
          for (let x = 920; x < 1444; x += 110) haze(c, x + (k * 400) % 60, my, 84, 11, 0, tone(light ? 0.06 : 0.22, light ? ink.dusk : ink.cliff), 0.7);
        }
        // The waterfall comes down between the last two cliffs.
        form(c, `M${FALL.x - 9} ${FALL.top}C${FALL.x - 4} ${FALL.top - 3} ${FALL.x + 6} ${FALL.top - 3} ${FALL.x + 12} ${FALL.top}L${FALL.x + 15} 204L${FALL.x - 13} 204Z`, tone(light ? 0.42 : 0.5, ink.water), 0.5);
        pine(c, 1066, 131, 0.94);
        pine(c, 1340, 99, 1.12);
        house(c, 1104, 131, 38, 2, ink.roof, 1);
        house(c, 1270, 100, 46, 3, ink.roof, 0);
        house(c, 1430, 68, 30, 2, ink.plum, 1);
        cliff(c, CLIFF_A, light ? 0.3 : 0.36, 3, [1050, 1170, 132]);
        cliff(c, CLIFF_B, light ? 0.34 : 0.4, 6, [1212, 1366, 101]);
        cliff(c, CLIFF_C, light ? 0.38 : 0.44, 9, [1386, 1450, 68]);
        bridge(c, 1164, 132, 1218, 104, 9);
        bridge(c, 1358, 100, 1394, 72, 6);
        // A teahouse under the cliffs. What is on its curtain is a shell.
        at(c, 1300, 178, 1, () => {
          house(c, 0, 0, 54, 1, ink.red, 1);
          for (let i = 0; i < 4; i++) {
            plate(c, -18 + i * 9, -13, 8.4, 7.6, 0.3, wash(ink.cloth, 0.86), 0.45);
            label(c, "$ sh"[i] === " " ? "_" : "$ sh"[i], -13.8 + i * 9, -9, 5, white);
          }
          plate(c, 28, -5, 16, 1.8, 0.4, wash(ink.wood, 0.9), 0.45);
          draw(c, "M31-3.4L31 0M41-3.4L41 0", 0.8);
          form(c, "M33-5L33.4-8L37-8L37.4-5Z", white, 0.4);
        });
        for (const [x, h, lean] of [[944, 128, 16], [958, 150, 12], [972, 118, 20], [928, 142, -6], [990, 100, 14], [1002, 122, 10]]) cane(c, x, 184, h, lean);
        for (const [x, h, lean] of [[1420, 74, -8], [1434, 92, -12]]) cane(c, x, 190, h, lean);
        // Mist round the feet of everything.
        for (const [x, y, w, a] of [[1010, 180, 110, 0.8], [1190, 182, 70, 0.9], [1120, 190, 100, 0.8], [1378, 188, 60, 0.9], [1250, 194, 130, 0.7]]) haze(c, x, y, w, 13, 0, light ? "rgb(255,255,255)" : tone(0.3, ink.dusk), a);
        way.forEach(([x, y], i) => {
          const [from, to] = i > 3 && i < 7 ? [0, 0] : [0, 14];
          if (to) draw(c, `M${x + 4} ${y + from + 13}L${x + 4} ${y - 4}L${x - 0.4} ${y - 4}L${x - 0.4} ${y - 2}`, 0.9);
          lantern(c, x, y, 0.74, i < lit);
        });
        // Those who live here. Count them: there are eight.
        figure(c, 1189, 123.4, 0.62, ink.cloth, "stand", 0.6);
        figure(c, 1283, 55, 0.6, ink.cloth, "sit", 0.8);
        draw(c, "M1116 96L1116 104", 0.7);
        upsideDown(c, 1130, 108, 0.52, ink.plum);
        figure(c, 1084, 131, 0.56, ink.pine, "stand", 0.3);
        for (const [x, y] of [[967, 116], [1427, 146]]) {
          // Only the eyes, between the leaves.
          disc(c, x, y, 6, dark, 0, 4);
          for (const dx of [-2, 2]) disc(c, x + dx, y, 1.1, "#fff", 0, 1.3);
        }
        figure(c, 1337, 174.4, 0.7, ink.cloth, "sit", 0.4);
        fadeScene(c, fadeLeft, 190);
      }),
    );
  const move = (g: Pen, t: number) => {
    const turn = t / PERIOD;
    const q = turn * TAU;
    // The water falls.
    g.save();
    g.beginPath();
    g.moveTo(FALL.x - 8, FALL.top + 1);
    g.lineTo(FALL.x + 11, FALL.top + 1);
    g.lineTo(FALL.x + 14, 186);
    g.lineTo(FALL.x - 12, 186);
    g.clip();
    const r = seeded(4);
    for (let i = 0; i < 26; i++) {
      const [dx, v, long] = [-10 + r() * 22, r(), 8 + r() * 18];
      const y = FALL.top + ((v + turn * 18) % 1) * 130 - 14;
      draw(g, `M${(FALL.x + dx).toFixed(1)} ${y.toFixed(1)}l0 ${long.toFixed(1)}`, 0.9, light ? "rgba(255,255,255,.85)" : "rgba(220,236,255,.5)");
    }
    g.restore();
    for (let i = 0; i < 3; i++) haze(g, FALL.x + 2 + (i - 1) * 9 + Math.sin(q * 6 + i) * 3, 178, 13, 6, 0, light ? "rgb(255,255,255)" : tone(0.5, ink.water), 0.5);
    // Somebody on a kite, very high up.
    const u = moving ? turn : 0.3;
    at(g, 1240 + Math.sin(u * TAU) * 90, 34 + Math.sin(u * TAU * 2) * 8, 0.66, () => {
      form(g, "M0-16L15-3L0 14L-15-3Z", wash(ink.red, 0.72), 0.7);
      draw(g, "M0-16L0 14M-15-3L15-3", 0.6);
      draw(g, "M0 14C4 20-3 24 1 32", 0.8, wash(ink.red, 1));
      figure(g, 0, 11, 0.8, ink.cloth, "stand", Math.sin(q * 12));
    }, Math.cos(u * TAU) * 0.14);
    if (!moving) return;
    // And somebody who crosses the roofs in three hops, twice a minute.
    const v = (turn * 2) % 1;
    if (v < 0.07) {
      const w = v / 0.07;
      const stops: [number, number][] = [[1252, 63], [1326, 58], [1400, 48], [1446, 34]];
      const i = Math.min(2, Math.floor(w * 3));
      const k = w * 3 - i;
      const [a, b] = [stops[i], stops[i + 1]];
      figure(g, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(k * Math.PI) * 16, 0.58, ink.cloth, "stand", -1.4);
    }
  };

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
  return worldCostume(look, {
    period: PERIOD,
    avatarMargin: "0 16px 0 8px",
    scene: { still, movesIn: { x: 1110, y: 0, w: 330, h: 196 }, move },
    fromHeader: {
      area: { x: 574, y: 0, w: 104, h: 50 },
      still: (g) => {
        // Somebody has been listening all along.
        draw(g, "M646 0L646 9", 0.9);
        upsideDown(g, 646, 8, 0.98, ink.cloth);
        draw(g, "M600 0L600 5", 0.7);
        lantern(g, 600, 8, 1.7, true, ":22");
      },
    },
    cards: {
      half: 20, tall: 36, things: [gone, target, tanuki, scroll, calm],
      edge: (g, box, x, i) => {
        // A few stalks of grass, and a star that missed.
        const q = seeded(i * 13 + 2);
        const way = x > box.w / 2 ? -1 : 1;
        for (let k = 0; k < 12; k++) {
          const dx = way * (12 + q() * 26);
          draw(g, `M${(x + dx).toFixed(1)} .4q0-3 ${((q() - 0.5) * 4).toFixed(1)} -${(4 + q() * 5).toFixed(1)}`, 0.8, tone(light ? 0.6 : 0.5, q() < 0.6 ? ink.bamboo : ink.pine));
        }
        if (i % 2 === 0) star(g, x + way * 46, -1.4, 3.4, 0.5);
      },
    },
    tile: (g, box, i) => {
      // Bamboo along one corner.
      const y = box.r + 14;
      cane(g, 0.4, y, y - box.r + 2, 0, 0.6);
      for (const [dx, dy, a] of [[box.r * 0.5, box.r * 0.3, -0.5], [box.r * 0.9, 0.4, 0.3], [box.r * 0.2, box.r * 0.9, 1.2]]) at(g, dx, dy, 1, () => form(g, "M0 0C3-2.6 7-2.4 11 0C7 1.6 3 1.6 0 0Z", tone(light ? 0.6 : 0.54, ink.bamboo), 0.35), a);
      if (i % 2) star(g, box.w - box.r - 8, 0, 3.4, 0.4);
    },
    button: (g, x) => star(g, x + 3, -1.4, 3.8, 0.5),
    bar: (g, x, big, i) => {
      const s = big ? 1 : 0.76;
      if (i % 2) for (const [dx, h] of [[-4, 13], [0, 16], [5, 11]]) cane(g, x + dx * s, 0.6, h * s, dx * 0.4);
      else at(g, x, 0.4, s * 0.6, () => scroll(g, 0, 0, 0));
    },
    avatar: (g) => {
      // A hood tied at the side.
      form(g, "M16-4C23-7 26-2 31-5L30-1C26 2 23-1 17 1Z", wash(ink.red, 0.9), 0.55);
      form(g, "M16-2C22 0 24 5 28 6L25 8.6C21 7 19 3 15.6 1.6Z", wash(ink.red, 0.8), 0.55);
      g.beginPath();
      g.arc(0, 0, 21, Math.PI * 0.94, Math.PI * 2.06);
      g.arc(0, 0, 17, Math.PI * 2.06, Math.PI * 0.94, true);
      g.closePath();
      g.fillStyle = wash(ink.cloth, 0.9);
      g.fill();
      g.strokeStyle = line;
      g.lineWidth = 0.65;
      g.stroke();
      g.beginPath();
      g.arc(0, 0, 21.4, Math.PI * 1.1, Math.PI * 1.98);
      g.arc(0, 2.4, 18.6, Math.PI * 1.98, Math.PI * 1.1, true);
      g.closePath();
      g.fillStyle = wash(ink.red, 0.9);
      g.fill();
      g.stroke();
      disc(g, 18, -1.6, 2.2, wash(ink.red, 1), 0.5);
    },
    rule: (g, w, q, i) => {
      // A rope that has been thrown, with its hook, and what hangs from it.
      const wave = (x: number) => Math.sin((x / w) * Math.PI) * 2.6 - 1;
      for (const [width, colour] of [[2.6, line], [1.7, wash(ink.gold, 0.72)]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = width;
        g.beginPath();
        for (let x = 6; x <= w - 14; x += 6) g.lineTo(x, wave(x));
        g.stroke();
      }
      for (let x = 8; x < w - 16; x += 4) draw(g, `M${x} ${(wave(x) + 0.8).toFixed(1)}l2 -1.6`, 0.35);
      at(g, w - 14, wave(w - 14), 1, () => {
        disc(g, 0, 0, 2.4, "rgba(0,0,0,0)", 1);
        draw(g, "M2.4 0L11 0M11 0C10-5 5-6 3-4.6M11 0C10 5 5 6 3 4.6", 1.5, tone(light ? 0.66 : 0.7, ink.cliff));
      });
      const words = ["sudo", "ssh", "sh"];
      for (let k = 0; k < Math.min(3, Math.floor(w / 160)); k++) {
        const x = w * ((k + 0.5 + (q() - 0.5) * 0.4) / 3);
        at(g, x, wave(x), 1, () => {
          plate(g, -4.6, 0.6, 9.2, 11, 0.4, white, 0.5);
          draw(g, "M-3.4 3L3.4 3", 0.9, wash(ink.red, 0.9));
          label(g, words[(k + i) % 3], 0, 7.4, 3.2);
        }, (q() - 0.5) * 0.14);
      }
    },
    ring: (g, R, share) => {
      // One stroke of a brush, and it goes as far round as has been read.
      const path = (u: number) => {
        const a = u * TAU - Math.PI / 2 + 0.1;
        return [Math.cos(a) * (R - 2 + Math.sin(u * 9) * 0.5), Math.sin(a) * (R - 2)] as const;
      };
      g.strokeStyle = tone(light ? 0.18 : 0.26, ink.cliff);
      g.lineWidth = 5;
      g.beginPath();
      g.arc(0, 0, R - 2, 0, TAU);
      g.stroke();
      if (share > 0.01) {
        brush(g, path, R > 24 ? 11 : 7, light ? tone(0.8, ink.cloth) : tone(0.72, ink.dusk), 0, Math.min(0.97, share));
        const [x, y] = path(Math.min(0.97, share));
        disc(g, x + 3, y + 4, 0.9, light ? tone(0.8, ink.cloth) : tone(0.72, ink.dusk), 0);
      }
      at(g, R * 0.74, R * 0.74, 1, () => (plate(g, -3.4, -3.4, 6.8, 6.8, 0.8, wash(ink.red, 0.9), 0), draw(g, "M-1.8-1.6L1.8-1.6M0-1.6L0 2M-1.8 2L1.8 2", 0.8, white)));
    },
    tools: (g, R) => {
      // The button is the hole of a throwing star.
      const p = R + 12;
      const m = R + 0.6;
      let d = "";
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU - Math.PI / 2;
        d += `${i ? "L" : "M"}${(Math.cos(a) * p).toFixed(1)} ${(Math.sin(a) * p).toFixed(1)}Q${(Math.cos(a + 0.36) * m).toFixed(1)} ${(Math.sin(a + 0.36) * m).toFixed(1)} ${(Math.cos(a + TAU / 8) * m * 1.05).toFixed(1)} ${(Math.sin(a + TAU / 8) * m * 1.05).toFixed(1)}Q${(Math.cos(a + 1.2) * m).toFixed(1)} ${(Math.sin(a + 1.2) * m).toFixed(1)} ${(Math.cos(a + TAU / 4) * p).toFixed(1)} ${(Math.sin(a + TAU / 4) * p).toFixed(1)}`;
      }
      g.save();
      g.beginPath();
      g.rect(-R - 14, -R - 14, R * 2 + 28, R * 2 + 28);
      g.arc(0, 0, R, 0, TAU, true);
      g.clip();
      form(g, `${d}Z`, tone(light ? 0.42 : 0.5, ink.cliff), 0.8);
      g.restore();
      for (let i = 0; i < 4; i++) at(g, 0, 0, 1, () => draw(g, `M0 ${-p + 2}L0 ${-R - 1}`, 0.5), (i / 4) * TAU);
    },
    footer: (g, { w, right, field }) => {
      const hill = banks([right(1386), 110, 12], [40, 90, 9]);
      const foot = (x: number) => hill(x) + 1.4;
      house(g, right(1296), foot(right(1296)), 60, 2, ink.roof, 1);
      house(g, right(1390), foot(right(1390)), 48, 3, ink.plum, 0);
      g.fillStyle = tone(light ? 0.4 : 0.38, ink.moss);
      for (const [from, to] of [[-2, 270], [right(1000), w + 4]]) {
        g.beginPath();
        g.moveTo(from, 1);
        for (let x = from; x <= to; x += 4) g.lineTo(x, Math.min(1, hill(x) + 1));
        g.lineTo(to, 1);
        g.fill();
      }
      for (const [x, h, lean] of [[10, 106, 6], [22, 88, 10], [36, 114, 8], [50, 78, 14], [64, 60, 12]]) cane(g, x, foot(x), h, lean);
      calm(g, 104, 0, 0);
      at(g, 150, foot(150), 1, () => {
        // A lantern of stone.
        plate(g, -8, -3, 16, 3.4, 0.6, tone(light ? 0.4 : 0.44, ink.cliff), 0.55);
        plate(g, -2.6, -16, 5.2, 13, 0.4, tone(light ? 0.34 : 0.4, ink.cliff), 0.55);
        plate(g, -6, -19, 12, 3, 0.6, tone(light ? 0.4 : 0.44, ink.cliff), 0.55);
        plate(g, -5, -27, 10, 8, 0.4, tone(light ? 0.34 : 0.4, ink.cliff), 0.55);
        lamp(g, 0, -23, 2.6, ink.lamp, 1, 20);
        form(g, "M-10-26C-5-28-3-31 0-34C3-31 5-28 10-26Z", tone(light ? 0.44 : 0.48, ink.cliff), 0.6);
      });
      target(g, 200, 0, 0);
      pine(g, right(1218), foot(right(1218)), 1.7);
      pine(g, right(1432), foot(right(1432)), 1.9);
      figure(g, right(1238), foot(right(1238)), 1, ink.cloth, "stand", 0.6);
      // A row of lanterns, and somebody asleep on the ridge of the roof.
      const [a, b] = [right(1226), right(1340)];
      g.strokeStyle = line;
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(a, -56);
      g.quadraticCurveTo((a + b) / 2, -44, b, -62);
      g.stroke();
      for (let i = 1; i < 6; i++) {
        const u = i / 6;
        lantern(g, a + (b - a) * u, -56 * (1 - u) ** 2 - 88 * u * (1 - u) - 62 * u * u + 2.4, 0.86, true);
      }
      at(g, right(1296), foot(right(1296)) - 42, 0.7, () => {
        form(g, "M-13 0C-13-6 6-7 10-3L10 0Z", wash(ink.cloth, 0.86), 0.6);
        disc(g, -15, -3.6, 4.6, wash(ink.cloth, 0.86), 0.6);
        plate(g, -19, -5, 6, 2.4, 1.2, skin, 0.35);
        draw(g, "M-17.6-3.8l1.8 0", 0.6);
        label(g, "sleep(8h)", -8, -13, 4.6);
      });
      scroll(g, right(1168), 0.2, 0);
      if (field) at(g, field.x + field.w - 24, field.y + 0.6, 1, () => {
        for (const [dx, h] of [[-7, 13], [-2, 17], [4, 12]]) cane(g, dx, 0, h, dx * 0.4);
        star(g, 13, -2, 3.6, 0.5);
      });
    },
    bars: (g, bar) => {
      // A tall day has a small roof.
      const x = bar.x + bar.w / 2;
      const r = bar.w / 2 + 3.6;
      form(g, `M${x - r} ${bar.y + 0.8}C${x - r * 0.5} ${bar.y} ${x - r * 0.4} ${bar.y - 3} ${x - r * 0.3} ${bar.y - 5.4}L${x + r * 0.3} ${bar.y - 5.4}C${x + r * 0.4} ${bar.y - 3} ${x + r * 0.5} ${bar.y} ${x + r} ${bar.y + 0.8}L${x + r - 0.8} ${bar.y - 1.6}Q${x} ${bar.y + 3} ${x - r + 0.8} ${bar.y - 1.6}Z`, tone(light ? 0.7 : 0.6, ink.roof), 0.5);
      plate(g, x - r * 0.36, bar.y - 6.6, r * 0.72, 1.6, 0.4, tone(light ? 0.84 : 0.7, ink.roof), 0.4);
    },
    air: {
      count: 14, rounds: 1, rises: false,
      draw: (g, x, y, i, size, turn) => at(g, x + Math.sin(turn * TAU * 4 + i) * 8, y, 0.7 + size * 0.4, () => form(g, "M-6 0C-2-2.4 3-2 7 0C3 1.4-2 1.4-6 0Z", tone(light ? 0.46 : 0.42, i % 3 ? ink.bamboo : ink.gold), 0.3), Math.sin(turn * TAU * 5 + i * 2) * 1.2),
    },
  });
};
