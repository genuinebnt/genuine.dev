import { ownOf } from "../../themeOptions";
import { timeNow, type Hands } from "../clock";
import { kit, type Kit } from "../kit";
import { TAU, haze, type Look, type Pen, type Rgb } from "../look";
import { EVENING_LAMP } from "../twilight";

export const BRASS: Rgb = [190, 156, 94];
export const VERDIGRIS: Rgb = [112, 160, 146];
export const SLATE: Rgb = [98, 116, 144];
export const ROSE: Rgb = [184, 124, 108];
export const ENAMEL: Rgb = [242, 234, 216];
export const STONE: Rgb = [196, 192, 184];
export const IRON: Rgb = [70, 80, 100];
export const WOOD: Rgb = [150, 118, 90];
export const RUBY: Rgb = [192, 72, 92];
/** Steel that was heated until it turned blue, as good hands and screws are. */
export const BLUED: Rgb = [66, 92, 152];
export const LAMP: Rgb = [255, 208, 132];
export const SERIF = "600 {} Georgia, serif";

const mix = (a: Rgb, b: Rgb, t: number): Rgb => a.map((v, i) => v + (b[i] - v) * t);
const css = (a: Rgb) => `rgb(${a.map(Math.round).join()})`;
/** A length as it is written in a path. */
export const n = (v: number) => v.toFixed(2);

/** What the clocks of the town show: the reader's own time, so none of them is wrong, or ten past ten where the owner wants that. */
const TEN_PAST_TEN = { hour: ((10 + 1 / 6) / 12) * TAU, minute: TAU / 6 };
export const townTime = (look: Look): Hands => ({ ...timeNow(), ...(ownOf("clockwork", look).time === "ten_past_ten" ? TEN_PAST_TEN : null) });
/** Seconds that jump from one to the next, as a hand held by an escapement does. */
export const ticking = (seconds: number) => Math.floor(seconds) + Math.min(1, (seconds % 1) * 9);

