import { ownOf } from "../../themeOptions";
import { adrift } from "../adrift";
import type { MakeCostume } from "../costume";
import { strongEnds } from "../kit";
import { TAU, type Pen } from "../look";
import { banks, worldCostume } from "../world";
import { clockworkAlive } from "./alive";
import { clockBuildings } from "./buildings";
import { clockCity } from "./city";
import { clockPeople } from "./people";
import { BLUED, STONE, clockThings, n } from "./things";
import { clockTools } from "./tools";
import { clockTrams } from "./tram";
import { clockTrifles } from "./trifles";

const PERIOD = 60;

/** A town that is one exact clock: its dial shows the reader's own time. Each finished post is one more clock in the workshop's window. */
export const clockwork: MakeCostume = (look, moving) => {
  const alive = clockworkAlive(look);
  const { finished } = look;
  const own = ownOf("clockwork", look);
  const things = clockThings(look);
  const people = clockPeople(things);
  const buildings = clockBuildings(things, people, { finished, smokes: own.smoke });
  const trams = clockTrams(things);
  const trifles = clockTrifles(things);
  const { hue, pick, near: k, distant, metal, jewel, screw, streetLamp, seedHead } = things;
  const { dandelionSeed } = adrift(look);
  const { lamplighter, dog, passenger } = people;
  const { house, workshop, farClock } = buildings;
  const { alarm, metronome, mouse, tinMouse, cheese, domed, halfWheels, cogs, pocketWatch, bell } = trifles;
  const { still, move } = clockCity(look, things, people, buildings, trams);
  const upright = (g: Pen, x: number, s: number, draw: () => void) => k.at(g, x, 0.4, s, draw);

  /** What lies along an edge, by turns: what runs on a spring, and parts of a clock that is being mended. */
  const lying: ((g: Pen) => void)[] = [
    (g) => (tinMouse(g, 7, 0.42), cheese(g, -9, 0)),
    (g) => {
      // A screw as long as a hand is wide.
      k.plate(g, -9, -5.4, 3.4, 5.4, 0.8, metal.blued, 0.5);
      k.form(g, "M-5.6-4L8-4L11.4-2.7L8-1.4L-5.6-1.4Z", metal.steel, 0.5);
      for (let u = -3; u < 8; u += 2.2) k.draw(g, `M${n(u)}-4.2l-.9 3`, 0.7, metal.ink);
    },
    (g) => halfWheels(g, 0, 0.56),
    pocketWatch,
  ];
  /** What stands on the parts with little room over them, by turns. */
  const small: ((g: Pen) => void)[] = [
    cogs,
    (g) => k.at(g, 0, 0, 0.58, () => mouse(g)),
    (g) => k.at(g, 0, 0, 0.38, () => alarm(g)),
    (g) => k.at(g, 0, 0, 0.37, () => trams.springCar(g, { k })),
  ];

  return worldCostume(look, {
    ...alive,
    period: PERIOD,
    beyond: clockTools({ look, things, people, buildings, trams, trifles, moving }),
    avatarMargin: "10px 2px 0",
    scene: { still, movesIn: { x: 860, y: 0, w: 580, h: 192 }, move: (g, t) => move(g, t, PERIOD, moving) },
    cards: {
      half: 25, tall: 42,
      things: [
        (g, x, on, since) => upright(g, x, 0.96, () => alarm(g, on, since)),
        (g, x, on, since) => upright(g, x, 1, () => mouse(g, on, since)),
        (g, x, on, since) => upright(g, x, 0.98, () => domed(g, on, since)),
        (g, x, on, since) => (seedHead(g, x + 17, 0.4, 17, 2), seedHead(g, x + 22, 0.4, 11, 3), upright(g, x - 4, 2.3, () => dog(g, since * 11 * on))),
        (g, x, on, since) => upright(g, x, 1, () => metronome(g, on, since)),
      ],
      edge: (g, x, i, aside) => k.at(g, x + aside, 0.2, 1, () => lying[i % lying.length](g)),
    },
    tile: (g, { r }) => {
      // A flat bridge of brass is screwed on round the corner, and an axle turns in the ruby of its boss.
      const end = r + 11;
      const middle = r * (1 - Math.SQRT1_2) - 0.2;
      const bridge = `M-3 ${end}L-3 ${r}A${r + 3} ${r + 3} 0 0 1 ${r}-3L${end}-3L${end} 1.4L${r} 1.4A${r - 1.4} ${r - 1.4} 0 0 0 1.4 ${r}L1.4 ${end}Z`;
      for (const [grown, ink] of [[1, k.line], [0, metal.brass]] as const) {
        k.draw(g, bridge, grown, ink);
        k.form(g, bridge, ink, 0);
        k.disc(g, middle, middle, 4.6 + grown / 2, ink, 0);
      }
      k.draw(g, `M-1.8 ${end - 1}L-1.8 ${r}A${r + 1.8} ${r + 1.8} 0 0 1 ${r}-1.8L${end - 1}-1.8`, 0.5, pick("rgba(255,255,255,.5)", "rgba(255,236,196,.35)"));
      jewel(g, k, middle, middle, 3);
      screw(g, k, -0.8, end - 3, 1.4, 1);
      screw(g, k, end - 3, -0.8, 1.4, 0.3);
    },
    button: (g, x) => upright(g, x + 9, 0.5, () => mouse(g)),
    bar: (g, x, _, i) => upright(g, x, 1, () => small[i % small.length](g)),
    avatar: (g) => {
      // The one who writes here sits in the case of a watch.
      k.disc(g, 0, -23.4, 3, "rgba(0,0,0,0)", 2.6);
      g.strokeStyle = metal.brass;
      g.lineWidth = 1.5;
      g.stroke();
      k.plate(g, -2.8, -21.6, 5.6, 3.6, 1, metal.brass, 0.5);
      for (const [r, width, colour] of [[18.2, 3.6, k.line], [18.2, 2.6, metal.brass]] as const) {
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.strokeStyle = colour;
        g.lineWidth = width;
        g.stroke();
      }
      for (let i = 0; i < 12; i++) k.at(g, 0, 0, 1, () => k.draw(g, "M0-17.4L0-19", i % 3 ? 0.6 : 1.2, metal.ink), (i / 12) * TAU);
    },
    rule: (g, w, _, i) => {
      // The line itself is one long hand of blue steel, lying down.
      const way = i % 2 ? -1 : 1;
      const long = w - 38;
      k.at(g, way > 0 ? 26 : w - 26, 0, way, () => {
        const ink = metal.blued;
        k.form(g, `M-14-1.4L${long - 44}-.6L${long - 44} .6L-14 1.4Z`, ink, 0);
        k.form(g, `M${long - 46} 0C${long - 38}-5 ${long - 24}-3.4 ${long} 0C${long - 24} 3.4 ${long - 38} 5 ${long - 46} 0Z`, ink, 0);
        k.disc(g, -16, 0, 3.2, ink, 0);
        k.disc(g, 0, 0, 5, ink, 0);
        jewel(g, k, 0, 0, 2.6);
      });
    },
    ring: (g, R, share) => {
      // The hour ring of a dial. Its marks are blue as far as the reader has come, and the hand is there.
      const wide = R > 24 ? 8 : 5.6;
      const middle = R + 1.4 - wide / 2;
      for (const [width, colour] of [[wide + 0.8, k.line], [wide, metal.enamel]] as const) {
        g.beginPath();
        g.arc(0, 0, middle, 0, TAU);
        g.strokeStyle = colour;
        g.lineWidth = width;
        g.stroke();
      }
      const marks = R > 24 ? 60 : 36;
      for (let i = 0; i < marks; i++) k.at(g, 0, 0, 1, () => {
        const large = i % (marks / 12) === 0;
        k.draw(g, `M0 ${n(-middle - wide * 0.34)}L0 ${n(-middle + wide * (large ? 0.34 : 0.1))}`, large ? 1.5 : 0.8, i / marks < share ? pick(hue(BLUED), "rgb(54,78,150)") : pick(hue(STONE, 0, 0.1), "rgb(168,158,138)"));
      }, (i / marks) * TAU);
      if (share > 0) k.at(g, 0, 0, 1, () => {
        k.form(g, `M0 ${n(-middle - wide * 0.86)}L${n(wide * 0.36)} ${n(-middle - wide * 0.1)}L0 ${n(-middle + wide * 0.56)}L${n(-wide * 0.36)} ${n(-middle - wide * 0.1)}Z`, metal.ruby, 0.45);
      }, share * TAU);
    },
    tools: (g, R) => {
      // The fluted edge of a crown.
      const flutes = 32;
      g.beginPath();
      for (let i = 0; i <= flutes * 2; i++) {
        const a = (i / flutes / 2) * TAU;
        const r = R + (i % 2 ? 1.7 : 3.6);
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
      g.moveTo(R, 0);
      g.arc(0, 0, R, 0, TAU, true);
      g.fillStyle = metal.brass;
      g.fill("evenodd");
      g.strokeStyle = k.line;
      g.lineWidth = 0.45;
      g.stroke();
    },
    footer: (g, { w, right, field, isLow }) => {
      const s = isLow ? 0.235 : 0.6;
      const bank = banks([80, 210, 4], [right(1330), 230, 5]);
      // The great clock, a long way behind the last houses.
      if (!isLow) {
        const x = right(1118);
        distant.at(g, x, bank(x) + 12, 0.92, () => farClock(g));
        for (const [dx, wide, seedOf] of [[-76, 24, 5], [-40, 30, 8], [-6, 22, 12], [26, 30, 14], [62, 24, 21], [94, 28, 24]]) house(g, x + dx, bank(x + dx) - 0.4, { w: wide, h: 11 + (seedOf % 4) * 2, roof: 8, rows: 1 + (seedOf % 2), cols: 3, gable: seedOf % 3 === 0, seed: seedOf, away: 0.5, k: things.back, s: 3 });
      }
      g.fillStyle = strongEnds(g, w, pick([202, 206, 212], [44, 50, 66]), 1);
      g.beginPath();
      g.moveTo(0, 8);
      for (let x = 0; x <= w; x += 12) g.lineTo(x, bank(x) - 1);
      g.lineTo(w, bank(w) - 1);
      g.lineTo(w, 8);
      g.fill();
      // Left: the workshop on its corner, and the lamplighter at the first lamp.
      k.at(g, 8, bank(40), s, () => workshop(g, 86, !isLow));
      streetLamp(g, k, 8 + 150 * s, bank(8 + 150 * s), s, { wide: isLow ? 30 : 44 });
      k.at(g, 8 + 170 * s, bank(8 + 170 * s), s * 1.06, () => lamplighter(g, -15.2, -44));
      if (!isLow) {
        k.at(g, 122, bank(122), 0.72, () => dog(g));
        for (const [x, h] of [[140, 9], [146, 6], [206, 8]]) seedHead(g, x, bank(x), h, 1);
      }
      // Right: the stop, and the tram that has just come in.
      const at = (x: number, size: number, draw: () => void) => k.at(g, right(x), bank(right(x)), size, draw);
      at(1392, s * 1.16, () => (trams.stop(g, k), k.at(g, -10, -7.4, 0.96, () => passenger(g))));
      if (own.tram) at(1290, s * 1.16, () => trams.tram(g, { k, paint: BLUED, name: "tock", to: "UTC", rolled: 14 }));
      if (field) k.at(g, field.x + field.w - 34, field.y, 1, () => halfWheels(g, 0, 0.72));
    },
    bars: (g, bar, i) => k.at(g, bar.x + bar.w / 2, bar.y - 0.2, i % 2 ? 0.8 : 0.96, () => bell(g)),
    air: {
      count: 12, rounds: 1, rises: false,
      // The seeds of dandelion clocks.
      draw: (g, x, y, i, size, turn) => dandelionSeed(g, x + Math.sin(turn * TAU * 2 + i) * 2.5, y, 0.8 + size * 0.4, Math.sin(turn * TAU * 3 + i * 2) * 0.4),
    },
  });
};
