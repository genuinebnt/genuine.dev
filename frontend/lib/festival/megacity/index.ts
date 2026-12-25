import { ownOf } from "../../themeOptions";
import type { MakeCostume } from "../costume";
import { strongEnds } from "../kit";
import { SCENE } from "../backdrop";
import { TAU, glow, seeded, smooth, type Pen } from "../look";
import { worldCostume, type Districts } from "../world";
import { megaAlive } from "./alive";
import { giantCat } from "./cat";
import { megaCity } from "./city";
import { megaCorners } from "./corners";
import { blockDistrict } from "./districts/block";
import { cyberspaceDistrict } from "./districts/cyberspace";
import { glasstownDistrict } from "./districts/glasstown";
import { harbourDistrict } from "./districts/harbour";
import { lettersDistrict } from "./districts/letters";
import { loopDistrict } from "./districts/loop";
import { marketDistrict } from "./districts/market";
import { metroDistrict } from "./districts/metro";
import { portDistrict } from "./districts/port";
import { postDistrict } from "./districts/post";
import { powerDistrict } from "./districts/power";
import { siteDistrict } from "./districts/site";
import { megaStreets } from "./districts/streets";
import { townsDistrict } from "./districts/towns";
import { wallDistrict } from "./districts/wall";
import { megaLine } from "./line";
import { smallCity } from "./small";
import { megaTools } from "./tools";
import { megaTown } from "./town";

const PERIOD = 60;
const CARS = { few: 0.4, normal: 1, many: 2 } as const;

