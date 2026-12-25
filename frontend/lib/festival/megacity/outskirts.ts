import { clear, comingFrom } from "../kit";
import { glow, seeded, smooth, type Pen } from "../look";
import { THIN, gathers, type WorldTools } from "../worldTools";
import type { smallCity } from "./small";
import type { Town } from "./town";

/** Where the city ends: the strip of it that is seen from far away, and the desert in which a page that is not there leaves its reader. */
export function megaOutskirts(town: Town, small: ReturnType<typeof smallCity>): Pick<WorldTools, "land" | "onward" | "lost"> {
  const { light, ink, pick, c, box, shine, people, pens } = town;
  const { form, draw, disc, plate, at, label } = pens;

  const land: WorldTools["land"] = (g, x, w, y, high) => at(g, x, y, 1, () => {
    const near = gathers(0.68, 0.24, 0.3);
    small.skyline(g, 6, w - 12, 7, (u) => high * 0.8 * smooth(u * 5) * smooth((1 - u) * 5), 0.4);
    small.skyline(g, 14, w - 28, 12, (u) => high * near(u) * smooth(u * 4) * smooth((1 - u) * 4), 0.86);
    const G = g.createLinearGradient(0, 0, w, 0);
    const street = c(ink.steel, 0.6, 0.4);
    const end = Math.min(THIN, w * 0.3) / w;
    for (const [u, colour] of [[0, clear(street)], [end, street], [1 - end, street], [1, clear(street)]] as const) G.addColorStop(u, colour);
    g.fillStyle = G;
    g.fillRect(0, -1, w, 1.6);
  });

  /** It has carried somebody as far as this, and will carry them no further. */
  const car = (g: Pen) => {
    form(g, "M-37-6C-38-14-34-17-25-18L-14-28C-12-29.6 8-29.6 11-28L20-19C32-18.6 37-15 37-6Z", c(ink.red, 0.88, 0.7), 0.7);
    form(g, "M-21-18L-12.4-26.4L-2-27L-2-18ZM1-18L1-27L9.6-26.4L17-18Z", light ? c(ink.steel, 0.4) : shine(ink.cloth, 0.24), 0.5);
    draw(g, "M-.6-18L-.6-7M-34-11L35-11", 0.5);
    // Its lid stands open, for all the good that does.
    form(g, "M21-18.6L27-34L33-31.6L36.6-16Z", c(ink.red, 0.76, 0.56), 0.6);
    form(g, "M21-18.4L36-16L36-13L22-14Z", c(ink.line, 0.9, 0.16), 0.4);
    for (const dx of [-22, 21]) {
      disc(g, dx, -6, 6.4, c(ink.line, 0.92, 0.18), 0.6);
      disc(g, dx, -6, 2.8, c(ink.cloth, 0.9, 0.6), 0.4);
    }
    plate(g, -39, -9.6, 3, 4, 0.8, `rgb(${ink.red})`, 0.35);
    for (const [dx, dy, r, k] of [[29, -36, 4, 0.8], [25, -43, 5.6, 0.56], [30, -52, 7.4, 0.36], [24, -63, 9, 0.2]]) disc(g, dx, dy, r, light ? `rgba(196,202,214,${k})` : `rgba(196,200,220,${k * 0.5})`, 0);
  };
  /** Whoever set it up here never came back for the coins. One of its buttons still has light, and it is not the one for water. */
  const machine = (g: Pen) => {
    if (!light) glow(g, -1, -17, 26, ink.cyan, 0.3);
    disc(g, 1, 0, 13, shine([10, 14, 30], 0.2), 0, 1.6);
    at(g, 0, 0, 1, () => {
      plate(g, -9.4, -30, 18.8, 30, 1.6, c(ink.red, 0.82, 0.6), 0.7);
      box(g, 6.6, -29, 2.2, 28.4, shine([10, 14, 30], 0.2));
      plate(g, -7.6, -26, 10.4, 17, 0.8, light ? c(ink.steel, 0.42) : shine(ink.cyan, 0.46), 0.45);
      // Two cans are left, on different shelves.
      for (const y of [-20.6, -15.2, -9.8]) box(g, -7, y, 9.2, 0.7, c(ink.line, 0.6, 0.3));
      for (const [x, y, tint] of [[-5.6, -24, ink.sign], [-0.6, -18.6, ink.green]] as const) plate(g, x, y, 2, 3.3, 0.5, c(tint, 0.9, 0.9), 0.3);
      for (const [i, y] of [-24, -21, -18, -15].entries()) box(g, 4.2, y, 2.2, 1.5, i === 2 ? (light ? c(ink.sign, 1) : "#ffe2ac") : c(ink.line, 0.7, 0.24));
      if (!light) glow(g, 5.3, -17.2, 5, ink.sign, 0.8);
      box(g, -6.4, -6.4, 9, 3.2, c(ink.line, 0.86, 0.12));
      // The sand is at its feet, and will have all of it one day.
      form(g, "M-15 1C-11-3-6-2.4-1-1.2C4-3 9-1.6 14 1Z", c(ink.sand, 0.66, 0.44), 0);
    }, 0.05);
  };
  const lost: WorldTools["lost"] = {
    deep: { phone: 40, wide: 74 },
    headroom: { phone: 56, empty: 88, lost: 250 },
    draw: (g, { w, h, ground: top, headroom, phone, number, besideNumber }, s) => {
      const from = phone ? 0 : w * 0.08;
      const y = top + (phone ? 8 : 16);
      const sky = top - headroom;
      const mid = phone ? w - 96 : Math.min(w - 300, besideNumber + 6);
      const comes = comingFrom(g, from, w * 0.26);
      // The city lies on the horizon, all of it, and none of it any help.
      const far = phone ? w * 0.42 : mid - 190;
      const wide = phone ? w * 0.5 : 330;
      // The sky over it is wide, and begins where the words end.
      const q = seeded(5);
      if (light) {
        // By day the heat over the sand holds the colour of it, and there are hills in it that somebody has cut flat.
        g.save();
        g.translate(far + wide * 0.4, y);
        g.scale(1, Math.min(0.3, (y - sky) / (wide * 1.5)));
        const heat = g.createRadialGradient(0, 0, 0, 0, 0, wide * 1.5);
        for (const [at, k] of [[0, 0.85], [0.4, 0.5], [1, 0]] as const) heat.addColorStop(at, shine([255, 206, 164], k));
        g.fillStyle = heat;
        g.fillRect(-wide * 1.5, -wide * 1.5, wide * 3, wide * 1.5);
        g.restore();
      }
      const mesas = [[far - wide * 0.9, 104, 25], [far - wide * 1.22, 46, 15], [far + wide * 1.4, 136, 34]] as const;
      for (const [x, long, high] of mesas) at(g, x, y + 1, s, () => {
        const G = g.createLinearGradient(0, -high, 0, 0);
        G.addColorStop(0, shine(ink.rust, pick(0.42, 0.34)));
        G.addColorStop(1, shine(ink.rust, pick(0.12, 0.2)));
        form(g, `M${-long / 2} 0L${-long * 0.36} ${-high * 0.62}L${-long * 0.31} ${-high}L${long * 0.2} ${-high}L${long * 0.23} ${-high * 0.86}L${long * 0.34} ${-high * 0.84}L${long * 0.38} ${-high * 0.5}L${long / 2} 0Z`, G, 0);
        for (const v of [0.78, 0.56]) box(g, -long * 0.33, -high * v, long * 0.65, 0.9, shine(ink.rust, pick(0.2, 0.16)));
      });
      if (light) {
        // The moon is up by day as well, thin and pale.
        at(g, mid + 150 * s, Math.max(sky + 14, y - 92 * s), s, () => form(g, "M-3-8.4A9 9 0 1 1-6.6 6A8 8 0 1 0-3-8.4Z", "rgba(150,178,206,.32)", 0));
      } else {
        for (let i = 0; i < w / 5; i++) {
          const [x, v] = [w * 0.3 + q() * w * 0.7, q()];
          // They get fewer to the left, where somebody reads.
          if (q() < (x / w - 0.24) * 1.4) box(g, x, sky + v * (y - 12 - sky), 0.8 + q() * 0.7, 0.8 + q() * 0.7, `rgba(226,234,255,${(0.2 + q() * 0.7) * smooth(v * 6)})`);
        }
        g.save();
        g.translate(far, y);
        g.scale(1, 0.36);
        glow(g, 0, 0, wide * 0.8, ink.glare, 0.55);
        g.restore();
      }
      at(g, far - wide / 2, y + 1, 1, () => small.skyline(g, 0, wide, 31, (u) => 54 * s * 0.62 * Math.exp(-(((u - 0.5) / 0.24) ** 2)), 0.42));
      // Even from here one sees that the cat is at home.
      town.afar.ears(g, far - wide * 0.19, y - 12 * s, 15 * s);
      // The line up to orbit is the one thing that is seen from everywhere.
      const line = far + wide * 0.12;
      const L = g.createLinearGradient(0, sky, 0, y);
      const cord = pick(ink.steel, [255, 226, 196]);
      for (const [v, k] of [[0, 0], [0.3, 0.55], [1, 0.95]] as const) L.addColorStop(v, shine(cord, k));
      draw(g, `M${line} ${y}L${line} ${sky}`, 0.7, L);
      const climber = y - (y - sky) * 0.44;
      if (!light) glow(g, line, climber, 8, ink.sign, 0.8);
      box(g, line - 1, climber - 2, 2, 4, `rgb(${pick(ink.red, ink.sign)})`);
      const { sand } = ink;
      at(g, from, y + 2, 1, () => small.dunes(g, 0, w * 1.24, 17 * s, 4, comes(c(sand, 0.52, 0.36))));
      g.fillStyle = comes(c(sand, 0.66, 0.44));
      g.fillRect(from, y, w, h - y);
      const road = y + (h - y) * 0.42;
      const deep = 11 * s;
      // The road: it runs past the car, and then swings away to where the city is.
      const asphalt = comes(c(ink.steel, 0.66, 0.24));
      const middle = road + deep / 2;
      const [bx, by] = [mid - 66 * s, middle];
      const swing = [[bx, by], [mid - (phone ? 170 : 330) * s, by], [far - (phone ? 40 : 96) * s, y + 7], [far + 6, y + 0.6]] as const;
      const along = (u: number, axis: 0 | 1) => (1 - u) ** 3 * swing[0][axis] + 3 * u * (1 - u) ** 2 * swing[1][axis] + 3 * u * u * (1 - u) * swing[2][axis] + u ** 3 * swing[3][axis];
      const wideAt = (u: number) => Math.max(0.9, deep * Math.min(1, (along(u, 1) - y) / (by - y)));
      const [left, right]: string[][] = [[], []];
      for (let i = 0; i <= 28; i++) {
        const u = i / 28;
        left.push(`${along(u, 0).toFixed(1)} ${(along(u, 1) - wideAt(u) / 2).toFixed(1)}`);
        right.push(`${along(u, 0).toFixed(1)} ${(along(u, 1) + wideAt(u) / 2).toFixed(1)}`);
      }
      form(g, `M${left.join("L")}L${right.reverse().join("L")}Z`, asphalt, 0);
      g.fillStyle = asphalt;
      g.fillRect(bx - 0.5, road, w - bx, deep);
      const paint = c(ink.sign, 0.9, 0.7);
      for (let x = bx + 8 * s; x < w; x += 25 * s) box(g, x, middle - 0.5 * s, 13 * s, 1.1 * s, paint);
      for (let u = 0.02, step = 0.05; u < 0.94; u += step * 2) draw(g, `M${along(u, 0).toFixed(1)} ${along(u, 1).toFixed(1)}L${along(u + step, 0).toFixed(1)} ${along(u + step, 1).toFixed(1)}`, Math.max(0.35, wideAt(u) * 0.1), comes(paint));
      // The poles beside it get smaller with it, and so does what hangs on them.
      const poles = [0.99, 0.95, 0.88, 0.78, 0.62].map((u) => ({ x: along(u, 0) - wideAt(u) * 0.9, y: along(u, 1) - wideAt(u) * 0.6, s: Math.max(0.12, wideAt(u) / deep) * s }));
      for (const [i, one] of poles.entries()) {
        draw(g, `M${one.x} ${one.y}l0 ${-38 * one.s}m${-5 * one.s} ${3 * one.s}l${10 * one.s} 0`, Math.max(0.4, 1.3 * one.s), comes(c(ink.line, 0.7, 0.5)));
        const next = poles[i + 1];
        if (next) draw(g, `M${one.x} ${one.y - 35 * one.s}Q${(one.x + next.x) / 2} ${(one.y + next.y) / 2 - 14 * (one.s + next.s)} ${next.x} ${next.y - 35 * next.s}`, 0.35, comes(c(ink.line, 0.6, 0.4)));
      }
      // Where its wheels locked.
      for (const dy of [2.4, 6.4]) draw(g, `M${mid - 40 * s} ${road + deep * 0.36 + dy * s * 0.6}C${mid - 70 * s} ${road + deep * 0.3 + dy * s * 0.6} ${mid - 92 * s} ${road + deep * 0.5 + dy * s * 0.6} ${mid - 118 * s} ${road + deep * 0.36 + dy * s * 0.6}`, 1.3 * s, shine([10, 12, 20], pick(0.4, 0.5)));
      for (let i = 0; i < w / 17; i++) {
        const [x, v] = [from + w * (0.12 + q() * 0.88), q()];
        const ty = v < 0.4 ? y + 2 + q() * (road - y - 4) : road + deep + 3 + q() * Math.max(2, h - road - deep - 6);
        // What is close is larger.
        const near = s * (0.45 + 0.9 * ((ty - y) / (h - y)));
        if (Math.abs(ty - middle) < deep * 0.8 || (v < 0.4 && x < bx && x > far - 120 * s)) continue;
        if (q() < 0.5) box(g, x, ty, (2 + q() * 4) * near, 0.9 * near, shine(ink.line, 0.24));
        else draw(g, `M${x} ${ty}l${-2.4 * near} ${-3.6 * near}M${x} ${ty}l${-0.8 * near} ${-5 * near}M${x} ${ty}l${1.2 * near} ${-4.8 * near}M${x} ${ty}l${2.8 * near} ${-3.4 * near}`, 0.8 * near, comes(c(ink.green, 0.6, 0.38)));
      }
      small.cactus(g, mid - 78 * s, road - 3, 1.24 * s);
      at(g, mid + 134 * s, road - 1, s, () => machine(g));
      // How far it is, in the only number anybody has.
      at(g, mid + 84 * s, road - 2, s, () => {
        for (const dx of [-17, 17]) box(g, dx - 1.2, -36, 2.4, 36, c(ink.steel, 0.94, 0.56));
        plate(g, -29, -47, 58, 25, 2, c(pick([26, 112, 92], [22, 104, 92]), 0.98, 0.86), 0.7);
        g.strokeStyle = "rgba(255,255,255,.75)";
        g.lineWidth = 0.7;
        g.strokeRect(-27, -45, 54, 21);
        label(g, `${number} km`, 0, -38.6, 9.4, "#fff", "800 {} ui-sans-serif, system-ui, sans-serif");
        label(g, "\u2190 CITY", 0, -29, 6.6, "rgba(255,255,255,.95)", "700 {} ui-sans-serif, system-ui, sans-serif");
      });
      at(g, mid, road + deep * 0.72, s, () => {
        // One long shadow: by day the sun is behind it, and at night the city.
        form(g, "M-36-1L38-1L96 7L30 7Z", shine([10, 14, 30], pick(0.16, 0.34)), 0);
        disc(g, 0, -0.4, 41, shine([10, 14, 30], 0.24), 0, 2.4);
        car(g);
        // Up there is the best place to look for a signal.
        people.traveller(g, -6, -29, 27, { near: 1.95, far: 0.2, lean: -0.01 }, [-47, 31]);
        const [px, py] = [-2.4, -57.4];
        plate(g, px - 1.7, py - 3, 3.4, 5.4, 0.6, light ? c(ink.line, 0.95) : `rgb(${ink.cyan})`, 0.35);
        if (!light) glow(g, px, py, 11, ink.cyan, 0.5);
        for (const r of [5, 8]) for (const side of [0, Math.PI]) {
          g.strokeStyle = shine(ink.red, 1.1 - r * 0.08);
          g.lineWidth = 0.9;
          g.beginPath();
          g.arc(px, py, r, side - 0.5, side + 0.5);
          g.stroke();
        }
      });
      // One paper lantern has come all the way out here.
      town.afar.lantern(g, mid + (phone ? 66 : 104) * s, Math.max(sky + 16, y - 74 * s), 1.1 * s);
    },
  };
  return { land, onward: (g, x, w, high) => land(g, x, w, 0, high), lost };
}
