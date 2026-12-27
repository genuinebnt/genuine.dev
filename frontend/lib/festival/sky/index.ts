import { ownOf } from "../../themeOptions";
import { adrift } from "../adrift";
import { SCENE, backdrop } from "../backdrop";
import { type MakeCostume, type Theme } from "../costume";
import { TAU, glow, haze, seeded, type Pen, type Rgb } from "../look";
import { twilight } from "../twilight";
import { fadeScene, worldCostume } from "../world";
import { skyAlive } from "./alive";
import { skyPages } from "./pages";
import { skyThings } from "./things";
import { skyTools } from "./tools";

const PERIOD = 60;
/** The tower in the middle has one floor for each finished post. */
export const FLOORS = 16;

/** Summer clouds round the towers: where each stands, how large and how plain. */
const CLOUDS = [[1120, 28, 46, 0.7], [930, 40, 60, 0.8], [1330, 84, 40, 0.8], [1036, 62, 38, 0.75], [1394, 30, 52, 0.8], [1236, 48, 34, 0.65], [968, 78, 30, 0.7], [1180, 16, 30, 0.6]] as const;

/** A white city that floats over the clouds: terraces, gardens and wind. Each finished post builds one more floor of its tower. */
const make: MakeCostume = (look, moving) => {
  const alive = skyAlive(look);
  const { light, tone, finished, hour } = look;
  const own = ownOf("sky", look);
  const things = skyThings(look);
  const { ink, pens, white, glass, room, shed, beacon, bush, tree, vines, gardener, turbine, pod, terrarium, balloon, terrace, needle, greenhouse, waterfall, airship, strip, hedge, smallBalloon } = things;
  const { dandelionSeed } = adrift(look);
  const { line, wash, form, draw, disc, plate, at, lamp, label } = pens;
  const { aside, stamp, fadeLeft, cloud, stars } = backdrop(look);
  const { wash: evening } = twilight(look, 170);
  const built = Math.min(FLOORS, finished);

  /** The tower that is still being built: a floor for every finished post, and a crane while there is one to come. */
  const TOWER = { x: 1200, y: 132, each: 6.2 };
  const tower = (g: Pen) => {
    const { x, y, each } = TOWER;
    for (let i = 0; i < built; i++) {
      const w = 13 - i * 0.44;
      const v = y - i * each;
      shed(g, i, x, v - 3, w + 6, 0.2);
      plate(g, x - w + 1.6, v - each + 1, w * 2 - 3.2, each, 0.6, room(i), 0.4);
      for (let u = -w + 5; u < w - 3; u += 4.2) draw(g, `M${(x + u).toFixed(1)} ${v}l0-${each - 1.4}`, 0.35, white);
      plate(g, x - w - 0.6, v - 1.4, w * 2 + 1.2, 2.2, 1, white, 0.5);
      if (i % 3 === 1) {
        bush(g, x - w + 1.4, v - 1.2, 1.7);
        bush(g, x + w - 2, v - 1.2, 1.3, i % 2 ? ink.coral : ink.leaf);
      }
    }
    const top = y - built * each;
    if (built < FLOORS) {
      const next = 12 - built * 0.44;
      draw(g, `M${x - next + 2} ${top}l0-8M${x} ${top}l0-8M${x + next - 2} ${top}l0-8`, 0.7, wash(ink.coral, 0.8));
      const [cx, cy] = [x + next + 5, top - 22];
      draw(g, `M${cx} ${y}L${cx} ${cy}M${cx - 24} ${cy}L${cx + 9} ${cy}M${cx - 22} ${cy}L${cx} ${cy - 6}L${cx + 8} ${cy}`, 0.9, wash(ink.gold, 1));
      for (let v = cy; v < y - 4; v += 6) draw(g, `M${cx - 1} ${v}l2 4`, 0.4, wash(ink.gold, 1));
    } else {
      form(g, `M${x - 6} ${top}C${x - 4} ${top - 5} ${x - 1} ${top - 8} ${x} ${top - 20}C${x + 1} ${top - 8} ${x + 4} ${top - 5} ${x + 6} ${top}Z`, white, 0.6);
      beacon(g, x, top - 20.6, 1.4, ink.teal, 11);
    }
    return top;
  };
  /** One cloud of one strength all over, where its puffs cover each other too. */
  const drift = (c: Pen, x: number, y: number, w: number, strength: number) => {
    const sheet = aside((s) => cloud(s, x, y, w, 1));
    c.globalAlpha = strength;
    stamp(c, sheet);
    c.globalAlpha = 1;
  };
  const still = (g: Pen) =>
    stamp(
      g,
      aside((c) => {
        const G = c.createLinearGradient(0, 0, 0, 186);
        G.addColorStop(0, tone(light ? 0.36 : 0.26, ink.sky));
        G.addColorStop(0.62, tone(light ? 0.16 : 0.26, light ? ink.sky : ink.dusk));
        G.addColorStop(1, tone(light ? 0.3 : 0.34, ink.dusk));
        c.fillStyle = G;
        c.fillRect(SCENE.left, 0, SCENE.width, 300);
        evening(c);
        if (!light) stars(c, 120);
        else if (hour.warm) {
          // The sun goes down into the clouds, or comes up out of them.
          const y = 142 + hour.down * 26;
          c.save();
          c.globalAlpha = hour.warm;
          glow(c, 1286, y, 100, hour.rising ? [255, 218, 170] : [255, 158, 92], 0.6);
          disc(c, 1286, y, 10, hour.rising ? "#fff8e4" : "#fff0cc", 0);
          c.restore();
        }
        // Far off, two more cities of the same kind.
        for (const [x, y, r] of [[984, 84, 17], [1284, 58, 13]]) {
          c.globalAlpha = 0.5;
          terrace(c, x, y, r, x);
          for (const [dx, h, w] of [[-6, 20, 3], [2, 32, 3.4], [9, 16, 2.6]]) needle(c, x + dx * (r / 16), y - 1, h * (r / 16), w * (r / 16), 5);
          c.globalAlpha = 1;
        }
        for (const [x, y, w, a] of CLOUDS.slice(0, { few: 1, normal: 3, many: 8 }[own.clouds])) if (light || own.clouds === "many") drift(c, x, y, w, light ? a : 0.14);
        // Rails between the terraces.
        draw(c, "M1086 118C1116 104 1130 112 1158 128M1244 128C1270 116 1290 98 1322 97", 2.6, line);
        draw(c, "M1086 118C1116 104 1130 112 1158 128M1244 128C1270 116 1290 98 1322 97", 1.7, white);
        for (const [x, y, turn] of [[1108, 110.6, -0.18], [1282, 107, -0.5]]) at(c, x, y - 2.4, 1, () => {
          plate(c, -10, -4, 20, 5.4, 2.6, white, 0.5);
          for (const dx of [-6, -2, 2, 6]) beacon(c, dx, -1.6, 0.9, ink.lamp, 5, x + dx);
        }, turn);
        waterfall(c, 1064, 124, 60, 5);
        waterfall(c, 1236, 137, 48, 5);
        waterfall(c, 1384, 102, 78, 6);
        // The left terrace: gardens under glass.
        needle(c, 1032, 119, 54, 6, 7);
        greenhouse(c, 1054, 119, 12);
        greenhouse(c, 1076, 119, 7);
        terrace(c, 1054, 119, 33, 3, "eu-west-1");
        // The middle: the tower.
        needle(c, 1172, 132, 66, 6, 8);
        needle(c, 1229, 132, 44, 5, 6);
        tower(c);
        terrace(c, 1200, 132, 46, 7, "us-east-1");
        // The right terrace, higher up.
        needle(c, 1332, 97, 74, 7, 9);
        needle(c, 1352, 97, 48, 6, 6);
        needle(c, 1392, 97, 58, 6, 7);
        greenhouse(c, 1372, 97, 11);
        terrace(c, 1362, 97, 44, 11, "ap-south-1");
        // The sea of clouds under it all.
        // By day's look it is white, at dawn and dusk it takes the colour of the light; by night's it is the dark below the red.
        const low: Rgb = light ? (hour.rising ? [255, 226, 214] : [255, 214, 186]) : hour.rising ? [132, 150, 190] : [214, 118, 112];
        const lent = (from: Rgb) => from.map((v, i) => Math.round(v + (low[i] - v) * hour.warm * (light ? 0.75 : 0.5)));
        for (const [y, k, seed] of { few: [[182, 0.8, 9]], normal: [[166, 0.72, 5], [178, 1, 9]], many: [[150, 0.5, 13], [166, 0.72, 5], [178, 1, 9]] }[own.clouds]) {
          const billow = light ? `rgba(${lent([255, 255, 255])},${0.86 * k})` : tone(0.2 + 0.1 * k, lent(ink.dusk));
          const q = seeded(seed);
          haze(c, 1180, y + 14, 330, 24, 0, light ? "rgb(255,255,255)" : tone(0.34, ink.dusk), 0.8 * k);
          for (let x = 850; x < 1450; x += 18 + q() * 16) {
            const r = 9 + q() * 12;
            c.fillStyle = billow;
            c.beginPath();
            c.arc(x, y + r * 0.7 + q() * 5, r, 0, TAU);
            c.fill();
          }
          c.fillStyle = billow;
          c.fillRect(SCENE.left, y + 13, SCENE.width, 60);
        }
        // Somebody lives on a cloud of their own.
        drift(c, 960, 150, 40, light ? 1 : 0.2);
        at(c, 966, 143, 0.9, () => {
          plate(c, -5, -9, 10, 9, 1, white, 0.5);
          form(c, "M-7-8.4L0-15L7-8.4Z", wash(ink.coral, 0.7), 0.5);
          plate(c, -1.4, -5, 2.8, 5, 0.6, wash(ink.teal, 0.7), 0.4);
          draw(c, "M15 0L15-9", 0.8);
          plate(c, 9, -15.6, 21, 7, 1, light ? white : tone(0.16, ink.sky), 0.45);
          label(c, "cloud 9", 19.5, -12, 4.4, light ? line : `rgb(${ink.teal})`);
        });
        fadeScene(c, fadeLeft, 186);
      }),
    );

  const move = (g: Pen, t: number) => {
    const turn = t / PERIOD;
    const q = turn * TAU;
    if (built < FLOORS) {
      // The crane brings the next floor.
      const top = TOWER.y - built * TOWER.each;
      const x = TOWER.x + 12 - built * 0.44 + 5 - 13 + Math.sin(q * 4) * 6;
      const drop = 9 + Math.sin(q * 8) * 3;
      draw(g, `M${x.toFixed(1)} ${top - 22}l0 ${drop.toFixed(1)}`, 0.5);
      plate(g, x - 6, top - 22 + drop, 12, 2.4, 1, white, 0.5);
    }
    // Small wheels of wind over the gardens.
    if (own.turbines) for (const [x, y, h, k] of [[1066, 118, 20, 1], [1403, 96, 20, 1.3], [1161, 131, 15, 0.8]]) {
      draw(g, `M${x} ${y}L${x} ${y - h}`, 0.8, white);
      for (let i = 0; i < 3; i++) at(g, x, y - h, 1, () => form(g, "M-.5 0C-1-3-.6-5 .2-7C.8-5 .8-3 .5 0Z", white, 0.35), (i * TAU) / 3 + q * 12 * k);
    }
    if (!own.traffic) return;
    for (let i = 0; i < 5; i++) {
      // Traffic on two levels, in lanes that pass over the masts and under the signs.
      const u = (turn * (2 + (i % 2)) + i * 0.37) % 1;
      const y = i % 2 ? 52 : 157;
      const x = i % 2 ? 1000 + u * 450 : 1450 - u * 450;
      g.globalAlpha = Math.min(1, Math.min(u, 1 - u) * 10);
      at(g, x, y + Math.sin(q * 5 + i) * 1.2, i % 2 ? 0.34 : -0.34, () => {
        form(g, "M-14-4C-14-7-9-8-5-8.4C-3-13 5-14 9-9C13-8.4 15-7 15-4.4C15-1.4 9-.6 0-.6C-9-.6-14-1.4-14-4Z", white, 1.1);
        form(g, "M-3.4-8.2C-1.6-12 5-12.6 7.8-8.8C4-8-1-7.8-3.4-8.2Z", wash(ink.teal, 0.8), 0.8);
        lamp(g, 15, -4.4, 1.6, ink.lamp, 1, 14);
      });
      g.globalAlpha = 1;
    }
    if (!moving) return airship(g, 1290, 40, 0.7);
    const u = turn % 1;
    g.globalAlpha = Math.min(1, Math.min(u, 1 - u) * 14);
    airship(g, 940 + u * 480, 34 + Math.sin(q * 3) * 3, 0.7);
    g.globalAlpha = 1;
  };

  /** A deck with nobody on it has something else, by turns. */
  const gardens: ((g: Pen, x: number) => void)[] = [
    (g, x) => {
      hedge(g, x, 54);
      for (const [dx, r, colour] of [[-13, 2.4, ink.leaf], [-7, 1.8, ink.coral], [12, 2, ink.leaf]] as const) bush(g, x + dx, -1.2, r, colour);
    },
    (g, x) => {
      // Panels that lie in the sun.
      hedge(g, x, 40);
      for (const dx of [-11, 0, 11]) form(g, `M${x + dx - 5}-2L${x + dx - 2.4}-6L${x + dx + 5}-6L${x + dx + 2.4}-2Z`, tone(light ? 0.8 : 0.6, ink.teal), 0.5);
    },
    (g, x) => {
      hedge(g, x, 26);
      bush(g, x - 4, -1.2, 2.2, ink.coral);
      bush(g, x + 4, -1.2, 1.7);
    },
    (g, x) => {
      // Seedlings under glass.
      hedge(g, x, 48);
      for (const dx of [-14, 0, 14]) {
        bush(g, x + dx, -1.4, 1.3);
        form(g, `M${x + dx - 5}-1.6C${x + dx - 5}-7.4 ${x + dx + 5}-7.4 ${x + dx + 5}-1.6Z`, light ? `rgba(${ink.teal},.34)` : `rgba(${ink.teal},.3)`, 0.55);
      }
    },
  ];

  return worldCostume(look, {
    ...alive,
    period: PERIOD,
    beyond: skyTools(look, things),
    avatarMargin: "0 16px 0 14px",
    scene: { still, movesIn: { x: 900, y: 0, w: 540, h: 176 }, move },
    cards: { half: 24, tall: 44, things: [gardener, ...(own.turbines ? [turbine] : []), pod, terrarium, balloon].map((draw) => (g, x, on, since) => draw(g, x, -1, 1, on, since)), edge: (g, x, i, aside) => (aside ? hedge(g, x, 56) : gardens[i % gardens.length](g, x)) },
    tile: (g, box, i) => {
      const x = box.r + 18;
      hedge(g, x, 34);
      // The first tile's hedge is in bloom, the others' have bushes in them.
      if (i) return [-9, 1, 10].forEach((dx, nth) => bush(g, x + dx, -0.6, nth % 2 ? 2.8 : 2.1, i === 1 && nth % 2 ? ink.coral : ink.leaf));
      for (const [dx, y] of [[-9.7, -1.6], [-4.9, -2.6], [0, -1.8], [4.9, -2.9], [9.7, -1.6]]) disc(g, x + dx, y, 1.3, wash(ink.coral, 1), 0.3);
    },
    button: (g, x) => {
      bush(g, x + 2, 0.4, 2.6);
      bush(g, x + 7, 0.4, 1.9, ink.coral);
    },
    bar: (g, x, big, i) => {
      hedge(g, x, big ? 34 : 22);
      if (i % 2) return tree(g, x, -1.2, 4.2, i % 4 === 1 ? ink.coral : ink.leaf);
      if (i % 4) return smallBalloon(g, x, -1.4);
      draw(g, `M${x} -1.4L${x} -9.6`, 1.3, tone(light ? 0.7 : 0.66, ink.shell));
      at(g, x, -9.6, 0.62, () => {
        for (let k = 0; k < 3; k++) at(g, 0, 0, 1, () => form(g, "M-1.1 0C-2.6-4-1.6-7 .4-9C2-7 2-4 1.1 0Z", white, 1), (k * TAU) / 3 + i);
        disc(g, 0, 0, 1.7, wash(ink.coral, 1), 0.7);
      });
    },
    avatar: (g) => {
      // A ring of light with a leaf on each side.
      if (!light) glow(g, 0, 0, 27, ink.teal, 0.26);
      g.lineCap = "round";
      for (const [r, w, colour] of [[19, 3.4, line], [19, 2.4, white], [19, 0.7, `rgb(${ink.teal})`]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = w;
        g.beginPath();
        g.arc(0, 0, r, Math.PI * 0.62, Math.PI * 2.38);
        g.stroke();
      }
      for (const side of [-1, 1]) at(g, side * 20.6, -2, 1, () => {
        g.scale(side, 1);
        form(g, "M0 1C1-5 5-8.4 9.6-8.6C9.4-3.4 6 1.6 0 3Z", wash(ink.leaf, 0.7), 0.5);
        form(g, "M0 2C4 0 7 1 8.6 3.4C5.6 6 2 5.6 0 3.4Z", wash(ink.leaf, 0.56), 0.5);
      });
    },
    rule: (g, w, q, i) => {
      // A rail with its train at a stop.
      const stop = w * (0.4 + q() * 0.32);
      draw(g, `M4 1.4L${w - 4} 1.4`, 2.4, line);
      draw(g, `M4 1.4L${w - 4} 1.4`, 1.6, white);
      for (let x = 20; x < w - 14; x += 46) draw(g, `M${x} 2.6L${x} 4.4`, 0.9);
      for (const x of [4, w - 4]) disc(g, x, 1.4, 3, white, 0.6);
      const train = (x: number) => {
        plate(g, x - 23, -8.4, 46, 8.6, 4.2, white, 0.6);
        plate(g, x - 18, -6.6, 36, 3.6, 1.6, glass, 0.35);
        for (const dx of [-9, 0, 9]) draw(g, `M${x + dx} -6.6l0 3.6`, 0.6, white);
        draw(g, `M${x - 20} -1.6L${x + 20} -1.6`, 0.9, wash([ink.coral, ink.teal, ink.gold][i % 3], 0.9));
      };
      train(stop);
      const tr = stop > w / 2 ? stop - w * 0.24 : stop + w * 0.24;
      bush(g, tr, 0.6, 2.8);
      bush(g, tr + 6, 0.6, 2, ink.coral);
    },
    ring: (g, R, share) => {
      const parts = R > 24 ? 16 : 10;
      for (let i = 0; i < parts; i++) {
        const on = (i + 0.5) / parts <= share;
        const [from, to] = [(i / parts) * TAU - Math.PI / 2 + 0.05, ((i + 1) / parts) * TAU - Math.PI / 2 - 0.05];
        g.beginPath();
        g.arc(0, 0, R + 1.4, from, to);
        g.arc(0, 0, R - 5.4, to, from, true);
        g.closePath();
        g.fillStyle = on ? wash(ink.teal, light ? 0.62 : 0.8) : white;
        g.fill();
        g.strokeStyle = line;
        g.lineWidth = 0.5;
        g.stroke();
      }
      if (share > 0.01) {
        const a = share * TAU - Math.PI / 2;
        at(g, Math.cos(a) * (R + 2), Math.sin(a) * (R + 2), 1, () => bush(g, 0, 0, 2.4), a + Math.PI / 2);
      }
    },
    tools: (g, R) => {
      if (!light) glow(g, 0, 0, R + 11, ink.teal, 0.24);
      // One orbit, tilted, that passes behind the button and in front of it.
      g.save();
      g.rotate(-0.24);
      for (const [w, colour] of [[3.4, line], [2.4, white], [0.7, `rgb(${ink.teal})`]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = w;
        g.beginPath();
        g.ellipse(0, R * 0.3, R + 8, R * 0.62, 0, -0.06 * Math.PI, 1.06 * Math.PI);
        g.stroke();
      }
      bush(g, -R - 7.4, R * 0.3, 2.6);
      lamp(g, R + 7.6, R * 0.26, 2, ink.coral, 1, 10);
      g.restore();
    },
    footer: (g, { w, right, field }) => {
      // Two quays let into the page: gardens on the left, the edge of the city on the right.
      for (const [from, to] of [[-6, 214], [right(1090), w + 6]]) {
        plate(g, from, -3.4, to - from, 5.4, 2.7, white, 0.6);
        draw(g, `M${from + 8} -.6L${to - 8} -.6`, 0.7, `rgb(${ink.teal})`);
      }
      needle(g, 22, -3, 66, 8, 7);
      needle(g, 44, -3, 40, 6, 5);
      greenhouse(g, 78, -3, 20);
      gardener(g, 118, -3, 1.08, 0, 0);
      for (const [x, r] of [[158, 4], [170, 5.4], [184, 3.6]]) tree(g, x, -3, r, r > 5 ? ink.coral : ink.leaf);
      turbine(g, right(1126), -3, 1.2, 0, 0);
      pod(g, right(1172), -4, 1.14, light ? 0 : 0.3, 0);
      greenhouse(g, right(1226), -3, 24);
      for (const [x, h, k, b] of [[1272, 58, 8, 7], [1300, 88, 10, 9], [1330, 48, 8, 5], [1410, 96, 11, 10], [1434, 62, 8, 6]]) needle(g, right(x), -3, h, k, b);
      greenhouse(g, right(1366), -3, 19);
      for (const [x, r] of [[1106, 3.4], [1149, 3], [1196, 3.4], [1286, 3], [1344, 3.4], [1392, 4]]) tree(g, right(x), -3, r, x % 4 ? ink.leaf : ink.coral);
      vines(g, 110, 2, 18, 180, 4);
      vines(g, right(1270), 2, 26, 300, 5);
      if (field) at(g, field.x + field.w - 22, field.y, 1, () => (strip(g, 0, 28), bush(g, -5, -1, 2.6), bush(g, 2, -1, 3.4), bush(g, 8, -1, 2, ink.coral)));
    },
    bars: (g, bar, i) => {
      // A tall day has a garden on its roof.
      plate(g, bar.x - 1, bar.y - 1.6, bar.w + 2, 2.6, 1.3, white, 0.45);
      bush(g, bar.x + bar.w * 0.34, bar.y - 1.4, bar.w * 0.16);
      bush(g, bar.x + bar.w * 0.7, bar.y - 1.4, bar.w * 0.12, i % 3 ? ink.leaf : ink.coral);
    },
    air: {
      count: 14, rounds: 1, waves: 4, rises: false,
      // Seeds of a dandelion, on their way to another roof.
      one: dandelionSeed(5),
    },
  });
};

export const sky: Theme = { make, pages: skyPages };
