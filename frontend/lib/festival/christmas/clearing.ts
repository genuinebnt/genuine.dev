import type { Drawing, Part } from "../costume";
import { firs } from "../firs";
import { TAU, glow, haze, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { snowInks, snowfall } from "../snow";
import { warmInk } from "./inks";

/** Under this width the card has a phone's shape, and the scene is smaller. */
const PHONE = 600;
/** Seconds the festival's loop has room for: one swing of the lamp, one breath of the fox, one fall of a flake. */
const SWING = 6;
const BREATH = 4;
const FALL = 12;

/** How far over its ground the scene reaches: a phone's card, ⌘K with nothing found, and a large one, whose number snow may fall under. */
const HEADROOM = { phone: 24, empty: 55, lost: 170 };

/** The page that is not there, and ⌘K with nothing found. */
export function clearing(look: Look, moving: boolean) {
  const { light, tone } = look;
  const { snow, snowEdge } = snowInks(look);
  const warm = warmInk(look);
  const { fir } = firs(look);
  const { snowOn, white } = snowfall(look);
  const wood: Rgb = light ? [118, 84, 58] : [158, 122, 96];

  /** A fox curled up in the snow, 40 wide at scale 1, its foot at y. `breath` from -1 to 1. */
  const foxAsleep = (g: Pen, x: number, y: number, s: number, breath: number) => {
    const coat: Rgb = light ? [204, 112, 52] : [214, 130, 74];
    const fur = tone(0.86, coat);
    const shade = tone(0.68, coat);
    const pale = light ? "#fff6ec" : tone(0.86, [246, 232, 216]);
    const dark = tone(0.8, light ? [92, 52, 38] : [92, 56, 44]);
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    g.save();
    g.scale(1, 1 + breath * 0.018);
    g.fillStyle = fur;
    g.beginPath();
    g.moveTo(-17, 0);
    g.bezierCurveTo(-19, -8, -11, -17, 1, -17.4);
    g.bezierCurveTo(13, -17.6, 21.5, -10, 21, -2.6);
    g.bezierCurveTo(20.8, 0, 19, 0.6, 16, 0.6);
    g.closePath();
    g.fill();
    g.strokeStyle = shade;
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(18.4, -6.4);
    g.bezierCurveTo(15, -12.4, 7.6, -11.4, 5.8, -5.6);
    g.stroke();
    g.lineWidth = 0.4;
    for (const [a, b] of [[-3, -14.6], [1, -15], [5, -14.6], [-1, -12.4], [3, -12.6], [9, -13.8], [12.4, -12]]) {
      g.beginPath();
      g.moveTo(a, b);
      g.quadraticCurveTo(a + 1.2, b + 0.4, a + 2, b + 1.6);
      g.stroke();
    }
    g.restore();
    // The tail comes round from behind and lies over the paws, its white tip under the chin.
    g.fillStyle = tone(0.74, coat);
    g.strokeStyle = shade;
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(20.6, -5.4);
    g.bezierCurveTo(23.4, 1.6, 12, 3.4, 1, 2.6);
    g.bezierCurveTo(-5, 2.2, -10.4, 1.8, -14, -0.6);
    g.bezierCurveTo(-9, -4.6, -2, -5.6, 5, -4.8);
    g.bezierCurveTo(11.4, -4, 16.6, -2.8, 20.6, -5.4);
    g.fill();
    g.stroke();
    g.fillStyle = pale;
    g.beginPath();
    g.moveTo(-14, -0.6);
    g.bezierCurveTo(-11.4, -3, -8, -4.3, -4.8, -4.8);
    g.lineTo(-5.8, -2.6);
    g.lineTo(-3.4, -1.6);
    g.lineTo(-5.4, 0.2);
    g.lineTo(-3.8, 2.3);
    g.bezierCurveTo(-8, 2, -11.6, 1.2, -14, -0.6);
    g.fill();
    // Head, lying on its cheek with the muzzle to the left.
    g.fillStyle = fur;
    g.beginPath();
    g.moveTo(-23.6, -2.6);
    g.bezierCurveTo(-20.4, -4.6, -18.4, -7.6, -15.8, -9.6);
    g.lineTo(-15.4, -16);
    g.lineTo(-11, -11.8);
    g.lineTo(-8.8, -11.8);
    g.lineTo(-5, -15.6);
    g.lineTo(-4.2, -8.6);
    g.bezierCurveTo(-3.4, -4.4, -6.8, -1, -11.4, -0.6);
    g.bezierCurveTo(-16, -0.2, -20.6, -0.6, -23.6, -2.6);
    g.fill();
    g.fillStyle = dark;
    for (const ear of [[-15.4, -16, -15.5, -12.8, -12.9, -13.6], [-5, -15.6, -7.2, -13.3, -4.7, -12.5]]) {
      g.beginPath();
      g.moveTo(ear[0], ear[1]);
      g.lineTo(ear[2], ear[3]);
      g.lineTo(ear[4], ear[5]);
      g.fill();
    }
    g.fillStyle = pale;
    g.beginPath();
    g.moveTo(-23.2, -2.4);
    g.bezierCurveTo(-18.6, -3.4, -15.4, -4.4, -12.2, -3.4);
    g.bezierCurveTo(-9.6, -4.8, -7, -4.6, -4.6, -5.4);
    g.bezierCurveTo(-5.4, -2.4, -8.4, -0.9, -11.4, -0.6);
    g.bezierCurveTo(-16, -0.2, -20.6, -0.6, -23.2, -2.4);
    g.fill();
    g.fillStyle = "#2a2430";
    g.beginPath();
    g.ellipse(-23.2, -2.9, 1.1, 0.9, 0.3, 0, TAU);
    g.fill();
    g.strokeStyle = "#2a2430";
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(-15.6, -6.2);
    g.quadraticCurveTo(-14, -4.9, -12.2, -5.8);
    g.stroke();
    g.restore();
  };

  /** A signpost with nothing written on it: three arms, each pointing its own way, snow on all of them and a lamp on a hook. */
  const signpost = (g: Pen, x: number, y: number, s: number) => {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    const post = tone(light ? 0.62 : 0.46, wood);
    const edgeInk = tone(light ? 0.86 : 0.7, wood);
    g.fillStyle = post;
    g.strokeStyle = edgeInk;
    g.lineWidth = 0.7;
    g.beginPath();
    g.roundRect(-2.6, -92, 5.2, 94, 1);
    g.fill();
    g.stroke();
    g.lineWidth = 0.4;
    for (const [a, b, l] of [[-0.8, -30, 18], [1, -14, 10], [0.9, -52, 7]]) {
      g.beginPath();
      g.moveTo(a, b);
      g.lineTo(a + 0.2, b + l);
      g.stroke();
    }
    const arm = (at: number, dir: number, long: number, turn: number, seed: number) => {
      g.save();
      g.translate(0, at);
      g.rotate(turn);
      const face = tone(light ? 0.46 : 0.38, wood);
      g.fillStyle = face;
      g.strokeStyle = edgeInk;
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(-dir * 9, -6);
      g.lineTo(dir * long, -6);
      g.lineTo(dir * (long + 7.4), 0);
      g.lineTo(dir * long, 6);
      g.lineTo(-dir * 9, 6);
      g.closePath();
      g.fill();
      g.stroke();
      g.lineWidth = 0.4;
      g.globalAlpha = 0.7;
      const q = seeded(seed);
      for (let i = 0; i < 4; i++) {
        const a = dir * (-6 + q() * long * 0.5);
        const b = -4 + i * 2.7;
        g.beginPath();
        g.moveTo(a, b);
        g.quadraticCurveTo(a + dir * 10, b + (q() - 0.5) * 1.6, a + dir * (14 + q() * 16), b);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.fillStyle = edgeInk;
      g.beginPath();
      g.arc(-1.2, -2.6, 0.7, 0, TAU);
      g.arc(1.2, 2.6, 0.7, 0, TAU);
      g.fill();
      const x0 = Math.min(-dir * 9, dir * long);
      snowOn(g, { x: x0, y: -6, w: long + 9, h: 12, r: 1 }, 3, seed);
      g.restore();
    };
    arm(-80, 1, 38, -0.05, 4);
    arm(-63, -1, 34, -0.06, 8);
    arm(-46, 1, 26, 0.09, 13);
    snowOn(g, { x: -4.4, y: -92, w: 8.8, h: 8, r: 2 }, 3.2, 3);
    g.restore();
  };
  const HOOK = { x: -25, y: -56 };
  const lamp = (g: Pen, x: number, y: number, s: number, swing: number) => {
    g.save();
    g.translate(x + HOOK.x * s, y + HOOK.y * s);
    g.scale(s, s);
    g.rotate(swing);
    const metal = tone(light ? 0.78 : 0.6, light ? [60, 62, 74] : [150, 156, 176]);
    if (!light) glow(g, 0, 13, 66, warm, 0.26);
    g.strokeStyle = metal;
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, 4);
    g.stroke();
    g.fillStyle = light ? tone(0.34, [240, 190, 90]) : `rgb(${warm})`;
    g.beginPath();
    g.moveTo(-3.6, 8);
    g.lineTo(3.6, 8);
    g.lineTo(4.4, 18);
    g.lineTo(-4.4, 18);
    g.fill();
    g.fillStyle = light ? "#fff3cf" : "#fff6dc";
    g.beginPath();
    g.ellipse(0, 14, 1.2, 2.6, 0, 0, TAU);
    g.fill();
    g.fillStyle = metal;
    g.beginPath();
    g.moveTo(-5, 8);
    g.quadraticCurveTo(0, 0.6, 5, 8);
    g.fill();
    g.beginPath();
    g.roundRect(-5.2, 17.6, 10.4, 2.2, 0.8);
    g.fill();
    g.lineWidth = 0.6;
    for (const a of [-1.5, 1.5]) {
      g.beginPath();
      g.moveTo(a, 8);
      g.lineTo(a * 1.2, 18);
      g.stroke();
    }
    g.restore();
  };

  /** A snowy clearing along the foot of its card. Tracks come in from the left, reach a signpost that says nothing, and end where a fox has gone to sleep. */
  return ({ kind, box, element }: Part): Drawing => {
    const { w, h, r } = box;
    const phone = w < PHONE;
    const deep = phone ? 118 : 150;
    const s = phone ? 0.82 : 1.12;
    const code = element.querySelector<HTMLElement>(".st-code");
    const post = { x: phone ? w - 128 : Math.min(w - 330, (code?.offsetLeft ?? w) - 90), y: 0 };
    const foxAt = phone ? w - 46 : post.x + 122;
    const ground = (x: number) => h - deep * 0.42 + Math.sin(x * 0.0062 + 1.4) * (phone ? 4 : 9) + Math.sin(x * 0.017) * 2.6 - smooth((x - w * 0.5) / (w * 0.5)) * (phone ? 8 : 14);
    const back = (x: number) => ground(x) - (phone ? 13 : 24) - Math.sin(x * 0.009 + 0.4) * 8;
    post.y = ground(post.x) + 5;
    const headroom = HEADROOM[phone ? "phone" : kind === "empty" ? "empty" : "lost"];
    const area = { x: 0, y: h - deep - headroom, w, h: deep + headroom };
    /** Snow falls from under the large number, never over it or its caption. */
    const sky = phone ? area.y : Math.max(area.y, (code ? code.offsetTop + code.offsetHeight : 0) + 14);
    const clip = (g: Pen) => {
      g.beginPath();
      g.roundRect(1, 1, w - 2, h - 2, Math.max(0, r - 1));
      g.clip();
    };
    const hill = (g: Pen, line: (x: number) => number, top: string, foot: string) => {
      const G = g.createLinearGradient(0, h - deep * 0.7, 0, h);
      G.addColorStop(0, top);
      G.addColorStop(1, foot);
      g.fillStyle = G;
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w + 4; x += 4) g.lineTo(x, line(x));
      g.lineTo(w, h);
      g.fill();
      g.strokeStyle = light ? tone(0.34, snowEdge) : tone(0.5, snow);
      g.lineWidth = 0.7;
      g.beginPath();
      for (let x = 0; x <= w + 4; x += 4) g.lineTo(x, line(x));
      g.stroke();
    };
    const print = (g: Pen, x: number, y: number, a: number) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.fillStyle = light ? tone(0.42, snowEdge) : tone(0.12, [120, 150, 190]);
      g.beginPath();
      g.ellipse(0, 0, 3, 1.15, 0, 0, TAU);
      g.ellipse(-4, 0.2, 1.4, 0.9, 0, 0, TAU);
      g.fill();
      g.restore();
    };
    const flakes = (g: Pen, t: number) => {
      const r = seeded(9);
      g.fillStyle = light ? tone(0.5, snowEdge) : white;
      for (let i = 0; i < (phone ? 26 : 90); i++) {
        const size = r() ** 2;
        const p = (r() + t / FALL) % 1;
        const x = (phone ? r() * w : w * (0.44 + r() * 0.56)) + Math.sin(p * TAU + i) * 5;
        const y = sky + p * (ground(x) - sky + 6);
        g.globalAlpha = (0.25 + size * 0.5) * Math.min(1, Math.sin(p * Math.PI) * 2);
        g.beginPath();
        g.arc(x, y, 0.5 + size * 0.9, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
    };
    const movesFrom = phone ? 0 : Math.max(0, Math.min(0.44 * w - 8, post.x - 100 * s));
    return {
      area,
      movesIn: { x: movesFrom, y: area.y, w: w - movesFrom, h: area.h },
      still: (g) => {
        g.save();
        clip(g);
        const q = seeded(18);
        const far = phone ? [[w - 58, 44], [w - 84, 32], [22, 40], [46, 28], [w - 30, 56], [w - 178, 34]] : [[40, 58], [78, 42], [120, 66], [166, 38], [w - 40, 96], [w - 84, 70], [w - 128, 104], [w - 170, 62], [w - 208, 82], [post.x - 110, 50], [post.x - 76, 66], [w - 252, 54]];
        for (const [x, high] of far) fir(g, q, x, back(x) + 3, high, light ? 0.4 : 0.24);
        hill(g, back, light ? "#fbfcfe" : tone(0.38, [150, 182, 230]), light ? tone(0.12, snowEdge) : tone(0.18, [120, 156, 210]));
        const mid = phone ? [[w - 14, 66]] : [[w - 24, 120], [w - 66, 84], [10, 82]];
        for (const [x, high] of mid) fir(g, q, x, ground(x) + 3, high, light ? 0.62 : 0.36);
        hill(g, ground, light ? "#ffffff" : tone(0.62, [170, 198, 238]), light ? tone(0.14, snowEdge) : tone(0.24, [120, 156, 210]));
        // Lamplight lies on the snow round the post.
        if (!light) {
          g.save();
          g.beginPath();
          g.moveTo(0, h);
          for (let x = 0; x <= w + 4; x += 4) g.lineTo(x, ground(x));
          g.lineTo(w, h);
          g.clip();
          haze(g, post.x - 22 * s, post.y + 4, 92 * s, 18 * s, 0, `rgb(${warm})`, 0.42);
          g.restore();
        }
        const end = post.x - 18 * s;
        const start = -10;
        let side = 1;
        for (let x = start; x < end; x += phone ? 11 : 15) {
          const u = (x - start) / (end - start);
          const down = (phone ? 24 : 34) * (1 - u) ** 1.3 + 7;
          print(g, x, ground(x) + down + side * 1.9 * (1 - u * 0.4), -0.06 - 0.22 * u * (1 - u));
          side = -side;
        }
        signpost(g, post.x, post.y, s);
        // Snow drifted up round the post and the fox.
        g.fillStyle = light ? "#fff" : tone(0.54, [186, 206, 234]);
        g.beginPath();
        g.ellipse(post.x, post.y + 2, 12 * s, 3.4 * s, 0, Math.PI, 0);
        g.fill();
        g.fillStyle = light ? "rgba(90,120,156,.22)" : "rgba(6,12,24,.42)";
        g.beginPath();
        g.ellipse(foxAt, ground(foxAt) + 9 * s, 28 * s, 3.4 * s, 0, 0, TAU);
        g.fill();
        g.restore();
      },
      move: (g, t) => {
        g.save();
        clip(g);
        lamp(g, post.x, post.y, s, Math.sin((t / SWING) * TAU) * 0.05);
        foxAsleep(g, foxAt, ground(foxAt) + 7 * s, s * 1.2, Math.sin((t / BREATH) * TAU));
        if (moving) flakes(g, t);
        g.restore();
      },
    };
  };
}
