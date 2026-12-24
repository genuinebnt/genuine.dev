import { TAU, glow, seeded, type Look, type Pen, type Rgb } from "../look";
import { snowInks } from "../snow";
import { pineInk } from "../firs";
import { EVENING_LAMP } from "../twilight";
import { DAY_LAMP, LAMP_AT_DUSK, warmInk } from "./inks";

type Slope = (x: number) => number;
type Pane = { x: number; y: number; w: number; h: number; arched?: boolean };
type House = {
  x: number;
  /** Wall width and height, and how far the roof rises above it. */
  w: number;
  wall: number;
  roof: number;
  ink: Rgb;
  kind: "gable" | "long" | "church";
  /** Timber framing on a pale wall; otherwise boards. */
  framed?: boolean;
  door: number;
  chimney?: number;
  /** Set back a little: smaller, and higher up the slope by `up`. */
  size?: number;
  up?: number;
  panes: Pane[];
};

const BRICK: Rgb = [156, 84, 68];
const CREAM: Rgb = [196, 176, 140];
const SAGE: Rgb = [112, 140, 118];
const SLATE: Rgb = [98, 122, 158];
const STONE: Rgb = [150, 156, 172];

/** How high a chimney's top is above the ground: clear of the ridge, as far as a real one. */
const chimneyTop = ({ wall, roof, kind }: House) => wall + roof + (kind === "long" ? 9 : 5.5);

/** The houses in the order their windows are lit: outwards from the cabin, the church last. */
const HOUSES: House[] = [
  {
    x: 1222, w: 27, wall: 21, roof: 16, ink: CREAM, kind: "gable", framed: true, door: -8, chimney: -7,
    panes: [{ x: 1.4, y: -9.6, w: 4.6, h: 5.4 }, { x: 7.6, y: -9.6, w: 4.6, h: 5.4 }, { x: -6.6, y: -18.6, w: 4.2, h: 4.8 }, { x: 2.4, y: -18.6, w: 4.2, h: 4.8 }],
  },
  {
    x: 1262, w: 37, wall: 15, roof: 14, ink: BRICK, kind: "long", door: 0, chimney: -10, size: 0.94, up: 3.4,
    panes: [{ x: -14.4, y: -10.4, w: 5, h: 5.6 }, { x: -7.4, y: -10.4, w: 3.6, h: 5.6 }, { x: 5.2, y: -10.4, w: 3.6, h: 5.6 }, { x: 10.4, y: -10.4, w: 5, h: 5.6 }],
  },
  {
    x: 1130, w: 22, wall: 15, roof: 14, ink: SLATE, kind: "gable", door: 5.6, chimney: -6, size: 0.94, up: 2.4,
    panes: [{ x: -7.6, y: -9.6, w: 4.4, h: 5 }, { x: -1.6, y: -9.6, w: 4.4, h: 5 }, { x: -2.1, y: -19, w: 4.2, h: 4.4 }],
  },
  {
    x: 1300, w: 25, wall: 24, roof: 16, ink: SAGE, kind: "gable", door: -7, chimney: 6,
    panes: [{ x: 1, y: -9.8, w: 4.4, h: 5.4 }, { x: 6.8, y: -9.8, w: 4.4, h: 5.4 }, { x: -8, y: -19.8, w: 4.2, h: 5 }, { x: -1.6, y: -19.8, w: 4.2, h: 5 }, { x: 4.8, y: -19.8, w: 4.2, h: 5 }],
  },
  {
    x: 1372, w: 30, wall: 19, roof: 17, ink: CREAM, kind: "gable", framed: true, door: 8, chimney: -8, size: 0.95, up: 1.6,
    panes: [{ x: -11.6, y: -9.8, w: 4.6, h: 5.4 }, { x: -4.8, y: -9.8, w: 4.6, h: 5.4 }, { x: -6.6, y: -20.4, w: 4.2, h: 4.8 }, { x: 2.4, y: -20.4, w: 4.2, h: 4.8 }],
  },
  {
    x: 1006, w: 34, wall: 17, roof: 14, ink: STONE, kind: "church", door: 0,
    panes: [{ x: -3, y: -12.4, w: 3, h: 7.4, arched: true }, { x: 3.6, y: -12.4, w: 3, h: 7.4, arched: true }, { x: 10.2, y: -12.4, w: 3, h: 7.4, arched: true }, { x: -12.7, y: -26, w: 3.4, h: 6, arched: true }],
  },
];
/** Which windows are lit once `finished` posts are read: house after house, from the first in the list. After the last window each post hangs lights on a house's eaves instead. */
export function litVillage(finished: number): { lit: number; whole: boolean; strung: boolean }[] {
  const windows = HOUSES.reduce((sum, { panes }) => sum + panes.length, 0);
  let left = finished;
  return HOUSES.map(({ panes }, i) => {
    const lit = Math.min(panes.length, Math.max(0, left));
    left -= panes.length;
    return { lit, whole: lit === panes.length, strung: i < finished - windows };
  });
}

