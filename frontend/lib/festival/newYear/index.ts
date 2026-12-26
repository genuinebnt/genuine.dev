import { ownOf } from "../../themeOptions";
import { SCENE } from "../backdrop";
import { CLEAR_CORNER, PLAIN_NUMBERS, around, edge, type Costume, type Drawing, type Footer, type MakeCostume, type Part, type Parts, type Theme } from "../costume";
import { iconOnMark } from "../icon";
import { TAU, seeded, smooth, type Box, type Pen, type Rgb } from "../look";
import { onFacts } from "../onTools";
import { at } from "../pen";
import { rimLight } from "../rim";
import { driftDown, gather, onBar, scatter, smaller, withFallingBeside, type Falling, type Place } from "../scatter";
import { trifleAt, trifleOn, withStanding } from "../standing";
import { onStrip } from "../strip";
import { newYearAlive } from "./alive";
import { fireworks } from "./fireworks";
import { flagLine } from "./flags";
import { harbour } from "./harbour";
import { houses } from "./houses";
import { partyInks } from "./inks";
import { keepsakes } from "./keepsakes";
import { minutesLine } from "./minutes";
import { partyPaper } from "./paper";
import { newYearPages } from "./pages";
import { people } from "./people";
import { quay } from "./quay";
import { newYearStrip } from "./strip";
import { tools } from "./tools";

const PERIOD = 12;
/** How long the confetti on a card stays up when someone points at it. */
const JUMP = 2.4;
/** Half the width of what stands on a card, and of one piece of confetti. */
const [FOOT, FLAKE] = [17, 4];

