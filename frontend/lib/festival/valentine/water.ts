import { SCENE, backdrop } from "../backdrop";
import { TAU, seeded, type Look, type Pen } from "../look";
import { birds } from "./birds";
import { valentineInks } from "./inks";
import { lights } from "./lights";
import { roses } from "./roses";

/** Two swans on still water with a small temple on the far shore, and roses overhead. */
export function water(look: Look) {
  const { light, tone, ground } = look;
  const { aside, stamp, fadeLeft, sky, cloud, stars } = backdrop(look);
  const { petals: RS, leaf: GRN, lamp: LAMP } = valentineInks(look);
  const { petal, spray } = roses(look);
  const { swan } = birds(look);
  const { lantern, balloon } = lights(look);
  const W = SCENE.sheet;
  /** Where the water meets the far shore. */
  const hz = 132;

  const far = (g: Pen) => {
    if (light) stamp(g, sky([240, 196, 204], 0.6));
    else stars(g, 50);
    if (light) {
      cloud(g, 960, 40, 54, 0.8);
      cloud(g, 1190, 30, 44, 0.7);
    }
    stamp(
      g,
      aside((g) => {
        const hill = (b: number, h: number, f: number, o: number, k: string) => {
          g.fillStyle = k;
          g.beginPath();
          g.moveTo(780, hz + 1);
          for (let x = 780; x <= W + 4; x += 4)
            g.lineTo(x, b - h * (0.5 + 0.5 * Math.sin(x * f + o)) - Math.sin(x * f * 2.7 + o) * h * 0.16);
          g.lineTo(W + 4, hz + 1);
          g.fill();
        };
        hill(hz - 10, 26, 0.014, 1, tone(light ? 0.14 : 0.09, light ? [150, 110, 140] : [190, 150, 190]));
        hill(hz - 3, 17, 0.021, 3.4, tone(light ? 0.22 : 0.12, light ? [130, 110, 140] : [170, 150, 190]));

        // a small temple on the far shore, and trees
        const q = seeded(9),
          tr = light ? [96, 116, 110] : [120, 140, 150];
        for (let x = 880; x < 1450; x += 5 + q() * 7) {
          if (Math.abs(x - 1226) < 22) continue;
          const h = 6 + q() * 9;
          g.fillStyle = tone((light ? 0.3 : 0.17) + q() * 0.07, tr);
          g.beginPath();
          if (q() < 0.3) {
            g.ellipse(x, hz - h, 2, h, 0, 0, TAU);
          } else g.ellipse(x, hz - h * 0.6, 4 + q() * 3, h * 0.6, 0, 0, TAU);
          g.fill();
        }
        const X = 1226,
          A = tone(light ? 0.4 : 0.42, light ? [150, 130, 150] : [214, 196, 214]);
        g.fillStyle = light ? "#fbf3f3" : tone(0.5, [230, 214, 220]);
        g.strokeStyle = A;
        g.lineWidth = 0.6;
        g.beginPath();
        g.ellipse(X, hz - 19, 11, 8, 0, Math.PI, TAU);
        g.fill();
        g.stroke();
        g.fillRect(X - 13, hz - 19.4, 26, 2.4);
        g.strokeRect(X - 13, hz - 19.4, 26, 2.4);
        for (let i = 0; i < 5; i++) {
          g.fillRect(X - 11.4 + i * 5.2, hz - 17, 2, 15);
          g.strokeRect(X - 11.4 + i * 5.2, hz - 17, 2, 15);
        }
        g.fillRect(X - 15, hz - 2, 30, 2.4);
        g.strokeRect(X - 15, hz - 2, 30, 2.4);
        g.beginPath();
        g.moveTo(X, hz - 27);
        g.lineTo(X, hz - 30);
        g.stroke();
        if (!light) {
          const G = g.createRadialGradient(X, hz - 8, 0, X, hz - 8, 22);
          G.addColorStop(0, `rgba(${LAMP},.6)`);
          G.addColorStop(1, `rgba(${LAMP},0)`);
          g.fillStyle = G;
          g.fillRect(X - 22, hz - 28, 44, 40);
        }
        const G = g.createLinearGradient(0, hz, 0, 262);
        G.addColorStop(0, light ? tone(0.3, [196, 150, 176]) : tone(0.17, [150, 120, 170]));
        G.addColorStop(0.55, light ? tone(0.13, [176, 150, 190]) : tone(0.08, [150, 120, 170]));
        G.addColorStop(1, ground);
        g.fillStyle = G;
        g.fillRect(760, hz, W, 130);
        const p = seeded(5);
        for (let i = 0; i < 60; i++) {
          const x = 860 + p() * 580,
            y = hz + 3 + p() ** 1.2 * 62,
            l = 6 + p() * 26;
          g.globalAlpha = (0.3 + p() * 0.4) * (1 - (y - hz) / 90);
          g.strokeStyle = light ? (p() < 0.6 ? "#fff" : tone(0.4, [170, 130, 160])) : tone(0.36, [200, 170, 210]);
          g.lineWidth = 0.6;
          g.beginPath();
          g.moveTo(x, y);
          g.quadraticCurveTo(x + l / 2, y + 1, x + l, y);
          g.stroke();
        }
        g.globalAlpha = 1;

        // lily pads near the shore
        for (const [x, y, R] of [
          [1372, 186, 9],
          [1394, 180, 7],
          [1352, 178, 6],
          [1418, 187, 10],
          [980, 174, 6],
          [962, 180, 8],
        ]) {
          g.fillStyle = tone(light ? 0.5 : 0.36, GRN);
          g.beginPath();
          g.moveTo(x, y);
          g.ellipse(x, y, R, R * 0.34, 0, 0.5, TAU - 0.1);
          g.fill();
          g.strokeStyle = tone(light ? 0.66 : 0.5, GRN);
          g.lineWidth = 0.4;
          g.stroke();
        }
        for (const [x, y] of [
          [1394, 178.6],
          [1418, 185],
          [962, 178],
        ]) {
          for (let i = 0; i < 7; i++) {
            const a = -Math.PI * (i / 6);
            g.fillStyle = light ? "#fff6f6" : tone(0.84, [246, 214, 222]);
            g.strokeStyle = tone(0.6, RS.a);
            g.lineWidth = 0.4;
            g.beginPath();
            g.ellipse(x + Math.cos(a) * 2.6, y + Math.sin(a) * 1.9, 1.3, 3, a + Math.PI / 2, 0, TAU);
            g.fill();
            g.stroke();
          }
        }
        fadeLeft(g, 790, 990);
      }),
    );
    spray(
      g,
      [
        [W + 30, 60],
        [1404, 40],
        [1350, 18],
        [1290, 10],
        [1226, 20],
        [1190, 14],
      ],
      8,
      37,
      0.62,
    );
    spray(
      g,
      [
        [W + 30, 140],
        [1420, 112],
        [1410, 72],
        [1386, 52],
      ],
      5,
      12,
      0.6,
      14,
    );
  };

  const near = (g: Pen, t: number, moving: boolean) => {
    const q = (t / 6) * TAU;
    if (light) balloon(g, 1068 + Math.sin(q / 2) * 10, 58 + Math.sin(q) * 3, 1.05);
    else {
      const s = seeded(6);
      if (moving)
        for (let i = 0; i < 9; i++) {
          const p = (s() + t / 12) % 1,
            x = 930 + s() * 235 + Math.sin(p * 5 + i) * 9,
            y = hz - 16 - p * 112,
            k = 0.46 + s() * 0.44;
          g.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 2.4);
          lantern(g, x, y, k);
        }
      for (const [x, y] of [
        [1010, hz + 14],
        [1290, hz + 22],
        [1046, hz + 38],
      ]) {
        g.globalAlpha = 0.95;
        const X = x + Math.sin(q / 2 + x) * 4;
        g.save();
        g.globalAlpha = 0.3;
        const G = g.createLinearGradient(0, y + 2, 0, y + 24);
        G.addColorStop(0, `rgb(${LAMP})`);
        G.addColorStop(1, `rgba(${LAMP},0)`);
        g.fillStyle = G;
        g.fillRect(X - 2.4 + Math.sin(q * 2) * 0.4, y + 3, 4.8, 20);
        g.restore();
        lantern(g, X, y - 2, 0.62);
      }
      g.globalAlpha = 1;
    }
    const d = Math.sin(q / 2) * 5,
      y = hz + 42;
    for (const [x, dir] of [
      [1143 - d, 1],
      [1206 + d, -1],
    ]) {
      g.save();
      g.beginPath();
      g.rect(x - 34, y, 70, 30);
      g.clip();
      g.globalAlpha = light ? 0.2 : 0.16;
      g.translate(0, y * 2 + 1);
      g.scale(1, -1);
      swan(g, x, y, 1.16, dir, q + dir);
      g.restore();
      g.globalAlpha = 1;
      swan(g, x, y, 1.16, dir, q + dir);
      g.strokeStyle = light ? "#fff" : tone(0.6, [220, 200, 230]);
      g.lineWidth = 0.7;
      for (let i = 0; i < 4; i++) {
        const p = (i / 4 + t / 6) % 1;
        g.globalAlpha = (1 - p) * 0.75;
        g.beginPath();
        g.ellipse(x - dir * 4, y + 1, 24 + p * 20, 2 + p * 4, 0, 0.12 * Math.PI, 0.88 * Math.PI);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    if (!moving) return;
    const r = seeded(8);
    for (let i = 0; i < 5; i++) {
      const p = (r() + t / 12) % 1,
        x = 1390 - r() * 170 - p * 46 + Math.sin(p * 11 + i) * 9,
        Y = 34 + p * 140;
      g.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 3);
      petal(g, x, Y, p * 7 + i, 6, Math.cos(p * 17 + i));
    }
    g.globalAlpha = 1;
  };

  return { far, near };
}