/** The village around the cabin: one more window is lit for every post a reader has finished, and a house whose windows are all lit has a fire going. */
export function village(look: Look, slope: Slope) {
  const { light, tone, hour, isLit } = look;
  const lateNight = hour.isLate;
  const { snow, snowEdge } = snowInks(look);
  const warm = warmInk(look);
  const pine = pineInk(look);
  const state = litVillage(look.finished);
  const wood: Rgb = light ? [104, 74, 52] : [150, 116, 92];
  const footOf = (house: House) => slope(house.x) + 3.4 - (house.up ?? 0);
  const snowy = tone(light ? 1 : 0.7, snow);
  const snowLine = light ? tone(0.5, snowEdge) : tone(0.92, snow);

  /** One window: dark, lit, or down to a night light when nobody is `up`. */
  const pane = (c: Pen, { x, y, w, h, arched }: Pane, on: boolean, up: boolean) => {
    const shape = () => {
      c.beginPath();
      if (!arched) return c.rect(x, y, w, h);
      c.moveTo(x, y + h);
      c.lineTo(x, y + w / 2);
      c.arc(x + w / 2, y + w / 2, w / 2, Math.PI, TAU);
      c.lineTo(x + w, y + h);
      c.closePath();
    };
    if (on) c.fillStyle = light ? (hour.lamps ? LAMP_AT_DUSK : DAY_LAMP) : tone(up ? 0.95 : 0.4, warm);
    else c.fillStyle = light ? tone(0.5, [86, 118, 154]) : tone(0.13, [140, 168, 214]);
    shape();
    c.fill();
    if (!on) {
      c.save();
      shape();
      c.clip();
      c.strokeStyle = light ? "rgba(255,255,255,.5)" : tone(0.3, [170, 190, 226]);
      c.lineWidth = 0.7;
      c.beginPath();
      c.moveTo(x - 0.4, y + h * 0.72);
      c.lineTo(x + w * 0.8, y - 0.4);
      c.stroke();
      c.restore();
    }
    c.strokeStyle = tone(light ? 0.82 : on ? 0.36 : 0.42, wood);
    c.lineWidth = 0.55;
    shape();
    c.stroke();
    c.lineWidth = 0.4;
    c.beginPath();
    c.moveTo(x + w / 2, y);
    c.lineTo(x + w / 2, y + h);
    c.moveTo(x, y + h * 0.46);
    c.lineTo(x + w, y + h * 0.46);
    c.stroke();
    c.fillStyle = snowy;
    c.fillRect(x - 0.7, y + h + 0.1, w + 1.4, 0.9);
  };

  /** Bricks up from inside the roof, a wider course at the top and snow on it. */
  const chimney = (c: Pen, x: number, top: number, foot: number) => {
    const bricks = (left: number, y: number, w: number, h: number) => {
      c.fillStyle = tone(light ? 0.62 : 0.46, BRICK);
      c.fillRect(left, y, w, h);
      c.fillStyle = tone(light ? 0.82 : 0.32, BRICK);
      c.fillRect(left + w * 0.68, y, w * 0.32, h);
    };
    bricks(x - 2.6, top, 5.2, foot - top);
    c.strokeStyle = tone(light ? 0.9 : 0.62, BRICK);
    c.lineWidth = 0.3;
    c.beginPath();
    for (let y = top + 4; y < foot; y += 2) {
      c.moveTo(x - 2.6, y);
      c.lineTo(x + 2.6, y);
    }
    c.stroke();
    bricks(x - 3.3, top, 6.6, 2);
    c.fillStyle = snowy;
    c.strokeStyle = snowLine;
    c.lineWidth = 0.4;
    c.beginPath();
    c.moveTo(x - 3.7, top + 0.5);
    c.bezierCurveTo(x - 3.6, top - 2.6, x + 3.4, top - 3, x + 3.7, top + 0.5);
    c.quadraticCurveTo(x, top + 1.2, x - 3.7, top + 0.5);
    c.fill();
    c.stroke();
  };

  const door = (c: Pen, x: number, lived: boolean, h = 8.6) => {
    c.fillStyle = tone(light ? 0.78 : 0.46, wood);
    c.beginPath();
    c.moveTo(x - 2.7, 0);
    c.lineTo(x - 2.7, -h + 1.6);
    c.quadraticCurveTo(x, -h - 1, x + 2.7, -h + 1.6);
    c.lineTo(x + 2.7, 0);
    c.fill();
    c.strokeStyle = tone(light ? 0.95 : 0.7, wood);
    c.lineWidth = 0.35;
    c.stroke();
    c.beginPath();
    c.moveTo(x, -h);
    c.lineTo(x, 0);
    c.stroke();
    if (!lived) return;
    c.strokeStyle = tone(light ? 0.8 : 0.7, pine);
    c.lineWidth = 0.95;
    c.beginPath();
    c.arc(x, -h + 3.3, 1.35, 0, TAU);
    c.stroke();
    c.fillStyle = light ? "#c23a42" : "#e06a62";
    c.beginPath();
    c.arc(x, -h + 4.7, 0.6, 0, TAU);
    c.fill();
  };

  const wallInk = (house: House) => tone(house.framed ? (light ? 0.3 : 0.42) : light ? 0.56 : 0.3, house.ink);
  const boards = (c: Pen, house: House, l: number, r: number, top: number) => {
    c.strokeStyle = tone(light ? 0.76 : 0.42, house.ink);
    c.lineWidth = 0.32;
    c.beginPath();
    for (let y = -2.2; y > top; y -= 2.2) {
      c.moveTo(l, y);
      c.lineTo(r, y);
    }
    c.stroke();
  };
  const beams = (c: Pen, { w, wall, roof }: House) => {
    const l = -w / 2,
      r = w / 2;
    c.strokeStyle = tone(light ? 0.78 : 0.5, wood);
    c.lineWidth = 0.95;
    c.beginPath();
    for (const x of [l + 0.6, 0, r - 0.6]) {
      c.moveTo(x, 0);
      c.lineTo(x, -wall);
    }
    for (const y of [-wall, -wall * 0.55]) {
      c.moveTo(l, y);
      c.lineTo(r, y);
    }
    c.moveTo(l + 0.6, -wall * 0.55);
    c.lineTo(l + 4.4, -wall);
    c.moveTo(r - 0.6, -wall * 0.55);
    c.lineTo(r - 4.4, -wall);
    c.moveTo(0, -wall);
    c.lineTo(0, -wall - roof + 3);
    c.moveTo(l + 5.6, -wall);
    c.lineTo(-0.4, -wall - roof * 0.5);
    c.moveTo(r - 5.6, -wall);
    c.lineTo(0.4, -wall - roof * 0.5);
    c.stroke();
  };

  /** Snow on a roof seen from its gable end: a thick band down both sides, rounded at the eaves. */
  const gableRoof = (c: Pen, w: number, wall: number, roof: number) => {
    const l = -w / 2,
      r = w / 2,
      top = -wall - roof;
    c.beginPath();
    c.moveTo(0, top - 2.6);
    c.quadraticCurveTo(r * 0.55, top + roof * 0.42 - 2.4, r + 3.6, -wall + 1);
    c.quadraticCurveTo(r + 3.4, -wall + 3.4, r + 1, -wall + 2.8);
    c.quadraticCurveTo(r * 0.5, top + roof * 0.56, 0, top + 1.8);
    c.quadraticCurveTo(l * 0.5, top + roof * 0.56, l - 1, -wall + 2.8);
    c.quadraticCurveTo(l - 3.4, -wall + 3.4, l - 3.6, -wall + 1);
    c.quadraticCurveTo(l * 0.55, top + roof * 0.42 - 2.4, 0, top - 2.6);
    c.fillStyle = snowy;
    c.fill();
    c.strokeStyle = snowLine;
    c.lineWidth = 0.45;
    c.stroke();
  };

  const gable = (c: Pen, house: House, lived: boolean) => {
    const { w, wall, roof } = house;
    if (house.chimney !== undefined) chimney(c, house.chimney, -chimneyTop(house), -wall - 2);
    c.fillStyle = wallInk(house);
    c.beginPath();
    c.moveTo(-w / 2, 0);
    c.lineTo(-w / 2, -wall);
    c.lineTo(0, -wall - roof);
    c.lineTo(w / 2, -wall);
    c.lineTo(w / 2, 0);
    c.fill();
    c.save();
    c.clip();
    if (!house.framed) boards(c, house, -w / 2, w / 2, -wall - roof);
    c.restore();
    if (house.framed) beams(c, house);
    door(c, house.door, lived);
    gableRoof(c, w, wall, roof);
  };

  const long = (c: Pen, house: House, lived: boolean) => {
    const { w, wall, roof } = house,
      l = -w / 2,
      r = w / 2,
      top = -wall - roof;
    chimney(c, house.chimney ?? 0, -chimneyTop(house), top + 4);
    c.fillStyle = wallInk(house);
    c.fillRect(l, -wall, w, wall);
    boards(c, house, l, r, -wall);
    door(c, house.door, lived);
    c.beginPath();
    c.moveTo(l + 4.4, top);
    c.quadraticCurveTo(0, top - 1.6, r - 4.4, top);
    c.quadraticCurveTo(r + 0.6, top + 6, r + 3, -wall + 1);
    c.quadraticCurveTo(r - 4, -wall + 2.6, r - 9, -wall + 1.2);
    c.quadraticCurveTo(2, -wall + 2.8, l + 10, -wall + 1.2);
    c.quadraticCurveTo(l + 3, -wall + 2.8, l - 3, -wall + 1);
    c.quadraticCurveTo(l - 0.6, top + 6, l + 4.4, top);
    c.fillStyle = snowy;
    c.fill();
    c.strokeStyle = snowLine;
    c.lineWidth = 0.45;
    c.stroke();
  };

  const church = (c: Pen, house: House, lived: boolean) => {
    const { w, wall, roof } = house,
      l = -w / 2,
      r = w / 2,
      tower = l + 6,
      eaves = -30;
    c.fillStyle = wallInk(house);
    c.fillRect(l + 8, -wall, w - 8, wall);
    c.fillStyle = tone(light ? 0.46 : 0.26, house.ink);
    c.fillRect(tower - 5, eaves, 10, -eaves);
    const q = seeded(5);
    c.strokeStyle = tone(light ? 0.72 : 0.42, house.ink);
    c.lineWidth = 0.3;
    c.beginPath();
    for (let i = 0; i < 26; i++) {
      const onTower = i % 2,
        x = onTower ? tower - 4 + q() * 6 : l + 12 + q() * (w - 16),
        y = onTower ? eaves * q() : -wall * q();
      c.moveTo(x, y);
      c.lineTo(x + 1.8, y);
    }
    c.stroke();
    /* nave roof */ c.beginPath();
    c.moveTo(l + 9, -wall - roof + 4);
    c.lineTo(r - 5, -wall - roof + 4);
    c.quadraticCurveTo(r, -wall - 4, r + 2.8, -wall + 1);
    c.quadraticCurveTo(r - 6, -wall + 2.8, l + 11, -wall + 1.2);
    c.fillStyle = snowy;
    c.fill();
    c.strokeStyle = snowLine;
    c.lineWidth = 0.45;
    c.stroke();
    c.fillStyle = tone(light ? 0.46 : 0.26, house.ink);
    c.fillRect(tower - 5, eaves, 10, 22);
    /* spire */ c.fillStyle = tone(light ? 0.62 : 0.34, SLATE);
    c.beginPath();
    c.moveTo(tower - 6.4, eaves + 0.6);
    c.lineTo(tower, eaves - 25);
    c.lineTo(tower + 6.4, eaves + 0.6);
    c.fill();
    c.fillStyle = snowy;
    c.beginPath();
    c.moveTo(tower, eaves - 25);
    c.quadraticCurveTo(tower - 3, eaves - 10, tower - 7, eaves + 0.8);
    c.quadraticCurveTo(tower - 4.4, eaves + 2.6, tower - 2.6, eaves);
    c.quadraticCurveTo(tower - 1.6, eaves - 9, tower, eaves - 25);
    c.fill();
    c.beginPath();
    c.ellipse(tower + 3.4, eaves + 0.8, 3.6, 1.1, 0, 0, TAU);
    c.fill();
    c.strokeStyle = light ? "#b98524" : "#e2b866";
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(tower, eaves - 25);
    c.lineTo(tower, eaves - 31);
    c.moveTo(tower - 1.7, eaves - 29);
    c.lineTo(tower + 1.7, eaves - 29);
    c.stroke();
    c.save();
    c.translate(tower, 0);
    door(c, 0, lived, 9.6);
    c.restore();
  };

  const footDrift = (c: Pen, x: number, y: number, w: number, h: number) => {
    const G = c.createLinearGradient(0, y - h, 0, y + 1);
    G.addColorStop(0, light ? "#fff" : tone(0.8, snow));
    G.addColorStop(1, light ? tone(0.05, snowEdge) : tone(0.6, snow));
    c.fillStyle = G;
    c.beginPath();
    c.moveTo(x - w / 2, y + 0.8);
    c.bezierCurveTo(x - w * 0.3, y - h * 1.1, x + w * 0.12, y - h * 1.25, x + w / 2, y + 0.8);
    c.fill();
  };

  /** Coloured bulbs along a roof's edge, one house for each post after the last window. */
  const eavesLights = (c: Pen, { kind, w, wall, roof }: House) => {
    const along: number[][] = [];
    if (kind === "gable")
      for (let u = -1; u <= 1.001; u += 0.2) along.push([u * (w / 2 + 2), -wall - roof + Math.abs(u) ** 0.9 * (roof + 3.4) + 1.4]);
    else for (let x = kind === "church" ? -w / 2 + 12 : -w / 2 - 1; x <= w / 2 + 2; x += 3.6) along.push([x, -wall + 2.8]);
    along.forEach(([x, y], k) => {
      const ink = [light ? [255, 200, 92] : warm, [230, 92, 88], [132, 188, 232], [124, 196, 140]][k % 4];
      if (hour.lamps) glow(c, x, y, 3.6, ink, light ? 0.3 : 0.42);
      c.fillStyle = light ? `rgb(${ink.map((v) => Math.round(v * 0.88))})` : `rgb(${ink})`;
      c.beginPath();
      c.arc(x, y, 0.95, 0, TAU);
      c.fill();
    });
  };

  const draw = (c: Pen) => {
    HOUSES.forEach((house, i) => {
      const { lit, whole, strung } = state[i];
      c.save();
      c.translate(house.x, footOf(house));
      c.scale(house.size ?? 1, house.size ?? 1);
      ({ gable, long, church })[house.kind](c, house, whole);
      house.panes.forEach((p, k) => {
        // By day the panes of a finished post are bright, but do not shine.
        const shines = isLit(i * 5 + k);
        const on = k < lit && (light || shines);
        // After midnight most of the lit windows are down to a night light; someone is always still reading.
        const up = !lateNight || (i * 5 + k * 3) % 7 === 0;
        pane(c, p, on, up);
        if (on && shines) glow(c, p.x + p.w / 2, p.y + p.h / 2, 9, light ? EVENING_LAMP : warm, light ? 0.45 : up ? 0.2 : 0.07);
      });
      if (hour.lamps && lit > 0) {
        c.save();
        c.scale(1, 0.32);
        glow(c, 0, 4, 12 + lit * 4, light ? EVENING_LAMP : warm, (lateNight ? 0.03 : 0.09) * lit * hour.lamps);
        c.restore();
      }
      if (strung) eavesLights(c, house);
      c.restore();
      footDrift(c, house.x - house.w / 2, footOf(house), 13, 3.4);
      footDrift(c, house.x + house.w / 2 - 1, footOf(house), 15, 4);
    });
  };
  /** Where smoke rises: from every house whose windows are all lit. */
  const fires = HOUSES.flatMap((house, i) =>
    house.chimney === undefined || !state[i].whole
      ? []
      : [{ x: house.x + house.chimney * (house.size ?? 1), y: footOf(house) - (chimneyTop(house) + 1.6) * (house.size ?? 1) }],
  );
  return { draw, fires };
}
