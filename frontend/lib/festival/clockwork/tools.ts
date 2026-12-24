import { fadingEnds } from "../kit";
import { TAU, smooth, type Look, type Pen } from "../look";
import { WELCOME, assistantStar } from "../onTools";
import { passed, places, traveller } from "../strip";
import type { WorldTools } from "../worldTools";
import type { ClockBuildings } from "./buildings";
import type { ClockPeople } from "./people";
import { clockPlaces } from "./places";
import { RUBY, n, type ClockThings } from "./things";
import type { ClockTrams } from "./tram";
import type { ClockTrifles } from "./trifles";

/** Everything the town is drawn with. */
export type ClockTown = { look: Look; things: ClockThings; people: ClockPeople; buildings: ClockBuildings; trams: ClockTrams; trifles: ClockTrifles; moving: boolean };

/** Teeth of the wheel round the assistant's star: it lets two of them by in a second. */
const TEETH = 15;

/** The clockwork city on the pages beyond Home and on the site's own tools. */
export function clockTools(town: ClockTown): WorldTools {
  const { look, things, people, buildings, trams, trifles } = town;
  const { ground } = look;
  const { pick, near: k, mid, metal, shine, jewel, screw, windingKey, streetLamp, postClock, seedHead } = things;
  const { lamplighter, dog } = people;
  const { house } = buildings;
  const { tram, springCar } = trams;
  const { minutes, rack } = trifles;
  const dull = pick("rgb(206,208,212)", "rgb(62,68,86)");

  // ── The assistant ──
  const welcome = (g: Pen) => {
    k.at(g, -WELCOME / 2, -1.4, 1, () => {
      g.fillStyle = fadingEnds(g, WELCOME, pick([202, 206, 212], [56, 62, 80]), 1);
      g.fillRect(0, 0, WELCOME, 3);
    });
    house(g, -84, -1, { w: 36, h: 22, roof: 10, cols: 3, seed: 4, away: 0.12, k: mid, s: 5 });
    k.at(g, -46, -1, 0.62, () => postClock(g, k));
    k.at(g, 72, -1, 0.52, () => tram(g, { k, name: "", paint: RUBY, rolled: 6 }));
    seedHead(g, -58, -1, 7, 1);
  };
  /** A wheel that is let go one tooth at a time, by an anchor with two rubies. */
  const working = (g: Pen, t: number) => {
    const beats = t * 2;
    const step = Math.floor(beats) + smooth((beats % 1) * 4);
    k.at(g, 0, 0, 1, () => {
      g.beginPath();
      for (let i = 0; i < TEETH; i++) {
        const a = (i / TEETH) * TAU;
        g.lineTo(Math.cos(a) * 13, Math.sin(a) * 13);
        g.lineTo(Math.cos(a + 0.1) * 9.8, Math.sin(a + 0.1) * 9.8);
        g.lineTo(Math.cos(a + 0.34) * 10, Math.sin(a + 0.34) * 10);
      }
      g.closePath();
      g.moveTo(7.6, 0);
      g.arc(0, 0, 7.6, 0, TAU, true);
      g.fillStyle = metal.brass;
      g.fill("evenodd");
      g.strokeStyle = k.line;
      g.lineWidth = 0.5;
      g.stroke();
    }, (step / TEETH) * TAU);
    k.at(g, 0, -13.4, 1, () => {
      k.draw(g, "M-6.8 3.4C-5-.4 5-.4 6.8 3.4", 2.1, k.line);
      k.draw(g, "M-6.8 3.4C-5-.4 5-.4 6.8 3.4", 1.3, metal.steel);
      for (const s of [-1, 1]) k.plate(g, s * 6.8 - 0.9, 2.2, 1.8, 3, 0.4, metal.ruby, 0);
    }, Math.sin(beats * Math.PI) * 0.12);
    assistantStar(g, look);
  };

  // ── The focus timer: the great wheel turns away one tooth a minute ──
  const timer: WorldTools["timer"] = (g, R, share, small) => {
    const teeth = small ? 18 : 60;
    const [inner, root, tip] = small ? [R - 1.4, R + 0.2, R + 2] : [R - 0.6, R + 3.8, R + 7.2];
    for (let i = 0; i < teeth; i++) k.at(g, 0, 0, 1, () => {
      const half = Math.PI / teeth;
      const left = (i + 0.5) / teeth > share;
      g.beginPath();
      g.arc(0, 0, inner, -half - 0.004 - Math.PI / 2, half + 0.004 - Math.PI / 2);
      for (const [a, r] of [[half, root], [half * 0.5, root], [half * 0.32, tip], [-half * 0.32, tip], [-half * 0.5, root], [-half, root]]) g.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
      g.closePath();
      g.fillStyle = left ? metal.brass : dull;
      g.fill();
      if (!small && left) k.draw(g, `M0 ${n(-inner - 1)}L0 ${n(-tip + 1.2)}`, 0.5, pick("rgba(255,255,255,.6)", "rgba(255,240,206,.5)"));
    }, ((i + 0.5) / teeth) * TAU);
    if (small) return;
    if (share > 0 && share < 1) k.at(g, 0, 0, 1, () => {
      shine(g, 0, -R - 4, 12, 0.5);
      jewel(g, k, 0, -R - 2, 3);
    }, share * TAU);
  };

  // ── Along the top of the page: the rack is laid as one reads, and the tram comes with it ──
  const strip: WorldTools["strip"] = (g, w, p) => {
    const tip = w * p;
    rack(g, 0, Math.max(0, tip - 8));
    places(7, w, 64, (x, q, i) => {
      const up = passed(x, tip - 38, 30);
      if (!up || x > w - 64) return;
      k.at(g, x, -1.6, up, () => {
        if (i % 6 === 2) return streetLamp(g, k, 0, 0, 0.17, { wide: 60 });
        if (i % 6 === 4) return k.at(g, 0, 0, 0.18, () => postClock(g, k));
        if (i % 3 === 0) return house(g, 0, 0, { w: 9 + q() * 4, h: 5 + q() * 1.6, roof: 3.2, rows: 1, cols: 3, gable: i % 2 === 0, seed: i, away: 0.1, k: mid, s: 1.7 });
        seedHead(g, 0, 0, 5 + q() * 3, 0.8);
      });
    });
    const end = smooth((p - 0.96) / 0.04);
    if (end) k.at(g, w - 9, -1.6, 0.18 * end, () => postClock(g, k));
    // Its own front is at the left, so it is turned round.
    k.at(g, traveller(w, p, 34) - 20, -0.8, -0.3, () => tram(g, { k, paint: RUBY, rolled: tip / 0.3 }));
  };

  // ── What reading earns ──
  /** A brass bridge with a hole for each part of a series: once it has been read there is a ruby in it, and the tweezers are at the next one. */
  const parts: WorldTools["parts"] = (g, x, foot, rows, phone) => {
    const last = rows.findLastIndex(({ read }) => read);
    const wide = phone ? 2.6 : 3.6;
    k.draw(g, `M${x}-6L${x} ${foot}`, wide + 1, k.line);
    k.draw(g, `M${x}-6L${x} ${foot}`, wide, dull);
    if (last >= 0) k.draw(g, `M${x}-6L${x} ${rows[last].y}`, wide, metal.brass);
    const R = phone ? 3.4 : 4.6;
    for (const { y, read } of rows) {
      k.disc(g, x, y, R + 1.4, ground, 0);
      if (read) jewel(g, k, x, y, R + 0.4);
      else (k.disc(g, x, y, R, dull, 0.5), k.disc(g, x, y, R * 0.5, pick("rgb(120,130,152)", "rgb(16,20,30)"), 0));
    }
    const next = rows[last + 1];
    if (last < 0 || !next) return;
    k.at(g, x - R * 0.4, next.y - R * 0.5, phone ? 0.5 : 0.62, () => {
      k.disc(g, 0, 0, 2.4, metal.ruby, 0.35);
      for (const d of ["M-1.6-2.2C-4-7-7-12-13-18", "M-2.8 .2C-7-3-11-9-14.4-17"]) (k.draw(g, d, 2, k.line), k.draw(g, d, 1.2, metal.steel));
    });
  };
  /** The movement is set going and passes: a ring of marks, a crown, and what a job that went well returns. */
  const medal: WorldTools["medal"] = (g, R, p) => {
    for (const [r, width, colour] of [[R + 1.6, 3.4, k.line], [R + 1.6, 2.5, metal.brass]] as const) {
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.stroke();
    }
    for (let i = 0; i < 24; i++) {
      const up = smooth((p * 1.5 - i / 24) / 0.16);
      if (up) k.at(g, 0, 0, 1, () => k.draw(g, `M0 ${n(-R - 3.8)}L0 ${n(-R - 3.8 - (i % 6 ? 1.6 : 3.2) * up)}`, i % 6 ? 0.8 : 1.4, metal.blued), (i / 24) * TAU);
    }
    const key = smooth((p - 0.4) / 0.3);
    if (key) windingKey(g, k, 0, -R - 2.4, 0.8 * key, p * TAU);
    const tag = smooth((p - 0.7) / 0.25);
    if (tag) k.at(g, 1, R + 11, tag, () => {
      k.plate(g, -15, -5.2, 30, 10.4, 5, metal.enamel, 0.5);
      k.label(g, "exit 0", 0, 0, 6, metal.ink, "700 {} ui-monospace, monospace");
    }, -0.06);
  };

  return {
    ...clockPlaces(town),
    facts: [
      (g) => (k.at(g, -4, 0, 0.84, () => postClock(g, k)), seedHead(g, 10, 0, 10, 1.4), seedHead(g, 15, 0, 6, 1)),
      (g) => k.at(g, 0, 0, 1, () => springCar(g, { k })),
      (g) => (streetLamp(g, k, -10, 0, 0.8), k.at(g, 10, 0, 1.3, () => dog(g))),
    ],
    perch: (g) => {
      streetLamp(g, k, -46, 0.4, 1.02);
      k.at(g, -25, 0.4, 1.16, () => lamplighter(g, -15.4, -41));
      k.at(g, -2, 0.4, 1.12, () => dog(g));
      seedHead(g, -58, 0.4, 10, -1.6);
      seedHead(g, -63, 0.4, 6, -1);
    },
    panel: (g, { r }) => minutes(g, r + 4, 15, 1),
    key: (g, w, index) => (index % 2 ? screw(g, k, w - 7, 0.2, 2.2, index) : minutes(g, 7, 4, 1, 2.6)),
    welcome,
    working,
    timer,
    strip,
    parts,
    medal,
  };
}
