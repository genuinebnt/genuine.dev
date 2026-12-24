import { TAU, type Look, type Pen } from "../look";
import { putSprite, spriteOf } from "../sprite";
import { EVENING_LAMP } from "../twilight";
import { valentineInks } from "./inks";

/** Where the water lilies lie, in the order they open: x, and how far below the far shore. They lie clear of each other, the nest and the birds. */
const LILIES = [
  [1282, 26], [980, 22], [1322, 38], [956, 46], [1258, 12], [1004, 14], [1352, 24], [930, 34], [1400, 30], [906, 24],
  [1372, 44], [1330, 14], [1296, 48], [1424, 46], [1270, 38], [1096, 13], [909, 44], [1304, 15], [1387, 13], [934, 15],
].map(([x, down], place) => ({ x, down, place }));

/** How far a candle shines: just past its own petals, so twenty of them stay twenty lights. */
const GLOW = 9;

/** Water lilies, closed on their pads until a post is finished: then one opens, and in the evening a candle is lit in it. */
export function lilies(look: Look, shore: number) {
  const { light, tone, isLit } = look;
  const { petals: rose, leaf, lamp } = valentineInks(look);
  const shed = light ? EVENING_LAMP : lamp;

  const pad = (g: Pen) => {
    g.fillStyle = tone(light ? 0.52 : 0.36, leaf);
    g.strokeStyle = tone(light ? 0.68 : 0.52, leaf);
    g.lineWidth = 0.4;
    g.beginPath();
    g.moveTo(1, 0.6);
    g.ellipse(1, 0.6, 7.6, 2.5, 0, 0.5, TAU - 0.1);
    g.fill();
    g.stroke();
  };
  const closed = (g: Pen) => {
    pad(g);
    g.fillStyle = tone(light ? 0.5 : 0.46, rose.a);
    g.beginPath();
    g.moveTo(0, 0.2);
    g.bezierCurveTo(-2.4, -1.4, -1.4, -4.4, 0, -5.4);
    g.bezierCurveTo(1.4, -4.4, 2.4, -1.4, 0, 0.2);
    g.fill();
  };
  const candleOnWater = (g: Pen) => {
    g.strokeStyle = `rgb(${shed})`;
    g.lineWidth = 0.8;
    for (let k = 0; k < 6; k++) {
      const half = 3.4 - k * 0.45;
      const aside = Math.sin(k * 2.1) * 0.9;
      g.globalAlpha = 0.42 * (1 - k / 6);
      g.beginPath();
      g.moveTo(aside - half, 4 + k * 2.3);
      g.lineTo(aside + half, 4 + k * 2.3);
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  const petals = (g: Pen, count: number, length: number, width: number) => {
    g.fillStyle = light ? "#ffeef1" : tone(0.86, [248, 206, 214]);
    g.strokeStyle = tone(0.62, rose.a);
    for (let i = 0; i < count; i++) {
      const a = -Math.PI + (Math.PI * (i + 0.5)) / count;
      g.save();
      g.rotate(a + Math.PI / 2);
      g.scale(1, 0.62 + 0.38 * Math.sin(-a));
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(-2, -width, -1.6, -length, 0, -length - 1);
      g.bezierCurveTo(1.6, -length, 2, -width, 0, 0);
      g.fill();
      g.stroke();
      g.restore();
    }
  };
  const open = (burns: boolean) => (g: Pen) => {
    if (burns) candleOnWater(g);
    pad(g);
    if (burns) {
      const G = g.createRadialGradient(0, -2, 0, 0, -2, GLOW);
      G.addColorStop(0, `rgba(${shed},${light ? 0.45 : 0.6})`);
      G.addColorStop(1, `rgba(${shed},0)`);
      g.fillStyle = G;
      g.fillRect(-GLOW, -2 - GLOW, GLOW * 2, GLOW * 2);
    }
    petals(g, 7, 5.6, 1.5);
    petals(g, 5, 5, 3);
    g.fillStyle = burns ? "#ffe7b0" : light ? "#e9b04a" : tone(0.5, lamp);
    g.beginPath();
    g.ellipse(0, -1.6, 1.3, burns ? 1.6 : 0.9, 0, 0, TAU);
    g.fill();
  };

  const sharpness = look.dpr * 1.3;
  const [bud, flower, candle] = [closed, open(false), open(true)].map((draw) => spriteOf(18, sharpness, draw));
  const furthestFirst = [...LILIES].sort((a, b) => a.down - b.down);
  /** `sway` is an angle that comes round once in each loop. */
  return (g: Pen, sway: number) => {
    for (const { x, down, place } of furthestFirst)
      putSprite(g, place >= look.finished ? bud : isLit(x) ? candle : flower, x + Math.sin(sway + x) * 1.2, shore + down, 0.66 + down * 0.014);
  };
}
