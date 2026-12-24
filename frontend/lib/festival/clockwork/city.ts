import { ownOf } from "../../themeOptions";
import { SCENE, backdrop } from "../backdrop";
import { timeNow } from "../clock";
import { TAU, glow, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { twilight } from "../twilight";
import { fadeScene } from "../world";
import { chimneyOf, type ClockBuildings, type House } from "./buildings";
import type { ClockPeople } from "./people";
import { BLUED, BRASS, ENAMEL, IRON, ROSE, RUBY, SERIF, SLATE, STONE, VERDIGRIS, WOOD, n, ticking, type ClockThings } from "./things";
import type { ClockTrams } from "./tram";

/** The great dial's middle and its radius, on the scene's sheet. */
const [CX, CY, R] = [1150, 73, 54];
const STREET = 183;
/** The top of the viaduct, and the street that runs under it. A person down there is 8 tall. */
const [DECK, LOW] = [147, 177];
const LOW_METRE = 4.7;
/** How large the tram up there is, and how far it goes in one round. */
const TRAM = 0.46;
const ROUTE = [1400, 860] as const;

/** Home: the terrace above the town, the lamplighter, and the clock that all of it runs by. */
export function clockCity(look: Look, things: ClockThings, people: ClockPeople, buildings: ClockBuildings, { tram }: ClockTrams) {
  const { light, hour, isLit, pick, hue, near, mid, back, distant, lit, glass, metal, shine, wheel, meshed, jewel, screw, hands, streetLamp, seedHead, mist } = things;
  const { lamplighter, dog, passerBy } = people;
  const { house, row, chimney, workshop } = buildings;
  const { aside, stamp, fadeLeft, sky } = backdrop(look);
  const { wash: evening } = twilight(look, 150);

  // ── The great clock ──
  const AWAY = 0.6;
  const k = distant;
  const OPEN = "M1222 142L1222 62C1232 46 1254 43 1271 43C1288 43 1310 46 1320 62L1320 142Z";
  /** The clean glass of the dial, its numerals, and the small dial for the seconds. */
  const dial = (g: Pen) => {
    const face = g.createRadialGradient(0, 0, 0, 0, 0, R);
    // The lamps behind the glass are turned up slowly, so the dial brightens as the evening goes on.
    const turnedUp = (off: Rgb, on: Rgb) => `rgb(${off.map((v, i) => Math.round(v + (on[i] - v) * hour.lamps))})`;
    const stops = pick<readonly (readonly [number, Rgb, Rgb])[]>([[0, [255, 254, 250], [255, 251, 236]], [1, [243, 243, 239], [255, 240, 206]]], [[0, [138, 142, 156], [248, 230, 190]], [0.7, [124, 130, 148], [230, 206, 162]], [1, [98, 106, 128], [180, 154, 122]]]);
    for (const [at, off, on] of stops) face.addColorStop(at, turnedUp(off, on));
    k.at(g, CX, CY, 1, () => {
      g.beginPath();
      g.arc(0, 0, R, 0, TAU);
      g.fillStyle = face;
      g.fill();
      const thin = pick("rgba(96,112,140,.22)", "rgba(80,62,50,.3)");
      const circle = (r: number, width: number, colour: string) => {
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.strokeStyle = colour;
        g.lineWidth = width;
        g.stroke();
      };
      for (const share of [0.24, 0.46, 0.68]) circle(R * share, 0.35, thin);
      const ink = metal.ink;
      for (let i = 0; i < 60; i++) k.at(g, 0, 0, 1, () => {
        if (i % 5) return k.draw(g, "M0-48.6L0-50.8", 0.4, ink);
        k.draw(g, "M0-48.6L0-52", 1.2, ink);
        k.draw(g, i % 10 ? "M0-24.8L0-36.7" : "M0-13L0-36.7", 0.35, thin);
      }, (i / 60) * TAU);
      circle(R * 0.9, 0.4, ink);
      circle(R - 0.8, 1.9, pick(hue(BRASS, 0.3), "rgb(120,94,62)"));
      for (let i = 1; i <= 12; i++) k.label(g, `${i}`, Math.sin((i / 12) * TAU) * R * 0.785, -Math.cos((i / 12) * TAU) * R * 0.785, i % 3 ? 7 : 9.2, ink, "500 {} Georgia, serif");
      k.disc(g, 0, R * 0.4, R * 0.17, light ? turnedUp([249, 248, 243], [255, 244, 212]) : turnedUp([132, 136, 152], [242, 222, 182]), 0.4);
      for (let i = 0; i < 12; i++) k.at(g, 0, R * 0.4, 1, () => k.draw(g, "M0-7L0-8.6", 0.35, ink), (i / 12) * TAU);
    });
  };
  /** Two people clean the glass. They are as large as people are over there. */
  const cleaners = (g: Pen) => {
    const [x, y] = [1175, 84];
    const drop = (r: number) => n(CY - Math.sqrt(R * R - r * r) - 0.4);
    k.draw(g, `M${x - 4} ${y}L${x - 3} ${drop(22)}M${x + 4} ${y}L${x + 3} ${drop(28)}M${x - 5} ${y - 1.4}L${x + 5} ${y - 1.4}`, 0.25, metal.ink);
    k.plate(g, x - 5, y, 10, 1.6, 0, pick(hue(WOOD, 0.2), "rgb(74,60,54)"), 0.3);
    for (const [dx, colour, arm] of [[-2.2, SLATE, -1.6], [2.2, ROSE, 1.5]] as const) {
      const coat = pick(hue(colour, 0, 0.2), "rgb(66,52,50)");
      k.plate(g, x + dx - 0.6, y - 2.4, 1.2, 2.4, 0.4, coat, 0);
      k.disc(g, x + dx, y - 3, 0.6, pick("rgb(150,112,92)", "rgb(66,52,50)"), 0);
      k.draw(g, `M${x + dx} ${y - 2}l${arm}-1.6`, 0.4, coat);
    }
  };
  const greatClock = (g: Pen) => {
    const [wall, shade, roof] = [hue(ENAMEL, AWAY, 0.02), hue(STONE, AWAY, 0.12), hue(SLATE, 0.5)];
    const gilt = hue(BRASS, 0.4);
    const pane = (x: number, y: number, on: boolean) => k.plate(g, x, y, 1.3, 2.2, 0, on ? glass(x + y, hue(SLATE, 0.46), lit(0.62), 0.2) : hue(SLATE, light ? 0.46 : AWAY, light ? 0 : 0.5), 0);
    const q = seeded(3);
    // The west wing, where the offices are.
    k.plate(g, 1046, 92, 46, 50, 0, wall, 0.4);
    k.form(g, "M1043 92L1050 80L1092 80L1092 92Z", roof, 0.4);
    for (const x of [1056, 1070, 1082]) (k.plate(g, x - 1.6, 83.4, 3.2, 5, 0, wall, 0.3), k.form(g, `M${x - 2.4} 83.6L${x} 80.8L${x + 2.4} 83.6Z`, roof, 0.3), pane(x - 0.65, 85, x === 1070));
    for (let v = 0; v < 4; v++) for (let x = 1050; x < 1086; x += 4.2) pane(x, 96 + v * 8, q() < 0.42);
    for (const y of [102.2, 118.2]) k.draw(g, `M1046 ${y}L1092 ${y}`, 0.3);
    k.draw(g, "M1050 80L1050 73", 0.7, gilt);
    k.disc(g, 1050, 72, 1.3, gilt, 0);
    chimney(g, k, { middle: 1077, wide: 2.6, top: 74.6, foot: () => 80.8 }, 0.5, 0.35);
    // The hall of the works, open to the street: people come to look.
    k.form(g, "M1206 38L1334 38L1334 142L1206 142Z", wall, 0.4);
    k.form(g, "M1206 38L1206 25L1324 25L1338 38Z", roof, 0.4);
    for (let v = 0; v < 3; v++) k.draw(g, `M1206 ${n(28.4 + v * 3.2)}L${n(1327.6 + v * 3.4)} ${n(28.4 + v * 3.2)}`, 0.22);
    k.plate(g, 1204, 37, 135, 2, 0.4, gilt, 0.35);
    for (let x = 1230; x < 1320; x += 21) (k.plate(g, x - 2.4, 28.6, 4.8, 5.4, 0, wall, 0.3), k.form(g, `M${x - 3.4} 28.8L${x} 25.4L${x + 3.4} 28.8Z`, roof, 0.3), k.plate(g, x - 1.2, 30, 2.4, 3, 0, x === 1251 ? glass(x, hue(SLATE, 0.46), lit(0.7), 0.2) : light ? hue(SLATE, 0.46) : lit(0.1), 0));
    const hall = 1276;
    k.form(g, OPEN, light ? (isLit(hall) ? "rgb(250,238,214)" : hue(SLATE, 0.74)) : isLit(hall) ? "rgb(96,74,50)" : hue(SLATE, 0.4, 0.5), 0);
    k.inside(g, OPEN, () => {
      // The plate behind the wheels is finished in stripes, as good movements are.
      for (let x = 1160; x < 1330; x += 9) k.draw(g, `M${x} 146L${x + 62} 38`, 3, pick("rgba(255,255,255,.15)", "rgba(255,220,160,.06)"));
      shine(g, hall, 76, 88, light ? 0.12 : 0.62);
    });
    k.draw(g, OPEN, 1.6, gilt);
    k.draw(g, OPEN, 0.45);
    // The house of the dial.
    k.form(g, `M${CX - 63} 142L${CX - 63} ${CY}A63 63 0 0 1 ${CX + 63} ${CY}L${CX + 63} 142Z`, wall, 0.45);
    k.draw(g, `M${CX - 60.6} ${CY + 2}A60.6 60.6 0 0 1 ${CX + 60.6} ${CY + 2}`, 4.4, roof);
    k.draw(g, `M${CX - 58.4} ${CY + 2}A58.4 58.4 0 0 1 ${CX + 58.4} ${CY + 2}`, 0.6, gilt);
    for (let i = 1; i < 36; i++) k.at(g, CX, CY, 1, () => k.draw(g, "M58.6 0L62.6 0", 0.28), -(i / 36) * Math.PI);
    for (const x of [CX - 65, CX + 59.4]) k.plate(g, x, CY + 2, 5.6, 2, 0, gilt, 0.35);
    for (const s of [-1, 1]) for (let y = 96; y < 134; y += 8) pane(CX + s * 58 - 0.65, y, q() < 0.5);
    k.draw(g, `M${CX} 10L${CX} 4.6`, 0.6, gilt);
    k.disc(g, CX, 8, 1.3, gilt, 0);
    if (hour.lamps) {
      g.save();
      g.globalAlpha = hour.lamps;
      shine(g, CX, CY, 118, 0.34, 0);
      g.restore();
    }
    dial(g);
    // The gallery below it, from wall to wall on its brackets, with its rail.
    k.plate(g, CX - 63, 131, 126, 1.8, 0, shade, 0.35);
    for (const x of [-54, -28, 28, 54]) k.form(g, `M${CX + x - 2} 132.8L${CX + x + 2} 132.8L${CX + x} 137.6Z`, shade, 0.35);
    for (let x = CX - 62; x < CX + 63; x += 2.4) k.draw(g, `M${n(x)} 131l0-2.4`, 0.25);
    k.draw(g, `M${CX - 63} 128.6L${CX + 63} 128.6`, 0.35);
  };
  /** The going train: a weight turns the great wheel, that turns the next, and the anchor lets one tooth by every second. */
  const works = (g: Pen, seconds: number) => {
    const ink = pens(pick(0.42, 0));
    const brass = pick(hue(BRASS, 0.24), "rgb(200,156,88)");
    const steel = pick(hue(SLATE, 0.36), "rgb(144,136,132)");
    const ruby = pick(hue(RUBY, 0.2), metal.ruby);
    const beat = (ticking(seconds) / 60) * TAU;
    const [great, second, last] = [[1256, 103], [1275, 80.9], [1295.5, 71.8]] as const;
    const [way1, way2] = [Math.atan2(second[1] - great[1], second[0] - great[0]), Math.atan2(last[1] - second[1], last[0] - second[0])];
    const turn1 = 0.04 + beat / 10;
    const turn2 = meshed(turn1, 40, way1, 12);
    const turn3 = meshed(turn2, 30, way2, 10);
    k.inside(g, OPEN, () => {
      // One bridge for each axle, held by blue screws.
      for (const [y, x1, x2] of [[great[1], 1224, 1318], [second[1], 1224, 1318], [54.4, 1231, 1311]]) {
        ink.plate(g, x1, y - 1.7, x2 - x1, 3.4, 1.7, hue(BRASS, 0.5, 0.05), 0.35);
        for (const x of [x1 + 3, x2 - 3]) screw(g, ink, x, y, 1.1, x);
      }
      ink.at(g, last[0], 54.4, 1, () => {
        ink.plate(g, -0.7, 0, 1.4, 64, 0, steel, 0.3);
        ink.disc(g, 0, 62, 7.2, brass, 0.4);
        ink.disc(g, 0, 62, 5, pick(hue(BRASS, 0.2, 0.2), metal.deep), 0.3);
        ink.draw(g, "M0 69L0 72", 0.7);
      }, Math.sin(seconds * Math.PI) * 0.09);
      ink.draw(g, "M1248 103L1248 62M1240 62L1240 72", 0.6, pick(hue(WOOD, 0.2), "rgb(60,44,34)"));
      ink.disc(g, 1244, 62, 4.4, brass, 0.4);
      ink.disc(g, 1244, 62, 1.4, ruby, 0);
      ink.plate(g, 1236.6, 71, 6.8, 10.6, 0.8, steel, 0.4);
      const each = { colour: brass, width: 0.4 };
      wheel(g, ink, ...great, { teeth: 40, m: 1.12, arms: 6, turn: turn1, ...each });
      ink.disc(g, ...great, 8, pick(hue(WOOD, 0.36), "rgb(120,84,54)"), 0.4);
      for (const r of [4.2, 5.5, 6.8]) ink.disc(g, ...great, r, "rgba(0,0,0,0)", 0.25);
      wheel(g, ink, ...second, { teeth: 12, m: 1.12, turn: turn2, ...each, colour: steel });
      wheel(g, ink, ...second, { teeth: 30, m: 1.12, arms: 5, turn: turn2, ...each });
      wheel(g, ink, ...last, { teeth: 10, m: 1.12, turn: turn3, ...each, colour: steel });
      ink.at(g, ...last, 1, () => {
        const open = new Path2D(ESCAPE);
        g.fillStyle = brass;
        g.fill(open, "evenodd");
        g.strokeStyle = ink.line;
        g.lineWidth = 0.35;
        g.stroke(open);
      }, turn3);
      ink.at(g, last[0], 54.4, 1, () => {
        ink.form(g, "M0-2C7-1 11 4 11.4 9.6L9 7.6C7.6 3 4 1.6 0 1.6C-4 1.6-7.6 3-9 7.6L-11.4 9.6C-11 4-7-1 0-2Z", steel, 0.4);
        for (const s of [-1, 1]) ink.at(g, s * 10.2, 7.6, 1, () => ink.plate(g, -0.9, -0.6, 1.8, 3, 0.2, ruby, 0));
      }, -Math.sin(seconds * Math.PI) * 0.05);
      for (const [x, y, r] of [[...great, 2.8], [...second, 2.4], [...last, 2], [last[0], 54.4, 1.8]]) jewel(g, ink, x, y, r, ruby);
    });
  };
  const pens = (away: number) => (away ? mid : near);
  /** Thirty pointed teeth, one for every two seconds, and four openings. */
  const ESCAPE = (() => {
    let d = "";
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * TAU;
      d += `${i ? "L" : "M"}${n(Math.cos(a) * 13)} ${n(Math.sin(a) * 13)}L${n(Math.cos(a + 0.07) * 10.4)} ${n(Math.sin(a + 0.07) * 10.4)}`;
    }
    for (let i = 0; i < 4; i++) {
      const [a, b] = [(i / 4) * TAU + 0.16, ((i + 1) / 4) * TAU - 0.16];
      d += `ZM${n(Math.cos(a) * 3.4)} ${n(Math.sin(a) * 3.4)}L${n(Math.cos(a) * 8.2)} ${n(Math.sin(a) * 8.2)}A8.2 8.2 0 0 1 ${n(Math.cos(b) * 8.2)} ${n(Math.sin(b) * 8.2)}L${n(Math.cos(b) * 3.4)} ${n(Math.sin(b) * 3.4)}A3.4 3.4 0 0 0 ${n(Math.cos(a) * 3.4)} ${n(Math.sin(a) * 3.4)}`;
    }
    return d + "Z";
  })();

  // ── The viaduct and the lower town ──
  const inFront = { h: 24, roof: 11, away: 0.24, k: mid, s: LOW_METRE };
  const FRONT: readonly [x: number, house: House][] = [
    [948, { ...inFront, w: 38, cols: 4, seed: 934 }],
    [1246, { ...inFront, w: 46, cols: 5, seed: 1206, tile: ROSE }],
    [1287, { ...inFront, w: 28, cols: 3, seed: 1250, wall: ROSE, gable: true }],
  ];
  const viaduct = (g: Pen) => {
    mid.plate(g, 700, LOW - 14, 660, 60, 0, hue(SLATE, 0.62), 0);
    mid.plate(g, 700, LOW - 5, 660, 40, 0, hue(STONE, 0.42), 0);
    let arches = `M700 ${DECK}L1366 ${DECK}L1366 ${LOW - 2}L700 ${LOW - 2}Z`;
    for (let x = 836; x < 1366; x += 31) arches += `M${x} ${LOW - 2}L${x} ${DECK + 17}A13 13 0 0 1 ${x + 26} ${DECK + 17}L${x + 26} ${LOW - 2}Z`;
    const path = new Path2D(arches);
    g.fillStyle = hue(ROSE, 0.46);
    g.fill(path, "evenodd");
    g.strokeStyle = back.line;
    g.lineWidth = 0.45;
    g.stroke(path);
    for (let x = 836; x < 1366; x += 31) back.draw(g, `M${x + 1} ${DECK + 17}A12 12 0 0 1 ${x + 25} ${DECK + 17}M${x - 2.5} ${DECK + 4}L${x - 2.5} ${LOW - 4}`, 0.3);
    mid.plate(g, 700, DECK - 1, 668, 3, 0, hue(STONE, 0.4), 0.4);
    // The rack between the rails: the tram is one more wheel in the works.
    let rack = `M836 ${DECK - 0.6}`;
    for (let x = 836; x < 1366; x += 2) rack += `L${x} ${DECK - 0.8}L${x + 0.5} ${DECK - 2}L${x + 1} ${DECK - 2}L${n(x + 1.5)} ${DECK - 0.8}`;
    mid.draw(g, rack, 0.45, hue(BRASS, 0.2, 0.1));
    for (const [x, it] of FRONT) house(g, x, LOW + 3, it);
    for (const [x, coat, way] of [[1078, ROSE, 1], [1083.4, SLATE, 1], [1131, VERDIGRIS, -1], [1192, SLATE, -1]] as const) passerBy(g, x, LOW + 1.4, LOW_METRE, coat, way, 0.06);
  };
  const roofline = ([x, it]: (typeof FRONT)[number]) => {
    const { middle, wide, top } = chimneyOf(x, LOW + 3, it);
    const [l, r, up] = [middle - wide / 2, middle + wide / 2, top - wide * 0.4].map(n);
    return `M${x - it.w / 2 - 2} ${DECK}L${x - it.w / 2 + 3} 144L${l} 144L${l} ${up}L${r} ${up}L${r} 144L${x + it.w / 2 - 3} 144L${x + it.w / 2 + 2} ${DECK}Z`;
  };
  /** What stands in front of the tram, cut out of its way: the lamp, the roofs with their chimneys and the workshop. */
  const CLEAR = new Path2D(`M860 100L1351 100L1351 ${DECK}L860 ${DECK}ZM994 121L1006 121L1003 138.6L1001 139L1001 ${DECK}L999 ${DECK}L999 139L997 138.6Z` + FRONT.map(roofline).join(""));

  const still = (g: Pen) => {
    if (light) stamp(g, sky([150, 172, 196], 0.5));
    if (light) evening(g);
    stamp(
      g,
      aside((c) => {
        if (!light) {
          c.fillStyle = near.fall(c, 0, 170, "rgb(12,17,30)", "rgb(30,38,58)");
          c.fillRect(SCENE.left, 0, SCENE.width, 240);
          evening(c);
          const q = seeded(17);
          for (let i = 0; i < 46; i++) near.disc(c, 870 + q() * 570, 4 + q() * 74, 0.35 + q() * 0.4, `rgba(214,224,246,${n(0.2 + q() * 0.5)})`, 0);
        }
        if (light && hour.warm) {
          // The sun touches the hills beyond the town.
          const y = 78 + hour.down * 24;
          c.save();
          c.globalAlpha = hour.warm;
          glow(c, 984, y, 84, hour.rising ? [255, 214, 160] : [255, 146, 78], 0.7);
          distant.disc(c, 984, y, 12, hour.rising ? "#fff2cf" : "#ff9d62", 0);
          c.restore();
        }
        distant.form(c, "M700 126C800 118 880 98 960 100C1010 101 1040 112 1090 112L1330 112C1370 100 1410 94 1450 92L1450 240L700 240Z", hue(SLATE, 0.84), 0);
        row(c, 41, 872, 1040, (x) => 126 - Math.sin((x - 850) / 60) * 6, { s: 1.05, away: 0.78, k: distant, gap: 1.6 });
        greatClock(c);
        distant.form(c, "M700 150C800 142 900 132 980 130C1020 128 1050 134 1090 137L1330 137C1370 134 1410 128 1450 126L1450 240L700 240Z", hue(SLATE, 0.7), 0);
        row(c, 29, 868, 1040, (x) => 147 - (x - 868) * 0.06, { s: 1.75, away: 0.56, k: back });
        row(c, 11, 1042, 1356, () => 147, { s: 1.45, away: 0.6, k: back, gap: 0.4 });
        mist(c, 1180, 146, 300, 13, 0.6);
        viaduct(c);
        mist(c, 1140, 180, 260, 9, 0.5);
        terrace(c);
        fadeScene(c, fadeLeft, 186);
      }),
    );
  };
  /** The terrace: its rail counts the minutes, five to a post, and says so at each quarter. */
  const terrace = (g: Pen) => {
    near.plate(g, 700, STREET - 1, 744, 60, 0, hue(STONE, 0.24), 0);
    near.plate(g, 700, STREET - 2, 656, 2.6, 0.3, hue(STONE, 0.1, 0.06), 0.45);
    for (let x = 846; x < 1356; x += 6) near.draw(g, `M${x} ${STREET - 2}l0-12.6`, 0.5, hue(IRON, 0.34));
    for (let i = 0; i < 17; i++) {
      const x = 846 + i * 30;
      near.plate(g, x - 1, STREET - 17, 2, 15.4, 0.3, hue(IRON, 0.22), 0.35);
      near.disc(g, x, STREET - 18, 1.3, metal.brass, 0.35);
    }
    near.plate(g, 700, STREET - 15.4, 656, 1.5, 0.4, hue(IRON, 0.22), 0.35);
    for (const [i, quarter] of [15, 30, 45, 60, 15].entries()) {
      const x = 966 + i * 90;
      near.plate(g, x - 4, STREET - 12.6, 8, 5.4, 0.8, metal.enamel, 0.35);
      near.label(g, `${quarter}`, x, STREET - 9.8, 4.2, metal.ink, SERIF);
    }
    for (let v = 0; v < 6; v++) for (let x = 1356 + (v % 2) * 6; x < 1444; x += 12) near.draw(g, `M${x} ${STREET + 4 + v * 7}l11 0`, 0.35, hue(STONE, 0, 0.3));
    near.at(g, 1352, STREET, 1, () => workshop(g, 104));
    // Its own lamp, on an arm at the corner.
    near.at(g, 1343, STREET - 3, 0.9, () => {
      shine(g, 0, -53, 58, 0.5, 1343);
      near.draw(g, "M0-70L0-60", 0.8, hue(IRON));
      near.form(g, "M-2.6-46.4L-4.4-56.6L4.4-56.6L2.6-46.4Z", glass(1343, "rgba(238,245,249,.9)", lit(1)), 0.5);
      near.draw(g, "M-1-46.4L-1.7-56.6M1-46.4L1.7-56.6", 0.3);
      if (isLit(1343)) near.disc(g, 0, -51, 1.4, "#fffbe8", 0, 2.4);
      near.form(g, "M-5.4-56.4L-2-60.4L2-60.4L5.4-56.4Z", hue(VERDIGRIS, 0, 0.1), 0.45);
      near.plate(g, -2.8, -46.6, 5.6, 1.4, 0.4, hue(IRON), 0.35);
    });
    // By night it is seen against the dark by the lamp's own light on it.
    const bracket = pick(hue(IRON), near.line);
    near.draw(g, `M1352 ${STREET - 66}l-9 0M1352 ${STREET - 57}C1351 ${STREET - 62} 1348 ${STREET - 65} 1344 ${STREET - 66}`, 1, bracket);
    near.plate(g, 1351.4, STREET - 68.6, 2, 13.6, 0.4, bracket, 0.35);
    streetLamp(g, near, 1000, STREET, 0.94, { on: 0.8, wide: 56 });
    for (const [x, lamp] of [[1000, 1000], [1348, 1343], [1386, 13]]) shine(g, x, STREET - 6, 56, light ? 0.2 : 0.34, lamp);
    seedHead(g, 992, STREET, 8, -1);
    seedHead(g, 1356, STREET, 9, 1.4);
    near.at(g, 1019, STREET, 1.06, () => lamplighter(g, -15.2, -42));
    near.at(g, 1036, STREET, 1, () => dog(g));
  };

  const move = (g: Pen, t: number, period: number, moving: boolean) => {
    const { seconds } = timeNow();
    works(g, moving ? seconds : 0);
    hands(g, k, CX, CY, R, pick(hue(BLUED, 0.12), "rgb(54,56,88)"));
    k.at(g, CX, CY + R * 0.4, 1, () => k.draw(g, "M0 2.2L0-7.6", 0.6, metal.ruby), (ticking(seconds) / 60) * TAU);
    cleaners(g);
    if (!ownOf("clockwork", look).tram) return;
    // Once a round the tram goes over the viaduct.
    const u = moving ? (t / period + 0.4) % 1 : 0.42;
    const x = ROUTE[0] + (ROUTE[1] - ROUTE[0]) * u;
    g.save();
    g.clip(CLEAR, "evenodd");
    g.globalAlpha = smooth((x - 860) / 150);
    mid.at(g, x, DECK - 1.6, TRAM, () => tram(g, { k: mid, away: 0.22, paint: RUBY, name: "tick", rolled: (ROUTE[0] - x) / TRAM }));
    g.restore();
  };
  return { still, move };
}
