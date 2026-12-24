import { TAU, glow, type Look, type Pen } from "../look";
import type { Signs } from "./signs";

/** What the city shows to whoever looks up: a hologram over a roof, and a television on a house front. `u` goes from 0 to 1 over one round of either. */
export function shows(look: Look, { ink, tube, letters, box }: Signs) {
  const { light, tone } = look;

  /** The machine on the roof that throws it into the air: its foot is at 0, 0, its lens at 0, -6. */
  const projector = (g: Pen) => {
    const body = tone(light ? 0.62 : 0.4, ink.wall);
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(-9, 0.6);
    g.lineTo(-6.6, -3.4);
    g.lineTo(6.6, -3.4);
    g.lineTo(9, 0.6);
    g.fill();
    g.fillRect(-4.6, -5.6, 9.2, 2.6);
    g.fillStyle = `rgb(${ink.cyan})`;
    g.beginPath();
    g.ellipse(0, -5.8, 4, 1, 0, 0, TAU);
    g.fill();
    g.fillStyle = `rgb(${ink.pink})`;
    g.fillRect(-7, -1.6, 1.6, 0.9);
  };

  // ── The television ──
  /** Tomorrow's weather, which is a cloud, and how much of the time it is there. */
  const weather = (g: Pen, u: number) => {
    const sky = g.createLinearGradient(0, -16, 0, 16);
    sky.addColorStop(0, "#27336b");
    sky.addColorStop(1, "#5a5fae");
    g.fillStyle = sky;
    g.fillRect(-25, -17, 50, 34);
    g.strokeStyle = "rgba(190,206,255,.34)";
    g.lineWidth = 0.6;
    g.stroke(new Path2D("M-25 6C-14 1-6 9 4 4S18 6 25 0M-25 12C-12 7-4 14 6 9S20 11 25 7M-10-17C-6-8-12 2-6 17"));
    const drift = Math.sin(u * TAU) * 1.4;
    g.fillStyle = "#f3f5ff";
    g.beginPath();
    for (const [x, y, r] of [[-12, -4.4, 4], [-7, -7.4, 5], [-1.6, -4.8, 4.2]]) {
      g.moveTo(x + drift + r, y);
      g.arc(x + drift, y, r, 0, TAU);
    }
    g.rect(-12 + drift, -5, 10.6, 4.4);
    g.fill();
    g.font = '700 6.6px ui-monospace, "SF Mono", Menlo, monospace';
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#fff";
    g.fillText("99.9%", -7.6, 8);
    // Whoever presents it, pointing at the map.
    g.fillStyle = "#1a1c3d";
    g.beginPath();
    g.moveTo(9.4, 17);
    g.quadraticCurveTo(9.6, 1, 14.6, 0.4);
    g.lineTo(18, 0.4);
    g.quadraticCurveTo(22.6, 1.4, 22.8, 17);
    g.fill();
    g.strokeStyle = "#1a1c3d";
    g.lineWidth = 2.5;
    g.lineCap = "round";
    const hand = -3 + Math.sin(u * TAU * 3) * 2;
    g.beginPath();
    g.moveTo(12, 4);
    g.lineTo(7.6, 3.4);
    g.lineTo(4.4, hand);
    g.stroke();
    g.fillStyle = "#e8b08c";
    g.beginPath();
    g.arc(4.2, hand - 0.8, 1.3, 0, TAU);
    g.fill();
    g.fillRect(15, -3, 2.6, 4);
    g.beginPath();
    g.ellipse(16.2, -5.8, 3.1, 3.9, 0, 0, TAU);
    g.fill();
    g.fillStyle = "#33203a";
    g.beginPath();
    g.moveTo(12.8, -5.4);
    g.quadraticCurveTo(12.4, -10.8, 16.6, -10.6);
    g.quadraticCurveTo(20.6, -10.2, 20.2, -1.6);
    g.quadraticCurveTo(18.6, -2.6, 18.6, -6.4);
    g.quadraticCurveTo(15.4, -6, 14.6, -8);
    g.quadraticCurveTo(13.8, -6.4, 12.8, -5.4);
    g.fill();
    g.fillStyle = `rgb(${ink.pink})`;
    g.fill(new Path2D("M14.8 .4L16.3 5.6L17.8 .4Z"));
  };

  /** A snake on a grid, on its way to the next byte. */
  const snake = (g: Pen, u: number) => {
    g.fillStyle = "#0d1a24";
    g.fillRect(-25, -17, 50, 34);
    const cell = 3.4;
    const way: [number, number][] = [];
    for (let x = -6; x <= 6; x++) way.push([x, -2]);
    for (let y = -1; y <= 3; y++) way.push([6, y]);
    for (let x = 5; x >= -6; x--) way.push([x, 3]);
    for (let y = 2; y >= -1; y--) way.push([-6, y]);
    const head = Math.floor(u * 6 * way.length);
    g.fillStyle = "rgba(120,220,220,.12)";
    for (let x = -7; x <= 7; x++) for (let y = -4; y <= 4; y++) g.fillRect(x * cell - 0.4, y * cell - 0.4, 0.8, 0.8);
    for (let i = 0; i < 13; i++) {
      const [x, y] = way[(head - i + way.length * 7) % way.length];
      g.fillStyle = i ? `rgba(${ink.lime},${1 - i * 0.045})` : "#fff";
      g.fillRect(x * cell - 1.5, y * cell - 1.5, 3, 3);
    }
    const [fx, fy] = way[(head + 7) % way.length];
    g.fillStyle = `rgb(${ink.pink})`;
    g.fillRect(fx * cell - 1.3, fy * cell - 1.3, 2.6, 2.6);
    letters(g, "0x2A", 14, -12, 5.4, ink.cyan, 1);
  };
  const blocked = (g: Pen) => {
    g.fillStyle = "#16142c";
    g.fillRect(-25, -17, 50, 34);
    letters(g, "ad", 0, -4.6, 8.4, ink.pink, 1);
    letters(g, "blocked", 0, 5.6, 8.4, ink.cyan, 1);
  };

  /** How long each programme is on, as a share of the round. Where nothing moves it is the weather. */
  const PROGRAMMES = [[weather, 0.45], [blocked, 0.6], [snake, 1]] as const;

  /** A television as wide as the house it hangs on; its middle is at 0, 0 and it is 54 by 38. */
  const television = (g: Pen, u: number) => {
    if (!light) glow(g, 0, 0, 52, [120, 140, 255], 0.3);
    g.fillStyle = box;
    g.beginPath();
    g.roundRect(-27, -19, 54, 38, 1.8);
    g.fill();
    g.save();
    g.beginPath();
    g.rect(-25, -17, 50, 34);
    g.clip();
    const now = PROGRAMMES.findIndex(([, until]) => u < until);
    PROGRAMMES[now][0](g, u);
    // A moment of nothing between two programmes.
    const since = Math.min(...[0, ...PROGRAMMES.map(([, until]) => until)].map((at) => Math.abs(u - at)));
    if (u > 0 && since < 0.004) {
      g.fillStyle = "rgba(232,238,255,.9)";
      g.fillRect(-25, -0.6, 50, 1.2);
    }
    g.fillStyle = "rgba(0,0,0,.12)";
    for (let y = -17; y < 17; y += 1.6) g.fillRect(-25, y, 50, 0.5);
    const shine = g.createLinearGradient(-25, -17, 6, 12);
    shine.addColorStop(0, "rgba(255,255,255,.2)");
    shine.addColorStop(0.5, "rgba(255,255,255,0)");
    g.fillStyle = shine;
    g.fillRect(-25, -17, 50, 34);
    g.restore();
    tube(g, ink.violet, 0.8, 0.4, () => {
      g.beginPath();
      g.roundRect(-26.3, -18.3, 52.6, 36.6, 1.4);
      g.stroke();
    });
  };

  const panel = (g: Pen, x: number, y: number, w: number, h: number, fill: string) => {
    g.fillStyle = box;
    g.beginPath();
    g.roundRect(x - 1, y - 1, w + 2, h + 2, 1);
    g.fill();
    g.fillStyle = fill;
    g.fillRect(x, y, w, h);
  };
  const NEWS = "build passing   uptime 99.9%   tabs 4 : spaces 2   ";

  /** A house front that is all screens, round its corner too. The middle of the television is at 0, 0. */
  const billboards = (g: Pen, u: number) => {
    // The other side of the corner shows the end of the same picture, seen at a slant.
    const side = g.createLinearGradient(0, -20, 0, 20);
    side.addColorStop(0, "#27336b");
    side.addColorStop(1, "#7a55b4");
    g.fillStyle = box;
    g.fill(new Path2D("M27-19L38-15.4L38 15.4L27 19Z"));
    g.fillStyle = side;
    g.fill(new Path2D("M28-17L37-13.8L37 13.8L28 17Z"));
    g.fillStyle = "#f3f5ff";
    g.fill(new Path2D("M30 1a2.4 3.4 0 1 1 2.2-5a2 3 0 1 1 2.6 5Z"));
    television(g, u);
    // The news runs along under it and round the corner.
    panel(g, -26, 23, 64, 7.4, light ? "#2a2340" : "#120e20");
    g.save();
    g.beginPath();
    g.rect(-26, 23, 64, 7.4);
    g.clip();
    g.font = '700 5.6px ui-monospace, "SF Mono", Menlo, monospace';
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.fillStyle = "rgb(255,196,104)";
    const long = g.measureText(NEWS).width;
    for (let i = 0; i < 3; i++) g.fillText(NEWS, -24 - ((u * 4) % 1) * long + i * long, 26.9);
    g.restore();
    panel(g, -26, 34.4, 36, 10.4, "#b8326f");
    g.font = '700 6.2px ui-monospace, "SF Mono", Menlo, monospace';
    g.textAlign = "center";
    g.fillStyle = "#fff";
    g.fillText("RAM -50%", -8, 39.9);
    panel(g, 13.4, 34.4, 24.6, 10.4, "#1d6f80");
    g.fillStyle = "#eafcff";
    // A heart in pixels.
    ["0110110", "1111111", "1111111", "0111110", "0011100", "0001000"].forEach((row, y) => [...row].forEach((on, x) => on === "1" && g.fillRect(20.4 + x * 1.5, 35.2 + y * 1.5, 1.5, 1.5)));
  };

  /** The same television carried over the roofs by a machine with four rotors. */
  const flying = (g: Pen, u: number) => {
    const body = tone(light ? 0.62 : 0.42, ink.wall);
    g.strokeStyle = body;
    g.lineWidth = 2;
    g.lineCap = "round";
    g.stroke(new Path2D("M-37-21L37-21M-24-21L-20-18M24-21L20-18"));
    g.fillStyle = body;
    g.beginPath();
    g.roundRect(-10, -25.4, 20, 6.6, 2.4);
    g.fill();
    for (const [i, x] of [-37, -23, 23, 37].entries()) {
      g.fillStyle = body;
      g.fillRect(x - 1.3, -25.4, 2.6, 5);
      g.fillStyle = light ? "rgba(86,88,132,.34)" : `rgba(${ink.cyan},.34)`;
      g.beginPath();
      g.ellipse(x, -26, 5 + 2.4 * Math.abs(Math.cos(u * TAU * 90 + i)), 0.9, 0, 0, TAU);
      g.fill();
    }
    for (const [x, colour] of [[-41, ink.pink], [41, ink.lime]] as const) {
      if (!light) glow(g, x, -21, 6, colour, 0.5);
      g.fillStyle = `rgb(${colour})`;
      g.beginPath();
      g.arc(x, -21, 1, 0, TAU);
      g.fill();
    }
    television(g, u);
  };

  return { billboards, flying, projector };
}
