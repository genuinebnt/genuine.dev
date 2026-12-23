import { SCENE, backdrop } from "../backdrop";
import { TAU, glow, haze, seeded, smooth, type Look, type Pen } from "../look";
import { phase } from "../moon";
import { fill, line } from "../pen";
import { snakeBoat } from "./boat";
import { RINGS, flowers } from "./flowers";
import { onamInks } from "./inks";
import { lamps } from "./lamp";
import { palms } from "./palm";

/** Where the far bank meets the water, and where the near one begins. */
const FAR = 104;
const NEAR = 150;
/** The flower carpet on the swept ground before the house. */
const CARPET = { x: 1128, y: 172, R: 78, squash: 0.225 };
const LAMP = { x: 1236, y: 188 };

/** The backwaters on Onam morning: a tiled house between coconut palms, a snake boat on the water, and a flower carpet before the door. */
export function backwater(look: Look) {
  const { light, tone, ground, finished } = look;
  const { aside, stamp, fadeLeft, sky, cloud, stars, mist } = backdrop(look);
  const { frond: green, sun, roof, wall, wood, water, earth, lamp, brass } = onamInks(look);
  const { carpet, petal } = flowers(look);
  const { frond, palm } = palms(look);
  const { standing } = lamps(look);
  const { boat } = snakeBoat(look);
  const window = light ? tone(0.6, [120, 82, 66]) : "rgb(255,204,128)";

  const waterline = (x: number) => NEAR + 5 - smooth((x - 960) / 160) * 9 + Math.sin(x * 0.03) * 1.2;
  const far = (g: Pen) => {
    if (light) {
      stamp(g, sky([172, 206, 222], 0.56));
      cloud(g, 1036, 34, 54, 0.85);
      cloud(g, 1150, 20, 36, 0.7);
      cloud(g, 914, 54, 30, 0.6);
    } else {
      stars(g, 60);
      g.save();
      g.translate(958, 37);
      g.rotate(-0.35);
      glow(g, 0, 0, 56, [244, 226, 200], 0.2);
      // Thiruvonam falls a few days before the full moon.
      phase(g, 0, 0, 12, 0.9, tone(0.84, [248, 236, 212]), tone(0.34, [200, 200, 220]));
      g.restore();
    }
    stamp(
      g,
      aside((p) => {
        // The far bank: one soft line of trees with palms standing over it.
        const q = seeded(31);
        const row = (strength: number, foot: number, high: number, step: number, palmsEvery: number) => {
          const G = p.createLinearGradient(0, foot - high * 2, 0, foot);
          G.addColorStop(0, tone(strength, green));
          G.addColorStop(1, tone(strength * 0.7, green));
          p.fillStyle = G;
          p.beginPath();
          p.moveTo(760, foot);
          for (let x = 760; x <= 1450; x += step) p.quadraticCurveTo(x + step * 0.5, foot - high * (0.7 + q() * 0.9), x + step, foot - high * (0.3 + q() * 0.4));
          p.lineTo(1450, foot);
          p.fill();
          for (let x = 800; x < 1440; x += palmsEvery * (0.6 + q() * 0.8)) palm(p, x, foot, high * (2 + q() * 1.1), (q() - 0.5) * 12, Math.round(x), strength * 1.1);
        };
        row(light ? 0.26 : 0.2, FAR, 9, 15, 34);
        mist(p, FAR - 4, 14, light ? 0.6 : 0.5);
        row(light ? 0.42 : 0.3, FAR + 1, 7, 13, 62);
        fadeLeft(p, 780, 960);
      }),
    );
    stamp(
      g,
      aside((p) => {
        const G = p.createLinearGradient(0, FAR, 0, 230);
        G.addColorStop(0, tone(light ? 0.5 : 0.28, water));
        G.addColorStop(0.35, tone(light ? 0.34 : 0.17, water));
        G.addColorStop(1, ground);
        p.fillStyle = G;
        p.fillRect(760, FAR, SCENE.sheet, 130);
        // The trees' shadow on it.
        const S = p.createLinearGradient(0, FAR, 0, FAR + 13);
        S.addColorStop(0, tone(light ? 0.42 : 0.24, green));
        S.addColorStop(1, `rgba(${tone(light ? 0.42 : 0.24, green).slice(4, -1)},0)`);
        p.fillStyle = S;
        p.fillRect(760, FAR, SCENE.sheet, 13);
        const q = seeded(44);
        for (let i = 0; i < 210; i++) {
          const y = FAR + 3 + q() ** 1.4 * 92;
          const long = 7 + q() * 40;
          const x = 790 + q() * 650;
          p.globalAlpha = 0.3 + q() * 0.4;
          p.strokeStyle = q() < 0.5 ? (light ? "#fff" : tone(0.42, [180, 206, 232])) : tone(light ? 0.6 : 0.12, water);
          p.lineWidth = 0.5 + q() * 0.5;
          p.beginPath();
          p.moveTo(x, y);
          p.lineTo(x + long, y);
          p.stroke();
        }
        p.globalAlpha = 1;
        fadeLeft(p, 790, 970);
      }),
    );
  };

  /** A sloped roof of clay tiles between two edges, each a [left, right, height]. */
  const tiles = (g: Pen, [l0, r0, y0]: number[], [l1, r1, y1]: number[], strength: number) => {
    const G = g.createLinearGradient(0, y0, 0, y1);
    G.addColorStop(0, tone((light ? 0.92 : 0.5) * strength, roof));
    G.addColorStop(1, tone((light ? 0.76 : 0.36) * strength, roof));
    g.fillStyle = G;
    g.beginPath();
    g.moveTo(l0, y0);
    g.lineTo(r0, y0);
    g.quadraticCurveTo(r0 + (r1 - r0) * 0.4, y0 + (y1 - y0) * 0.66, r1, y1);
    g.lineTo(l1, y1);
    g.quadraticCurveTo(l0 + (l1 - l0) * 0.4, y0 + (y1 - y0) * 0.66, l0, y0);
    g.fill();
    g.save();
    g.clip();
    g.strokeStyle = tone(light ? 0.98 : 0.24, roof.map((v) => v * 0.8));
    g.lineWidth = 0.45;
    g.globalAlpha = 0.6;
    g.beginPath();
    const count = Math.round((r1 - l1) / 3);
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      g.moveTo(l0 + (r0 - l0) * u, y0);
      g.lineTo(l1 + (r1 - l1) * u, y1);
    }
    for (let y = y0 + 2.4; y < y1; y += 2.6) {
      g.moveTo(l1, y);
      g.lineTo(r1, y);
    }
    g.stroke();
    g.restore();
    g.strokeStyle = tone((light ? 0.98 : 0.62) * strength, roof.map((v) => v * (light ? 0.72 : 1)));
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(l1, y1);
    g.lineTo(r1, y1);
    g.stroke();
  };
  /** A house round a courtyard: a high tiled roof with a carved gable, a lower one over the verandah, and pillars. Its foot at y. */
  const house = (g: Pen, x: number, y: number) => {
    const dark = tone(light ? 0.86 : 0.3, wood);
    const pale = tone(light ? 0.62 : 0.6, wood);
    const G = g.createLinearGradient(0, y - 40, 0, y);
    G.addColorStop(0, tone(light ? 0.72 : 0.26, wall));
    G.addColorStop(1, tone(light ? 0.92 : 0.36, wall));
    g.fillStyle = G;
    g.fillRect(x + 12, y - 42, 146, 40);
    // Upper storey, under the eaves of the high roof.
    g.fillRect(x + 34, y - 60, 102, 14);
    for (let i = 0; i < 7; i++) {
      g.fillStyle = window;
      g.globalAlpha = light ? 0.7 : 0.8;
      g.fillRect(x + 41 + i * 13.4, y - 57, 8, 6);
      g.globalAlpha = 1;
      line(g, dark, 0.45, `M${x + 43} ${y - 57}`);
      g.strokeStyle = dark;
      g.lineWidth = 0.5;
      g.strokeRect(x + 41 + i * 13.4, y - 57, 8, 6);
      g.beginPath();
      for (let k = 1; k < 4; k++) {
        g.moveTo(x + 41 + i * 13.4 + k * 2, y - 57);
        g.lineTo(x + 41 + i * 13.4 + k * 2, y - 51);
      }
      g.stroke();
    }
    tiles(g, [x + 48, x + 122, y - 86], [x + 24, x + 146, y - 59], 1);
    // The gable at the front: a small roof of its own over a carved board.
    const m = x + 85;
    fill(g, tone(light ? 0.88 : 0.34, wood), `M${m - 14} ${y - 70} L${m} ${y - 89} L${m + 14} ${y - 70} Z`);
    let carving = "";
    for (let i = 1; i < 5; i++) carving += `M${m - 14 + i * 2.8} ${y - 70 - i * 0.1} L${m} ${y - 87} M${m + 14 - i * 2.8} ${y - 70} L${m} ${y - 87} `;
    line(g, pale, 0.4, carving);
    line(g, tone(light ? 0.95 : 0.66, roof), 2, `M${m - 17} ${y - 67} Q${m - 6} ${y - 78} ${m} ${y - 91} Q${m + 6} ${y - 78} ${m + 17} ${y - 67}`);
    line(g, tone(light ? 0.95 : 0.8, brass), 1, `M${m} ${y - 91} v-4 M${x + 48} ${y - 86} v-3 M${x + 122} ${y - 86} v-3`);
    tiles(g, [x + 24, x + 146, y - 48], [x - 4, x + 174, y - 30], 1);
    // The verandah: its back wall in shade or lamplight, a door, windows with bars, turned pillars.
    g.fillStyle = light ? tone(0.5, [150, 118, 94]) : tone(0.34, [255, 176, 100]);
    g.fillRect(x + 6, y - 29.4, 158, 24);
    if (!light) glow(g, m, y - 14, 74, lamp, 0.28);
    fill(g, light ? tone(0.86, wood) : "rgb(255,214,144)", `M${m - 7} ${y - 5} v-20 h14 v20 z`);
    line(g, dark, 1.1, `M${m - 7} ${y - 5} v-20 h14 v20 M${m} ${y - 25} v20`);
    for (const a of [26, 52, 106, 132]) {
      g.fillStyle = window;
      g.fillRect(x + a, y - 22, 12, 9);
      line(g, dark, 0.6, `M${x + a} ${y - 22} h12 v9 h-12 z M${x + a + 3} ${y - 22} v9 M${x + a + 6} ${y - 22} v9 M${x + a + 9} ${y - 22} v9`);
    }
    for (let i = 0; i < 8; i++) {
      const a = x + 7 + i * 22.2;
      fill(g, pale, `M${a - 1.5} ${y - 5} L${a - 1} ${y - 20} L${a - 2.2} ${y - 26} H${a + 2.2} L${a + 1} ${y - 20} L${a + 1.5} ${y - 5} Z`);
      line(g, dark, 0.45, `M${a - 1.6} ${y - 20} h3.2 M${a - 1.6} ${y - 9} h3.2`);
    }
    fill(g, tone(light ? 0.7 : 0.34, roof), `M${x - 2} ${y - 5.4} H${x + 172} V${y} H${x - 2} Z`);
    line(g, tone(light ? 0.9 : 0.52, roof), 0.6, `M${x - 2} ${y - 5.2} H${x + 172} M${x - 2} ${y - 2.4} H${x + 172}`);
    fill(g, tone(light ? 0.6 : 0.4, roof), `M${m - 12} ${y} h24 v2.4 h-24 z M${m - 15} ${y + 2.4} h30 v2.4 h-30 z`);
  };
  /** Banana plants beside the house: broad leaves, split by the wind. */
  const banana = (g: Pen, x: number, y: number, size: number, seed: number) => {
    const q = seeded(seed);
    line(g, tone(light ? 0.6 : 0.36, sun), 3 * size, `M${x} ${y} L${x} ${y - 18 * size}`);
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.44 + (q() - 0.5) * 0.2;
      const l = (22 + q() * 8) * size;
      g.save();
      g.translate(x, y - 17 * size);
      g.rotate(a);
      g.fillStyle = tone(light ? 0.66 + (i % 3) * 0.12 : 0.34 + (i % 3) * 0.08, i % 2 ? green : sun);
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(l * 0.5, -l * 0.26, l, l * 0.1 * Math.sign(i - 3));
      g.quadraticCurveTo(l * 0.5, l * 0.24, 0, 0);
      g.fill();
      g.strokeStyle = tone(light ? 0.4 : 0.6, sun);
      g.lineWidth = 0.5;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(l * 0.5, 0, l, l * 0.1 * Math.sign(i - 3));
      g.stroke();
      g.restore();
    }
  };
  /** A white egret in the shallows, 22 high. */
  const egret = (g: Pen, x: number, y: number) => {
    const white = light ? "#ffffff" : tone(0.86, [232, 236, 244]);
    const edge = tone(light ? 0.4 : 0.3);
    line(g, tone(light ? 0.8 : 0.5), 0.6, `M${x} ${y} v-8 M${x + 2} ${y} v-8`);
    const bird = `M${x + 8} ${y - 6.6} C${x + 4} ${y - 12.6} ${x} ${y - 13.6} ${x - 2} ${y - 12} C${x - 5} ${y - 15} ${x - 0.4} ${y - 17} ${x - 3} ${y - 20.4} C${x - 3.6} ${y - 21.6} ${x - 5.4} ${y - 21.4} ${x - 5.6} ${y - 20} C${x - 4} ${y - 18} ${x - 7} ${y - 15} ${x - 5} ${y - 11} C${x - 3.6} ${y - 7} ${x + 2} ${y - 6} ${x + 8} ${y - 6.6} Z`;
    fill(g, white, bird);
    line(g, edge, 0.4, bird);
    line(g, tone(0.9, [232, 170, 60]), 0.7, `M${x - 5.6} ${y - 20.2} l-4.4 .8`);
  };

  const land = (g: Pen) => {
    stamp(
      g,
      aside((p) => {
        palm(p, 1254, 152, 88, -16, 5, light ? 0.8 : 0.8);
        palm(p, 1428, 150, 108, -18, 12, light ? 0.8 : 0.8);
        // The swept ground before the house, and the bank it ends in.
        const G = p.createLinearGradient(0, 140, 0, 236);
        G.addColorStop(0, tone(light ? 0.5 : 0.24, earth));
        G.addColorStop(0.55, tone(light ? 0.34 : 0.17, earth));
        G.addColorStop(1, ground);
        p.fillStyle = G;
        p.beginPath();
        p.moveTo(880, 240);
        for (let x = 880; x <= 1450; x += 8) p.lineTo(x, waterline(x));
        p.lineTo(1450, 240);
        p.fill();
        // Grass along the bank.
        const q = seeded(8);
        for (let i = 0; i < 330; i++) {
          const x = 890 + q() * 550;
          const y = waterline(x) + q() * 3 + 0.6;
          p.strokeStyle = tone(light ? 0.5 + q() * 0.36 : 0.26 + q() * 0.26, q() < 0.5 ? green : sun);
          p.lineWidth = 0.6;
          p.beginPath();
          p.moveTo(x, y);
          p.quadraticCurveTo(x + (q() - 0.5) * 2, y - 2, x + (q() - 0.5) * 5, y - 2.4 - q() * 3.4);
          p.stroke();
        }
        // Marks of the broom.
        p.strokeStyle = tone(light ? 0.6 : 0.3, earth);
        p.lineWidth = 0.4;
        for (let i = 0; i < 120; i++) {
          const x = 950 + q() * 490;
          const y = 158 + q() * 34;
          p.globalAlpha = 0.25 + q() * 0.3;
          p.beginPath();
          p.moveTo(x, y);
          p.quadraticCurveTo(x + 8, y - 2, x + 16, y);
          p.stroke();
        }
        p.globalAlpha = 1;
        fadeLeft(p, 880, 1010);
      }),
    );
    banana(g, 1252, 158, 0.86, 3);
    house(g, 1262, 158);
    banana(g, 1434, 164, 0.9, 6);
    palm(g, 1036, 153, 104, -26, 21);
    palm(g, 1222, 156, 70, 10, 33);
    egret(g, 992, 157);
    if (!light) {
      haze(g, 1347, 168, 60, 9, 0, `rgb(${lamp})`, 0.2);
      haze(g, CARPET.x + 40, CARPET.y + 2, 96, 17, 0, `rgb(${lamp})`, 0.22);
    }
    const rings = Math.min(RINGS, finished);
    carpet(g, CARPET.x, CARPET.y, CARPET.R, rings, { squash: CARPET.squash, size: 2.5 });
    if (!rings) for (const [i, kind] of (["yellow", "white", "orange", "red"] as const).entries()) petal(g, CARPET.x - 6 + i * 4, CARPET.y + (i % 2) * 2, i, 3.6, 0.5, kind);
    // Palm fronds reach in from a tree that stands outside the picture.
    stamp(
      g,
      aside((p) => {
        for (const [x, y, a, l, seed, strength] of [
          [1470, -34, 2.86, 132, 4, 0.66],
          [1462, -20, 3.12, 138, 2, 0.94],
          [1476, -40, 2.36, 112, 9, 0.94],
        ]) frond(p, x, y, a, l, { seed, strength, droop: 0.62, sunny: seed === 9 });
      }),
    );
  };

  const BEAT = 2.4;
  /** The snake boat comes from behind the house and goes away down the water. */
  const passing = (g: Pen, t: number, moving: boolean) => {
    const u = moving ? (t / 48 + 0.5) % 1 : 0.5;
    const x = 1560 - u * 860;
    const bob = Math.sin((t / BEAT) * TAU) * 0.35;
    const size = 0.92;
    const y = 137;
    g.save();
    g.beginPath();
    g.rect(SCENE.left, 0, SCENE.width, 180);
    g.clip();
    // What it leaves on the water behind it.
    g.strokeStyle = light ? "#fff" : tone(0.5, [180, 206, 232]);
    g.lineWidth = 0.6;
    for (let i = 0; i < 9; i++) {
      g.globalAlpha = 0.7 - i * 0.07;
      g.beginPath();
      g.moveTo(x + 96 + i * 13, y + 3 + (i % 3));
      g.lineTo(x + 112 + i * 15, y + 3 + (i % 3));
      g.stroke();
    }
    g.globalAlpha = light ? 0.24 : 0.3;
    g.fillStyle = tone(light ? 0.9 : 0.05, water);
    g.beginPath();
    g.ellipse(x, y + 4.4, 104, 2.4, 0, 0, TAU);
    g.fill();
    g.globalAlpha = 1;
    g.translate(x, y + bob);
    g.scale(size, size);
    boat(g, moving ? t / BEAT : 0.62);
    g.restore();
    // It fades with the water it is on.
    g.globalCompositeOperation = "destination-in";
    const F = g.createLinearGradient(800, 0, 960, 0);
    F.addColorStop(0, "transparent");
    F.addColorStop(1, "#000");
    g.fillStyle = F;
    g.fillRect(SCENE.left, 0, SCENE.width, SCENE.height);
    g.globalCompositeOperation = "source-over";
  };
  const near = (g: Pen, t: number, moving: boolean) => {
    const q = (t / 6) * TAU;
    const e = seeded(4);
    for (let i = 0; i < 26; i++) {
      const x = 850 + e() * 170;
      const y = FAR + 8 + e() * 74;
      const a = 0.5 + 0.5 * Math.sin(q * 2 + i * 2.1);
      g.globalAlpha = a * (light ? 0.9 : 0.5) * smooth((x - 830) / 90);
      g.strokeStyle = light ? "#fff" : tone(0.66, [200, 216, 236]);
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(x - 3 - a * 4, y);
      g.lineTo(x + 3 + a * 4, y);
      g.stroke();
    }
    g.globalAlpha = 1;
    for (const [x, y, size] of [[LAMP.x, LAMP.y, 0.94], [1306, 168, 0.5], [1388, 168, 0.5]]) {
      g.save();
      g.translate(x, y);
      g.scale(size, size);
      standing(g, q * 2 + x);
      g.restore();
    }
    if (!moving) return;
    const p = seeded(15);
    const kinds = ["yellow", "orange", "white", "red"] as const;
    for (let i = 0; i < 9; i++) {
      const a = (p() + t / 12) % 1;
      const X = 1400 - p() * 260 - a * (120 + p() * 160);
      const Y = 34 + p() * 60 + a * (80 + p() * 40) + Math.sin(a * 11 + i) * 6;
      g.globalAlpha = Math.min(1, Math.sin(a * Math.PI) * 2.4) * smooth((X - 800) / 90);
      petal(g, X, Y, a * 9 + i, 3.4 + p() * 1.4, Math.cos(a * 18 + i), kinds[i % 4]);
    }
    g.globalAlpha = 1;
  };
  return { far, passing, land, near };
}
