import { ownOf } from "../../themeOptions";
import { timeNow } from "../clock";
import { TAU, smooth, type Pen } from "../look";
import { THIN, isCorner, type Stand, type WorldTools } from "../worldTools";
import type { ClockTown } from "./tools";
import { BLUED, ENAMEL, IRON, ROSE, RUBY, SERIF, SLATE, STONE, VERDIGRIS, WOOD, n, ticking } from "./things";

const MONO = "700 {} ui-monospace, monospace";
/** The tram beside the Articles title: where it waits at the stop, its left end there, and how large it is. */
const TRAM = { at: -158, end: -213, size: 0.98 };
/** It comes out from behind the wheelhouse, whose folded door ends at `door`, and from there it has `way` to go to the stop. */
const COMES = { door: 30.6, way: 246 };
/** The great clock, a long way behind the street. */
const FAR_CLOCK = -500;

/** How far the tram is past the stop at `t` of its minute. Below 0 it is still on its way in. */
function pastTheStop(t: number) {
  if (t > 40) return -COMES.way * Math.max(0, 1 - (t - 40) / 12) ** 1.5;
  const since = Math.max(0, t - 8);
  return since < 4 ? 3.5 * since ** 2 : 56 + 28 * (since - 4);
}
/** The small car rolls a little way along the street and back, four times a minute, with a rest at both ends. */
const shunted = (t: number) => {
  const u = t % 15;
  return 10 * (smooth((u - 3) / 4.5) - smooth((u - 10.5) / 4.5));
};

/** Next leap day's year, for a calendar that has to know it. */
function nextLeapYear(now: Date) {
  const isLeap = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  let year = now.getFullYear() + (now.getMonth() > 1 ? 1 : 0);
  while (!isLeap(year)) year++;
  return year;
}

