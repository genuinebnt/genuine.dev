import type { Drawing, Part } from "../costume";
import { TAU, haze, seeded, type Look, type Pen } from "../look";
import { at, line } from "../pen";
import { shelfBeside } from "../shelf";
import { snakeBoat } from "./boat";
import { flowers } from "./flowers";
import { onamInks } from "./inks";
import { lamps } from "./lamp";
import { palms } from "./palm";

const PHONE = 600;

/** Small things for the places beside a title, and the page that is not there: a landing with nobody at it. */
export function yard(look: Look, moving: boolean) {
  const { light, tone } = look;
  const { earth, water, frond: green, sun, lamp, wood } = onamInks(look);
  const { carpet, rosette, marigold, chethi, petal } = flowers(look);
  const { palm, frond } = palms(look);
  const { standing, basket } = lamps(look);
  const { canoe } = snakeBoat(look);

  const heaped = (g: Pen, seed: number) =>
    basket(g, (p) => {
      const q = seeded(seed);
      for (let i = 0; i < 17; i++) {
        const u = q();
        const x = -11.4 + u * 22.8;
        const y = -12.4 - Math.sin(u * Math.PI) * q() * 7;
        if (seed % 2) i % 5 ? marigold(p, x, y, 2.9, i % 2 ? "yellow" : "orange") : chethi(p, x, y, 3);
        else i % 3 ? chethi(p, x, y, 3.1) : marigold(p, x, y, 2.8, "yellow");
      }
    });
  const put = (g: Pen, x: number, y: number, size: number, draw: () => void) => at(g, x, y, 0, size, draw);
  const plain = (part: Part, stand: (g: Pen, at: (share: number) => number, top: (x: number) => number) => void): Drawing | null => {
    const shelf = shelfBeside(part);
    if (!shelf) return null;
    return {
      area: shelf.area,
      still: (g) => {
        shelf.ground(g, earth, light ? 0.34 : 0.24, { ink: earth, strength: light ? 0.8 : 0.4 });
        stand(g, shelf.at, shelf.top);
      },
    };
  };
  const besideLibrary = (part: Part) =>
    plain(part, (g, to, top) => {
      put(g, to(0.14), top(to(0.14)) + 4, 1, () => palm(g, 0, 0, 54, 8, 3));
      put(g, to(0.88), top(to(0.88)) + 4, 1, () => palm(g, 0, 0, 50, -9, 8));
      put(g, to(0.32), top(to(0.32)) + 4, 1, () => heaped(g, 3));
      put(g, to(0.7), top(to(0.7)) + 4, 1, () => heaped(g, 4));
      carpet(g, to(0.51), top(to(0.51)) + 2, 38, 10, { squash: 0.17, size: 2 });
      for (const share of [0.41, 0.61]) put(g, to(share), top(to(share)) + 5, 0.9, () => standing(g));
    });
  const besideCalendar = (part: Part) =>
    plain(part, (g, to, top) => {
      put(g, to(0.42), top(to(0.42)) + 4, 1, () => standing(g));
      put(g, to(0.55), top(to(0.55)) + 4, 1, () => heaped(g, 3));
    });
  /** On the Articles page a carpet lies on the card under the title, between two lamps and two palms. */
  const besideArticles = ({ room }: Part): Drawing | null => {
    if (!room || room.w < 60) return null;
    const { x, w, floor } = room;
    const small = w < 300;
    return {
      area: { x: x - 14, y: floor - 122, w: w + 28, h: 128 },
      still: (g) => {
        const y = floor - 1;
        if (small) {
          put(g, x + w * 0.36, y, 0.84, () => standing(g));
          put(g, x + w * 0.7, y, 0.86, () => heaped(g, 3));
          return;
        }
        const mid = x + w / 2;
        palm(g, mid - 118, y, 66, 12, 3);
        palm(g, mid - 146, y, 48, -8, 14);
        palm(g, mid + 122, y, 72, -13, 8);
        palm(g, mid + 150, y, 46, 7, 17);
        if (!light) haze(g, mid, y - 4, 76, 10, 0, `rgb(${lamp})`, 0.24);
        g.save();
        g.beginPath();
        g.rect(x - 14, floor - 122, w + 28, 121);
        g.clip();
        carpet(g, mid, y - 8, 52, 10, { squash: 0.15, size: 2.2 });
        g.restore();
        for (const m of [-1, 1]) put(g, mid + m * 62, y, 1.02, () => standing(g));
        put(g, mid - 88, y, 0.8, () => heaped(g, 3));
        put(g, mid + 90, y, 0.8, () => heaped(g, 4));
      },
    };
  };

  /** The page that is not there: a boat tied up at a landing by the water, a lamp left burning, and nobody to be seen. */
  const lost = ({ box, element }: Part): Drawing => {
    const { w, h, r } = box;
    const phone = w < PHONE;
    const code = element.querySelector<HTMLElement>(".st-code");
    const deep = phone ? 74 : 104;
    const top = h - deep;
    const from = phone ? w * 0.1 : w * 0.34;
    const landing = phone ? w - 92 : w - 300;
    const area = { x: 0, y: h - (phone ? 156 : 262), w, h: phone ? 156 : 262 };
    const clip = (g: Pen) => {
      g.beginPath();
      g.roundRect(1, 1, w - 2, h - 2, Math.max(0, r - 1));
      g.clip();
    };
    const bank = (x: number) => h - (phone ? 26 : 40) - ((x - landing) / (w - landing)) * (phone ? 14 : 20) - Math.sin(x * 0.03) * 1.4;
    const boatX = landing - (phone ? 52 : 96);
    const boatY = h - (phone ? 30 : 42);
    const captionEnds = code ? code.offsetTop + code.offsetHeight : 0;
    return {
      area,
      still: (g) => {
        g.save();
        clip(g);
        const G = g.createLinearGradient(0, top, 0, h);
        G.addColorStop(0, tone(light ? 0.46 : 0.24, water));
        G.addColorStop(1, tone(light ? 0.16 : 0.1, water));
        g.fillStyle = G;
        g.fillRect(0, top, w, deep);
        const q = seeded(4);
        // The far bank, low and pale.
        g.fillStyle = tone(light ? 0.36 : 0.2, green);
        g.beginPath();
        g.moveTo(0, top + 1);
        for (let x = 0; x < w + 20; x += 13) g.quadraticCurveTo(x + 6, top - 4 - q() * 7, x + 13, top - 2 - q() * 3);
        g.lineTo(w, top + 1);
        g.fill();
        for (let x = from; x < w; x += (phone ? 26 : 40) * (0.6 + q() * 0.9)) palm(g, x, top, (phone ? 14 : 20) + q() * 12, (q() - 0.5) * 9, Math.round(x), light ? 0.46 : 0.32);
        for (let i = 0; i < (phone ? 40 : 120); i++) {
          const y = top + 5 + q() ** 1.3 * (deep - 8);
          const x = q() * w;
          g.globalAlpha = 0.3 + q() * 0.4;
          g.strokeStyle = q() < 0.5 ? (light ? "#fff" : tone(0.42, [180, 206, 232])) : tone(light ? 0.6 : 0.12, water);
          g.lineWidth = 0.6 + q() * 0.4;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + 10 + q() * 44, y);
          g.stroke();
        }
        g.globalAlpha = 1;
        g.save();
        g.globalCompositeOperation = "destination-out";
        const fade = g.createLinearGradient(from * 0.3, 0, from + (phone ? 40 : 180), 0);
        fade.addColorStop(0, "#000");
        fade.addColorStop(1, "transparent");
        g.fillStyle = fade;
        g.fillRect(0, area.y, from + 180, area.h);
        g.restore();
        // The near bank, with a palm on it.
        const E = g.createLinearGradient(0, h - 60, 0, h);
        E.addColorStop(0, tone(light ? 0.56 : 0.28, earth));
        E.addColorStop(1, tone(light ? 0.36 : 0.18, earth));
        g.fillStyle = E;
        g.beginPath();
        g.moveTo(landing - 26, h);
        for (let x = landing - 26; x <= w + 4; x += 6) g.lineTo(x, x < landing ? h - ((x - landing + 26) / 26) ** 0.6 * (h - bank(landing)) : bank(x));
        g.lineTo(w + 4, h);
        g.fill();
        for (let i = 0; i < (phone ? 60 : 170); i++) {
          const x = landing - 8 + q() * (w - landing + 8);
          const y = bank(Math.max(landing, x)) + 1.4;
          g.strokeStyle = tone(light ? 0.5 + q() * 0.36 : 0.28 + q() * 0.26, q() < 0.5 ? green : sun);
          g.lineWidth = 0.7;
          g.beginPath();
          g.moveTo(x, y);
          g.quadraticCurveTo(x + (q() - 0.5) * 2, y - 3, x + (q() - 0.5) * 6, y - 3 - q() * 5);
          g.stroke();
        }
        const high = Math.min(phone ? 84 : 150, h - captionEnds - (phone ? 60 : 86));
        palm(g, w - (phone ? 26 : 74), bank(w - 74) + 2, high * (phone ? 1 : 0.92), phone ? -14 : -34, 21);
        if (!phone) palm(g, w - 22, bank(w - 22) + 2, high * 0.62, 6, 33);
        // Steps of laterite down to the water, and the post the boat is tied to.
        const s = phone ? 0.7 : 1;
        for (let i = 0; i < 4; i++) {
          g.fillStyle = tone(light ? 0.72 - i * 0.05 : 0.42 - i * 0.04, [186, 104, 76]);
          g.fillRect(landing - 20 * s - i * 9 * s, bank(landing) + i * 5 * s, 44 * s, 5 * s);
          g.fillStyle = tone(light ? 0.92 : 0.26, [150, 78, 56]);
          g.fillRect(landing - 20 * s - i * 9 * s, bank(landing) + i * 5 * s + 4.2 * s, 44 * s, 0.8);
        }
        const post = [landing - 26 * s, bank(landing) - 13 * s];
        line(g, tone(light ? 0.9 : 0.5, wood), 2.6 * s, `M${post[0]} ${post[1]} v${24 * s}`);
        carpet(g, landing + 66 * s, bank(landing + 66) + 8 * s, 40 * s, 10, { squash: 0.2, size: 2.1 * s });
        if (!light) haze(g, landing + 26 * s, bank(landing) + 4, 66 * s, 11 * s, 0, `rgb(${lamp})`, 0.3);
        g.restore();
      },
      move: (g, t) => {
        const k = (t / 6) * TAU;
        const s = phone ? 0.7 : 1.12;
        g.save();
        clip(g);
        const bob = Math.sin(k) * 0.8;
        const ps = phone ? 0.7 : 1;
        g.strokeStyle = tone(light ? 0.7 : 0.5, [170, 136, 90]);
        g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(landing - 26 * ps, bank(landing) - 9 * ps);
        g.quadraticCurveTo(landing - 34 * ps, boatY - 2 * s, boatX + 31 * s, boatY + bob - 6.6 * s);
        g.stroke();
        g.globalAlpha = 0.3;
        g.fillStyle = tone(light ? 0.95 : 0.04, water);
        g.beginPath();
        g.ellipse(boatX, boatY + 5 * s, 33 * s, 2.6 * s, 0, 0, TAU);
        g.fill();
        g.globalAlpha = 1;
        at(g, boatX, boatY + bob, Math.sin(k + 1) * 0.014, s, () => canoe(g));
        at(g, landing + 14 * ps, bank(landing) + 3, 0, phone ? 0.72 : 1.1, () => standing(g, k * 2));
        if (moving) {
          const q = seeded(9);
          for (let i = 0; i < (phone ? 3 : 6); i++) {
            const p = (q() + t / 24) % 1;
            const x = landing - 40 - p * (w * 0.4) * (0.6 + q() * 0.4);
            g.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 2.6);
            petal(g, x, top + 20 + q() * (deep - 30), i + p * 2, 4.4, 0.5, (["yellow", "white", "orange"] as const)[i % 3]);
          }
          g.globalAlpha = 1;
        }
        g.restore();
      },
    };
  };
  /** Thiruvonam in the calendar: a small carpet at the foot of the box. */
  const theDay = (part: Part): Drawing | null => {
    const { box } = part;
    const phone = box.w < 60;
    const R = phone ? 7 : 17;
    const x = phone ? box.w / 2 : box.w - R - 8;
    const y = box.h - R - (phone ? 4 : 7);
    const area = { x: x - R - 2, y: y - R - 2, w: R * 2 + 4, h: R * 2 + 4 };
    if (!part.isEmpty(area)) return null;
    return { area, still: (g) => (phone ? rosette(g, x, y, R) : carpet(g, x, y, R, 10, { size: 1.8 })) };
  };
  return { heaped, besideLibrary, besideCalendar, besideArticles, lost, theDay, palm, frond, standing };
}
