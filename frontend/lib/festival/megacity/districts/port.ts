import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { HIGH, RIGHT } from "../../vista";
import type { Town } from "../town";
import type { District } from "./district";

/** The lift to orbit: where its line leaves the tower at its foot, which is wider than the picture. */
const LIFT = { x: 178, top: -97 };
/** The pads, from the nearest to the farthest: where each is, how large things are there, and how far up the plain. */
const PADS = [[40, 0.84, -2], [-46, 0.5, -5.4], [-84, 0.31, -7.6], [-108, 0.2, -8.8]] as const;
/** Where the far one takes off, and the runway beside it. */
const LAUNCH = -143;
const RUNWAY = { from: -330, to: -170 };

/** Series: the space port in the desert behind the city. Its lift goes up to orbit, one stage after the other, as a series does. */
export function portDistrict(town: Town): District {
  const { look, light, ink, pick, c, box, shine, people, pens, tone, afar, homes } = town;
  const { isLit } = look;
  const { form, draw, disc, plate, at, lamp, label } = pens;
  const { somebody } = people;
  const white = c(ink.cloth, 0.96, 0.78);
  const grey = c(ink.steel, 0.9, 0.42);
  const deep = c(ink.line, 0.7, 0.16);
  const steelLine = c(ink.steel, 0.95, 0.6);

  const land = (g: Pen, from: number) => {
    // Three chains of hills, each nearer to the colour of the air.
    for (const [base, high, k, step] of [[-13, 26, 0.26, 0.017], [-11, 17, 0.42, 0.027], [-8, 9, 0.6, 0.041]] as const) {
      g.fillStyle = tone(pick(k + 0.1, k * 0.72), pick(k < 0.3 ? [168, 178, 206] : k < 0.5 ? [206, 176, 172] : [216, 168, 132], [104, 62, 84]));
      g.beginPath();
      g.moveTo(from, 0);
      for (let x = Math.floor(from / 7) * 7; x <= RIGHT; x += 7) g.lineTo(x, base - high * (0.3 + 0.4 * Math.abs(Math.sin(x * step + base)) + 0.22 * Math.sin(x * step * 2.7) ** 2 + 0.08 * Math.sin(x * step * 9)));
      g.lineTo(RIGHT, 0);
      g.fill();
    }
    const G = g.createLinearGradient(0, -10, 0, 2);
    G.addColorStop(0, tone(pick(0.5, 0.42), ink.sand));
    G.addColorStop(1, tone(pick(0.82, 0.3), ink.sand));
    g.fillStyle = G;
    g.fillRect(from, -10, RIGHT - from, 12);
    box(g, LAUNCH - 5, -9.4, 10, 1.4, c(ink.steel, 0.8, 0.4));
    // The road out to the pads, and the runway, seen from its side.
    form(g, "M-150-9.2L-108-8.2L-40-4L40 0L230 1L230 2L10 2L-70-3.4L-116-8Z", c(ink.steel, 0.4, 0.26), 0);
    const { from: a, to: b } = RUNWAY;
    form(g, `M${a - 6}-1.6L${b + 8}-1.6L${b} -5L${a + 2}-5Z`, c(ink.steel, 0.62, 0.24), 0);
    for (let x = a + 8; x < b - 10; x += 14) box(g, x, -3.6, 7, 0.6, c(ink.cloth, 0.8, 0.6));
    for (let x = a; x <= b; x += 16) lamp(g, x, -5.6, 0.8, x < a + 20 || x > b - 20 ? ink.red : ink.sign, light ? 0.8 : 1, 6);
  };
  /** What else flies from here. All of it is as large as the rockets beside it: a plane that goes up on its tail, one that lands on legs, and one nobody may see yet. */
  const CRAFT: ((g: Pen) => void)[] = [
    (g) => rocket(g, 1),
    (g) => {
      const G = g.createLinearGradient(-12, 0, 6, 0);
      G.addColorStop(0, c(pick([226, 140, 78], [214, 128, 78]), 0.95, 0.66));
      G.addColorStop(1, c(pick([176, 92, 52], [120, 66, 48]), 0.95, 0.5));
      form(g, "M-13 0L-13-60C-13-74-8-82-4-86C0-82 5-74 5-60L5 0Z", G, 0.6);
      for (const y of [-58, -40, -20]) box(g, -13, y, 18, 0.8, c(ink.line, 0.5, 0.2));
      form(g, "M4-3L4-54C4-63 9-68 12-70C16-65 17-58 17-50L17-14L27-6L27-1L17-3Z", white, 0.6);
      form(g, "M4-3L4-54C4-60 6-64 8-66C7-60 7-56 7-50L7-3Z", c(ink.line, 0.86, 0.14), 0);
      form(g, "M17-14L17-26L27-10L27-6Z", white, 0.5);
      form(g, "M11.4-64C13.4-63.4 14.8-60 15.2-57.4L11-57.4Z", light ? c(ink.cyan, 0.9) : shine(ink.lamp, 0.95), 0.4);
      box(g, 9, -42, 7, 3, c(ink.red, 0.9, 0.8));
    },
    (g) => {
      draw(g, "M-13-20L-25 0M13-20L25 0M-11-12L-25 0M11-12L25 0M-29 0L-21 0M21 0L29 0", 1.8, steelLine);
      form(g, "M-17-10L-17-26L-11-32L11-32L17-26L17-10L11-6L-11-6Z", c(ink.sign, 0.9, 0.66), 0.7);
      draw(g, "M-17-18L17-18M-6-32L-8-6M6-32L8-6", 0.5);
      form(g, "M-13-32C-16-44-10-54 0-54C10-54 16-44 13-32Z", white, 0.7);
      for (const x of [-6, 6]) form(g, `M${x - 3.6}-39L${x + 3.6}-39L${x + 2}-46L${x - 2}-46Z`, light ? c(ink.cyan, 0.9) : shine(ink.lamp, 0.95), 0.5);
      form(g, "M-6-6L-9 0L9 0L6-6Z", deep, 0.5);
      draw(g, "M20-6L17-14M4-54L8-62M4-62Q8-58 13-62", 1);
      lamp(g, -2, -56, 1.4, ink.red, 1, 12);
    },
    (g) => {
      const sheet = g.createLinearGradient(-12, 0, 12, 0);
      sheet.addColorStop(0, c(pick([146, 172, 150], [96, 120, 110]), 0.96, 0.7));
      sheet.addColorStop(1, c(pick([92, 120, 104], [56, 74, 72]), 0.96, 0.6));
      form(g, "M-15 0C-12-20-12-44-9-62C-8-74-3-84 0-85C3-84 8-74 9-62C12-44 12-20 15 0Z", sheet, 0.7);
      draw(g, "M-9.4-60Q0-55 9.4-60M-11.4-36Q0-31 11.4-36M-13-12Q0-7 13-12", 1, c(ink.cloth, 0.95, 0.6));
      draw(g, "M-2-82C-5-60-4-30-7 0M3-80C5-54 4-30 7 0", 0.6);
    },
  ];
  /** The tower at the foot of the lift, as high as a mountain: terraces with thousands of windows, and lorries at its gates as small as ants. */
  const anchor = (g: Pen) => {
    const { x, top } = LIFT;
    const q = seeded(5);
    for (const [half, foot, head, narrow] of [[150, 2, -19, 136], [122, -19, -41, 102], [90, -41, -62, 68], [56, -62, -80, 34], [24, -80, -92, 10], [8, -92, top, 3]]) {
      const G = g.createLinearGradient(x - half, 0, x + half * 0.7, 0);
      G.addColorStop(0, c(ink.cloth, 0.97, 0.56));
      G.addColorStop(0.5, c(ink.steel, 0.58, 0.42));
      G.addColorStop(1, c(ink.steel, 0.95, 0.24));
      form(g, `M${x - half} ${foot}L${x - narrow} ${head}L${x + narrow} ${head}L${x + half} ${foot}Z`, G, 0);
      // Its floors are too many to count, and its windows only dust.
      for (let y = foot - 3; y > head + 2; y -= 2.2) {
        const wide = half - ((foot - y) / (foot - head)) * (half - narrow) - 2;
        const zone = Math.sin(y * 0.7 + half);
        for (let u = -wide; u < Math.min(wide, RIGHT - x); u += 2.1) {
          const chance = q();
          if (chance > 0.62 + zone * 0.16) continue;
          box(g, x + u, y, 1.1, 1, chance < 0.36 && isLit(Math.round(u + y)) ? shine(light ? [255, 206, 118] : chance < 0.3 ? ink.lamp : ink.cyan, light ? 0.9 : 0.4 + q() * 0.6) : shine(ink.line, light ? 0.24 : 0.09));
        }
      }
      const under = g.createLinearGradient(0, head, 0, head + 7);
      under.addColorStop(0, shine([20, 28, 56], pick(0.22, 0.4)));
      under.addColorStop(1, shine([20, 28, 56], 0));
      g.fillStyle = under;
      g.fillRect(x - narrow, head, narrow * 2, 7);
      // Every terrace is a park with a rail.
      box(g, x - narrow - 2, head - 0.9, narrow * 2 + 4, 1.3, white);
      if (narrow > 30) for (let u = -narrow + 2; u < Math.min(narrow, RIGHT - x); u += 3 + q() * 5) disc(g, x + u, head - 1.6, 0.9 + q() * 0.7, c(ink.green, 0.66, 0.4), 0);
      if (!light && narrow > 5) for (const side of [-1, 1]) lamp(g, x + side * (narrow + 1.4), head - 1.4, 0.8, ink.red, 1, 7);
    }
    // One street goes straight up through all of it.
    form(g, `M${x - 8} 2L${x - 1.2}-80L${x + 1.2}-80L${x + 8} 2Z`, light ? "rgba(255,250,236,.85)" : shine(ink.lamp, 0.5), 0);
    for (let y = -4; y > -78; y -= 3.4) box(g, x - 7, y, 14, 0.5, shine(ink.line, 0.24));
    // The air is thick at its foot.
    afar.haze(g, x - 150, RIGHT, -26, 2, pick(0.62, 0.8), pick([232, 208, 178], ink.smog));
    const line = g.createLinearGradient(0, -HIGH, 0, top);
    line.addColorStop(0, light ? c(ink.steel, 0.6) : "rgba(220,236,255,.5)");
    line.addColorStop(1, light ? c(ink.steel, 0.95) : "rgba(255,232,206,.95)");
    draw(g, `M${x - 1.5} ${-HIGH - 4}L${x - 1.5} ${top}M${x + 1.5} ${-HIGH - 4}L${x + 1.5} ${top}`, 0.7, line);
  };
  const rocket = (g: Pen, s: number) => {
    g.save();
    g.scale(s, s);
    for (const side of [-1, 1]) form(g, `M${side * 6}-8L${side * 12} 0L${side * 6} 0Z`, c(ink.red, 0.9, 0.7), 0.45);
    const G = g.createLinearGradient(-7, 0, 7, 0);
    G.addColorStop(0, white);
    G.addColorStop(0.5, c(ink.cloth, 0.9, 0.7));
    G.addColorStop(1, c(ink.steel, 0.7, 0.4));
    form(g, "M-6.6 0L-6.6-58C-6.6-72-3-80 0-84C3-80 6.6-72 6.6-58L6.6 0Z", G, 0.6);
    form(g, "M-4-73.6C-2.6-79 0-84 0-84C0-84 2.6-79 4-73.6Z", c(ink.red, 0.9, 0.8), 0.4);
    box(g, -6.6, -46, 13.2, 1.4, c(ink.red, 0.9, 0.8));
    box(g, -6.6, -20, 13.2, 4, c(ink.line, 0.8, 0.14));
    for (const y of [-64, -56]) disc(g, 0, y, 1.8, light ? c(ink.cyan, 0.9) : shine(ink.lamp, 0.95), 0.5);
    label(g, "II", 0, -33, 9, c(ink.line, 0.86, 0.14), "800 {} ui-sans-serif, system-ui, sans-serif");
    for (const x of [-3.6, 0, 3.6]) form(g, `M${x - 1.4} 0L${x + 1.4} 0L${x + 2} 3L${x - 2} 3Z`, deep, 0.3);
    g.restore();
  };
  /** The steel tower beside it, with a lift and arms that hold it. */
  const gantry = (g: Pen, x: number) => {
    let d = `M${x - 6} 0L${x - 6}-92M${x + 6} 0L${x + 6}-92`;
    for (let y = 0; y > -92; y -= 11.5) d += `M${x - 6} ${y}L${x + 6} ${y - 11.5}M${x + 6} ${y}L${x - 6} ${y - 11.5}M${x - 6} ${y - 11.5}L${x + 6} ${y - 11.5}`;
    draw(g, d, 0.7, c(ink.red, 0.8, 0.62));
    for (const y of [-80, -52, -26]) box(g, x + 6, y, 12, 1.6, c(ink.red, 0.8, 0.62));
    draw(g, `M${x}-92L${x}-101`, 0.8);
    lamp(g, x, -101, 1.2, ink.red, 1, 12);
  };
  const dish = (g: Pen, x: number, s: number, turn: number) => at(g, x, 0, s, () => {
    form(g, "M-7 0L-3-10L3-10L7 0Z", grey, 0.5);
    at(g, 0, -13, 1, () => {
      form(g, "M-13-3C-12 7 12 7 13-3C6 0-6 0-13-3Z", white, 0.6);
      draw(g, "M-7 0L0-10L7 0M0 1L0-10", 0.5);
      disc(g, 0, -10.6, 1.2, c(ink.red, 0.9, 0.9), 0.3);
    }, turn);
  });
  const hangar = (g: Pen, x: number, w: number, h: number) => {
    form(g, `M${x} 0L${x} ${-h * 0.4}C${x} ${-h * 1.2} ${x + w} ${-h * 1.2} ${x + w} ${-h * 0.4}L${x + w} 0Z`, c(ink.steel, 0.7, 0.34), 0.5);
    form(g, `M${x + w * 0.16} 0L${x + w * 0.16} ${-h * 0.36}C${x + w * 0.16} ${-h * 0.94} ${x + w * 0.84} ${-h * 0.94} ${x + w * 0.84} ${-h * 0.36}L${x + w * 0.84} 0Z`, light ? c(ink.line, 0.6) : shine(ink.lamp, isLit(x) ? 0.7 : 0.1), 0.4);
    if (!light) glow(g, x + w / 2, -h * 0.2, w * 0.7, ink.lamp, 0.24);
  };
  const steam = (g: Pen, x: number, y: number, turn: number, wide: number) => {
    for (let i = 0; i < 9; i++) {
      const u = (turn + i / 9) % 1;
      const side = i % 2 ? 1 : -1;
      g.fillStyle = light ? `rgba(255,255,255,${0.85 * (1 - u)})` : `rgba(214,220,236,${0.3 * (1 - u)})`;
      g.beginPath();
      g.arc(x + side * (3 + u * wide), y - u * u * 11, 1.8 + u * 5, 0, TAU);
      g.fill();
    }
  };

  const beside: District["beside"] = {
    view: (g, from) => {
      afar.sky(g, from, RIGHT, ink.glare, -6);
      if (!light) {
        const q = seeded(31);
        for (let i = 0; i < 130; i++) {
          const [x, y, alpha] = [-890 + q() * 1120, -HIGH + q() ** 1.4 * 84, 0.2 + q() * 0.6];
          if (x > from) box(g, x, y, 0.9, 0.9, `rgba(226,234,255,${alpha})`);
        }
        // What a city as large as this does to a night sky: low, wide, and brightest behind the tower.
        g.save();
        g.beginPath();
        g.rect(from, -HIGH - 4, RIGHT - from, HIGH + 4);
        g.clip();
        g.translate(LIFT.x - 30, -10);
        g.scale(1, 0.3);
        glow(g, 0, 0, 250, ink.glare, 0.55);
        g.restore();
      }
      // The moon is up, and it is where some of these go.
      const [mx, my, r] = [100, -96, 12];
      disc(g, mx, my, r, light ? "rgba(255,255,255,.75)" : "rgb(222,218,206)", 0);
      for (const [dx, dy, size] of [[-4, -3, 2.7], [3, 2.4, 3.5], [-2.4, 5.6, 1.8], [5.6, -5, 1.6]]) disc(g, mx + dx, my + dy, size, light ? "rgba(168,192,218,.5)" : "rgb(188,184,174)", 0);
      land(g, from);
      anchor(g);
      for (const [x, s] of [[-400, 1.5], [-442, 1], [-770, 1.7], [-826, 1.1]]) if (x > from) dish(g, x, s, 0.5);
      for (const [x, w, h] of [[-173, 18, 7], [-370, 62, 26], [-590, 90, 34], [-498, 46, 20], [-710, 56, 24], [-930, 80, 30]]) if (x + w > from) at(g, 0, x === -173 ? -8 : 0, 1, () => hangar(g, x, w, h));
      for (const [i, [x, s, y]] of [...PADS.entries()].reverse()) at(g, x, y, s, () => {
        // The nearest one is held from the other side, so it stands free whatever part of the port a page has room for.
        at(g, 0, 0, s < 0.8 ? 1 : -1, () => gantry(g, -24));
        box(g, -17, -5, 34, 5, grey);
        if (s < 0.8) steam(g, 0, -3, 0.4, 18);
        at(g, 0, -6, 1, () => CRAFT[i](g));
        for (const dx of [-62, -47]) {
          disc(g, dx, -8, 7, white, 0.5);
          draw(g, `M${dx - 5}-3L${dx - 6} 0M${dx + 5}-3L${dx + 6} 0M${dx - 7}-8L${dx + 7}-8`, 0.7);
        }
      });
      // The road along the foot of the tower. By now nobody looks up any more.
      form(g, "M20-3.4L230-3.4L230 2L8 2Z", c(ink.steel, 0.5, 0.24), 0);
      draw(g, "M20-3.4L230-3.4", 0.7, c(ink.cloth, 0.95, 0.5));
      for (let x = 30; x < RIGHT; x += 9) box(g, x, -1, 4.6, 0.4, c(ink.cloth, 0.95, 0.5));
      const q = seeded(12);
      for (let i = 0; i < 9; i++) box(g, 122 + i * 11 + q() * 4, -3, 3.4, 1.8, c([ink.cloth, ink.red, ink.sign][i % 3], 0.9, 0.7));
      // Those who fly today are on their way, and somebody waves to them.
      for (const [i, x] of [80, 84.6, 90, 95].entries()) somebody(g, x, 0.6, -6, { coat: i % 2 ? ink.sign : ink.rust, hat: "helmet" }, { step: 0.7 });
      for (const [i, x] of [110, 113.4, 117].entries()) homes.person(g, x, 1, 5.4, [ink.cyan, ink.red, ink.violet][i], i === 1 ? -1.6 : 0);
      people.traveller(g, 163, 1.2, 8, { near: 1.8, far: 0.2 }, [-10, 0]);
    },
    moves: (g, t) => {
      const turn = t / 60;
      const [px, s] = PADS[0];
      at(g, px, -2, s, () => steam(g, 0, -3, turn * 9, 22));
      for (const [dx, start, way] of [[-1.5, 0.1, 1], [-1.5, 0.6, 1], [1.5, 0.35, -1]] as const) {
        const u = (((start + turn * 2 * way) % 1) + 1) % 1;
        const y = LIFT.top + 2 - u * (HIGH + LIFT.top + 6);
        if (!light) glow(g, LIFT.x + dx, y, 4.6, ink.sign, 0.6);
        plate(g, LIFT.x + dx - 1.1, y - 3, 2.2, 3.6, 0.8, light ? c(ink.red, 0.95) : "rgb(255,240,196)", 0.3);
      }
      // Behind the hills one takes off, once in a while.
      const paper = afar.adrift(turn, 0.5, [-160, -44], [60, -108]);
      g.globalAlpha = paper.seen;
      afar.lantern(g, paper.x, paper.y, 0.8);
      g.globalAlpha = 1;
      const u = (turn * 2 + 0.1) % 1;
      const y = -16 - smooth(u) * u * 210;
      if (y < -HIGH - 60) return;
      const trail = g.createLinearGradient(0, y, 0, -9.4);
      const smoke: Rgb = pick([255, 255, 255], [255, 206, 160]);
      trail.addColorStop(0, `rgba(${smoke},.95)`);
      trail.addColorStop(1, `rgba(${smoke},${light ? 0.5 : 0.06})`);
      form(g, `M${LAUNCH - 0.7} ${y}L${LAUNCH + 0.7} ${y}L${LAUNCH + 3.4}-9.4L${LAUNCH - 3.4}-9.4Z`, trail, 0);
      if (!light) glow(g, LAUNCH, y, 18, ink.glare, 0.8);
      disc(g, LAUNCH, y + 1.4, 1.3, light ? c(ink.glare, 0.95) : "#fff2cf", 0, 2.4);
      form(g, `M${LAUNCH - 1} ${y}L${LAUNCH - 1} ${y - 5}L${LAUNCH} ${y - 7.6}L${LAUNCH + 1} ${y - 5}L${LAUNCH + 1} ${y}Z`, white, 0.3);
    },
  };

  // ── On the cards of Series: people who go up, and what takes them ──
  const passenger = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // Early for the lift, on a suitcase with a label on it.
    plate(g, -14, -13, 24, 13, 2, c(ink.rust, 0.86, 0.72), 0.6);
    draw(g, "M-8-13L-8 0M4-13L4 0M-5-13C-5-16 1-16 1-13", 0.7);
    plate(g, -5.6, -9, 7, 4.4, 0.6, c(ink.sign, 0.95, 0.9), 0.35);
    const suit = c(ink.cloth, 0.98, 0.84);
    draw(g, "M-1-14.6L7.6-14L8.6-1.6", 6.6);
    draw(g, "M-1-14.6L7.6-14L8.6-1.6", 5.4, suit);
    form(g, "M5.6 0L5.8-3.4L11-3.4C13.4-3 13.8-1 13.6 0Z", c(ink.steel, 0.8, 0.5), 0.5);
    plate(g, -11.6, -29.6, 6, 13.6, 2, c(ink.steel, 0.8, 0.5), 0.5);
    form(g, "M-6.4-13C-7.6-20-7-26-4.6-28.6L4-28.6C6.6-26 6.6-19 5.4-13Z", suit, 0.6);
    plate(g, -2.4, -23.6, 6, 4.2, 0.8, c(ink.red, 0.9, 0.8), 0.35);
    const wave = on * (0.86 + Math.sin(since * 9) * 0.14);
    at(g, 0, -26, 1, () => {
      draw(g, "M0 0L3.4 6.4L10 7", 5);
      draw(g, "M0 0L3.4 6.4L10 7", 3.9, suit);
    }, -wave * 1.9);
    disc(g, 0, -35.4, 7.6, suit, 0.6);
    form(g, "M-1.6-39.8C3-41.4 7-39 7.2-35.4C7.2-31.6 3-29.8-1-31.4C-3-33.6-3-37.6-1.6-39.8Z", light ? c(ink.line, 0.8) : shine(ink.cyan, 0.7), 0.5);
    draw(g, "M1.4-38.4Q4.6-38 5.2-35.6", 1, "rgba(255,255,255,.8)");
  });
  const starter = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    plate(g, -13, -3, 26, 3, 0.6, grey, 0.5);
    draw(g, "M-13-3L-10-34M-13-14L-10.6-26M-10-34L-5-34", 1.4, c(ink.red, 0.85, 0.7));
    const up = on * 4;
    if (on > 0.02) {
      if (!light) glow(g, 0, -2, 20 * on, ink.glare, 0.9);
      // The ground stops the fire, so it goes off to both sides.
      const wide = (8 + Math.sin(since * 40) * 1.6) * on;
      form(g, `M-2.6 ${-3.6 - up}L2.6 ${-3.6 - up}Q3-3.4 ${wide.toFixed(1)}-3L-${wide.toFixed(1)}-3Q-3-3.4-2.6 ${-3.6 - up}Z`, `rgb(${ink.sign})`, 0);
      form(g, `M-1.4 ${-3.6 - up}L1.4 ${-3.6 - up}L2-3L-2-3Z`, "#fff6dc", 0);
      steam(g, 0, -1, since * 1.2, 17);
    }
    at(g, 0, -4 - up, 1, () => rocket(g, 0.42));
  });
  const departures = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    draw(g, "M-14 0L-14-12M14 0L14-12", 1.8, c(ink.steel, 0.95, 0.6));
    plate(g, -23, -39, 46, 28, 2, c(ink.line, 0.92, 0.12), 0.7);
    if (!light) glow(g, 0, -25, 30, ink.sign, 0.2);
    const flips = on > 0.3 && Math.floor(since * 3) % 2 === 0;
    for (const [i, [place, time, tint]] of ([["ORBIT", "12:00", ink.sign], ["MOON", "14:20", ink.cloth], ["MARS", flips ? "SOON" : "LATER", ink.red]] as const).entries()) {
      const y = -33.6 + i * 8.4;
      g.font = "700 6.2px ui-monospace, monospace";
      g.textBaseline = "middle";
      g.fillStyle = `rgb(${light && tint === ink.cloth ? [240, 238, 230] : tint})`;
      g.textAlign = "left";
      g.fillText(place, -20, y);
      g.textAlign = "right";
      g.fillText(time, 20.4, y);
    }
  });
  const lying: ((g: Pen) => void)[] = [
    (g) => {
      // The hose that fills them, with frost on its coupling.
      const hose = c(pick([90, 104, 130], [96, 116, 150]), 0.92, 0.62);
      draw(g, "M-27-1.4C-20-1.4-20-5.6-14-5.6C-8-5.6-9-1.4-3-1.4L10-1.4", 2.9);
      draw(g, "M-27-1.4C-20-1.4-20-5.6-14-5.6C-8-5.6-9-1.4-3-1.4L10-1.4", 2, hose);
      plate(g, 9, -3.8, 4, 4, 0.6, c(ink.red, 0.92, 0.8), 0.45);
      plate(g, 13, -4.8, 6, 5.6, 0.8, white, 0.5);
      plate(g, 19, -3.6, 5, 3.4, 0.4, grey, 0.45);
      for (const x of [14.8, 17]) draw(g, `M${x}-4.6L${x} .6`, 0.4);
    },
    // A helmet somebody has put down, and gloves.
    (g) => {
      disc(g, -4, -3.2, 4.2, white, 0.5, 3.6);
      form(g, "M-3-5.8C-.4-6 .6-4 .2-1.8L-4-1.2C-4.6-3-4.2-5-3-5.8Z", light ? c(ink.line, 0.8) : shine(ink.cyan, 0.7), 0.4);
      for (const x of [8, 15]) form(g, `M${x} 0C${x - 1}-2.4 ${x + 3}-3 ${x + 5}-1.6L${x + 5.6} 0Z`, c(ink.sign, 0.92, 0.8), 0.4);
    },
    (g) => {
      for (const [x, h] of [[-15, 5], [-4, 6.4], [8, 4.4], [17, 5.6]]) (plate(g, x - 4.4, -h, 8.8, h, 0.7, x === -4 ? c(ink.red, 0.86, 0.7) : c(ink.steel, 0.86, 0.5), 0.45), draw(g, `M${x - 4.4} ${-h * 0.5}L${x + 4.4} ${-h * 0.5}`, 0.5));
    },
  ];
  const satellite = (g: Pen, s: number, turn: number) => at(g, 0, 0, s, () => {
    for (const side of [-1, 1]) {
      form(g, `M${side * 4}-2.6L${side * 11}-2.6L${side * 11} 2.6L${side * 4} 2.6Z`, c(ink.cyan, 0.7, 0.6), 0.45);
      draw(g, `M${side * 7.4}-2.6L${side * 7.4} 2.6M${side * 2.4} 0L${side * 4} 0`, 0.45);
    }
    plate(g, -2.6, -3.6, 5.2, 7.2, 1, c(ink.sign, 0.9, 0.84), 0.5);
    draw(g, "M0 3.6L0 6", 0.6);
    lamp(g, 0, 6.4, 0.9, ink.red, 0.4 + 0.6 * Math.max(0, Math.sin(turn * TAU * 20)), 6);
  }, Math.sin(turn * TAU * 3) * 0.3);
  /** What people have lost up there, and what still goes round from the first days. */
  const lost: ((g: Pen, turn: number) => void)[] = [
    (g, turn) => satellite(g, 1, turn),
    (g, turn) => at(g, 0, 0, 1, () => {
      form(g, "M-4 7L-4.4-1.6L-8-3.6C-9.4-4.6-8.2-6.4-6.8-5.8L-3.6-4.4L-3.8-9C-3.6-10.6-1.8-10.6-1.6-9L-1.2-5L-.8-10C-.6-11.4 1.2-11.4 1.4-10L1.4-5L2.2-9.2C2.6-10.4 4.4-10.2 4.4-8.8L4.4 7Z", white, 0.55);
      plate(g, -4.8, 4, 9.8, 4, 1, c(ink.red, 0.9, 0.8), 0.45);
      draw(g, "M-2.6-1C-1 .4 1.6.4 3-1", 0.5);
    }, turn * TAU * 2),
    (g, turn) => at(g, 0, 0, 1, () => {
      form(g, "M-4.4 8L-4.4-7C-4.4-10.6 4.4-10.6 4.4-7L4.4 8C4.4 10.4-4.4 10.4-4.4 8Z", c(ink.rust, 0.9, 0.7), 0.55);
      box(g, -4.2, -3, 8.4, 1.2, white);
      box(g, -4.2, 3.6, 8.4, 1.2, white);
      form(g, "M-2.6 9.4L2.6 9.4L4 12L-4 12Z", deep, 0.4);
      draw(g, "M4.4-5L6.4-5L6.4 6L4.4 6", 0.6);
    }, -turn * TAU * 3),
    (g, turn) => at(g, 0, 0, 1, () => {
      draw(g, "M-2-2L-12-9M-2.4 0L-13-3M-2 2L-12 9M-2.4 1L-13 4", 0.6);
      const ball = g.createRadialGradient(0.4, -1.6, 0.4, 1, 0, 6);
      ball.addColorStop(0, light ? "#fff" : "rgb(232,240,250)");
      ball.addColorStop(1, c(ink.steel, 0.8, 0.56));
      disc(g, 1, 0, 4.6, "rgba(0,0,0,0)", 1);
      g.fillStyle = ball;
      g.beginPath();
      g.arc(1, 0, 4.6, 0, TAU);
      g.fill();
      draw(g, "M1-4.6C2.6-2 2.6 2 1 4.6", 0.4);
    }, Math.sin(turn * TAU * 2) * 0.2),
  ];
  return {
    beside,
    onPage: {
      things: [passenger, starter, departures],
      edge: (g, x, i, aside) => at(g, x + aside, 0.2, 1, () => lying[i % lying.length](g)),
      bar: (g, x, big, i) => at(g, x, 0.3, big ? 1 : 0.9, () => {
        if (i % 2 === 0) {
          // Everything has been checked but one thing.
          plate(g, -6, -15.4, 12, 15.4, 1.2, c(ink.rust, 0.86, 0.66), 0.55);
          box(g, -4.6, -13, 9.2, 11.6, c(ink.cloth, 0.99, 0.92));
          plate(g, -2.6, -16.4, 5.2, 3, 0.8, grey, 0.45);
          for (const [k, y] of [-10.6, -7.4, -4.2].entries()) {
            draw(g, `M-.6 ${y}L3.4 ${y}`, 0.8, c(ink.line, 0.6, 0.4));
            if (k < 2) draw(g, `M-3.6 ${y}L-2.8 ${y + 0.9}L-1.6 ${y - 1.1}`, 0.9, c(ink.green, 0.96, 0.8));
            else plate(g, -3.6, y - 1, 2, 2, 0.3, "rgba(0,0,0,0)", 0.45);
          }
          return;
        }
        // How long until the next one goes.
        draw(g, "M-5.6 0L-5.6-5M5.6 0L5.6-5", 1);
        plate(g, -10, -14, 20, 9.4, 1, deep, 0.5);
        label(g, "T-10", 0, -9.4, 6.6, light ? c(ink.cloth, 0.98) : `rgb(${ink.sign})`);
      }),
      drifts: (i, size) => ({ half: 14, sway: 7, draw: (g, turn) => at(g, 0, 0, 0.8 + size * 0.24, () => lost[i % lost.length](g, turn)) }),
    },
  };
}