/** A city without an end, on every page another part of it: the living block, the old town, the harbour, the space port in the desert, and what is behind the screens. */
export const megacity: MakeCostume = (look) => {
  const own = ownOf("megacity", look);
  const town = megaTown(look);
  const { light, ink, c, box, shine, pens, homes } = town;
  const { form, draw, disc, plate, at, lamp, label } = pens;
  const corner = megaCorners(town);
  const small = smallCity(town);
  const cat = giantCat(town);
  const { still, move } = megaCity(town, { hasCat: own.cat, cars: CARS[own.traffic] });
  const streets = megaStreets(town);
  const [block, port, market, cyberspace, harbour, towns, metro, letters, wall, site, post, power, loop, glasstown] = [
    blockDistrict, portDistrict, marketDistrict, cyberspaceDistrict, harbourDistrict, townsDistrict, metroDistrict, lettersDistrict, wallDistrict, siteDistrict, postDistrict, powerDistrict, loopDistrict, glasstownDistrict,
  ].map((district) => district(town));
  const onPage: Districts["onPage"] = {
    ...streets,
    articles: block.onPage, series: port.onPage, wiki: market.onPage, graph: cyberspace.onPage, discover: harbour.onPage, topics: towns.onPage, til: metro.onPage, glossary: letters.onPage, guestbook: wall.onPage, changelog: site.onPage, follow: post.onPage, status: power.onPage, serie: loop.onPage, topic: glasstown.onPage,
  };
  const steel = c(ink.steel, 0.94, 0.56);

  /** What stands on a roof, by turns. */
  const onRoof: ((g: Pen) => void)[] = [
    (g) => (draw(g, "M0 0L0-11M-2.6-7L2.6-7M-1.8-9.4L1.8-9.4", 0.8), lamp(g, 0, -11.6, 1.1, ink.red, 1, 8)),
    (g) => (draw(g, "M-3.4 0L-2.8-4M3.4 0L2.8-4", 0.8), form(g, "M-4-4L4-4L4-9.4L-4-9.4Z", c(ink.rust, 0.86, 0.62), 0.45), form(g, "M-4.8-9.2L0-12L4.8-9.2Z", steel, 0.45)),
    (g) => (draw(g, "M0 0L0-4M-2.4 0L0-3", 1), at(g, 0, -5.4, 1, () => form(g, "M-6-2C-5.4 3 5.4 3 6-2C3 .6-3 .6-6-2Z", c(ink.cloth, 0.97, 0.72), 0.5), -0.6)),
    (g) => (homes.plant(g, -3, 0, 8, seeded(4)), homes.plant(g, 4, 0, 6, seeded(9))),
  ];
  /** A weathervane: up here it is a fish, and swims against the wind. */
  const vane = (g: Pen) => {
    draw(g, "M0 0L0-11.4M-3.4-5L3.4-5", 0.8);
    form(g, "M-6.4-14.2L-3.6-12C-1-14.6 3.4-14.6 6-11.8C3.4-9 -1-9-3.6-11.6L-6.4-9.4L-5.2-11.8Z", c(ink.rust, 0.9, 0.74), 0.45);
    disc(g, 3.4, -12.3, 0.5, light ? "#fff" : `rgb(${ink.sign})`, 0);
  };
  const onCards = [onRoof[0], vane];

  return worldCostume(look, {
    ...megaAlive(town),
    period: PERIOD,
    avatarMargin: "0 7px",
    beyond: megaTools(town, small, cat, block.beside),
    districts: {
      beside: { series: port.beside, wiki: market.beside, graph: cyberspace.beside, discover: harbour.beside, topics: towns.beside, til: metro.beside, glossary: letters.beside, guestbook: wall.beside, changelog: site.beside, follow: post.beside, status: power.beside, serie: loop.beside, topic: glasstown.beside },
      onPage,
    },
    scene: { still, movesIn: { x: 840, y: 0, w: 600, h: 200 }, move: (g, t) => move(g, t, PERIOD) },
    cards: { ...streets.home, half: 25, tall: 43 },
    bar: streets.home.bar,
    tile: (g, box, i, page) => {
      // At the other end of what comes round its corner is what stands on a roof, or what the page has on its bars.
      corner(g, box, i, page);
      at(g, box.w - box.r - 13, 0.4, 1.1, () => (page === "home" ? onCards[(i / 2) % onCards.length](g) : onPage[page].bar(g, 0, false, i / 2)));
    },
    // What the page has on its bars, a little smaller.
    button: (g, x, { page, index }) => at(g, x + 9, 0, 0.78, () => onPage[page].bar(g, 0, false, index / 2)),
    avatar: (g) => {
      // Headphones with ears, as half the city wears them.
      const [shell, inner] = [c(ink.line, 0.86, 0.34), light ? c(ink.cyan, 0.95) : `rgb(${ink.cyan})`];
      for (const side of [-1, 1]) at(g, 0, 0, side, () => {
        form(g, "M5.4-17.4L15.6-24.6L16.6-11.4Z", shell, 0.6);
        form(g, "M8.8-17L14.4-21L15-13.4Z", inner, 0);
        if (!light) glow(g, 13, -18, 9, ink.cyan, 0.5);
      });
      for (const [width, colour] of [[4.6, pens.line], [3.4, shell]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = width;
        g.beginPath();
        g.arc(0, 0, 18, Math.PI + 0.1, TAU - 0.1);
        g.stroke();
      }
      for (const side of [-1, 1]) {
        plate(g, side * 18 - 3.4, -6, 6.8, 13, 3, shell, 0.6);
        plate(g, side * 19.4 - 1, -3, 2, 7, 1, inner, 0);
      }
    },
    rule: megaLine(town, small),
    ring: (g, R, share) => {
      // The ring of a station: as many of its windows have light as one has read.
      const isBig = R > 24;
      const [r, wide, n] = isBig ? [R - 3, 6.4, 28] : [R - 2, 4.6, 18];
      for (const [width, colour] of [[wide + 1.1, pens.line], [wide, c(ink.steel, 0.36, 0.22)]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = width;
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.stroke();
      }
      for (let i = 0; i < n; i++) {
        const isRead = (i + 0.5) / n <= share;
        const a = -Math.PI / 2 + ((i + 0.5) / n) * TAU;
        if (isRead && !light) glow(g, Math.cos(a) * r, Math.sin(a) * r, wide * 1.1, ink.cyan, 0.4);
        at(g, Math.cos(a) * r, Math.sin(a) * r, 1, () => {
          const long = ((TAU * r) / n) * 0.62;
          plate(g, -long / 2, -wide * 0.27, long, wide * 0.54, 0.7, isRead ? (i % 7 === 3 ? c(ink.sign, 0.98, 0.95) : light ? c(ink.cyan, 0.95) : `rgb(${ink.cyan})`) : shine(ink.line, 0.28), 0);
        }, a + Math.PI / 2);
      }
      if (share <= 0 || share >= 1) return;
      // The cabin is where the reader is.
      const a = -Math.PI / 2 + share * TAU;
      at(g, Math.cos(a) * r, Math.sin(a) * r, 1, () => plate(g, -2, -wide * 0.7, 4, wide * 1.4, 1.6, light ? c(ink.red, 0.95) : "rgb(255,240,196)", 0.5), a + Math.PI / 2);
    },
    tools: (g, R) => {
      // A lane in the air goes round it.
      const r = R + 3;
      for (const [width, colour] of [[3, shine(ink.cyan, light ? 0.2 : 0.26)], [1, light ? c(ink.cyan, 0.9) : shine(ink.cyan, 0.95)]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = width;
        g.beginPath();
        g.arc(0, 0, r, -0.5, Math.PI + 0.5);
        g.stroke();
      }
      for (const a of [0.3, 1.1, 2]) lamp(g, Math.cos(a) * r, Math.sin(a) * r, 1.1, ink.sign, 1, 5);
      town.traffic.car(g, 0, -r + 2, 13, 1, ink.red);
    },
    footer: (g, { w, right, field, isLow }) => {
      const near = isLow ? 0.44 : 1;
      // At this end the city, at the other the desert behind it, with the port and its lift.
      small.skyline(g, 0, 400 * near, 51, (u) => 86 * near * (1 - u) ** 0.8, 0.4);
      small.skyline(g, 0, 262 * near, 63, (u) => 104 * near * (1 - u) ** 0.9, 0.9);
      const [from, wide] = [right(isLow ? 1300 : 1010), isLow ? 170 : 460];
      small.dunes(g, from, wide, 20 * near, 2, c(ink.sand, 0.44, 0.3));
      small.dunes(g, from + wide * 0.2, wide, 11 * near, 6, c(ink.sand, 0.66, 0.42));
      if (!isLow) {
        small.orbitLift(g, right(1330), 58, 46);
        small.cactus(g, right(1190), 0, 0.8);
        // The last milestone. It has been leaning on nothing for years.
        at(g, right(1207), 0.6, 1, () => {
          form(g, "M-4.4 0L-4.4-10C-4.4-15.4 4.4-15.4 4.4-10L4.4 0Z", c(ink.cloth, 0.9, 0.6), 0.6);
          box(g, -4.1, -4, 8.2, 1.4, c(ink.red, 0.86, 0.66));
          label(g, "0", 0, -8, 6, c(ink.line, 0.9, 0.2), "800 {} ui-sans-serif, system-ui, sans-serif");
        }, 0.14);
        town.people.somebody(g, right(1230), 0, 17, { coat: ink.sign, legs: ink.steel, hat: "cap" }, { near: 0.2, step: 0.4 });
        plate(g, right(1222), -7, 6, 7, 1, c(ink.rust, 0.86, 0.66), 0.45);
        if (own.cat) cat(g, 288, 0, 46, 0.12);
      } else small.orbitLift(g, right(1384), 24, 18);
      g.fillStyle = strongEnds(g, w, light ? [128, 140, 164] : [62, 78, 100], 0.95);
      g.fillRect(0, -1.6, w, 9.6);
      if (field && !isLow) at(g, field.x + field.w - 26, field.y + 0.4, 1, () => onRoof[2](g));
    },
    // A train leaves the city for the port, waits there, and comes back.
    footerMoves: (right) => {
      const [here, there] = [-96, right(1268)];
      return {
        area: { x: 0, y: -14, w: right(SCENE.sheet), h: 15 },
        move: (g, t) => {
          const u = (t / PERIOD) * 2;
          const x = here + (there - here) * (u < 1 ? smooth(u * 1.16) : 1 - smooth((u - 1) * 1.16));
          small.train(g, x, -1.4, 19, 4);
        },
      };
    },
    bars: (g, bar, i) => at(g, bar.x + bar.w / 2, bar.y + 0.3, Math.min(1, bar.w / 9), () => {
      // The days are towers already: this is what stands on their roofs.
      onRoof[i % 4](g);
    }),
    air: { count: 12, rounds: 1, waves: 2, rises: false, one: streets.home.drifts },
  });
};
