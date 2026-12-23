import { SCENE } from "../backdrop";
import { around, edge, standingRoom, type Costume, type Drawing, type Footer, type MakeCostume, type Part } from "../costume";
import { TAU, glow, seeded, smooth, type Box, type Pen, type Rgb } from "../look";
import { creatures } from "./creatures";
import { folk } from "./folk";
import { runes } from "./runes";
import { vale } from "./vale";

const PERIOD = 60;

/** A world of magic and the peoples in it. Point at a card and whoever stands on it does what they do best. */
export const realm: MakeCostume = (look, moving) => {
  const { light, tone, ground } = look;
  const kit = runes(look);
  const { ink, line, wash, paint, stroke, shape, rune, crystal, spark } = kit;
  const people = folk(look, kit);
  const beasts = creatures(look, kit);
  const land = vale(look, kit, people, beasts);

  const scene: Costume["scene"] = [{ still: land.still, movesIn: { x: 930, y: 0, w: 510, h: 190 }, move: (g, t) => land.move(g, t, PERIOD, moving) }];

  /** Three crystals on fine chains, each with a light of its own. */
  const fromHeader: Drawing = {
    area: { x: 580, y: 0, w: 92, h: 48 },
    still: (g) => {
      for (const [x, y, h, colour] of [[604, 17, 11, ink.magic], [625, 27, 14, ink.rune], [646, 14, 10, ink.gold]] as const) {
        g.strokeStyle = wash(ink.gold, 0.9);
        g.lineWidth = 0.7;
        g.setLineDash([1.6, 1.1]);
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, y - 1.4);
        g.stroke();
        g.setLineDash([]);
        // Upside down: they hang by their foot, in a small gold cap.
        g.save();
        g.translate(x, y);
        g.scale(1, -1);
        crystal(g, 0, 0, h, h * 0.3, 0, colour, 0.8);
        g.restore();
        shape(g, [[x - 2.6, y + 1], [x - 1.6, y - 1.8], [x + 1.6, y - 1.8], [x + 2.6, y + 1]], wash(ink.gold), 0.45);
      }
    },
  };

  // ── The parts of the page ──
  const grass = (g: Pen, x: number, y: number, count: number, wide: number, seed: number) => {
    const q = seeded(seed * 17 + 3);
    for (let i = 0; i < count; i++) {
      const dx = (q() - 0.5) * wide;
      const h = (2 + q() * 3.4) * (1 - Math.abs(dx) / wide);
      g.strokeStyle = tone(light ? 0.6 : 0.56, q() < 0.5 ? ink.grass : ink.leaf);
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(x + dx, y + 0.3);
      g.quadraticCurveTo(x + dx, y - h * 0.6, x + dx + (q() - 0.5) * 3, y - h);
      g.stroke();
    }
  };
  const flowers = (g: Pen, x: number, y: number, wide: number, seed: number) => {
    const q = seeded(seed * 23 + 5);
    for (let i = 0; i < 3; i++) {
      const [dx, h] = [(q() - 0.5) * wide, 3.4 + q() * 2.6];
      stroke(g, [[x + dx, y], [x + dx, y - h]], 0.5, tone(0.6, ink.leaf));
      g.fillStyle = wash([ink.rose, ink.gold, ink.magic][i], 0.95);
      for (let k = 0; k < 5; k++) {
        g.beginPath();
        g.arc(x + dx + Math.cos((k / 5) * TAU) * 0.9, y - h + Math.sin((k / 5) * TAU) * 0.9, 0.7, 0, TAU);
        g.fill();
      }
    }
  };
  const spot = (box: Box, seed: number) => {
    const q = seeded(seed * 41 + 7);
    const inset = box.r + 28 + q() * Math.min(46, box.w * 0.1);
    return q() < 0.66 ? box.w - inset : inset;
  };
  const FOLK = [people.mage, beasts.fairy, people.dwarf, beasts.griffin, people.elf, beasts.hatchling, people.halfling, people.orc] as const;
  const card = (part: Part): Drawing => {
    const { box, index } = part;
    const free = standingRoom(part, spot(box, index + 3), 18, 33);
    const x = free ?? spot(box, index + 3);
    const who = FOLK[index % FOLK.length];
    const draw = (g: Pen, away: number, since: number) => {
      grass(g, x + 1, 0.4, 26, 54, index);
      flowers(g, x - 14, 0.4, 22, index);
      // Where the words over the card come too close for anybody to stand, only crystals grow.
      if (free === null) cluster(g, x, 9 + away * 2, [ink.rune, ink.magic, ink.gold]);
      else who(g, x, 0.6, 1.06, away, since);
    };
    return {
      area: edge(box, 38, 6),
      still: (g) => draw(g, 0, 0),
      touched: { area: edge(box, 46, 6), lasts: 0, draw },
    };
  };

  /** The progress ring is a ring of standing stones seen from above, one rune lit after another. */
  const circle = ({ box, share }: Part): Drawing => ({
    area: around(box, 9),
    still: (g) => {
      const R = box.w / 2;
      const count = R > 24 ? 12 : 8;
      g.save();
      g.translate(R, R);
      const wide = R > 24 ? 8.4 : 6;
      for (let i = 0; i < count; i++) {
        const [from, to] = [(i / count) * TAU - Math.PI / 2 + 0.05, ((i + 1) / count) * TAU - Math.PI / 2 - 0.05];
        const out = R + 1.4 + (i % 3) * 0.5;
        g.beginPath();
        g.arc(0, 0, out, from, to);
        g.arc(0, 0, out - wide, to, from, true);
        g.closePath();
        paint(g, tone((light ? 0.2 : 0.36) * (i % 2 ? 1 : 1.15), ink.rock), 0.5);
      }
      for (let i = 0; i < count; i++) {
        g.save();
        g.rotate(((i + 0.5) / count) * TAU);
        rune(g, i * 3 + 1, 0, -R - 1.6 + wide / 2, wide * 0.68, (i + 0.5) / count <= share ? 1 : 0);
        g.restore();
      }
      g.restore();
    },
  });

  /** A section's line is a vein of magic between two stones: it swells round a crystal and carries a few sparks. */
  const vein = ({ box, index }: Part): Drawing => ({
    area: around(box, 13),
    still: (g) => {
      const y = box.h / 2;
      const q = seeded(index * 29 + 6);
      const at = box.w * (0.44 + q() * 0.3);
      g.fillStyle = ground;
      g.fillRect(0, y - 2, box.w, 4);
      const colour = [ink.rune, ink.magic, ink.gold][index % 3];
      const G = g.createLinearGradient(8, 0, box.w - 8, 0);
      const near = Math.min(0.98, at / box.w);
      G.addColorStop(0, `rgba(${colour},.3)`);
      G.addColorStop(near, `rgb(${colour})`);
      G.addColorStop(1, `rgba(${colour},.3)`);
      for (const [k, w] of [[0, 1], [Math.PI, 0.7]]) {
        g.strokeStyle = G;
        g.lineWidth = w;
        g.beginPath();
        for (let x = 9; x <= box.w - 9; x += 3) g.lineTo(x, y + Math.sin(x * 0.045 + k) * (1 + 2.6 * Math.exp(-(((x - at) / 70) ** 2))));
        g.stroke();
      }
      for (let i = 0; i < Math.min(9, box.w / 60); i++) {
        const x = 24 + q() * (box.w - 48);
        if (Math.abs(x - at) > 14) spark(g, x, y + (q() - 0.5) * 9, 1.3 + q() * 1.1, i % 2 ? colour : ink.gold, 0.9);
      }
      for (const [x, k] of [[5, 0], [box.w - 5, 5]]) {
        shape(g, [[x - 4, y + 6], [x - 3.6, y - 4], [x - 0.6, y - 7.4], [x + 3.4, y - 5], [x + 4, y + 6]], tone(light ? 0.24 : 0.4, ink.rock), 0.55);
        rune(g, index + k, x, y, 5.4, 1, colour);
      }
      shape(g, [[at, y - 9], [at + 4.4, y], [at, y + 9], [at - 4.4, y]], wash(colour, 0.7), 0.6);
      g.fillStyle = light ? "rgba(255,255,255,.6)" : "rgba(255,255,255,.34)";
      g.beginPath();
      g.moveTo(at, y - 9);
      g.lineTo(at, y + 9);
      g.lineTo(at - 4.4, y);
      g.fill();
      if (!light) glow(g, at, y, 13, colour, 0.4);
    },
  });

  /** The reading tools' round button is a seer's ball in a claw of gold. */
  const ball = ({ box }: Part): Drawing => ({
    area: around(box, 12),
    still: (g) => {
      const R = box.w / 2;
      g.save();
      g.translate(R, R);
      if (!light) glow(g, 0, 0, R + 11, ink.magic, 0.26);
      for (const [w, colour] of [[4.4, tone(light ? 0.24 : 0.4, ink.magic)], [1.2, light ? "#fff" : `rgba(${ink.magic},.8)`]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = w;
        g.beginPath();
        g.arc(0, 0, R - (w > 2 ? 0.8 : 2.4), 0, TAU);
        g.stroke();
      }
      g.strokeStyle = line;
      g.lineWidth = 0.7;
      g.beginPath();
      g.arc(0, 0, R + 1.5, 0, TAU);
      g.stroke();
      // The stand below, and three claws that hold it.
      const gold = wash(ink.gold);
      shape(g, [[-R * 0.62, R + 8], [-R * 0.42, R + 2.4], [R * 0.42, R + 2.4], [R * 0.62, R + 8]], gold, 0.6);
      stroke(g, [[-R * 0.5, R + 5.2], [R * 0.5, R + 5.2]], 0.5);
      for (const a of [Math.PI * 0.5 - 1, Math.PI * 0.5 + 1]) {
        const way = a < Math.PI / 2 ? 1 : -1;
        g.beginPath();
        g.moveTo(way * R * 0.4, R + 3.4);
        g.quadraticCurveTo(way * R * 0.98, R * 0.94, way * (R + 1.6), R * 0.12);
        g.quadraticCurveTo(way * R * 1.16, R * 0.86, way * R * 0.6, R + 5);
        g.closePath();
        paint(g, gold, 0.5);
      }
      for (const [a, r] of [[-2.2, 2.4], [-0.9, 1.7], [-0.3, 1.2]]) spark(g, Math.cos(a) * (R + 0.6), Math.sin(a) * (R + 0.6), r, light ? ink.magic : ink.gold);
      g.restore();
    },
  });

  /** The reader is one of the elves: ears, and a circlet with a stone in it. */
  const ears = ({ box }: Part): Drawing => ({
    area: { x: -15, y: -13, w: box.w + 30, h: box.h + 24 },
    still: (g) => {
      const s = box.w / 34;
      g.save();
      g.translate(box.w / 2, box.h / 2);
      g.scale(s, s);
      for (const side of [-1, 1]) {
        g.save();
        g.scale(side, 1);
        g.beginPath();
        g.moveTo(16.4, -4.6);
        g.quadraticCurveTo(22, -9, 27.6, -15.6);
        g.quadraticCurveTo(26.4, -4, 21.4, 2);
        g.quadraticCurveTo(18.8, 4.6, 16.6, 4.2);
        g.closePath();
        paint(g, people.skin, 0.7);
        g.strokeStyle = tone(light ? 0.6 : 0.42, ink.rose);
        g.lineWidth = 0.7;
        g.beginPath();
        g.moveTo(18.4, 1);
        g.quadraticCurveTo(21.4, -3, 25, -11);
        g.stroke();
        g.fillStyle = wash(ink.gold);
        g.beginPath();
        g.arc(20.4, 3.4, 1.1, 0, TAU);
        g.fill();
        g.restore();
      }
      g.strokeStyle = wash(ink.gold);
      g.lineWidth = 1.7;
      g.beginPath();
      g.arc(0, 0, 18.1, Math.PI * 1.1, Math.PI * 1.9);
      g.stroke();
      g.strokeStyle = line;
      g.lineWidth = 0.4;
      for (const r of [17.2, 19]) {
        g.beginPath();
        g.arc(0, 0, r, Math.PI * 1.1, Math.PI * 1.9);
        g.stroke();
      }
      for (const a of [-0.5, 0.5]) {
        g.save();
        g.rotate(a);
        shape(g, [[-2, -18.6], [0, -22.6], [2, -18.6]], wash(ink.gold), 0.45);
        g.restore();
      }
      if (!light) glow(g, 0, -20, 8, ink.rune, 0.6);
      shape(g, [[0, -25], [3, -20.4], [0, -16.6], [-3, -20.4]], wash(ink.rune, 0.86), 0.55);
      g.fillStyle = "rgba(255,255,255,.6)";
      g.beginPath();
      g.moveTo(0, -25);
      g.lineTo(0, -16.6);
      g.lineTo(-3, -20.4);
      g.fill();
      g.restore();
    },
  });

  /** A few crystals grown out of an edge. */
  const cluster = (g: Pen, x: number, size: number, colours: readonly Rgb[]) => {
    const [a, b, c] = colours;
    crystal(g, x - size * 0.42, 0.5, size * 0.72, size * 0.2, -0.36, b, 0.4);
    crystal(g, x + size * 0.46, 0.5, size * 0.6, size * 0.18, 0.42, c, 0.4);
    crystal(g, x, 0.5, size, size * 0.24, 0.05, a, 0.6);
  };
  /** Ivy round a corner of a tile. */
  const vine = (g: Pen, box: Box, seed: number) => {
    const q = seeded(seed + 60);
    const path = (u: number): [number, number, number] => {
      const down = box.r + 20;
      const bend = (box.r * Math.PI) / 2;
      const s = u * (down - box.r + bend + 34);
      if (s < down - box.r) return [0, down - s, -Math.PI / 2];
      const v = (s - (down - box.r)) / bend;
      if (v < 1) return [box.r - Math.cos((v * Math.PI) / 2) * box.r, box.r - Math.sin((v * Math.PI) / 2) * box.r, -Math.PI / 2 + (v * Math.PI) / 2];
      return [box.r + s - (down - box.r) - bend, 0, 0];
    };
    g.strokeStyle = tone(light ? 0.6 : 0.56, ink.leaf);
    g.lineWidth = 0.9;
    g.beginPath();
    for (let i = 0; i <= 30; i++) {
      const [x, y, a] = path(i / 30);
      const w = Math.sin(i * 0.9) * 0.9;
      g.lineTo(x - Math.sin(a) * w, y + Math.cos(a) * w);
    }
    g.stroke();
    for (let i = 0; i < 15; i++) {
      const [x, y, a] = path((i + 0.4) / 15);
      g.save();
      g.translate(x, y);
      g.rotate(a + (i % 2 ? 0.9 : -0.9) + (q() - 0.5) * 0.5);
      g.fillStyle = tone((light ? 0.5 : 0.46) + q() * 0.24, ink.leaf);
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(2, -1.8, 4.6, 0);
      g.quadraticCurveTo(2, 1.8, 0, 0);
      g.fill();
      g.restore();
    }
    const [fx, fy] = path(0.62);
    spark(g, fx, fy, 2, seed % 2 ? ink.gold : ink.rune);
  };

  const dress: Costume["dress"] = (part) => {
    const { box, index } = part;
    switch (part.kind) {
      case "card":
        return card(part);
      case "tile":
        return { area: around(box, 7), still: (g) => vine(g, box, index) };
      case "button":
        return index % 2 ? null : { area: edge(box, 13, 4), still: (g) => cluster(g, box.r + 6, 7, [ink.rune, ink.magic, ink.rune]) };
      case "bar":
        return {
          area: edge(box, 16, 4),
          still: (g) => {
            const x = index % 2 ? box.r + 12 : box.w - box.r - 16;
            grass(g, x, 0.4, 12, 26, index + 40);
            cluster(g, x, box.w > 200 ? 9 : 6, index % 2 ? [ink.magic, ink.rune, ink.magic] : [ink.rune, ink.magic, ink.gold]);
          },
        };
      case "avatar":
        return ears(part);
      case "rule":
        return vein(part);
      case "ring":
        return circle(part);
      case "tools":
        return ball(part);
      default:
        return null;
    }
  };

  // ── The footer: the edge of the elves' wood on one side, and a dragon asleep on the other ──
  /** Asleep, curled round itself on the grass. `breath` from 0 to 1 is how full its chest is. */
  const sleeper = (g: Pen, x: number, y: number, s: number, breath: number) =>
    kit.at(g, x, y, s, () => {
      const body = wash(ink.ember, light ? 0.62 : 0.6);
      const belly = light ? "#ffeccb" : tone(0.66, [226, 200, 160]);
      const up = breath * 1.3;
      // Tail round the front.
      g.beginPath();
      g.moveTo(26, -7);
      g.bezierCurveTo(40, -6, 40, 1, 22, 0.4);
      g.lineTo(-22, 0.4);
      g.quadraticCurveTo(-30, 0, -34, -4);
      g.lineTo(-40, -3.4);
      g.lineTo(-37.4, -8.6);
      g.lineTo(-31.6, -7);
      g.quadraticCurveTo(-27, -4.4, -20, -4.6);
      g.lineTo(16, -5);
      g.closePath();
      paint(g, body, 0.65);
      // The far hip, then the back with its plates, high at the shoulder and running down to the tail.
      const back = (u: number): [number, number] => [-12 + u * 42, -8 - Math.sin((0.1 + u * 0.86) * Math.PI) ** 0.8 * (13 + up) * (1 - u * 0.28)];
      for (let i = 0; i < 11; i++) {
        const [px, py] = back(0.04 + i / 11);
        const tall = 4.6 - Math.abs(i - 3) * 0.42;
        shape(g, [[px - 2, py + 2], [px + 1.6, py - tall], [px + 2.6, py + 2]], wash(ink.gold, 0.8), 0.45);
      }
      g.beginPath();
      g.moveTo(-15, -3);
      for (let i = 0; i <= 20; i++) g.lineTo(...back(i / 20));
      g.quadraticCurveTo(34, -5, 28, -3);
      g.closePath();
      paint(g, body, 0.7);
      g.save();
      g.clip();
      g.fillStyle = light ? "rgba(90,30,20,.12)" : "rgba(10,4,10,.26)";
      g.beginPath();
      g.ellipse(10, 0, 26, 9, 0, 0, TAU);
      g.fill();
      g.strokeStyle = light ? "rgba(255,255,255,.4)" : "rgba(255,220,190,.2)";
      g.lineWidth = 0.5;
      for (let v = 0; v < 5; v++)
        for (let u = 0; u < 12; u++) {
          g.beginPath();
          g.arc(-14 + u * 4 + (v % 2) * 2, -20 + v * 3.6, 1.8, 0.2, Math.PI - 0.2);
          g.stroke();
        }
      g.restore();
      // The near hip, with a foot under it.
      g.beginPath();
      g.moveTo(13, -2.6);
      g.quadraticCurveTo(13, -12, 21, -12.4);
      g.quadraticCurveTo(29.6, -11.4, 28.6, -2.6);
      g.closePath();
      paint(g, body, 0.6);
      // A wing folded along the side: an arm, three fingers and the skin between them.
      const root: [number, number] = [-3, -15 - up];
      g.beginPath();
      g.moveTo(...root);
      g.quadraticCurveTo(2, -25 - up, 9, -25.6 - up);
      g.quadraticCurveTo(18, -20, 27, -14.4);
      g.quadraticCurveTo(21.6, -14.6, 19, -10.4);
      g.quadraticCurveTo(15, -12.8, 11, -7.6);
      g.quadraticCurveTo(6.6, -11, 2, -7);
      g.quadraticCurveTo(-1, -10, ...root);
      paint(g, wash(ink.ember, light ? 0.44 : 0.46), 0.6);
      for (const [fx, fy] of [[19, -10.6], [11, -7.8], [2, -7.2]]) {
        g.strokeStyle = line;
        g.lineWidth = 0.45;
        g.beginPath();
        g.moveTo(9, -25.4 - up);
        g.quadraticCurveTo((9 + fx) / 2 + 1.6, (fy - 25) / 2, fx, fy);
        g.stroke();
      }
      shape(g, [[7.6, -25.4 - up], [9.6, -28.6 - up], [10.2, -25 - up]], belly, 0.4);
      // Head on its paws, eyes shut.
      g.beginPath();
      g.moveTo(-13, -13);
      g.bezierCurveTo(-18, -13.6, -20, -10, -26, -8.4);
      g.quadraticCurveTo(-31.6, -7.6, -31.4, -4.4);
      g.quadraticCurveTo(-31, -2.2, -26, -2.2);
      g.lineTo(-13, -2.6);
      g.quadraticCurveTo(-8, -6, -13, -13);
      paint(g, body, 0.65);
      g.beginPath();
      g.moveTo(-31, -3.8);
      g.quadraticCurveTo(-23, -4.6, -13.4, -3.4);
      g.lineTo(-13, -2.4);
      g.lineTo(-26, -2.1);
      g.quadraticCurveTo(-30, -2, -31, -3.8);
      paint(g, belly, 0.4);
      for (const [hx, hy] of [[-13.4, -12.4], [-16.6, -12]]) {
        g.beginPath();
        g.moveTo(hx - 1.2, hy + 0.6);
        g.quadraticCurveTo(hx + 1, hy - 5, hx + 6, hy - 6.4);
        g.quadraticCurveTo(hx + 3.6, hy - 2.6, hx + 2, hy + 1);
        paint(g, belly, 0.5);
      }
      g.strokeStyle = line;
      g.lineWidth = 0.7;
      g.beginPath();
      g.arc(-20.4, -8.8, 1.7, 0.2, Math.PI - 0.3);
      g.stroke();
      g.fillStyle = line;
      g.beginPath();
      g.arc(-29.4, -5.8, 0.5, 0, TAU);
      g.fill();
    });

  const footer = ({ w, field, bars, ground: base }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    const rise = (x: number) => -7 * Math.exp(-(((x - fromRight(1330)) / 90) ** 2)) - 5 * Math.exp(-(((x - fromRight(1430)) / 60) ** 2)) - 5 * Math.exp(-((x / 80) ** 2));
    return [
      {
        area: { x: 0, y: -124, w, h: 124 + Math.max(8, base) },
        still: (g) => {
          g.save();
          g.beginPath();
          g.rect(0, -124, w, 125);
          g.clip();
          g.fillStyle = tone(light ? 0.3 : 0.28, ink.grass);
          for (const [from, to] of [[-2, 230], [fromRight(1040), w + 4]]) {
            g.beginPath();
            g.moveTo(from, 2);
            for (let x = from; x <= to; x += 4) g.lineTo(x, rise(x) * (from > 0 ? smooth((x - from) / 120) : 1 - smooth((x - 120) / 110)) + 0.6);
            g.lineTo(to, 2);
            g.fill();
          }
          g.restore();
          const foot = (x: number) => rise(x) + 1;
          land.elfTree(g, 26, foot(26), 94, 3, light ? 0.42 : 0.4);
          land.elfTree(g, 104, foot(104) - 1, 82, 6, light ? 0.46 : 0.42);
          land.elfHouse(g, 26, -44, 1);
          land.elfHouse(g, 104, -36, 0.86);
          land.bridge(g, 37, -43.4, 94, -35.4, 6);
          people.elf(g, 148, foot(148), 1, 0, 0);
          for (const [x, s, colour] of [[66, 0.7, ink.rose], [76, 0.5, ink.magic], [182, 0.46, ink.gold], [fromRight(1290), 0.66, ink.rune], [fromRight(1402), 0.5, ink.rose]] as const) beasts.toadstool(g, x, foot(x), s, colour);
          beasts.treefolk(g, fromRight(1140), foot(fromRight(1140)), 0.86, 0);
          people.halfling(g, fromRight(1226), foot(fromRight(1226)), 1.12, light ? 0 : 0.4, 0);
          people.mage(g, fromRight(1262), foot(fromRight(1262)), 1.1, 0, 0);
          land.elfTree(g, fromRight(1424), foot(fromRight(1424)), 96, 4, light ? 0.44 : 0.42);
          for (const [x, h] of [[1384, 11], [1390, 17], [1397, 12]]) crystal(g, fromRight(x), foot(fromRight(x)), h, h * 0.24, (x - 1390) * 0.05, x === 1390 ? ink.rune : ink.magic, 0.5);
          // Two old stones with a third across them.
          const stone = tone(light ? 0.24 : 0.36, ink.rock);
          for (const [x, lean] of [[1176, -1], [1202, 1.4]]) {
            const [sx, sy] = [fromRight(x), foot(fromRight(x))];
            shape(g, [[sx - 5, sy], [sx - 4.4 + lean, -20], [sx - 1 + lean, -27], [sx + 4 + lean, -27], [sx + 5.4, sy]], stone, 0.6);
            rune(g, x, sx + lean * 0.4, -14, 6.4, 1);
          }
          shape(g, [[fromRight(1167), -27], [fromRight(1168), -33], [fromRight(1190), -35], [fromRight(1211), -32.4], [fromRight(1210), -27]], stone, 0.6);
          for (const [x, wide, seed] of [[40, 90, 1], [136, 70, 2], [fromRight(1190), 80, 3], [fromRight(1320), 130, 4], [fromRight(1420), 60, 5]]) {
            grass(g, x, foot(x), 34, wide, seed);
            flowers(g, x + 12, foot(x), wide * 0.7, seed);
          }
          if (field) {
            g.save();
            g.translate(field.x, field.y);
            cluster(g, field.w - 20, 9, [ink.rune, ink.magic, ink.gold]);
            g.restore();
          }
          for (const [i, bar] of bars.entries()) {
            if (bar.h < 14) continue;
            // A tall day has grown into a crystal.
            const colour = [ink.rune, ink.magic, ink.gold][i % 3];
            const [x, y, half] = [bar.x, bar.y + 1, bar.w / 2];
            shape(g, [[x, y], [x, y - half * 0.5], [x + half * 0.8, y - half * 1.9], [x + bar.w, y - half * 0.7], [x + bar.w, y]], wash(colour, 0.72), 0.5);
            g.fillStyle = "rgba(255,255,255,.42)";
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(x, y - half * 0.5);
            g.lineTo(x + half * 0.8, y - half * 1.9);
            g.lineTo(x + half * 0.74, y);
            g.fill();
            g.fillStyle = "rgba(255,255,255,.2)";
            g.fillRect(x, y, half * 0.74, bar.h - 1);
          }
        },
      },
      {
        area: { x: fromRight(1280), y: -56, w: 104, h: 60 },
        move: (g, t) => {
          const q = (t / PERIOD) * TAU * 12;
          sleeper(g, fromRight(1336), rise(fromRight(1336)) + 1, 0.98, 0.5 - 0.5 * Math.cos(q));
        },
      },
    ];
  };

  /** Motes of light that rise in the margins, slower than breath. */
  const air: Costume["air"] = (g, t, { w, h, left, right }) => {
    const q = (t / PERIOD) * TAU;
    const r = seeded(9);
    for (let i = 0; i < 18; i++) {
      const margin = i % 2 ? right : left;
      const [u, v, size] = [r(), r(), r()];
      if (margin < 14) continue;
      const inner = 6 + u * Math.min(26, margin - 12);
      const y = (1 - ((v + (t / PERIOD) * (1 + (i % 2))) % 1) * 1.06 + 0.03) * h;
      const x = (i % 2 ? w - inner : inner) + Math.sin(q * 3 + i) * 4;
      const alpha = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(q * 9 + i * 2));
      if (i % 3) {
        const colour = [ink.rune, ink.gold, ink.magic][i % 3];
        if (!light) glow(g, x, y, 5, colour, 0.4 * alpha);
        g.fillStyle = `rgba(${colour},${alpha})`;
        g.beginPath();
        g.arc(x, y, 0.7 + size * 0.7, 0, TAU);
        g.fill();
      } else spark(g, x, y, 1.6 + size * 1.4, ink.gold, alpha);
    }
  };

  return { period: PERIOD, avatarMargin: "0 16px 0 14px", scene, fromHeader, dress, footer, air };
};