/** The pens of the town at four distances, and the small things that everything in it is made of. */
export function clockThings(look: Look) {
  const { light, hour, isLit } = look;
  const pick = <T>(day: T, night: T): T => (light ? day : night);
  const AIR: Rgb = pick([214, 223, 232], [29, 37, 55]);
  /** A colour `away` from here: 0 is this side of the street, 1 is lost in the air. */
  const hue = (colour: Rgb, away = 0, shade = 0) => {
    const own = light ? mix(mix(colour, [255, 255, 255], 0.12), [70, 84, 116], shade) : mix(colour.map((v, i) => v * [0.42, 0.43, 0.48][i]), [6, 8, 14], shade * 1.3);
    return css(mix(own, AIR, away));
  };
  const pens = (away: number) => kit(look, mix(pick([44, 54, 78], [120, 130, 158]), AIR, away));
  const [near, mid, back, distant] = [pens(0), pens(0.3), pens(0.56), pens(0.76)];
  /** A window with somebody at home. */
  const lit = (k = 1) => css(mix([40, 34, 34], [255, 214, 146], k));
  /** The glass of a window: by day, by night with its lamp on, and at dusk before its own turn comes. */
  const glass = (place: number, day: string, night: string, away = 0) => {
    if (isLit(place)) return light ? css(mix([255, 200, 100], AIR, away * 0.75)) : night;
    return light ? day : hue(SLATE, away, 0.5);
  };
  /** What is made of metal keeps a shine by lamplight. */
  const metal = {
    brass: pick(hue(BRASS), "rgb(204,160,90)"),
    deep: pick(hue(BRASS, 0, 0.24), "rgb(142,106,62)"),
    steel: pick("rgb(176,186,200)", "rgb(140,146,162)"),
    blued: pick(hue(BLUED, 0, 0.04), "rgb(92,118,186)"),
    ruby: pick(hue(RUBY), "rgb(206,82,102)"),
    enamel: pick("rgb(253,252,248)", "rgb(236,224,198)"),
    ink: pick("rgb(66,76,102)", "rgb(48,46,58)"),
  };
  /** Lamplight without an edge, from the lamp at `place`. */
  const shine = (g: Pen, x: number, y: number, R: number, alpha: number, place = x) => {
    if (!isLit(place)) return;
    const [colour, strength] = light ? [EVENING_LAMP, Math.min(0.85, alpha * 1.5)] : [LAMP, alpha];
    const G = g.createRadialGradient(x, y, 0, x, y, R);
    for (let i = 0; i <= 8; i++) G.addColorStop(i / 8, `rgba(${colour},${(strength * (1 - i / 8) ** 2.1).toFixed(4)})`);
    g.fillStyle = G;
    g.fillRect(x - R, y - R, R * 2, R * 2);
  };

  // ── Wheels ──
  const outlines = new Map<string, Path2D>();
  /** The outline of a wheel round 0, 0, open between its arms. `m` is its size for each tooth: wheels that share it fit together. */
  const wheelPath = (teeth: number, m: number, arms: number) => {
    const key = `${teeth}/${m}/${arms}`;
    const known = outlines.get(key);
    if (known) return known;
    const r = (m * teeth) / 2;
    const point = (a: number, R: number, off = 0) => `${n(Math.cos(a) * R - Math.sin(a) * off)} ${n(Math.sin(a) * R + Math.cos(a) * off)}`;
    let d = "";
    for (let i = 0; i < teeth; i++) for (const [u, R] of [[-0.3, r - m * 1.15], [-0.23, r], [-0.12, r + m * 0.9], [0.12, r + m * 0.9], [0.23, r], [0.3, r - m * 1.15]]) d += `${d ? "L" : "M"}${point(((i + u) / teeth) * TAU, R)}`;
    d += "Z";
    const [hub, rim, thick] = [Math.max(2.2 * m, r * 0.2), r - Math.max(m * 2.6, r * 0.14), Math.max(m * 1.5, r * 0.1)];
    for (let i = 0; i < arms; i++) {
      const [a, b] = [(i / arms) * TAU, ((i + 1) / arms) * TAU];
      d += `M${point(a, hub, thick * 0.7)}L${point(a, rim, thick * 0.45)}A${n(rim)} ${n(rim)} 0 0 1 ${point(b, rim, -thick * 0.45)}L${point(b, hub, -thick * 0.7)}A${n(hub)} ${n(hub)} 0 0 0 ${point(a, hub, thick * 0.7)}Z`;
    }
    const path = new Path2D(d);
    outlines.set(key, path);
    return path;
  };
  const wheel = (g: Pen, k: Kit, x: number, y: number, { teeth, m, arms = 0, turn = 0, colour = metal.brass, width = 0.45 }: { teeth: number; m: number; arms?: number; turn?: number; colour?: string; width?: number }) =>
    k.at(g, x, y, 1, () => {
      const path = wheelPath(teeth, m, arms);
      g.fillStyle = colour;
      g.fill(path, "evenodd");
      g.strokeStyle = k.line;
      g.lineWidth = width;
      g.stroke(path);
      if (!arms) return;
      const r = (m * teeth) / 2;
      g.beginPath();
      g.arc(0, 0, r - Math.max(m * 2.6, r * 0.14) * 0.66, 0, TAU);
      g.strokeStyle = metal.deep;
      g.stroke();
    }, turn);
  /** The turn of a wheel with `other` teeth that stands in the direction `way` from one at `turn`: its teeth are in the other's gaps, however far both have gone. */
  const meshed = (turn: number, teeth: number, way: number, other: number) => way + Math.PI + ((way - turn) * teeth) / other - Math.PI / other;
  /** Where an axle turns: a ruby, set in brass. */
  const jewel = (g: Pen, k: Kit, x: number, y: number, r: number, ruby = metal.ruby) => {
    k.disc(g, x, y, r, metal.brass, Math.min(0.4, r * 0.2));
    k.disc(g, x, y, r * 0.66, ruby, 0);
    k.disc(g, x - r * 0.2, y - r * 0.22, r * 0.18, "rgba(255,255,255,.75)", 0);
  };
  const screw = (g: Pen, k: Kit, x: number, y: number, r: number, turn = 0.5) => {
    k.disc(g, x, y, r, metal.blued, Math.min(0.4, r * 0.24));
    k.at(g, x, y, r, () => k.draw(g, "M-.7 0L.7 0", 0.32, pick("rgba(255,255,255,.75)", "rgba(220,230,255,.6)")), turn);
  };
  /** The key that winds things: its foot is at 0, 0. `turn` shows it from the side as it goes round. */
  const windingKey = (g: Pen, k: Kit, x: number, y: number, s: number, turn = 0) =>
    k.at(g, x, y, s, () => {
      k.plate(g, -0.9, -5.4, 1.8, 5.4, 0.3, metal.steel, 0.4);
      g.scale(Math.max(0.16, Math.abs(Math.cos(turn))), 1);
      const bow = new Path2D("M0-4.8C-1.6-3.6-6.8-3.4-6.8-7.6C-6.8-11.8-1.6-11.6 0-10.2C1.6-11.6 6.8-11.8 6.8-7.6C6.8-3.4 1.6-3.6 0-4.8ZM-3.9-9.4C-2.9-9.4-2-8.6-2-7.6C-2-6.6-2.9-5.8-3.9-5.8C-4.9-5.8-5.2-6.6-5.2-7.6C-5.2-8.6-4.9-9.4-3.9-9.4ZM3.9-9.4C4.9-9.4 5.2-8.6 5.2-7.6C5.2-6.6 4.9-5.8 3.9-5.8C2.9-5.8 2-6.6 2-7.6C2-8.6 2.9-9.4 3.9-9.4Z");
      g.fillStyle = metal.brass;
      g.fill(bow, "evenodd");
      g.strokeStyle = k.line;
      g.lineWidth = 0.5;
      g.stroke(bow);
    });

  // ── Dials ──
  /** One hand of length 1, with a long leaf near its tip. */
  const HAND = "M-.036 .2L-.026-.56C-.09-.68-.062-.84 0-1C.062-.84 .09-.68 .026-.56L.036 .2Z";
  const hands = (g: Pen, k: Kit, x: number, y: number, r: number, colour = metal.blued) => {
    const { hour, minute } = townTime(look);
    g.fillStyle = colour;
    for (const [turn, length, wide] of [[hour, 0.58, 1.7], [minute, 0.86, 1]]) {
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.scale(r * length * wide, r * length);
      k.form(g, HAND, colour, 0);
      g.restore();
    }
    k.disc(g, x, y, r * 0.055, colour, 0);
    k.disc(g, x, y, r * 0.025, metal.brass, 0);
  };
  /** A clock small enough that two strokes are its hands. */
  const smallClock = (g: Pen, k: Kit, x: number, y: number, r: number, rim: string) => {
    k.disc(g, x, y, r, rim, 0.35);
    k.disc(g, x, y, r * 0.78, metal.enamel, 0.25);
    const { hour, minute } = townTime(look);
    g.beginPath();
    g.moveTo(x + Math.sin(hour) * r * 0.42, y - Math.cos(hour) * r * 0.42);
    g.lineTo(x, y);
    g.lineTo(x + Math.sin(minute) * r * 0.64, y - Math.cos(minute) * r * 0.64);
    g.strokeStyle = metal.ink;
    g.lineWidth = Math.max(0.45, r * 0.09);
    g.stroke();
  };
  /** A round dial with bars for its hours; its hands are drawn by `hands`. */
  const barDial = (g: Pen, k: Kit, x: number, y: number, r: number, rim: string) => {
    k.disc(g, x, y, r * 1.14, rim, Math.min(0.6, r * 0.06));
    k.disc(g, x, y, r, metal.enamel, Math.min(0.4, r * 0.04));
    k.at(g, x, y, r, () => {
      for (let i = 0; i < 12; i++) k.at(g, 0, 0, 1, () => k.draw(g, i % 3 ? "M0-.9L0-.78" : "M0-.9L0-.68", 0.07, metal.ink), (i / 12) * TAU);
    });
  };

  // ── What stands in the street, fifteen pixels to a metre ──
  /** The street lamp, 65 high. `on` is how bright its flame is. */
  const streetLamp = (g: Pen, k: Kit, x: number, y: number, s: number, { on = 1, away = 0, wide = 44 }: { on?: number; away?: number; wide?: number } = {}) =>
    k.at(g, x, y, s, () => {
      const iron = hue(IRON, away);
      const burns = isLit(x);
      shine(g, 0, -53, wide, 0.55 * on * (1 - away), x);
      k.plate(g, -3.2, -2.4, 6.4, 2.4, 0.4, iron, 0.45);
      k.form(g, "M-2.4-2.4L-1.7-12L1.7-12L2.4-2.4Z", iron, 0.45);
      k.plate(g, -2.3, -13.4, 4.6, 1.6, 0.6, hue(BRASS, away), 0.4);
      k.form(g, "M-1.1-13.4L-0.8-46L0.8-46L1.1-13.4Z", iron, 0.4);
      k.draw(g, "M-5-43.4L5-43.4", 0.9, iron);
      for (const dx of [-5, 5]) k.disc(g, dx, -43.4, 0.8, hue(BRASS, away), 0);
      k.plate(g, -2.2, -47.4, 4.4, 1.5, 0.4, iron, 0.4);
      k.form(g, "M-2.6-47.4L-4.4-57.6L4.4-57.6L2.6-47.4Z", light ? (burns ? "#ffd27a" : "rgba(238,245,249,.9)") : on && burns ? css(mix([60, 50, 44], [255, 226, 166], on * (1 - away * 0.6))) : "rgb(40,48,64)", 0.5);
      k.draw(g, "M-1-47.4L-1.7-57.6M1-47.4L1.7-57.6", 0.3);
      if (light && !burns) k.draw(g, "M0-48l0 2.6", 0.6, metal.brass);
      else if (on && burns) k.disc(g, 0, -51.4, 1, "#fffbe8", 0, 2.4);
      k.form(g, "M-5.4-57.4L-2-61.4L2-61.4L5.4-57.4Z", hue(VERDIGRIS, away, 0.1), 0.45);
      k.disc(g, 0, -62.6, 1.2, hue(BRASS, away), 0.35);
    });
  /** A clock on a post, 62 high, as a street has them. */
  const postClock = (g: Pen, k: Kit, s = 1) =>
    k.at(g, 0, 0, s, () => {
      shine(g, 0, -47, 34, 0.4);
      const iron = hue(IRON);
      k.form(g, "M-5 0L-4.4-3L-2.6-4.4L-1.8-14L1.8-14L2.6-4.4L4.4-3L5 0Z", iron, 0.5);
      k.plate(g, -2.6, -15.4, 5.2, 1.8, 0.7, metal.brass, 0.4);
      k.plate(g, -1.1, -35, 2.2, 19.6, 0.3, iron, 0.45);
      k.form(g, "M-6-34.6C-3-34.6-1.6-33-1.2-30L1.2-30C1.6-33 3-34.6 6-34.6Z", iron, 0.45);
      barDial(g, k, 0, -47, 11, iron);
      hands(g, k, 0, -47, 11);
      k.plate(g, -1.6, -62, 3.2, 2.6, 0.5, metal.brass, 0.4);
    });
  /** A dandelion gone to seed, which children call a clock: one breath for each hour. */
  const seedHead = (g: Pen, x: number, y: number, h: number, lean = 0) => {
    const stem = pick("rgb(134,164,128)", "rgb(74,96,82)");
    near.draw(g, `M${n(x)} ${n(y)}q0 ${n(-h * 0.6)} ${n(lean)} ${n(-h)}`, 0.8, stem);
    near.draw(g, `M${n(x)} ${n(y)}q-3-.6-4.6-3.2q3.4 .4 4.6 3.2q2-2.6 4.2-2.8q-1.4 2.4-4.2 2.8`, 0.7, stem);
    const [top, r] = [y - h, Math.min(3.6, h * 0.34)];
    for (let i = 0; i < 11; i++) near.at(g, x + lean, top, r, () => {
      near.draw(g, "M0-.2L0-1M-.22-1.08L0-.84L.22-1.08", 0.13, pick("rgb(146,158,178)", "rgb(178,188,210)"));
    }, (i / 11) * TAU);
    near.disc(g, x + lean, top, r * 0.24, pick("rgb(128,120,100)", "rgb(150,140,120)"), 0);
  };
  /** One of its seeds on the way. */
  const seed = (g: Pen, x: number, y: number, s: number, turn: number) =>
    near.at(g, x, y, s, () => {
      const thread = pick("rgb(136,150,174)", "rgb(170,182,208)");
      near.draw(g, "M0 5L0-1M0-1L-3.8-4.4M0-1L-2-5.4M0-1L0-5.8M0-1L2-5.4M0-1L3.8-4.4", 0.5, thread);
      near.draw(g, "M0 5L0 7.4", 1.2, pick("rgb(128,112,92)", "rgb(158,140,116)"));
    }, turn);
  const mist = (g: Pen, x: number, y: number, a: number, b: number, alpha: number) => haze(g, x, y, a, b, 0, pick("rgb(238,243,247)", "rgb(30,39,59)"), alpha);

  return { light, hour, isLit, pick, hue, near, mid, back, distant, lit, glass, metal, shine, wheel, meshed, jewel, screw, windingKey, hands, smallClock, barDial, streetLamp, postClock, seedHead, seed, mist };
}
export type ClockThings = ReturnType<typeof clockThings>;
