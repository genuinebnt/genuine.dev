import type { Air } from "../costume";
import { TAU, seeded, type Pen } from "../look";
import { putSprite, spriteOf } from "../sprite";

/** Seconds a flake far off needs from its first moment to its last, and one closer by. Both fit into the festival's loop. */
const FAR_FALLS = 12;
const FALLS = 6;
const FINE = 430;
/** Home's margins get this many of the fine ones: it has the scene. */
const FINE_IN_HOME_MARGINS = 200;
const NEAR = 56;

/** What each flake keeps for the whole visit. Working these out in every frame cost more than drawing the flakes. */
type Field = { count: number; x: Float32Array; y: Float32Array; size: Float32Array; late: Float32Array };
function field(seed: number, count: number, w: number, h: number, sizeOf: (chance: number) => number): Field {
  const r = seeded(seed);
  const made: Field = { count, x: new Float32Array(count), y: new Float32Array(count), size: new Float32Array(count), late: new Float32Array(count) };
  for (let i = 0; i < count; i++) {
    made.x[i] = r() * w;
    made.y[i] = r() * h;
    made.size[i] = sizeOf(r());
    made.late[i] = r();
  }
  return made;
}

/** Snow in three depths. The fine snow is everywhere a page is empty; what is far off or close by falls only over Home's valley. `share` of the usual count comes down. */
export function snowInTheAir(ink: string, dpr: number, share: number) {
  const dot = spriteOf(2, 4 * dpr, (g) => {
    g.fillStyle = ink;
    g.beginPath();
    g.arc(0, 0, 1, 0, TAU);
    g.fill();
  });
  /** Soft at the edge, as something too close to be sharp. */
  const blurred = spriteOf(2, 6 * dpr, (g) => {
    g.fillStyle = ink;
    for (const [R, alpha] of [[1.45, 0.2], [1, 0.5]]) {
      g.globalAlpha = alpha;
      g.beginPath();
      g.arc(0, 0, R, 0, TAU);
      g.fill();
    }
  });
  const crystal = spriteOf(1.2, 12 * dpr, (g) => {
    g.strokeStyle = ink;
    g.lineWidth = 0.13;
    g.lineCap = "round";
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6;
      const X = Math.cos(a);
      const Y = Math.sin(a);
      g.moveTo(0, 0);
      g.lineTo(X, Y);
      for (const side of [-1, 1])
        for (const along of [0.5, 0.75]) {
          const b = a + side * 0.9;
          g.moveTo(X * along, Y * along);
          g.lineTo(X * along + Math.cos(b) * 0.26, Y * along + Math.sin(b) * 0.26);
        }
    }
    g.stroke();
  });

  let fields: { w: number; h: number; far: Field; fine: Field; near: Field } | null = null;
  const fieldsFor = (w: number, h: number) => {
    if (fields?.w !== w || fields.h !== h)
      fields = {
        w,
        h,
        far: field(47, Math.round(Math.min(1400, (w * h) / 950) * share), w, h, (u) => 0.4 + u * 0.42),
        fine: field(31, Math.round(FINE * share), w, h, (u) => u ** 2.2),
        near: field(59, Math.round(NEAR * share), w, h, (u) => 1.3 + u ** 1.8 * 1.7),
      };
    return fields;
  };

  /** Under two pixels wide a square and a circle look the same, and a square is the quickest thing to fill. */
  const SQUARE_UNDER = 0.9;
  const speck = (g: Pen, x: number, y: number, R: number) => {
    const wide = R * 1.77;
    g.fillRect(x - wide / 2, y - wide / 2, wide, wide);
  };
  const drawFar = (g: Pen, t: number, { count, x, y, size, late }: Field, clear: Air["clear"]) => {
    g.fillStyle = ink;
    for (let i = 0; i < count; i++) {
      const p = (late[i] + t / FAR_FALLS) % 1;
      const X = x[i] + Math.sin(p * TAU + i) * 4;
      const Y = y[i] + (p - 0.5) * 84;
      if (clear(X, Y) !== "scene") continue;
      g.globalAlpha = 0.6 * Math.min(1, Math.sin(p * Math.PI) * 1.4);
      speck(g, X, Y, size[i]);
    }
  };
  const drawFine = (g: Pen, t: number, { count, x, y, size, late }: Field, { clear, home }: Air) => {
    g.fillStyle = ink;
    for (let i = 0; i < count; i++) {
      const p = (late[i] + t / FALLS) % 1;
      const X = x[i] + Math.sin(p * TAU + i) * 6;
      const Y = y[i] + (p - 0.5) * (70 + size[i] * 120);
      const where = clear(X, Y);
      if (!where || (home && where === "margin" && i > FINE_IN_HOME_MARGINS * share)) continue;
      const alpha = (0.25 + size[i] * 0.6) * Math.min(1, Math.sin(p * Math.PI) * 1.8);
      if (i % 20 === 7) {
        // One in twenty is close enough to show its arms, and turns as it falls.
        g.globalAlpha = Math.min(0.75, alpha + 0.2);
        g.save();
        g.translate(X, Y);
        g.rotate(p * 2);
        putSprite(g, crystal, 0, 0, 2.6 + size[i] * 2);
        g.restore();
      } else {
        g.globalAlpha = alpha;
        const R = 0.45 + size[i] * 0.95;
        if (R < SQUARE_UNDER) speck(g, X, Y, R);
        else putSprite(g, dot, X, Y, R);
      }
    }
  };
  const drawNear = (g: Pen, t: number, { count, x, y, size, late }: Field, { w, clear }: Air) => {
    const reach = Math.min(1, w / 1100);
    for (let i = 0; i < count; i++) {
      const p = (late[i] + t / FALLS) % 1;
      const X = x[i] + Math.sin(p * TAU + i) * 13 * reach;
      const Y = y[i] + (p - 0.5) * (190 + size[i] * 34) * reach;
      if (clear(X, Y) !== "scene") continue;
      g.globalAlpha = Math.max(0, Math.min(1, Math.sin(p * Math.PI) * 1.6));
      putSprite(g, blurred, X, Y, size[i]);
    }
  };

  return (g: Pen, t: number, air: Air) => {
    // The clock's first frame can come a moment before it was started.
    const at = Math.max(0, t);
    const { far, fine, near } = fieldsFor(air.w, air.h);
    if (air.overScene) drawFar(g, at, far, air.clear);
    drawFine(g, at, fine, air);
    if (air.overScene) drawNear(g, at, near, air);
    g.globalAlpha = 1;
  };
}
