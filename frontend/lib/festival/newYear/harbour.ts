import { ownOf } from "../../themeOptions";
import { SCENE, backdrop } from "../backdrop";
import { timeNow } from "../clock";
import { TAU, glow, seeded, type Look, type Pen } from "../look";
import { EVENING_LAMP, twilight } from "../twilight";
import { boats } from "./boats";
import { fireworks } from "./fireworks";
import { partyInks } from "./inks";
import { partyPaper } from "./paper";
import { houses } from "./houses";

/** Where the water begins. */
const QUAY = 152;
const CLOCK = { x: 1146, y: 66, R: 10.5 };

/** A harbour town at five to twelve: fireworks over it by night, balloons on the morning after by day. */
export function harbour(look: Look) {
  const { light, tone, ground, isLit } = look;
  const { aside, stamp, fadeLeft, sky, cloud, stars } = backdrop(look);
  const { wash: evening, gleam } = twilight(look, QUAY);
  const { gold, rose, blue, mint, lamp } = partyInks(look);
  const shed = light ? EVENING_LAMP : lamp;
  const { balloon, string } = partyPaper(look);
  const { burst } = fireworks(look);
  const own = ownOf("new_year", look);
  const { row: town, hotel } = houses(look);
  const W = SCENE.sheet;
  /** Where each rocket bursts, how wide, in which colour, and when it goes up. The first five are clear of the year on its roof and of the lights over it. */
  const SHOTS = [
    [1082, 48, 38, gold, 0.3],
    [1020, 42, 34, blue, 3.4],
    [1352, 62, 30, rose, 5.6],
    [962, 58, 26, gold, 8],
    [1292, 60, 27, rose, 9.6],
    [1130, 52, 28, mint, 1.9],
    [1392, 40, 32, blue, 4.4],
    [1006, 66, 24, rose, 6.7],
    [1300, 30, 34, gold, 8.8],
    [1176, 60, 26, blue, 11],
  ].slice(0, { few: 2, normal: 5, many: 10 }[own.fireworks]) as [number, number, number, number[], number][];
  const BALLOONS: [number, number, number, number[]][] = [
    [1010, 84, 0.72, rose],
    [1036, 70, 0.6, blue],
    [1277, 55, 0.95, gold],
    [1308, 62, 0.8, rose],
    [930, 56, 0.5, mint],
  ];

  const clockTower = (g: Pen) => {
    const A = tone(0.3),
      B = tone(0.42),
      D = tone(0.2);
    g.fillStyle = A;
    g.fillRect(CLOCK.x - 12, CLOCK.y - 15, 24, QUAY - CLOCK.y + 16);
    g.fillStyle = D;
    g.fillRect(CLOCK.x + 6, CLOCK.y - 15, 6, QUAY - CLOCK.y + 16);
    g.fillStyle = B;
    g.fillRect(CLOCK.x - 14, CLOCK.y - 17, 28, 2.6);
    g.fillRect(CLOCK.x - 14, CLOCK.y + 15, 28, 2.2);
    g.fillStyle = A;
    g.beginPath();
    g.moveTo(CLOCK.x - 12, CLOCK.y - 17);
    g.lineTo(CLOCK.x - 6, CLOCK.y - 30);
    g.lineTo(CLOCK.x + 6, CLOCK.y - 30);
    g.lineTo(CLOCK.x + 12, CLOCK.y - 17);
    g.fill();
    g.fillRect(CLOCK.x - 5, CLOCK.y - 38, 10, 9);
    const pane = (place: number, dark: string, strength: number) => (isLit(place) ? `rgba(${shed},${strength})` : dark);
    const glass = light ? tone(0.3, [96, 122, 150]) : D;
    for (const m of [-3, 0.6]) {
      g.fillStyle = pane(m, glass, 0.8);
      g.beginPath();
      g.roundRect(CLOCK.x + m, CLOCK.y - 36.6, 2.4, 6, 1.2);
      g.fill();
    }
    g.fillStyle = B;
    g.beginPath();
    g.moveTo(CLOCK.x - 6.5, CLOCK.y - 38);
    g.lineTo(CLOCK.x, CLOCK.y - 54);
    g.lineTo(CLOCK.x + 6.5, CLOCK.y - 38);
    g.fill();
    g.fillRect(CLOCK.x - 0.5, CLOCK.y - 60, 1, 8);
    g.beginPath();
    g.arc(CLOCK.x, CLOCK.y - 60, 1.4, 0, TAU);
    g.fill();
    g.fillStyle = D;
    for (let y = CLOCK.y + 24; y < QUAY - 6; y += 14)
      for (const m of [-6, 2.6]) {
        g.fillStyle = (y | 0) % 3 ? pane(y + m, D, 0.7) : D;
        g.beginPath();
        g.roundRect(CLOCK.x + m, y, 3.4, 7, 1.7);
        g.fill();
      }
    // The clock is the first light in the town.
    const isClockLit = isLit(0);
    if (isClockLit) glow(g, CLOCK.x, CLOCK.y, 34, light ? EVENING_LAMP : [252, 214, 150], light ? 0.5 : 0.3);
    g.fillStyle = isClockLit ? (light ? "#fff0c4" : "#ffe9bd") : light ? "#fffdf6" : tone(0.56);
    g.strokeStyle = B;
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(CLOCK.x, CLOCK.y, CLOCK.R, 0, TAU);
    g.fill();
    g.stroke();
    g.strokeStyle = light ? tone(0.7) : "#5a4526";
    g.lineWidth = 0.8;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      g.beginPath();
      g.moveTo(CLOCK.x + Math.sin(a) * (CLOCK.R - (i % 3 ? 1.6 : 2.8)), CLOCK.y - Math.cos(a) * (CLOCK.R - (i % 3 ? 1.6 : 2.8)));
      g.lineTo(CLOCK.x + Math.sin(a) * (CLOCK.R - 1), CLOCK.y - Math.cos(a) * (CLOCK.R - 1));
      g.stroke();
    }
  };
  const quay = (g: Pen) => {
    g.fillStyle = tone(light ? 0.34 : 0.3);
    g.fillRect(850, QUAY - 1, W, 2.6);
    for (let x = 884; x < 1440; x += 37) {
      g.strokeStyle = tone(light ? 0.5 : 0.44);
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(x, QUAY - 1);
      g.lineTo(x, QUAY - 10);
      g.stroke();
      const on = isLit(x);
      if (on) glow(g, x, QUAY - 11, light ? 11 : 8, shed, light ? 0.4 : 0.6);
      g.fillStyle = light ? "#fff6de" : on ? "#ffe9bd" : tone(0.5);
      g.beginPath();
      g.arc(x, QUAY - 11, 1.5, 0, TAU);
      g.fill();
    }
  };

  const drawBoats = boats(look, QUAY);
  const far = (c: Pen) => {
    if (light) {
      stamp(c, sky([190, 206, 232], 0.62));
      evening(c);
      cloud(c, 1010, 34, 56);
      cloud(c, 1236, 58, 44, 0.7);
      cloud(c, 900, 70, 30, 0.7);
    } else {
      evening(c);
      stars(c, 44);
    }
    const shore = aside((g) => {
      town(g, 31, 790, 1450, QUAY + 1, 22, 58, 0.13, [0.1, 0.2], (x) => 0.62 + 0.38 * Math.exp(-(((x - 1200) / 190) ** 2)));
      clockTower(g);
      town(g, 12, 930, 1118, QUAY + 1, 14, 40, light ? 0.24 : 0.2, [0.12, 0.34]);
      hotel(g, QUAY + 1, light ? 0.19 : 0.165, [0.12, 0.34]);
      town(g, 45, 1172, 1452, QUAY + 1, 18, 54, light ? 0.24 : 0.2, [0.12, 0.34], (x) => 0.7 + 0.3 * Math.sin((x - 1172) / 70));
      quay(g);
      fadeLeft(g, 790, 985);
    });
    stamp(c, shore);
    stamp(c, water(shore));
    drawBoats(c);
  };
  /** The water, with the town upside down in it, broken into strips by the ripples. */
  const water = (pic: HTMLCanvasElement) =>
    aside((g) => {
      const G = g.createLinearGradient(0, QUAY + 1, 0, 262);
      G.addColorStop(0, tone(light ? 0.13 : 0.1, light ? [110, 150, 196] : [120, 150, 200]));
      G.addColorStop(1, ground);
      g.fillStyle = G;
      g.fillRect(760, QUAY + 1.6, W, 112);
      gleam(g, SCENE.left, QUAY + 1.6, SCENE.width, 60);
      const d = look.dpr;
      for (let y = 0; y < 70; y += 1) {
        const w = Math.sin(y * 0.9) * (0.6 + y * 0.05) + Math.sin(y * 0.37) * 1.2;
        g.globalAlpha = (light ? 0.42 : 0.5) * (1 - y / 70);
        g.drawImage(pic, 0, (QUAY - 1 - y * 1.35) * d, SCENE.width * d, 1.35 * d, SCENE.left + w, QUAY + 2 + y, SCENE.width, 1.05);
      }
      g.globalAlpha = 1;
      fadeLeft(g, 790, 985);
    });

  /** How the hands stand: the reader's own time where the owner wants it, else ten past ten by day. By night the hands go from five to twelve to twelve, as the first rocket goes up. */
  const handsAt = (t: number) => {
    if (own.clock === "the_real_time") return timeNow();
    if (light) return { hour: -TAU / 6 + 0.08, minute: TAU / 6 };
    const minute = ((-1 + Math.min(1, t / 10)) * TAU) / 12;
    return { hour: minute / 12, minute };
  };
  const clockHands = (g: Pen, t: number) => {
    const { hour: h, minute: m } = handsAt(t);
    g.strokeStyle = light ? "#2c3650" : "#4a3618";
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(CLOCK.x, CLOCK.y);
    g.lineTo(CLOCK.x + Math.sin(h) * 5, CLOCK.y - Math.cos(h) * 5);
    g.stroke();
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(CLOCK.x, CLOCK.y);
    g.lineTo(CLOCK.x + Math.sin(m) * 7.6, CLOCK.y - Math.cos(m) * 7.6);
    g.stroke();
  };
  const rockets = (g: Pen, t: number) => {
    for (const [i, [x, y, R, k, s]] of SHOTS.entries()) {
      let a = (t - s + 12) % 12;
      if (i === 0) a = (t + 1.05) % 12;
      const up = 0.9;
      if (a < up && i) {
        const u = a / up,
          Y = QUAY - 10 + (y - QUAY + 10) * (1 - (1 - u) ** 2);
        g.strokeStyle = `rgba(${k},.7)`;
        g.lineWidth = 0.9;
        g.beginPath();
        g.moveTo(x + Math.sin(u * 9) * 1.2, Y);
        g.lineTo(x, Y + 9 * (1 - u) + 2);
        g.stroke();
      } else {
        const p = (a - (i ? up : 0)) / 2.6;
        if (p >= 0 && p < 1) {
          burst(g, x, y, R, p, k, i + 3);
          g.save();
          g.globalAlpha = 0.3 * (1 - p);
          const G = g.createRadialGradient(x, QUAY + 16, 0, x, QUAY + 16, 46);
          G.addColorStop(0, `rgb(${k})`);
          G.addColorStop(1, `rgba(${k},0)`);
          g.fillStyle = G;
          g.beginPath();
          g.ellipse(x, QUAY + 16, 40, 13, 0, 0, TAU);
          g.fill();
          g.restore();
        }
      }
    }
  };
  const balloons = (g: Pen, q: number) => {
    for (const [i, [x, y, s, k]] of BALLOONS.entries())
      balloon(g, x + Math.sin(q * 0.5 + i) * 7, y + Math.sin(q + i * 1.4) * 5, s, k, Math.sin(q + i) * 0.06);
  };
  const glints = (g: Pen, q: number) => {
    const e = seeded(4);
    for (let i = 0; i < 24; i++) {
      const x = 950 + e() * 480,
        y = QUAY + 5 + e() * 30,
        a = 0.5 + 0.5 * Math.sin(q * 2 + i * 2.1);
      g.globalAlpha = a * (light ? 0.9 : 0.55);
      g.strokeStyle = i % 3 && isLit(i) ? `rgb(${light ? [255, 200, 120] : lamp})` : light ? "#fff" : `rgb(${blue})`;
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(x - 3 - a * 4, y);
      g.lineTo(x + 3 + a * 4, y);
      g.stroke();
    }
    g.globalAlpha = 1;
  };

  /** `q` is where the slower half of the loop is, as an angle. */
  const near = (g: Pen, t: number, q: number, moving: boolean) => {
    clockHands(g, t);
    if (light) {
      if (moving) balloons(g, q);
    } else if (moving) rockets(g, t);
    glints(g, q);
    string(g, 1172, -3, 1312, -3, 30, 9, t);
    string(g, 1312, -3, 1452, 12, 27, 9, t);
  };

  return { far, near };
}
