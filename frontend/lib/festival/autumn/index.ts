import { around, edge, type Costume, type Drawing, type Footer, type MakeCostume, type Part } from "../costume";
import { SCENE } from "../backdrop";
import { branches, type Pt } from "../branches";
import { TAU, seeded, type Box, type Pen } from "../look";
import { rimLight } from "../rim";
import { driftDown, gusty, scatter, type Place } from "../scatter";
import { onStrip } from "../strip";
import { autumnInks } from "./inks";
import { litter } from "./litter";
import { orchard } from "./orchard";
import { autumnStrip } from "./strip";
import { tools } from "./tools";
import { valley } from "./valley";
import { wood } from "./wood";

const PERIOD = 12;

/** Fallen leaves and acorns on every edge. Point at a card and a gust takes them. */
export const autumn: MakeCostume = (look, moving) => {
  const strip = onStrip(autumnStrip(look));
  const { light, tone, ground } = look;
  const { leaves, bark, moss, berry, acornCup } = autumnInks(look);
  const fallen = litter(look);
  const { leafInk, maple, oak, acorn, mushroom } = fallen;
  const trees = wood(look);
  const { hedgehog, tree } = trees;
  const { limb } = branches(look);
  const { far, near } = valley(look);
  const [rust, amber, red] = leaves;

  // ── Home ──
  const scene: Costume["scene"] = [{ still: far, movesIn: { x: 990, y: 0, w: 450, h: 195 }, move: (g, t) => near(g, t, moving) }];

  const onThread = (g: Pen, x: number, length: number, swing: number, draw: () => void) => {
    g.save();
    g.translate(x, 0);
    g.rotate(swing);
    g.strokeStyle = tone(0.42);
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, length);
    g.stroke();
    draw();
    g.restore();
  };
  const fromHeader: Drawing = {
    area: { x: 598, y: 0, w: 64, h: 34 },
    move: (g, t) => {
      const q = (t / 6) * TAU;
      onThread(g, 612, 7, Math.sin(q) * 0.08, () => maple(g, 0, 12.4, Math.PI, 14, tone(0.84, rust)));
      onThread(g, 630, 13, Math.sin(q + 1) * 0.07, () => acorn(g, -1, 17.6, 1.05));
      onThread(g, 647, 5, Math.sin(q + 2.1) * 0.1, () => maple(g, 0, 9.6, Math.PI, 12, tone(0.84, amber)));
    },
  };

  // ── The parts of the page ──
  const lying: Place = (g, x, y, q, i, wind) => {
    const isMaple = q() < 0.6;
    if (wind) {
      if (isMaple) maple(g, x, y - 3, q() * TAU + wind * 7, 8.4 + q() * 2.4, leafInk(q), Math.cos(wind * 8 + i));
      else oak(g, x, y - 2, q() * TAU + wind * 5, 9, leafInk(q));
      return;
    }
    if (i === 4) acorn(g, x, y - 2.6, 0.92, 1.45);
    else if (isMaple) maple(g, x, y - 1.9, (q() - 0.5) * 1.5 + (q() < 0.5 ? Math.PI / 2 : -Math.PI / 2), 8.6 + q() * 2.4, leafInk(q), 0.6);
    else oak(g, x, y - 1.5, (q() - 0.5) * 0.3, 9 + q() * 2, leafInk(q));
  };
  const site = orchard(look, moving, fallen, trees);
  const { timerWreath, thinking, welcome, leafPanel, wallSearch, orchardFacts, leafKey, partsTwig, medalLeaves, besideLibrary, besideCalendar } = tools(look, { fallen, trees, ground: site, lying });
  /** Three mushrooms in a tuft of moss. */
  const mushrooms = (g: Pen, x: number, y: number, seed: number) => {
    mushroom(g, x, y + 0.6, 1.15, red, -0.06);
    mushroom(g, x + 11, y + 0.6, 0.8, rust, 0.1);
    mushroom(g, x - 8, y + 0.6, 0.6, red, -0.12);
    const q = seeded(seed);
    g.strokeStyle = tone(light ? 0.6 : 0.5, moss);
    g.lineWidth = 0.6;
    for (let dx = -12; dx < 17; dx += 2.4) {
      g.beginPath();
      g.moveTo(x + dx, y + 0.4);
      g.lineTo(x + dx + (q() - 0.5) * 3, y - 2 - q() * 4);
      g.stroke();
    }
  };

  const card = ({ box, index }: Part): Drawing => {
    const hasMushrooms = index % 3 === 2 && box.h > 60;
    const drawing = gusty(box, box.w > 500 ? 11 : box.w > 300 ? 9 : 6, index + 7, lying, (g) => {
      if (hasMushrooms) mushrooms(g, box.w - 36, 0, index + 90);
    });
    return hasMushrooms ? { ...drawing, area: { ...drawing.area, y: -18, h: drawing.area.h + 6 } } : drawing;
  };

  /** The progress ring is a wreath of leaves and berries. */
  const wreath = ({ box }: Part): Drawing => ({
    area: around(box, 9),
    still: (g) => {
      const q = seeded(4);
      const R = box.w / 2 - 1;
      const at = (a: number, r: number): Pt => [box.w / 2 + Math.cos(a) * r, box.h / 2 + Math.sin(a) * r];
      g.strokeStyle = ground;
      g.lineWidth = 8;
      g.beginPath();
      g.arc(box.w / 2, box.h / 2, R - 2.4, 0, TAU);
      g.stroke();
      g.strokeStyle = tone(0.6, bark);
      g.lineWidth = 1.2;
      for (const shift of [0, 2.6]) {
        g.beginPath();
        for (let i = 0; i <= 80; i++) g.lineTo(...at((i / 80) * TAU, R - 1 + Math.sin((i / 80) * TAU * 7 + shift) * 1.5));
        g.stroke();
      }
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU + q() * 0.1;
        const side = i % 2 ? 1 : -1;
        const [x, y] = at(a, R + side * 1.2);
        if (i % 3) maple(g, x, y, a + Math.PI / 2 + side * 0.6, 7 + q() * 2, leafInk(q));
        else oak(g, x, y, a + Math.PI / 2 + side * 0.5, 7.6, leafInk(q));
      }
      g.fillStyle = tone(0.9, berry);
      for (let i = 0; i < 6; i++)
        for (const [turn, out] of [
          [0, 0],
          [0.1, 1.4],
          [-0.08, 1.6],
        ]) {
          g.beginPath();
          g.arc(...at(0.5 + i * 1.05 + turn, R - 1 + out), 1.3, 0, TAU);
          g.fill();
        }
    },
  });

  /** A section's line is a thin twig with its last leaves. */
  const leafyTwig = ({ box, index }: Part): Drawing => ({
    area: around(box, 12),
    still: (g) => {
      const q = seeded(index * 53 + 17);
      const y = box.h / 2;
      const count = Math.max(2, Math.round(box.w / 38));
      const path = Array.from({ length: count + 1 }, (_, i): Pt => [(box.w * i) / count, y + (i && i < count ? (q() - 0.5) * 2.6 : 0)]);
      limb(g, path, 1.7, 1, tone(0.6, bark), q);
      for (let i = 1; i < count; i++) {
        const [x, at] = path[i];
        const side = i % 2 ? -1 : 1;
        g.strokeStyle = tone(0.6, bark);
        g.lineWidth = 0.7;
        g.beginPath();
        g.moveTo(x - 4, at);
        g.lineTo(x + 1, at + side * 3);
        g.stroke();
        if (i % 6 === 3) {
          // An acorn's stalk always leaves the twig from below.
          g.beginPath();
          g.moveTo(x - 2, at);
          g.lineTo(x + 1.6, at + 1.4);
          g.stroke();
          acorn(g, x + 1, at + 4, 0.78, -0.2);
        } else if (i % 3) oak(g, x + 1, at + side * 2.6, side * 0.6, 8.4, leafInk(q));
        else maple(g, x + 2, at + side * 4.6, side > 0 ? 2.4 : 0.7, 9, leafInk(q));
      }
    },
  });

  /** The reading tools' round button is an acorn. */
  const acornButton = ({ box }: Part): Drawing => ({
    area: { x: -8, y: -20, w: box.w + 16, h: box.h + 32 },
    still: (g) => {
      const R = box.w / 2;
      const nut = tone(light ? 0.8 : 0.74, [190, 128, 66]);
      const cupInk = tone(light ? 0.8 : 0.6, acornCup);
      g.save();
      g.translate(R, R);
      g.fillStyle = g.strokeStyle = nut;
      g.beginPath();
      g.moveTo(-6, R - 1.4);
      g.quadraticCurveTo(-1, R + 1, 0, R + 6.6);
      g.quadraticCurveTo(1, R + 1, 6, R - 1.4);
      g.fill();
      g.lineWidth = 2.4;
      g.beginPath();
      g.arc(0, 0, R - 0.4, 0, TAU);
      g.stroke();
      g.strokeStyle = light ? "rgba(255,240,214,.8)" : "rgba(255,230,190,.5)";
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(0, 0, R - 4, 2.6, 3.3);
      g.stroke();
      g.save();
      g.beginPath();
      g.moveTo(-R - 3, -R * 0.36);
      g.bezierCurveTo(-R - 1, -R * 1.42, R + 1, -R * 1.42, R + 3, -R * 0.36);
      g.quadraticCurveTo(0, -R * 0.12 - 4.4, -R - 3, -R * 0.36);
      g.closePath();
      g.fillStyle = cupInk;
      g.fill();
      g.clip();
      g.strokeStyle = tone(light ? 0.56 : 0.8, [156, 116, 82]);
      g.lineWidth = 0.8;
      for (let row = 0; row < 6; row++)
        for (let i = -7; i < 8; i++) {
          g.beginPath();
          g.arc(i * 6 + (row % 2) * 3, -R * 1.16 + row * 4.4 + Math.abs(i) * 0.5, 3.3, 0.2, Math.PI - 0.2);
          g.stroke();
        }
      g.restore();
      g.strokeStyle = cupInk;
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(0, -R * 1.12);
      g.quadraticCurveTo(0.6, -R - 7, 4.6, -R - 9.4);
      g.stroke();
      g.restore();
    },
  });

  /** The avatar has four leaves and three berries tucked behind it. */
  const leavesBehind = ({ box }: Part): Drawing => ({
    area: { x: -16, y: -14, w: box.w + 40, h: box.h + 28 },
    still: (g) => {
      const R = box.w / 2;
      g.save();
      g.beginPath();
      g.rect(-16, -14, box.w + 40, box.h + 28);
      g.arc(R, R, R + 0.3, 0, TAU);
      g.clip("evenodd");
      const at = (a: number, out: number): Pt => [R + Math.sin(a) * (R + out), R - Math.cos(a) * (R + out)];
      for (const [a, size, ink, out] of [
        [-0.16, 17, amber, 1.4],
        [0.42, 19, rust, 2.4],
        [1.02, 18, red, 2.2],
        [1.62, 15, leaves[3], 1],
      ] as const)
        maple(g, ...at(a, out + 2), a, size, tone(light ? 0.84 : 0.78, ink));
      g.fillStyle = tone(0.92, berry);
      for (const [a, size, out] of [
        [0.72, 1.5, 2.4],
        [0.84, 1.3, 2.4],
        [0.78, 1.2, 4.8],
      ]) {
        g.beginPath();
        g.arc(...at(a, out), size, 0, TAU);
        g.fill();
      }
      g.restore();
    },
  });

  const dress: Costume["dress"] = (part) => {
    const { box, index } = part;
    switch (part.kind) {
      case "card":
        return card(part);
      case "tile":
        return {
          area: { x: -4, y: -18, w: box.w + 8, h: box.h + 22 },
          still: (g) => {
            // The moon is low enough to light the tiles under it.
            if (!light) rimLight(g, box, 1046 - part.sheetX, 140, 0.42, [244, 176, 96]);
            scatter(g, box, 6, index + 23, lying);
            if (index === 1) mushrooms(g, box.w - 34, 0, 92);
          },
        };
      case "button":
        return { area: edge(box, 9, 4), still: (g) => scatter(g, box, 2, index + 41, lying) };
      case "bar":
        return { area: edge(box, 9, 4), still: (g) => scatter(g, box, box.w > 200 ? 3 : 1, index + 62, lying) };
      case "avatar":
        return leavesBehind(part);
      case "rule":
        return leafyTwig(part);
      case "ring":
        return wreath(part);
      case "tools":
        return acornButton(part);
      case "strip":
        return strip(part);
      case "shelf":
        return site.besideTitle(part);
      case "lost":
      case "empty":
        return site.waysPart(part);
      case "search":
        return wallSearch(part);
      case "lead":
        return orchardFacts(part);
      case "key":
        return leafKey(part);
      case "panel":
        return leafPanel(part);
      case "welcome":
        return welcome(part);
      case "thinking":
        return thinking(part);
      case "timer":
        return timerWreath(part);
      case "parts":
        return partsTwig(part);
      case "medal":
        return medalLeaves(part);
      case "heading":
        return besideLibrary(part);
      case "calendar":
        return besideCalendar(part);
      default:
        return null;
    }
  };

  // ── The footer: leaves in heaps under the trees, a hedgehog beside the largest ──
  const footer = ({ w, field, bars, ground: base }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    const timeline = (g: Pen, bar: Box, i: number, q: () => number) => {
      const x = bar.x + bar.w / 2;
      if (bar.h < 9) {
        maple(g, x, bar.y - 1.6, q() * TAU, 7.4, leafInk(q), 0.7);
        return;
      }
      // A tall bar is a mushroom's stem.
      g.fillStyle = tone(light ? 0.84 : 0.76, [red, rust, amber][i % 3]);
      g.beginPath();
      g.moveTo(x - 6.4, bar.y + 3);
      g.bezierCurveTo(x - 6, bar.y - 5, x + 6, bar.y - 5, x + 6.4, bar.y + 3);
      g.quadraticCurveTo(x, bar.y + 1.2, x - 6.4, bar.y + 3);
      g.fill();
      g.fillStyle = light ? "rgba(255,248,236,.9)" : "rgba(255,236,210,.65)";
      for (const [dx, dy] of [
        [-2.6, 0.2],
        [0.6, -1.2],
        [3.2, 0.8],
      ]) {
        g.beginPath();
        g.arc(x + dx, bar.y + dy, 0.75, 0, TAU);
        g.fill();
      }
    };
    return [
      {
        area: { x: 0, y: -100, w, h: 100 + Math.max(8, base) },
        still: (g) => {
          const q = seeded(55);
          tree(g, 701, fromRight(1398), 1, 92, 0, light ? 0.8 : 0.62);
          tree(g, 702, fromRight(1340), 1, 64, 1, light ? 0.72 : 0.54);
          tree(g, 703, 38, 1, 70, 2, light ? 0.76 : 0.58);
          /** How high the leaves lie `x` along a page 1440 wide. */
          const heap = (x: number) =>
            Math.max(0, 1 - Math.abs(x - 1250) / 92) ** 1.3 * 15 +
            Math.max(0, 1 - Math.abs(x - 1400) / 70) * 7 +
            Math.max(0, 1 - Math.abs(x - 40) / 70) * 8;
          g.save();
          g.beginPath();
          g.rect(0, -90, w, 91);
          g.clip();
          for (let i = 0; i < 430; i++) {
            const x = i < 250 ? 1160 + q() * 182 : i < 350 ? 1330 + q() * 116 : q() * 110;
            const h = heap(x);
            const y = -1.4 - q() * h;
            if (h < 1 && q() < 0.7) continue;
            const at = i < 350 ? fromRight(x) : x;
            if (q() < 0.62) maple(g, at, y, q() * TAU, 8 + q() * 3.4, leafInk(q), 0.7);
            else oak(g, at, y, q() * TAU, 8 + q() * 3, leafInk(q));
          }
          g.restore();
          scatter(g, { x: 0, y: 0, w, h: 200, r: 0 }, 20, 96, lying, { pile: 0.1, run: 260 });
          if (field) scatter(g, field, 5, 97, lying);
          mushroom(g, fromRight(1140), 0.4, 1.2, red, -0.05);
          mushroom(g, fromRight(1152), 0.4, 0.8, rust, 0.1);
          mushroom(g, 118, 0.4, 1, red, 0.06);
          bars.forEach((bar, i) => timeline(g, bar, i, q));
        },
      },
      {
        area: { x: 0, y: -110, w, h: 112 },
        move: (g, t) => {
          hedgehog(g, fromRight(1206), -1, 1.1, (t / 6) * TAU);
          if (!moving) return;
          const r = seeded(5);
          for (let i = 0; i < 8; i++) {
            const p = (r() + t / PERIOD) % 1;
            const from = i < 6 ? fromRight(1420) - r() * 230 : 80 - r() * 50;
            g.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 3);
            maple(
              g,
              from - p * 40 + Math.sin(p * 12 + i) * 10,
              -96 + p * 90,
              p * 8 + i,
              8 + (i % 3),
              tone(0.8, leaves[i % 5]),
              Math.cos(p * 18 + i),
            );
          }
          g.globalAlpha = 1;
        },
      },
    ];
  };

  const air: Costume["air"] = (g, t, place) =>
    driftDown(g, t, place, 10, PERIOD, (pen, x, y, q, i, p) =>
      maple(pen, x, y, p * 8 + i, 8 + q() * 3, tone(0.8, leaves[i % 5]), Math.cos(p * 19 + i)),
    );

  return { period: PERIOD, avatarMargin: "0 14px 0 8px", scene, fromHeader, dress, footer, air };
};
