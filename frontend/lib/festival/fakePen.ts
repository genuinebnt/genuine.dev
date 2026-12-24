import type { Pen } from "./look";

/** Everything that was asked of a pen, in order. Two drawings with the same notes look the same. */
export type Notes = string[];
/** What leaves something on the canvas; the rest only prepares it. */
const PAINTS = /^(fill|stroke|fillRect|strokeRect|fillText|strokeText|drawImage|clearRect)\(/;
export const painted = (notes: Notes) => notes.some((note) => PAINTS.test(note));

class FakePath {
  steps: string[];
  constructor(from?: string | FakePath) {
    this.steps = typeof from === "string" ? [from] : [...(from?.steps ?? [])];
  }
}
for (const step of ["addPath", "arc", "arcTo", "bezierCurveTo", "closePath", "ellipse", "lineTo", "moveTo", "quadraticCurveTo", "rect", "roundRect"]) {
  Object.defineProperty(FakePath.prototype, step, {
    value(this: FakePath, ...args: unknown[]) {
      this.steps.push(`${step}(${args.map(said).join()})`);
    },
  });
}

const notesOf = new WeakMap<object, Notes>();
/** A short number for a long list, so a picture drawn into a picture stays one note. */
function sum(notes: Notes): string {
  let h = 5381;
  for (const note of notes) for (let i = 0; i < note.length; i++) h = (Math.imul(h, 33) ^ note.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
function said(value: unknown): string {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("a drawing used a number that is none");
    return String(Math.round(value * 100) / 100);
  }
  if (value instanceof FakePath) return `path ${sum(value.steps)}`;
  if (typeof value === "object" && value !== null) return notesOf.has(value) ? `picture ${sum(notesOf.get(value)!)}` : Array.isArray(value) ? value.map(said).join() : JSON.stringify(value);
  return String(value);
}

function gradient(kind: string, args: unknown[]) {
  const notes: Notes = [`${kind}(${args.map(said).join()})`];
  const made = { addColorStop: (at: number, colour: string) => void notes.push(`${said(at)} ${colour}`) };
  notesOf.set(made, notes);
  return made;
}

/** A pen that writes down what it is told, for tests that have no canvas. */
function noting(canvas: { width: number; height: number }): { pen: Pen; notes: Notes } {
  const notes: Notes = [];
  notesOf.set(canvas, notes);
  const state: Record<string, unknown> = { canvas, globalAlpha: 1, lineWidth: 1, filter: "none", font: "10px sans-serif" };
  const kept: Record<string, unknown>[] = [];
  const answers: Record<string, (...args: unknown[]) => unknown> = {
    createLinearGradient: (...args) => gradient("linear", args),
    createRadialGradient: (...args) => gradient("radial", args),
    createConicGradient: (...args) => gradient("conic", args),
    createPattern: (...args) => gradient("pattern", args),
    measureText: (text) => ({ width: String(text).length * 6, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    getLineDash: () => [],
    isPointInPath: () => false,
    isPointInStroke: () => false,
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Number(w) * Number(h) * 4) }),
  };
  const pen = new Proxy(state, {
    get(own, key: string) {
      if (key in own) return own[key];
      return (...args: unknown[]) => {
        if (key === "save") kept.push({ ...own });
        if (key === "restore") Object.assign(own, kept.pop() ?? {});
        notes.push(`${key}(${args.map(said).join()})`);
        return answers[key]?.(...args);
      };
    },
    set(own, key: string, value) {
      own[key] = value;
      notes.push(`${key}=${said(value)}`);
      return true;
    },
  });
  return { pen: pen as unknown as Pen, notes };
}

/** What a drawing does to an empty canvas. */
export function notesFrom(draw: (g: Pen) => void): Notes {
  const { pen, notes } = noting({ width: 1440, height: 300 });
  draw(pen);
  return notes;
}

/** The two things of a browser that a drawing makes for itself. */
export const fakeBrowser = {
  Path2D: FakePath,
  document: {
    createElement: () => {
      const canvas = { width: 0, height: 0, getContext: () => pen };
      const { pen } = noting(canvas);
      return canvas;
    },
  },
};