/** The town beside the titles of pages, and where a page is missing. */
export function clockPlaces({ look, things, people, buildings, trams, trifles, moving }: ClockTown): Pick<WorldTools, "land" | "onward" | "shelf" | "library" | "calendar" | "lost"> {
  const { light, pick, hue, near: k, mid, back, distant, metal, shine, wheel, jewel, screw, streetLamp, postClock, seedHead, mist } = things;
  const { wondering, holding, passenger, dog } = people;
  const { house, row, chimney, wheelhouse, greatWheel, farClock } = buildings;
  const { tram, stop, springCar } = trams;
  const { drawers, wood } = trifles;

  /** Everything drawn so far grows thin at both ends of a stretch. The land comes first on its canvas, so nothing else is touched. */
  const thinEnds = (g: Pen, x: number, w: number, y: number, high: number, end: number) => {
    const mask = g.createLinearGradient(x, 0, x + w, 0);
    for (let i = 0; i <= 8; i++) for (const share of [(i / 8) * end, 1 - (i / 8) * end]) mask.addColorStop(share, `rgba(0,0,0,${smooth(i / 8)})`);
    g.globalCompositeOperation = "destination-in";
    g.fillStyle = mask;
    g.fillRect(x, y - high, w, high + 8);
    g.globalCompositeOperation = "source-over";
  };
  const slope = (x: number, seed: number) => 0.6 + 0.28 * Math.sin(x / 130 + seed) + 0.12 * Math.sin(x / 47 + seed * 2);
  const hill = (g: Pen, x: number, w: number, y: number, high: number, seed: number, colour: string) => {
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(x, y);
    for (let i = 0; i <= 40; i++) g.lineTo(x + (w * i) / 40, y - high * slope(x + (w * i) / 40, seed));
    g.lineTo(x + w, y);
    g.fill();
  };
  const paving = (g: Pen, x: number, w: number, y: number) => {
    k.plate(g, x, y - 1.4, w, 4, 0, hue(STONE, 0.3), 0);
    k.draw(g, `M${n(x)} ${n(y - 1.4)}l${n(w)} 0`, 0.6, hue(IRON, 0.3));
  };

  const land: WorldTools["land"] = (g, x, w, y, high) => {
    hill(g, x, w, y, high * 1.3, 2, hue(SLATE, 0.84));
    row(g, 7, x + 4, x + w - 12, (u) => y - high * 0.42 * slope(u, 1), { s: high / 15, away: 0.68, k: distant, gap: 0.7 });
    hill(g, x, w, y, high * 0.46, 1, hue(SLATE, 0.76));
    paving(g, x, w, y);
    thinEnds(g, x, w, y, high * 2.4, Math.min(0.24, 60 / w));
  };
  const onward: WorldTools["onward"] = (g, x, w) => {
    if (!light) mist(g, x + w * 0.55, -26, w * 0.46, 66, 0.8);
    hill(g, x, w, 0, 48, 4, hue(SLATE, 0.86));
    row(g, 5, x + 8, x + w - 40, (u) => -13 - 9 * slope(u, 1), { s: 1.9, away: 0.66, k: distant, gap: 1.3 });
    g.fillStyle = hue(SLATE, 0.76);
    g.beginPath();
    g.moveTo(x, 0);
    for (let u = x; u <= x + w; u += 20) g.lineTo(u, -15 - 9 * slope(u, 1));
    g.lineTo(x + w, 0);
    g.fill();
    mist(g, x + w * 0.4, -3, w * 0.4, 9, 0.6);
    row(g, 11, x + 24, x + w - 880, () => 0, { s: 3.1, away: 0.5, k: back, gap: 0.5 });
    if (w > 700) row(g, 23, x + w - 670, x + w - 490, () => 0, { s: 3.4, away: 0.46, k: back });
    paving(g, x, w, 0);
    thinEnds(g, x, w, 0, 124, 84 / w);
  };

  const post = (g: Pen) => (postClock(g, k), seedHead(g, 9, 0, 11, 1.4), seedHead(g, 13, 0, 7, 1));
  const lamp = (g: Pen) => streetLamp(g, k, 0, 0, 0.86);
  const lampAway = (g: Pen) => streetLamp(g, mid, 0, 0, 0.62, { away: 0.42 });
  const waitingHere = (g: Pen) => (stop(g, k), k.at(g, -10, -7.4, 0.96, () => passenger(g)));
  const FARTHER: readonly Stand[] = [[FAR_CLOCK, (g) => k.at(g, 0, 12.6, 1, () => farClock(g))], [-592, lampAway], [-286, (g) => streetLamp(g, mid, 0, 0, 0.8, { away: 0.24 })]];

  // ── What moves in the street ──
  const { tram: runs } = ownOf("clockwork", look);
  /** What the tram leaves the street through on the left, where the street itself thins out. It is kept for as long as the street begins at `from`. */
  let gate: { from: number; paint: CanvasGradient } | null = null;
  const gateAt = (g: Pen, from: number) => {
    if (gate?.from === from) return gate.paint;
    const paint = g.createLinearGradient(from, 0, Math.min(from + THIN, TRAM.end), 0);
    for (let i = 0; i <= 8; i++) paint.addColorStop(i / 8, `rgba(0,0,0,${1 - smooth(i / 8)})`);
    gate = { from, paint };
    return paint;
  };
  /** It waits at the stop, goes on down the street, and after a while the next one comes in. */
  const passing = (g: Pen, t: number, from: number) => {
    const past = runs ? pastTheStop(t) : 0;
    g.save();
    g.beginPath();
    g.rect(from - 20, -64, COMES.door - from + 20, 70);
    g.clip();
    k.at(g, TRAM.at - past, 0, TRAM.size, () => tram(g, { k, paint: BLUED, name: "tock", to: "UTC", rolled: 14 + past / TRAM.size }));
    g.globalCompositeOperation = "destination-out";
    g.fillStyle = gateAt(g, from);
    g.fillRect(from - 20, -64, Math.min(from + THIN, TRAM.end) - from + 20, 70);
    g.restore();
  };
  /** The hand that shows a dial is going, on one of radius `r`. */
  const secondHand = (g: Pen, y: number, r: number, ink: string) =>
    k.at(g, 0, y, r, () => {
      k.draw(g, "M0 .22L0-.8", 0.045, ink);
      k.disc(g, 0, 0, 0.05, ink, 0);
    }, moving ? (ticking(timeNow().seconds) / 60) * TAU : 0);

  // ── Where the parts are kept ──
  /** From -76 to 66, 98 high. */
  const partsHouse = (g: Pen) => {
    k.form(g, "M-76-74L-64-92L54-92L66-74Z", hue(SLATE), 0.55);
    for (let v = 1; v < 4; v++) k.draw(g, `M${-76 + v * 3} ${-74 - v * 4.5}L${66 - v * 3} ${-74 - v * 4.5}`, 0.28);
    k.plate(g, -65, -93.4, 120, 2.2, 0.6, metal.brass, 0.4);
    chimney(g, k, { middle: 38, wide: 7.6, top: -103, foot: () => -88.4 }, 0, 0.5);
    k.plate(g, -72, -72, 134, 72, 0, hue(ENAMEL, 0, 0.03), 0.55);
    k.plate(g, -77, -75, 144, 3, 1.4, metal.brass, 0.45);
    k.plate(g, -60, -70, 110, 9.6, 0.4, hue(VERDIGRIS, 0, 0.18), 0.45);
    k.label(g, "least recently wound", -5, -65, 6.6, pick("#fbf5e2", "rgb(244,226,186)"), SERIF);
    k.plate(g, -64, -58, 118, 58, 0.3, pick("rgb(206,214,222)", "rgb(112,84,56)"), 0.5);
    shine(g, -4, -34, 70, 0.4);
    drawers(g, -60, -54.6, 11, 6);
    // One drawer is out: whoever is up the ladder on its rail has it in hand.
    k.plate(g, 0.4, -45.8, 9.2, 7.6, 0.4, pick("rgb(84,66,58)", "rgb(46,34,28)"), 0.3);
    k.plate(g, -64, -57.6, 118, 1.6, 0.4, metal.brass, 0.35);
    const rung = pick("rgb(226,204,170)", "rgb(196,154,106)");
    k.draw(g, "M17-57L24 0M27-57L34 0", 1.5, k.line);
    k.draw(g, "M17-57L24 0M27-57L34 0", 0.9, rung);
    for (let i = 1; i < 11; i++) k.draw(g, `M${n(17 + i * 0.64)} ${n(-57 + i * 5.2)}l10 0`, 1, rung);
    k.plate(g, 7, -40.4, 6.2, 5, 0.3, wood, 0.4);
    k.at(g, 22, -21.4, 1, () => holding(g));
    k.plate(g, -72, -2, 134, 2, 0, hue(STONE), 0.4);
  };

  // ── What day it is ──
  /** From -56 to 58, 100 high: a wheel with a tooth for each day, and a hand crank for whoever comes at midnight. */
  const calendarHouse = (g: Pen) => {
    const now = new Date();
    k.form(g, "M-52 0L-52-72C-52-90-30-98 0-98C30-98 52-90 52-72L52 0Z", hue(ENAMEL, 0, 0.03), 0.55);
    k.draw(g, "M-54-71C-54-92-30-100.4 0-100.4C30-100.4 54-92 54-71", 4.6, k.line);
    k.draw(g, "M-54-71C-54-92-30-100.4 0-100.4C30-100.4 54-92 54-71", 3.6, hue(SLATE));
    shine(g, 0, -76, 50, 0.4);
    const words = [now.toLocaleDateString("en", { weekday: "short" }), `${now.getDate()}`, now.toLocaleDateString("en", { month: "short" })];
    for (const [i, word] of words.entries()) {
      const x = (i - 1) * 25;
      k.plate(g, x - 11.6, -85, 23.2, 14, 1.4, metal.brass, 0.45);
      k.plate(g, x - 10, -83.4, 20, 10.8, 0.6, metal.enamel, 0.35);
      k.label(g, word, x, -77.8, i === 1 ? 9.4 : 7.8, i === 1 ? pick(hue(RUBY, 0, 0.1), "rgb(160,52,70)") : metal.ink, "700 {} Georgia, serif");
    }
    const open = "M-43 0L-43-50C-43-61-26-65 0-65C26-65 43-61 43-50L43 0Z";
    k.form(g, open, pick("rgb(202,211,220)", "rgb(110,84,56)"), 0);
    k.inside(g, open, () => {
      shine(g, 0, -40, 70, 0.5);
      k.plate(g, -50, -31.4, 100, 3, 0, metal.deep, 0.35);
      const today = ((now.getDate() - 1) / 31) * TAU;
      wheel(g, k, -14, -30, { teeth: 31, m: 1.6, arms: 0, turn: -Math.PI / 2 - today });
      k.disc(g, -14, -30, 20.4, metal.enamel, 0.35);
      for (let i = 0; i < 31; i++) k.at(g, -14, -30, 1, () => (i % 5 === 4 || i === 0 ? k.label(g, `${i + 1}`, 0, -16.6, 5, metal.ink, "600 {} Georgia, serif") : i % 5 === 1 || i % 5 === 2 ? k.draw(g, "M0-15.6L0-18", 0.6, metal.ink) : null), (i / 31) * TAU - today);
      k.disc(g, -14, -30, 11, metal.brass, 0.4);
      jewel(g, k, -14, -30, 3);
      k.form(g, "M-16.6-60.6L-11.4-60.6L-14-54.4Z", metal.ruby, 0.35);
      wheel(g, k, 17.8, -30, { teeth: 8, m: 1.6, turn: Math.PI / 8 - 0.1, colour: metal.steel });
      jewel(g, k, 17.8, -30, 2.2);
      k.draw(g, "M17.8-30L22.4-17.6L25.6-17.6", 2, k.line);
      k.draw(g, "M17.8-30L22.4-17.6L25.6-17.6", 1.2, metal.steel);
      k.at(g, 32.4, 0, 1.12, () => k.at(g, 0, -1.4, 1, () => holding(g)));
    });
    k.draw(g, open, 2.6, hue(STONE));
    k.draw(g, open, 0.5);
    for (const x of [-47.6, 47.6]) screw(g, k, x, -40, 1.9, x);
    k.at(g, 74, 0, 1, () => {
      k.draw(g, "M0 0L0-30", 1.7, k.line);
      k.draw(g, "M0 0L0-30", 1, hue(IRON));
      k.plate(g, -19, -45, 38, 19, 1.2, metal.enamel, 0.5);
      k.label(g, "next Feb 29:", 0, -39.6, 5.6, metal.ink, "600 {} Georgia, serif");
      k.label(g, `${nextLeapYear(now)}`, 0, -31.8, 8, pick(hue(BLUED), "rgb(54,78,150)"), "700 {} Georgia, serif");
    });
  };

  // ── The hour that does not exist ──
  const lost: WorldTools["lost"] = {
    deep: { phone: 40, wide: 78 },
    headroom: { phone: 56, empty: 88, lost: 118 },
    draw: (g, { w, h, ground: top, phone, besideNumber }, s) => {
      const from = phone ? 0 : w * 0.1;
      const y = (top + h) / 2 + (phone ? 6 : 12);
      hill(g, from, w, y, 62 * s, 5, hue(SLATE, 0.85));
      row(g, 9, from + 10, w, (u) => y - 14 * s * slope(u, 1), { s: 2.2 * s, away: 0.64, k: distant, gap: 0.2, groups: true });
      hill(g, from, w, y, 16 * s, 1, hue(SLATE, 0.76));
      k.plate(g, from, y - 1.4, w, h - y + 6, 0, hue(STONE, 0.3), 0);
      k.draw(g, `M${from} ${n(y - 1.4)}L${w} ${n(y - 1.4)}`, 0.7, hue(IRON, 0.3));
      for (let x = from, i = 0; x < w; x += 7 * s, i++) k.draw(g, `M${n(x)} ${n(y + 5 * s)}l0 ${n((i % 5 ? 3 : 6) * s)}`, i % 5 ? 0.6 : 1.2, hue(IRON, 0.42));
      const mask = g.createLinearGradient(from, 0, from + w * 0.3, 0);
      for (let i = 0; i <= 8; i++) mask.addColorStop(i / 8, `rgba(0,0,0,${smooth(i / 8)})`);
      g.globalCompositeOperation = "destination-in";
      g.fillStyle = mask;
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = "source-over";

      const middle = phone ? w - 92 : Math.min(w - 250, besideNumber + 36);
      k.at(g, middle, y + 3 * s, s, () => {
        shine(g, 0, -34, 60, 0.4);
        // A dial on an easel. The hour from two to three has been cut out of it, as every spring.
        const timber = pick(hue(WOOD), "rgb(136,100,66)");
        for (const [width, ink] of [[3, k.line], [2.2, timber]] as const) k.draw(g, "M0-64L0-4M-4-62L-20 0M4-62L20 0", width, ink);
        const [cy, r, two, three] = [-37, 25, TAU / 6 - Math.PI / 2, TAU / 4 - Math.PI / 2];
        const slice = (radius: number) => {
          g.beginPath();
          g.moveTo(0, cy);
          g.arc(0, cy, radius, three, two + TAU);
          g.closePath();
        };
        for (const [radius, ink] of [[r + 3, metal.brass], [r, metal.enamel]] as const) {
          slice(radius);
          g.fillStyle = ink;
          g.fill();
          g.strokeStyle = k.line;
          g.lineWidth = 0.6;
          g.stroke();
        }
        for (let i = 1; i <= 12; i++) k.label(g, `${i}`, Math.sin((i / 12) * TAU - (i === 2 ? 0.12 : i === 3 ? -0.16 : 0)) * r * 0.8, cy - Math.cos((i / 12) * TAU - (i === 2 ? 0.12 : i === 3 ? -0.16 : 0)) * r * 0.8, 6, metal.ink, SERIF);
        g.setLineDash([1.4, 1.6]);
        g.beginPath();
        g.arc(0, cy, r + 3, two, three);
        g.strokeStyle = metal.ruby;
        g.lineWidth = 0.8;
        g.stroke();
        g.setLineDash([]);
        k.disc(g, 0, cy, 2, metal.blued, 0.3);
        k.plate(g, -26, -8, 52, 4, 0.5, timber, 0.45);
        k.plate(g, -27, -7, 54, 11, 1, pick("rgb(66,76,98)", "rgb(24,28,40)"), 0.5);
        k.label(g, "02:30 missing", 0, -1.4, 5.4, pick("#fffbea", "rgb(255,224,160)"), MONO);
        k.at(g, 38, 0, 1.12, () => wondering(g));
      });
      if (phone) return;
      k.at(g, middle + 92 * s, y + 1, s, () => lamp(g));
      k.at(g, middle + 120 * s, y + 4 * s, s * 1.3, () => dog(g));
      for (const [dx, tall] of [[-52, 12], [-57, 8], [150, 11]]) seedHead(g, middle + dx * s, y + 2, tall * s, 2);
    },
  };

  return {
    land,
    onward,
    shelf: {
      stands: [[-33, waitingHere], [97, wheelhouse]],
      farther: FARTHER,
      few: [[-20, post, 0.86]],
      moves: (g, put, t, from) => {
        if (isCorner(from)) {
          put(-20, (pen) => secondHand(pen, -47, 11, metal.ruby), 0.86);
          put(17 + shunted(t), (pen) => springCar(pen, { k, rolled: -shunted(t) / 0.62 }), 0.62);
          return;
        }
        passing(g, t, from);
        put(97, (pen) => greatWheel(pen, moving));
        if (FAR_CLOCK > from + THIN) put(FAR_CLOCK, (pen) => secondHand(pen, -58, 21, pick(hue(RUBY, 0.3), metal.ruby)));
      },
    },
    library: {
      stands: [[-142, post, 1], [-14, partsHouse, 1.06], [92, lamp], [116, dog, 1.1]],
      farther: FARTHER,
    },
    calendar: {
      stands: [[-168, (g) => house(g, 0, 0, { w: 40, h: 34, roof: 16, cols: 3, seed: 6, away: 0.2, k: mid, s: 7, wall: ROSE, smoke: true })], [-112, lamp], [0, calendarHouse], [130, (g) => (seedHead(g, 0, 0, 12, 2), seedHead(g, 6, 0, 8, 1))]],
      farther: FARTHER,
    },
    lost,
  };
}