/** A harbour town at five to twelve, and confetti on everything that has an edge. */
const make: MakeCostume = (look, moving) => {
  const alive = newYearAlive(look);
  const strip = onStrip(newYearStrip(look));
  const { light, tone, ground } = look;
  const { gold, rose, blue, cream, paper, lamp } = partyInks(look);
  const { bit, curl, ribbon, balloon } = partyPaper(look);
  const { burst } = fireworks(look);
  const own = ownOf("new_year", look);
  const lines = { minutes_to_midnight: minutesLine(look), paper_flags: flagLine(look) };
  const { row: town } = houses(look);
  const { far, near } = harbour(look);
  const brass = tone(light ? 0.8 : 0.72, gold);
  const angle = (t: number) => (t / (PERIOD / 2)) * TAU;

  // ── Home ──
  const scene: Costume["scene"] = [{ still: far }, { movesIn: { x: 890, y: 0, w: 550, h: 205 }, move: (g, t) => near(g, t, angle(t), moving) }];

  // ── The parts of the page ──
  /** Confetti on an edge, larger than in the air: any smaller it looks like crumbs. */
  const flake = (g: Pen, x: number, y: number, q: () => number, a: number, turn: number) => at(g, x, y - 1.5, 0, 1.25, () => bit(g, 0, 0, q, a, turn));
  const onlyBits: Place = (g, x, y, q) => flake(g, x, y, q, 0, 0.75);
  /**
   * Confetti on a box, dropped by `drop`, after a few paper streamers. None of it lies on a streamer or on what stands at `middle`: what would is
   * put beside it.
   */
  const strewn = (box: Box, middle: number | null, streamers: number, drop: Place = onlyBits): Place => {
    const taken: [from: number, to: number][] = middle === null ? [] : [[box.x + middle - FOOT, box.x + middle + FOOT]];
    const isFree = (x: number, half: number) => x - half > box.x + box.r * 0.5 && x + half < box.x + box.w - box.r * 0.5 && taken.every(([from, to]) => x + half <= from || x - half >= to);
    const besideAll = (x: number, half: number) => {
      const others = taken.flatMap(([from, to]) => {
        const out = half + Math.max(0, Math.min(x - from, to - x)) * 0.35;
        return [from - out, to + out];
      });
      return [x, ...others.sort((a, b) => Math.abs(a - x) - Math.abs(b - x))].find((at) => isFree(at, half)) ?? x;
    };
    return (g, x, y, q, i, wind) => {
      if (i >= streamers) return drop(g, besideAll(x, FLAKE), y, q, i, wind);
      const [ink, tall] = [paper[Math.floor(q() * 3)], 5.8 + q() * 1.2];
      const half = tall * 1.7 + 2;
      const from = besideAll(x, half) - half;
      taken.push([from, from + half * 2]);
      curl(g, from + 3, y, ink, tall);
    };
  };

  const out = people(look);
  const { onCards, trifle } = keepsakes(look, out);
  const { besideTitle, overTown, morningAfter, farSide, stones } = quay(look, moving, out);
  const { thinking, welcome, newYearDate, paperPanel, partySearch, partsRibbon, medalRosette, besideLibrary, besideCalendar, newYearsDay } = tools(look, out, { overTown }, strewn);

  /** A few cards that have nothing standing on them have two ribbons thrown over their edge as well, where no words are. */
  const RIBBONS = { w: 50, h: 34 };
  const hasRibbons = ({ box, index, isEmpty }: Part, at: number | null) => at === null && index % 7 === 2 && isEmpty({ x: box.w - RIBBONS.w, y: 0, ...RIBBONS });
  const ribbons = (g: Pen, { box, index }: Part) => {
    const first = index % 2 ? 0 : 1;
    ribbon(g, box.w - 28, -0.6, 30, paper[first]);
    ribbon(g, box.w - 41, -0.6, 20, paper[first + 1]);
  };
  const card = (part: Part, at: number | null): Drawing => {
    const { box, index } = part;
    const count = box.w > 500 ? 9 : box.w > 300 ? 7 : 5;
    const thrown = hasRibbons(part, at);
    const streamers = index % 2;
    const middle = at ?? (thrown ? box.w - RIBBONS.w : null);
    return {
      area: edge(box, 8, RIBBONS.h),
      still: (g) => {
        gather(g, box, middle, count, index, strewn(box, middle, streamers));
        if (thrown) ribbons(g, part);
      },
      touched: {
        area: edge(box, 60, RIBBONS.h),
        lasts: JUMP,
        draw: (g, _, since) => {
          const p = since > 0 && since < JUMP ? since / JUMP : 0;
          const thrownUp: Place = (pen, x, y, q, i) => {
            const up = (22 + q() * 34) * Math.sin(p * Math.PI) * (1 - p * 0.3);
            const aside = (q() - 0.5) * 34 * p * (1 - p) * 4;
            flake(pen, x + aside, y - up, q, p * 8, Math.cos(p * 12 + i));
          };
          gather(g, box, middle, count, index, strewn(box, middle, streamers, p ? thrownUp : onlyBits));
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
        (g) => at(g, 0, 0, 0, 1.04, () => out.player(g)),
        (g) => at(g, 0, 0, 0, 1.1, () => out.gull(g)),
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

  /** The reading tools' round button is a pocket watch. */
  const pocketWatch = ({ box }: Part): Drawing => ({
    area: { x: -2, y: -10, w: box.w + 4, h: box.h + 12 },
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
      g.roundRect(x - 3.6, -3, 7.2, 3.6, 1);
      g.fill();
      g.strokeStyle = metal;
      g.lineWidth = 1.3;
      g.beginPath();
      // Low, for the words of a panel end right over it.
      g.arc(x, -5, 2.8, 0, TAU);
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
      // Leant far enough that its bobble stays under the window's edge.
      g.rotate(0.9);
      const tall = R * 1.16;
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

  const parts: Parts = {
    card: (part) => withStanding(part, (at) => card(part, at), onCards),
    // By night the fireworks and the clock's lit face catch the edge of the count tiles under them.
    tile: (part) => {
      const { box, index } = part;
      return {
        area: { x: 0, y: -14, w: box.w, h: box.h + 14 },
        still: (g) => {
          if (!light) {
            rimLight(g, box, 1262 - part.sheetX, 110, 0.5, gold);
            rimLight(g, box, 1146 - part.sheetX, 60, 0.4, lamp);
          }
          scatter(g, box, 8, index + 3, strewn(box, trifleAt.tile(box, index), 1));
          trifleOn.tile(g, box, index, trifle);
        },
      };
    },
    button: ({ box, index }) => ({ area: edge(box, 7, 4), still: (g) => scatter(g, box, 3, index + 50, strewn(box, null, 1)) }),
    bar: (part) => onBar(part, [3, 6], onlyBits, trifle),
    avatar: partyHat,
    rule: lines[own.line],
    ring: clock,
    tools: pocketWatch,
    strip,
    shelf: (part) => withFallingBeside(part, besideTitle(part), moving, smaller(confetti, 9, 0.7)),
    lost: morningAfter,
    empty: morningAfter,
    search: partySearch,
    lead: harbourLead,
    key: ({ box, index }) => ({ area: edge(box, 5, 3), still: (g) => scatter(g, box, 2, index + 71, onlyBits) }),
    panel: paperPanel,
    welcome,
    thinking,
    date: newYearDate,
    parts: partsRibbon,
    medal: medalRosette,
    heading: besideLibrary,
    calendar: besideCalendar,
    day: newYearsDay,
    numeral: PLAIN_NUMBERS,
    mark: iconOnMark(alive.icon),
  };

  // ── The footer ──
  const footer = ({ w, field, bars, ground: base, isLow }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    return [
      {
        area: { x: 0, y: -110, w, h: 110 + Math.max(8, base) },
        still: (g) => {
          const shade = light ? 0.18 : 0.17;
          const lit = [0.12, 0.34] as const;
          town(g, 77, Math.max(130, fromRight(1030)), fromRight(1446), 1, 14, isLow ? 34 : 46, shade, lit, (x) => 0.45 + 0.55 * smooth((x - fromRight(1010)) / 260));
          town(g, 78, -6, 112, 1, 10, 34, shade, lit);
          g.fillStyle = tone(0.3);
          g.fillRect(0, -0.4, w, 1.4);
          scatter(g, { x: 0, y: 0, w, h: 200, r: 0 }, 44, 93, onlyBits, { pile: 0.2, run: 300 });
          // Those who watch from this side of the water.
          at(g, fromRight(1236), 0, 0, isLow ? 0.74 : 0.86, () => out.lampPost(g));
          at(g, fromRight(1300), 0, 0, 0.86, () => out.telescope(g));
          at(g, fromRight(1190), 0, 0, 0.8, () => out.rockets(g));
          if (field) {
            scatter(g, field, 9, 94, onlyBits, { clearOf: field.w - 26 });
            trifle(g, field.x + field.w - 26, 0, { y: field.y });
          }
          litWindows(g, bars);
        },
      },
      {
        area: { x: 0, y: -160, w, h: 160 },
        move: moving && !isLow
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

  const confetti: Falling = { count: 12, seconds: PERIOD, half: 3.7, place: (g, x, y, q, i, p) => bit(g, x, y, q, p * 9 + i, Math.cos(p * 22 + i)) };
  const air: Costume["air"] = (g, t, page) => driftDown(g, t, page, confetti);
  const falls = { ...confetti, count: 18 };

  return { period: PERIOD, day: "01-01", avatarMargin: "0 14px 0 6px", scene, corner: CLEAR_CORNER, parts, footer, air, falls, ...alive };
};

export const newYear: Theme = { make, pages: newYearPages };
