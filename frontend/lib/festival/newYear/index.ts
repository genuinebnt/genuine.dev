import { SCENE } from "../backdrop";
import { around, edge, type Costume, type Drawing, type Footer, type MakeCostume, type Part } from "../costume";
import { TAU, seeded, smooth, type Box, type Pen, type Rgb } from "../look";
import { onFacts } from "../onTools";
import { at } from "../pen";
import { rimLight } from "../rim";
import { driftDown, scatter, type Place } from "../scatter";
import { onStrip } from "../strip";
import { fireworks } from "./fireworks";
import { harbour } from "./harbour";
import { houses } from "./houses";
import { partyInks } from "./inks";
import { partyPaper } from "./paper";
import { people } from "./people";
import { quay } from "./quay";
import { newYearStrip } from "./strip";
import { tools } from "./tools";

const PERIOD = 12;
/** How long the confetti on a card stays up when someone points at it. */
const JUMP = 2.4;
/** Every sixth thing lying on an edge is a curl of ribbon. */
const isCurl = (i: number) => i % 6 === 5;

/** A harbour town at five to twelve, and confetti on everything that has an edge. */
export const newYear: MakeCostume = (look, moving) => {
  const strip = onStrip(newYearStrip(look));
  const { light, tone, ground } = look;
  const { gold, rose, blue, cream, paper, lamp } = partyInks(look);
  const { bit, curl, ribbon, balloon } = partyPaper(look);
  const { burst } = fireworks(look);
  const town = houses(look);
  const { far, near } = harbour(look);
  const brass = tone(light ? 0.8 : 0.72, gold);
  const angle = (t: number) => (t / (PERIOD / 2)) * TAU;

  // ── Home ──
  const scene: Costume["scene"] = [{ still: far }, { movesIn: { x: 890, y: 0, w: 550, h: 205 }, move: (g, t) => near(g, t, angle(t), moving) }];
  /** Two paper balls under the header, folded like a fan. */
  const fromHeader: Drawing = {
    area: { x: 600, y: 0, w: 64, h: 34 },
    move: (g, t) => {
      paperBall(g, 618, 12, 8.4, gold, Math.sin(angle(t)) * 0.06);
      paperBall(g, 642, 7, 5.8, rose, Math.sin(angle(t) + 1.2) * 0.08);
    },
  };
  const paperBall = (g: Pen, x: number, thread: number, R: number, ink: Rgb, swing: number) => {
    g.save();
    g.translate(x, 0);
    g.rotate(swing);
    g.strokeStyle = tone(0.5);
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, thread);
    g.stroke();
    g.translate(0, thread + R);
    g.fillStyle = tone(light ? 0.8 : 0.7, ink);
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.fill();
    g.save();
    g.clip();
    g.strokeStyle = tone(light ? 0.5 : 0.44, ink);
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.ellipse(0, 0, R * (i * 0.24 + 0.02), R, 0, 0, TAU);
      g.stroke();
    }
    g.fillStyle = light ? "rgba(255,255,255,.28)" : "rgba(255,255,255,.12)";
    g.beginPath();
    g.ellipse(-R * 0.5, 0, R * 0.24, R, 0, 0, TAU);
    g.fill();
    g.restore();
    g.fillStyle = tone(0.9, gold);
    for (const y of [-R, R]) {
      g.beginPath();
      g.arc(0, y, 1.3, 0, TAU);
      g.fill();
    }
    g.restore();
  };

  // ── The parts of the page ──
  const lying: Place = (g, x, y, q, i) => {
    if (isCurl(i)) curl(g, x - 8, y - 0.4, paper[i % 3], 2 + Math.floor(q() * 2), 5.4, 4.2);
    else bit(g, x, y - 1.2, q, 0, 0.75);
  };
  const onlyBits: Place = (g, x, y, q) => bit(g, x, y - 1.2, q, 0, 0.75);

  const out = people(look);
  const { besideTitle, morningAfter, farSide, stones } = quay(look, moving, out);
  const { timerFuse, thinking, welcome, newYearDate, paperPanel, partySearch, gust, partsRibbon, medalRosette, besideLibrary, besideCalendar, newYearsDay } = tools(look, out, lying);

  /** A few cards have two ribbons thrown over their edge as well, where no words are. */
  const RIBBONS = { w: 50, h: 34 };
  const hasRibbons = ({ box, index, isEmpty }: Part) => index % 7 === 2 && isEmpty({ x: box.w - RIBBONS.w, y: 0, ...RIBBONS });
  const ribbons = (g: Pen, { box, index }: Part) => {
    const first = index % 2 ? 0 : 1;
    ribbon(g, box.w - 28, -0.6, 30, paper[first]);
    ribbon(g, box.w - 41, -0.6, 20, paper[first + 1]);
  };
  const card = (part: Part): Drawing => {
    const { box, index } = part;
    const count = box.w > 500 ? 15 : box.w > 300 ? 11 : 8;
    const thrown = hasRibbons(part);
    return {
      area: edge(box, 8, RIBBONS.h),
      still: (g) => {
        scatter(g, box, count, index + 3, lying);
        if (thrown) ribbons(g, part);
      },
      touched: {
        area: edge(box, 60, RIBBONS.h),
        lasts: JUMP,
        draw: (g, _, since) => {
          const p = since > 0 && since < JUMP ? since / JUMP : 0;
          scatter(g, box, count, index + 3, (pen, x, y, q, i) => {
            if (p === 0 || isCurl(i)) return lying(pen, x, y, q, i, 0);
            const up = (22 + q() * 34) * Math.sin(p * Math.PI) * (1 - p * 0.3);
            const aside = (q() - 0.5) * 34 * p * (1 - p) * 4;
            bit(pen, x + aside, y - 1.2 - up, q, p * 8, Math.cos(p * 12 + i));
          });
          if (thrown) ribbons(g, part);
        },
      },
    };
  };

  /** The harbour lies along the foot of the facts over ⌘K's rows. */
  const harbourLead = (part: Part) =>
    onFacts(part, {
      ground: (g, x, w, floor) => {
        farSide(g, x, w, floor - 1, 17);
        stones(g, x, w, floor);
      },
      stands: [
        (g) => {
          at(g, 10, 0, 0, 0.94, () => out.lampPost(g));
          at(g, -10, 1, 0, 1.05, () => out.child(g, 0));
        },
        (g) => at(g, 0, 1, 0, 1.2, () => out.rockets(g)),
        (g) => at(g, 0, 0, 0, 1.1, () => out.pair(g)),
      ],
    });

  /** The progress ring is a clock face: a mark lights for every minute of the way. */
  const clock = ({ box, share }: Part): Drawing => ({
    area: around(box, 9),
    still: (g) => {
      const x = box.w / 2;
      const y = box.h / 2;
      const R = box.w / 2;
      const ring = (r: number, width: number, ink: string) => {
        g.strokeStyle = ink;
        g.lineWidth = width;
        g.beginPath();
        g.arc(x, y, r, 0, TAU);
        g.stroke();
      };
      ring(R - 3, 7, ground);
      ring(R, 1.8, brass);
      ring(R - 2.4, 0.7, tone(0.4, gold));
      minuteMarks(g, x, y, R - 3.6, { long: 4.8, short: 2.4 }, (i) => (i < share * 60 ? tone(0.95, gold) : tone(light ? 0.45 : 0.42)));
      g.fillStyle = brass;
      g.fillRect(x - 2.4, y - R - 3.6, 4.8, 3.4);
      g.strokeStyle = brass;
      g.lineWidth = 1.1;
      g.beginPath();
      g.arc(x, y - R - 5.4, 2.2, 0, TAU);
      g.stroke();
    },
  });
  const minuteMarks = (g: Pen, x: number, y: number, R: number, length: { long: number; short: number }, ink: (i: number, hour: boolean) => string) => {
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU;
      const hour = i % 5 === 0;
      const inner = R - (hour ? length.long : length.short);
      g.strokeStyle = ink(i, hour);
      g.lineWidth = hour ? 1.5 : 0.7;
      g.beginPath();
      g.moveTo(x + Math.sin(a) * inner, y - Math.cos(a) * inner);
      g.lineTo(x + Math.sin(a) * R, y - Math.cos(a) * R);
      g.stroke();
    }
  };

  /** A string of small flags in place of a section's line. */
  const flags = ({ box, index }: Part): Drawing => ({
    area: around(box, 10),
    still: (g) => {
      const swags = Math.max(1, Math.round(box.w / 150));
      const width = box.w / swags;
      const y = box.h / 2 - 2.6;
      for (let k = 0; k < swags; k++) {
        const at = (u: number) => [k * width + width * u, y + 20 * u * (1 - u)] as const;
        g.strokeStyle = tone(0.5);
        g.lineWidth = 0.8;
        g.beginPath();
        for (let i = 0; i <= 20; i++) g.lineTo(...at(i / 20));
        g.stroke();
        const count = Math.round(width / 13);
        for (let i = 0; i < count; i++) {
          const [x, top] = at((i + 0.5) / count);
          const ink = paper[(i + k * 2 + index) % paper.length];
          g.fillStyle = ink === cream && light ? tone(1, [222, 206, 176]) : tone(light ? 0.82 : 0.68, ink);
          g.beginPath();
          g.moveTo(x - 3.4, top);
          g.lineTo(x + 3.4, top);
          g.lineTo(x, top + 6.6);
          g.fill();
        }
        g.fillStyle = tone(0.7);
        g.beginPath();
        g.arc(k * width, y, 1.2, 0, TAU);
        g.fill();
      }
    },
  });

  /** The reading tools' round button is a pocket watch. */
  const pocketWatch = ({ box }: Part): Drawing => ({
    area: { x: -2, y: -18, w: box.w + 4, h: box.h + 20 },
    still: (g) => {
      const x = box.w / 2;
      const R = box.w / 2;
      const metal = tone(light ? 0.8 : 0.74, gold);
      g.strokeStyle = metal;
      for (const [r, width] of [[R - 0.6, 2], [R - 3.4, 0.7]]) {
        g.lineWidth = width;
        g.beginPath();
        g.arc(x, R, r, 0, TAU);
        g.stroke();
      }
      minuteMarks(g, x, R, R - 4.8, { long: 3.8, short: 1.8 }, (_, hour) => (hour ? metal : tone(0.45)));
      g.fillStyle = metal;
      g.beginPath();
      g.roundRect(x - 4.4, -5.6, 8.8, 5.4, 1.2);
      g.fill();
      g.strokeStyle = metal;
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(x, -10, 4.6, 0, TAU);
      g.stroke();
    },
  });

  /** A paper hat, tipped to one side. */
  const partyHat = ({ box }: Part): Drawing => ({
    area: around(box, 16),
    still: (g) => {
      const R = box.w / 2;
      g.translate(R, R);
      // The hat sits behind the avatar's own circle.
      g.beginPath();
      g.rect(-70, -70, 140, 140);
      g.arc(0, 0, R + 0.4, 0, TAU);
      g.clip("evenodd");
      g.rotate(0.72);
      const tall = R * 1.28;
      const half = R * 0.62;
      const brim = -R * 0.86;
      g.beginPath();
      g.moveTo(-half, brim);
      g.quadraticCurveTo(0, brim + 3.4, half, brim);
      g.lineTo(0, brim - tall);
      g.closePath();
      g.fillStyle = tone(light ? 0.86 : 0.8, rose);
      g.fill();
      g.save();
      g.clip();
      g.strokeStyle = light ? tone(1, [255, 244, 226]) : tone(0.86, cream);
      g.lineWidth = 2.1;
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.moveTo(-half * 1.2, brim - 2 - i * 6.2);
        g.lineTo(half * 1.2, brim - 7 - i * 6.2);
        g.stroke();
      }
      g.restore();
      g.fillStyle = tone(0.9, gold);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        g.beginPath();
        g.arc(Math.cos(a) * 2, brim - tall + Math.sin(a) * 2, 1.3, 0, TAU);
        g.fill();
      }
    },
  });

  const dress: Costume["dress"] = (part) => {
    const { box, index } = part;
    switch (part.kind) {
      case "card":
        return card(part);
      case "tile":
        // By night the fireworks and the clock's lit face catch the edge of the count tiles under them.
        return {
          area: { x: 0, y: -8, w: box.w, h: box.h + 8 },
          still: (g) => {
            if (!light) {
              rimLight(g, box, 1262 - part.sheetX, 110, 0.5, gold);
              rimLight(g, box, 1146 - part.sheetX, 60, 0.4, lamp);
            }
            scatter(g, box, 8, index + 3, lying);
          },
        };
      case "button":
        return { area: edge(box, 7, 4), still: (g) => scatter(g, box, 3, index + 50, lying) };
      case "bar":
        return { area: edge(box, 7, 4), still: (g) => scatter(g, box, box.w > 200 ? 6 : 3, index + 61, onlyBits) };
      case "avatar":
        return partyHat(part);
      case "rule":
        return flags(part);
      case "ring":
        return clock(part);
      case "tools":
        return pocketWatch(part);
      case "strip":
        return strip(part);
      case "shelf":
        return besideTitle(part);
      case "lost":
      case "empty":
        return morningAfter(part);
      case "search":
        return partySearch(part);
      case "lead":
        return harbourLead(part);
      case "key":
        return { area: edge(box, 5, 3), still: (g) => scatter(g, box, 2, index + 71, onlyBits) };
      case "panel":
        return paperPanel(part);
      case "welcome":
        return welcome(part);
      case "thinking":
        return thinking(part);
      case "timer":
        return timerFuse(part);
      case "date":
        return newYearDate(part);
      case "parts":
        return partsRibbon(part);
      case "medal":
        return medalRosette(part);
      case "heading":
        return besideLibrary(part);
      case "calendar":
        return besideCalendar(part);
      case "day":
        return newYearsDay(part);
      default:
        return null;
    }
  };

  // ── The footer ──
  const footer = ({ w, field, bars, ground: base }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    return [
      {
        area: { x: 0, y: -64, w, h: 64 + Math.max(8, base) },
        still: (g) => {
          const shade = light ? 0.18 : 0.17;
          const lit = light ? 0.12 : 0.34;
          town(g, 77, Math.max(130, fromRight(1030)), fromRight(1446), 1, 14, 46, shade, lit, (x) => 0.45 + 0.55 * smooth((x - fromRight(1010)) / 260));
          town(g, 78, -6, 112, 1, 10, 34, shade, lit);
          g.fillStyle = tone(0.3);
          g.fillRect(0, -0.4, w, 1.4);
          scatter(g, { x: 0, y: 0, w, h: 200, r: 0 }, 44, 93, onlyBits, { pile: 0.2, run: 300 });
          if (field) scatter(g, field, 9, 94, onlyBits);
          litWindows(g, bars);
        },
      },
      {
        area: { x: 0, y: -160, w, h: 160 },
        move: moving
          ? (g, t) => {
              if (light) {
                const q = angle(t);
                for (const [i, [x, y, size, ink]] of ([[fromRight(1180), 92, 0.8, gold], [fromRight(1206), 80, 0.64, rose], [60, 84, 0.6, blue]] as [number, number, number, Rgb][]).entries())
                  balloon(g, x + Math.sin(q * 0.5 + i) * 6, -y + Math.sin(q + i * 1.4) * 4, size, ink, Math.sin(q + i) * 0.06);
              } else {
                for (const [i, [x, y, R, ink, start]] of ([[1230, 96, 34, gold, -1.05], [1352, 84, 26, rose, 3.2], [1130, 88, 24, blue, 6.6]] as [number, number, number, Rgb, number][]).entries()) {
                  const age = ((t - start + PERIOD) % PERIOD) / 2.8;
                  if (age < 1) burst(g, fromRight(x), -y, R, age, ink, i + 20);
                }
              }
            }
          : undefined,
      },
    ];
  };
  /** The bars of the timeline become houses: a window for every few minutes of reading. */
  const litWindows = (g: Pen, bars: Box[]) => {
    const q = seeded(5);
    g.fillStyle = light ? "rgba(255,255,255,.9)" : "rgba(255,226,160,.95)";
    for (const bar of bars)
      for (let y = bar.y + 2.4; y < bar.y + bar.h - 2.6; y += 4.4)
        for (const x of [1.1, 3.5]) if (q() >= 0.24 && x + 1.4 < bar.w) g.fillRect(bar.x + x, y, 1.4, 2);
  };

  const air: Costume["air"] = (g, t, place) => driftDown(g, t, place, 12, PERIOD, (pen, x, y, q, i, p) => bit(pen, x, y, q, p * 9 + i, Math.cos(p * 22 + i)));

  return { period: PERIOD, day: "01-01", gust, avatarMargin: "0 14px 0 6px", scene, fromHeader, dress, footer, air };
};
