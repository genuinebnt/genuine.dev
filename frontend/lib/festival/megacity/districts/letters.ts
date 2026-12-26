import { TAU, glow, seeded, type Pen, type Rgb } from "../../look";
import { RIGHT } from "../../vista";
import { mix } from "../../paint";
import type { Town } from "../town";
import type { District } from "./district";

const BOLD = "ui-sans-serif, system-ui, 'Helvetica Neue', Arial, sans-serif";
const SERIF = "ui-serif, Georgia, 'Times New Roman', serif";
/** A letter of the yard: where its middle stands, how high it is, and how far it has sunk to one side. */
type Letter = { say: string; x: number; y: number; high: number; turn: number; tint: Rgb; font?: string; isOn?: boolean; bulbs?: boolean };

/** Glossary: the yard behind the city where its old signs end up. Every word it ever used is here in letters, and somebody keeps them polished. */
export function lettersDistrict(town: Town): District {
  const { look, light, ink, pick, c, box, shine, people, pens, tone, afar } = town;
  const { isLit } = look;
  const { form, draw, disc, plate, at, lamp } = pens;
  const { somebody } = people;
  const metal = c(ink.steel, 0.9, 0.44);

  const worn = (tint: Rgb) => mix(tint, pick([214, 206, 194], [96, 92, 104]), pick(0.24, 0.3));
  /** One old sign: a box of tin in the shape of a letter. What is left of its paint is on the front, and rust comes up from the ground. */
  const letter = (g: Pen, { say, x, y, high, turn, tint, font = BOLD, isOn = false, bulbs = false }: Letter, k = 1) => {
    if (k === 1) at(g, x, y, high / 100, () => {
      // By day it throws a shadow on the sand, and at night its own light.
      g.font = `900 138px ${font}`;
      g.textAlign = "center";
      g.textBaseline = "alphabetic";
      g.transform(1, 0, 0.7, -0.16, 0, 0);
      g.fillStyle = shine(isOn && !light ? tint : [30, 20, 40], isOn && !light ? 0.24 : pick(0.2, 0.3));
      g.fillText(say, 0, 0);
    });
    at(g, x, y, high / 100, () => {
      g.font = `900 138px ${font}`;
      g.textAlign = "center";
      g.textBaseline = "alphabetic";
      g.lineJoin = "round";
      if (isOn && !light) glow(g, 0, -50, 96, tint, 0.42 * k);
      g.fillStyle = c(pick([88, 80, 92], [44, 42, 58]), k, 0.9 * k);
      // A small one needs fewer layers to look thick.
      for (let d = 7; d > 0; d -= high < 24 ? 3.4 : 1.4) g.fillText(say, d, -d * 0.5);
      const G = g.createLinearGradient(0, -104, 0, 0);
      const own = worn(tint);
      G.addColorStop(0, c(mix(own, [255, 255, 255], pick(0.2, 0.06)), 0.95 * k, (isOn ? 0.7 : 0.46) * k));
      G.addColorStop(0.6, c(own, 0.95 * k, (isOn ? 0.64 : 0.42) * k));
      G.addColorStop(1, c(mix(own, ink.rust, 0.55), 0.95 * k, 0.4 * k));
      g.fillStyle = G;
      g.fillText(say, 0, 0);
      g.lineWidth = 2;
      g.strokeStyle = c(ink.line, 0.66 * k, 0.4 * k);
      g.strokeText(say, 0, 0);
      if (isOn) {
        // Its glass tubes still burn, all but a piece.
        g.save();
        g.scale(0.86, 0.86);
        g.translate(0, -8);
        g.lineWidth = 4;
        g.setLineDash([190, 14, 70, 9]);
        g.strokeStyle = light ? "rgba(255,255,255,.95)" : `rgb(${tint.map((v) => Math.round(v + (255 - v) * 0.72))})`;
        g.strokeText(say, 0, 0);
        g.restore();
      }
      if (bulbs) for (let i = 0; i < 9; i++) lamp(g, 0, -8 - i * 11, 4.4, ink.lamp, isOn ? 1 : 0.4, isOn ? 16 : 8);
    }, turn);
  };
  /** The hill they all end up on, further back than anybody has cleared: letters on letters, smaller and paler. */
  const heap = (g: Pen, from: number) => {
    const q = seeded(17);
    const SAYS = "BXKO5UPN8HRVTJ3FDZ6LWEYS%C94@";
    const TINTS = [ink.red, ink.cyan, ink.sign, ink.violet, ink.green, ink.rust, ink.cloth];
    for (const [rows, k, size, foot] of [[4, 0.42, 17, -19], [3, 0.7, 23, -15]] as const) for (let r = 0; r < rows; r++) for (let x = -880 + r * 7; x < RIGHT; x += size * 0.78) {
      const [a, b, turn, dx] = [q(), q(), (q() - 0.5) * 1.5, (q() - 0.5) * 6];
      // It is highest behind the A, and there is another one further on.
      const top = Math.max(Math.exp(-(((x - 86) / 92) ** 2)), 0.72 * Math.exp(-(((x + 330) / 120) ** 2)), 0.6 * Math.exp(-(((x + 690) / 110) ** 2)), 0.24);
      if (r / rows > top || x < from - 10) continue;
      letter(g, { say: SAYS[Math.floor(a * SAYS.length)], x: x + dx, y: foot - r * size * 0.56, high: size * (0.8 + b * 0.4), turn, tint: TINTS[Math.floor(b * 7)], isOn: k > 0.5 && b > 0.96 }, k);
    }
  };

  const YARD: readonly Letter[] = [
    { say: "R", x: -88, y: -10, high: 42, turn: -0.12, tint: ink.cyan },
    { say: "G", x: -140, y: -7, high: 47, turn: 0.1, tint: ink.sign, font: SERIF },
    { say: "&", x: -36, y: -10, high: 52, turn: 0.05, tint: ink.violet, font: SERIF, isOn: true },
    { say: "Z", x: 20, y: -13, high: 33, turn: 0.32, tint: ink.green },
    { say: "Q", x: 186, y: -13, high: 38, turn: -0.1, tint: ink.rust, font: SERIF },
    { say: "?", x: 214, y: -8, high: 46, turn: 0.13, tint: ink.cyan, isOn: true },
    { say: "a", x: 60, y: -6, high: 40, turn: -0.16, tint: ink.sign, font: SERIF },
    { say: "A", x: 124, y: -4, high: 88, turn: 0, tint: ink.red, isOn: true },
    { say: "K", x: -192, y: -11, high: 50, turn: -0.2, tint: ink.red },
    { say: "{", x: -240, y: -19, high: 54, turn: 0.06, tint: ink.cyan, isOn: true },
    { say: "M", x: -290, y: -12, high: 46, turn: 0.12, tint: ink.violet, font: SERIF },
    { say: "}", x: -344, y: -19, high: 54, turn: -0.08, tint: ink.cyan, isOn: true },
    { say: "S", x: -400, y: -12, high: 55, turn: 0.24, tint: ink.sign },
    { say: "B", x: -462, y: -8, high: 44, turn: -0.1, tint: ink.red, font: SERIF },
    { say: "W", x: -530, y: -12, high: 56, turn: 0.1, tint: ink.green, isOn: true },
    { say: "#", x: -600, y: -8, high: 46, turn: -0.18, tint: ink.rust },
    { say: "E", x: -654, y: -12, high: 58, turn: 0.08, tint: ink.cyan, font: SERIF },
    { say: "y", x: -712, y: -18, high: 44, turn: 0.2, tint: ink.sign },
    { say: "T", x: -772, y: -10, high: 61, turn: -0.06, tint: ink.violet },
    { say: "O", x: -846, y: -10, high: 49, turn: 0, tint: ink.red },
  ];
  const ground = (g: Pen, from: number) => {
    // The city far behind, with the one tower that is as wide as a town, and a wire fence that nobody has mended.
    afar.sky(g, from, RIGHT, ink.red, -18);
    afar.plane(g, from, RIGHT, { seed: 33, k: 0.2, low: 16, high: 74, wide: [8, 13], foot: -18 });
    afar.ring(g, 48, -68, 5.4);
    for (const [x, w, top] of [[-104, 96, -106], [-86, 60, -116], [-560, 80, -100]] as const) if (x + w > from) afar.tower(g, x, w, top, -18, 0.3, 3);
    afar.plane(g, from, RIGHT, { seed: 36, k: 0.36, low: 8, high: 34, wide: [9, 16], foot: -18 });
    if (!light) glow(g, 90, -26, 150, ink.red, 0.2);
    const q = seeded(77);
    let wires = "";
    for (let x = from; x < RIGHT; x += 3.4) wires += `M${x}-34L${x + 12}-18M${x + 12}-34L${x}-18`;
    draw(g, wires, 0.22, c(ink.line, 0.4, 0.3));
    for (let x = from; x < RIGHT; x += 34) box(g, x, -36, 1.2, 20, c(ink.line, 0.6, 0.4));
    draw(g, `M${from}-34.4L${RIGHT}-34.4`, 0.6, c(ink.line, 0.6, 0.4));
    const G = g.createLinearGradient(0, -20, 0, 0);
    G.addColorStop(0, tone(pick(0.5, 0.26), ink.sand));
    G.addColorStop(1, tone(pick(0.78, 0.4), ink.sand));
    g.fillStyle = G;
    g.fillRect(from, -20, RIGHT - from, 20);
    for (let i = 0; i < (RIGHT - from) / 8; i++) {
      const [x, y] = [from + q() * (RIGHT - from), -q() * 17];
      if (q() < 0.6) box(g, x, y, 1.4 + q() * 2.4, 0.8, shine(ink.line, 0.26));
      else draw(g, `M${x} ${y}l-1.6-3M${x} ${y}l.2-3.8M${x} ${y}l1.8-2.8`, 0.5, c(ink.green, 0.6, 0.36));
    }
  };
  const ladder = (g: Pen, x: number, y: number, high: number, lean: number) => {
    let d = `M${x} ${y}L${x + lean} ${y - high}M${x + 5} ${y}L${x + 5 + lean} ${y - high}`;
    for (let u = 4; u < high; u += 4.4) d += `M${x + (lean * u) / high} ${y - u}l5 0`;
    draw(g, d, 0.9, c(ink.sign, 0.9, 0.74));
  };

  /** The crane that brings another one. */
  const HOOK = { x: -62, y: -100 };
  const derrick = (g: Pen) => {
    const [x, y] = [14, -17];
    let d = `M${x - 3} ${y}L${HOOK.x} ${HOOK.y}M${x + 3} ${y}L${HOOK.x} ${HOOK.y}`;
    for (let u = 0.04; u < 0.94; u += 0.075) d += `M${x - 3 * (1 - u) + (HOOK.x - x) * u} ${y + (HOOK.y - y) * u}L${x + 3 * (1 - u - 0.04) + (HOOK.x - x) * (u + 0.04)} ${y + (HOOK.y - y) * (u + 0.04)}`;
    draw(g, d, 0.8, c(ink.sign, 0.92, 0.7));
    draw(g, `M${x + 12} ${y - 4}L${HOOK.x} ${HOOK.y}`, 0.4);
    plate(g, x - 7, y - 7, 22, 7, 1, c(ink.sign, 0.92, 0.7), 0.5);
    plate(g, x - 5, y - 12, 7, 6, 0.8, light ? c(ink.cyan, 0.5) : shine(ink.lamp, 0.7), 0.4);
    plate(g, x - 10, y - 1.4, 27, 4, 2, c(ink.line, 0.86, 0.24), 0.4);
    lamp(g, HOOK.x, HOOK.y, 0.9, ink.red, 1, 8);
  };

  const beside: District["beside"] = {
    view: (g, from) => {
      ground(g, from);
      heap(g, from);
      derrick(g);
      // The cat has found something that is round enough to roll.
      town.cat.peeking(g, 190, -46, 1.36, []);
      for (const one of YARD) if (one.x > from - 30) letter(g, one);
      town.cat.inLight(g, "M204.4-57C204-61.4 212-61.6 212.2-57L212.4-49.6C212-46.4 205.8-46.2 205.2-49.4Z", -62, -48);
      draw(g, "M207.4-50.4L207.4-48M210-50.6L210-48.2", 0.6, light ? "#fff" : "rgb(232,253,255)");
      ladder(g, 99, -1, 56, 12);
      // Smaller ones lie about, as they came off the lorry.
      for (const [say, x, turn, tint] of [["i", 4, 1.4, ink.red], ["x", -60, 0.3, ink.cyan], ["n", 160, -0.3, ink.sign], ["!", 196, 1.5, ink.violet], ["o", -152, 0, ink.green], ["e", -372, 0.3, ink.red], ["7", -560, 1.2, ink.sign]] as const) if (x > from) letter(g, { say, x, y: -3, high: 15, turn, tint });
      somebody(g, 38, -1, 9, { coat: ink.violet, legs: ink.steel, hat: "bun" }, { near: 1.1, far: 0.2 });
      somebody(g, -10, -2, -9, { coat: ink.green, legs: ink.steel, hat: "cap" }, { near: 0.9, far: 0.9, step: 0.5 });
      plate(g, -20, -7, 6, 5, 0.6, c(ink.rust, 0.86, 0.6), 0.4);
      people.traveller(g, -113, -1, 10.4, { near: 0.2, far: 0.1 });
      // Whoever waits for their turn.
      somebody(g, 131.6, -1.4, 6.4, { coat: ink.sign, legs: ink.red }, { near: 1.2, far: 1.1 });
    },
    moves: (g, t) => {
      const turn = t / 60;
      // Somebody on the ladder gives the A its shine back.
      const rub = Math.sin(t * 3.4) * (Math.sin(t * 0.7) > -0.4 ? 1 : 0);
      somebody(g, 109.8, -38.2, 9.4, { coat: ink.cyan, legs: ink.steel, hat: "helmet" }, { near: 1.14 + rub * 0.2, far: 0.9, lean: 0.02 });
      disc(g, 115 + rub * 0.6, -44.2 - rub * 1.2, 0.9, c(ink.cloth, 0.97, 0.9), 0.3);
      // The bar of the A is just as high as one needs it for a swing.
      at(g, 122, -26, 1, () => {
        draw(g, "M-1.8 0L-1.8 15M2 0L2 15", 0.4, c(ink.cloth, 0.6, 0.8));
        box(g, -3.4, 14.6, 7, 1, c(ink.rust, 0.9, 0.7));
        somebody(g, -0.8, 17.1, 7, { coat: ink.red, legs: ink.steel, hair: [150, 84, 40] }, { sits: true, near: 1.3, far: 1.2, lean: -0.03 });
      }, Math.sin(turn * TAU * 24) * 0.34);
      // An old tube that still wants to say something.
      const flicker = Math.sin(t * 23) * Math.sin(t * 5.3) > 0.24 || Math.sin(t * 0.9) > 0.1;
      if (flicker) letter(g, { ...YARD[6], isOn: true });
      const u = (turn * 2) % 1;
      // A sparkle runs over what is clean already.
      if (u < 0.12) {
        const [sx, sy, s] = [136, -26, Math.sin((u / 0.12) * Math.PI) * 5];
        draw(g, `M${sx - s} ${sy}L${sx + s} ${sy}M${sx} ${sy - s}L${sx} ${sy + s}`, 0.9, "#fff");
      }
      // One more comes in on the hook, and swings a little.
      at(g, HOOK.x, HOOK.y, 1, () => {
        draw(g, "M0 0L0 22M0 22L-6 28M0 22L6 28", 0.5);
        letter(g, { say: "C", x: 0, y: 47, high: 22, turn: 0, tint: ink.cyan, isOn: false }, 0.999);
      }, Math.sin(turn * TAU * 8) * 0.07);
      const paper = afar.adrift(turn, 0.24, [-150, -70], [90, -108]);
      g.globalAlpha = paper.seen;
      afar.lantern(g, paper.x, paper.y, 0.8);
      g.globalAlpha = 1;
    },
  };

  // ── On the cards ──
  const polisher = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    letter(g, { say: "g", x: 9, y: -10, high: 36, turn: 0.04, tint: ink.red, font: SERIF, isOn: true });
    const rub = Math.sin(since * 11) * on;
    somebody(g, -14, 0, 30, { coat: ink.cyan, legs: ink.steel, hat: "cap", stripe: ink.sign }, { near: 1.05 + rub * 0.2, far: 0.2 });
    disc(g, -3 + rub, -19 - rub * 2, 2, c(ink.cloth, 0.97, 0.9), 0.4);
    plate(g, -25, -7, 7, 7, 1, c(ink.sign, 0.92, 0.76), 0.5);
  });
  const word = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // Letters that were delivered in the wrong order.
    for (const [i, [say, dx, tint, turn]] of ([["b", -17, ink.sign, -0.1], ["u", 0, ink.cyan, 0.06], ["g", 17, ink.violet, -0.05]] as const).entries()) letter(g, { say, x: dx, y: (say === "g" ? -5.6 : 0) - Math.max(0, Math.sin(since * 6 - i)) * 4 * on, high: 25, turn, tint, isOn: isLit(i) || on > 0.5 });
  });
  const lorry = (g: Pen, x: number, on: number, since: number) => at(g, x, -Math.abs(Math.sin(since * 14)) * 0.5 * on, 1, () => {
    // The next one is on its way in.
    letter(g, { say: "R", x: -9, y: -11, high: 31, turn: 0.1, tint: ink.green });
    box(g, -26, -12, 35, 4, metal);
    draw(g, "M-26-12L-26-17M8-12L8-17M-24-16L-2-37L6-14", 0.7);
    form(g, "M9-6L9-22L18-22L23-14L25-13L25-6Z", c(ink.sign, 0.92, 0.76), 0.6);
    form(g, "M12-20L17-20L20.6-14.4L12-14.4Z", light ? c(ink.cyan, 0.5) : shine(ink.cloth, 0.4), 0.4);
    for (const dx of [-18, -9, 17]) (disc(g, dx, -4, 4, c(ink.line, 0.92, 0.2), 0.6), disc(g, dx, -4, 1.6, c(ink.cloth, 0.9, 0.6), 0.3));
    lamp(g, 24.6, -9, 1.2, ink.lamp, 1, 8);
  });
  const lying: ((g: Pen) => void)[] = [
    (g) => {
      for (const [say, x, turn, tint] of [["a", -20, 0, ink.red], ["b", -9, 1.3, ink.cyan], ["c", 6, 0, ink.sign], ["z", 19, 0.1, ink.violet]] as const) letter(g, { say, x, y: turn > 1 ? -2 : 0, high: 9, turn, tint });
    },
    (g) => {
      // Spare tubes of glass, one of them still warm.
      for (const [i, [x, y]] of [[-22, -1.2], [-20, -3.4], [-1, -1.2]].entries()) draw(g, `M${x} ${y}l${i === 2 ? 23 : 18} 0`, 1.9, light ? c([ink.red, ink.cyan, ink.sign][i], 0.9) : shine([ink.red, ink.cyan, ink.sign][i], i === 1 ? 1 : 0.5));
      if (!light) glow(g, -11, -3, 10, ink.cyan, 0.4);
    },
    (g) => {
      // Lead type in its stick, waiting for the press: every letter stands there the wrong way round.
      plate(g, -21, -1.3, 42, 1.5, 0.5, metal, 0.35);
      box(g, -21, -6.2, 1.2, 5.6, metal);
      for (const [i, say] of [..."gnidaer".split("")].entries()) {
        plate(g, -18.6 + i * 5.2, -6.4, 4.8, 5.2, 0.4, c(i % 3 === 1 ? ink.steel : ink.cloth, 0.86, 0.62), 0.35);
        g.save();
        g.scale(-1, 1);
        pens.label(g, say, 16.2 - i * 5.2, -4, 4.6, light ? "rgb(28,34,51)" : "rgb(18,22,34)", `700 {} ${SERIF}`);
        g.restore();
      }
      plate(g, 18.2, -5, 2.8, 3.8, 0.4, c(ink.rust, 0.9, 0.7), 0.35);
    },
  ];
  return {
    beside,
    onPage: {
      things: [polisher, word, lorry],
      edge: (g, x, i, aside) => at(g, x + aside, 0.2, 1, () => lying[i % lying.length](g)),
      bar: (g, x, big, i) => letter(g, { say: i % 2 ? "z" : "A", x, y: 0, high: (i % 2 ? 19 : 15) * (big ? 1 : 0.9), turn: i % 2 ? 0.06 : -0.05, tint: i % 2 ? ink.cyan : ink.red, isOn: true }),
      // A bulb with wings of its own: moths have moved in.
      drifts: (i, size) => ({
        half: 6,
        sway: 14,
        draw: (g, turn) => at(g, 0, 0, 0.9 + size * 0.3, () => {
          const flap = 0.55 + 0.45 * Math.abs(Math.sin(turn * TAU * 60 + i));
          for (const side of [-1, 1]) form(g, `M0-1L${side * 7 * flap}-5.4C${side * 8.4 * flap}-1 ${side * 5 * flap} 2 0 1.4ZM0 1L${side * 4.4 * flap} 4.4C${side * 3 * flap} 5.6 ${side} 4 0 2.4Z`, c([ink.cloth, ink.sand, ink.sign][i % 3], 0.95, 0.7), 0.45);
          draw(g, "M0-2.4L0 3M0-2.4L-1.8-5M0-2.4L1.8-5", 0.9);
        }),
      }),
    },
  };
}
