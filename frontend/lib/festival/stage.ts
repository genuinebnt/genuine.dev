import type { Area, Drawing } from "./costume";
import type { Pen } from "./look";
import { onReadingRest } from "../readingRest";

/** Phones report 3, which costs more than twice the memory of 2 and looks the same here. */
export const sharpness = () => Math.min(2, window.devicePixelRatio || 1);

/** A canvas over `area`, with a pen that draws in the coordinates `area` is given in. */
export function canvasOver(area: Area, dpr = sharpness()): { canvas: HTMLCanvasElement; pen: Pen } {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(area.w * dpr);
  canvas.height = Math.ceil(area.h * dpr);
  canvas.style.cssText = `left:${area.x}px;top:${area.y}px;width:${canvas.width / dpr}px;height:${canvas.height / dpr}px`;
  const pen = canvas.getContext("2d")!;
  pen.scale(dpr, dpr);
  pen.translate(-area.x, -area.y);
  pen.lineCap = pen.lineJoin = "round";
  return { canvas, pen };
}

/** Gives a canvas's memory back at once; Safari otherwise keeps it until it next cleans up. */
export function discard(canvas: HTMLCanvasElement) {
  canvas.remove();
  canvas.width = canvas.height = 0;
}

type Frame = (seconds: number, elapsed: number) => void;

/** The shortest time between two pictures on a phone, in ms. What drifts and flickers looks the same at half the screen's rate and leaves the battery alone. */
const HELD_IN_THE_HAND_MS = 1000 / 32;

/** How long it takes everything to come to rest over an article that is being read, and to get going again, in seconds. */
const TO_REST = 0.8;

/** The seconds after which the picture beside a page's title is back where it began: longer than a costume's own round, because a reader looks at it for longer. */
export const PICTURE_LOOP = 60;

/**
 * One clock for everything that moves. It runs on elapsed time, so the motion is the same at 60, 120 and 144 Hz, and only
 * while something it draws is on screen; a hidden tab gets no frames from the browser. It slows down and stands while a phone is held
 * still over an article (`lib/readingRest.ts`).
 */
export function clock(period: number, slowdown: number) {
  const frames = new Set<Frame>();
  let last = performance.now();
  let request = 0;
  /** What the clock shows, in seconds. */
  let shown = 0;
  let resting = false;
  /** 1 while it runs, 0 while it stands. */
  let pace = 1;
  const pause = window.matchMedia("(pointer: coarse)").matches ? HELD_IN_THE_HAND_MS : 0;
  const goOn = () => {
    if (request || !frames.size || (resting && pace === 0)) return;
    last = performance.now();
    request = requestAnimationFrame(tick);
  };
  const tick = (now: number) => {
    request = 0;
    if (now - last < pause) return void (request = requestAnimationFrame(tick));
    const passed = Math.min(0.1, (now - last) / 1000);
    last = now;
    pace = Math.min(1, Math.max(0, pace + (resting ? -passed : passed) / TO_REST));
    const elapsed = (passed * pace) / slowdown;
    // Both a costume's round and a picture's come out even here, so neither jumps.
    shown = (shown + elapsed) % (period * PICTURE_LOOP);
    for (const frame of frames) frame(shown, elapsed);
    if (frames.size && !(resting && pace === 0)) request = requestAnimationFrame(tick);
  };
  const offRest = onReadingRest((now) => {
    resting = now;
    goOn();
  });
  return {
    period,
    now: () => shown,
    /** It is drawn once right away, so nothing that moves is missing for a frame. */
    add(frame: Frame) {
      frames.add(frame);
      frame(shown, 0);
      goOn();
    },
    remove: (frame: Frame) => frames.delete(frame),
    stop() {
      frames.clear();
      offRest();
      cancelAnimationFrame(request);
    },
  };
}
export type Clock = ReturnType<typeof clock>;

/**
 * One drawing on the page. Its box is always there; its canvases exist only while it is on screen or close to it, so a
 * long page holds a handful of them at a time. One that is kept (`keep`) has them all the time, and stands still while it is away.
 */
export class Piece {
  readonly element = document.createElement("div");
  private canvases: HTMLCanvasElement[] = [];
  private frame: Frame | null = null;
  private stillCanvas: HTMLCanvasElement | null = null;
  /** Runs while what comes once is on its way. */
  private arrival: Frame | null = null;
  private arrived = false;
  private touch: { canvas: HTMLCanvasElement; frame: Frame } | null = null;
  private following: MutationObserver | null = null;
  private near = false;
  private isKept = false;
  private pointed = false;

  constructor(
    host: Element,
    private readonly drawing: Drawing,
    private readonly time: Clock,
    private readonly watcher: IntersectionObserver,
    /** Without motion the moving part is drawn once, where its loop begins. */
    private readonly moving: boolean,
  ) {
    this.element.className = "fest-piece";
    const { w, h } = drawing.area;
    this.element.style.cssText = `width:${w}px;height:${h}px`;
    host.append(this.element);
    watcher.observe(this.element);
  }

  moveTo(x: number, y: number) {
    this.element.style.translate = `${x + this.drawing.area.x}px ${y + this.drawing.area.y}px`;
  }

  setNear(near: boolean) {
    if (near === this.near) return;
    this.near = near;
    if (near && this.canvases.length) this.goOn();
    else if (near) this.paint();
    else if (this.isKept) this.pause();
    else this.clear();
  }

  /** Draws it now, wherever it is, and keeps it drawn. */
  keep() {
    this.isKept = true;
    if (this.near) return;
    this.paint();
    this.pause();
  }

  private goOn() {
    if (this.frame) this.time.add(this.frame);
  }
  private pause() {
    if (this.frame) this.time.remove(this.frame);
  }

  private paint() {
    const { still, move, area, movesIn = area, loop = this.time.period } = this.drawing;
    const add = (over: Area) => {
      const made = canvasOver(over);
      made.canvas.style.left = `${over.x - area.x}px`;
      made.canvas.style.top = `${over.y - area.y}px`;
      this.canvases.push(made.canvas);
      this.element.append(made.canvas);
      return made;
    };
    if (still) {
      const { canvas, pen } = add(area);
      still(pen);
      this.stillCanvas = canvas;
    }
    if (this.drawing.arrives) this.arrive(add(area).pen, this.drawing.arrives);
    if (this.drawing.follows) this.follow(add(area).pen, this.drawing.follows);
    if (!move) return;
    const { pen } = add(movesIn);
    if (!this.moving) return move(pen, 0);
    this.frame = (t) => {
      pen.clearRect(movesIn.x, movesIn.y, movesIn.w, movesIn.h);
      move(pen, t % loop);
    };
    this.goOn();
  }

  private follow(pen: Pen, { element, read, draw }: NonNullable<Drawing["follows"]>) {
    const { x, y, w, h } = this.drawing.area;
    let shown = NaN;
    const show = () => {
      const value = read(element);
      if (value === shown) return;
      shown = value;
      pen.clearRect(x, y, w, h);
      draw(pen, value);
    };
    show();
    this.following = new MutationObserver(show);
    this.following.observe(element, { attributes: true });
  }

  private arrive(pen: Pen, { lasts, plays, draw }: NonNullable<Drawing["arrives"]>) {
    if (!plays || !this.moving || this.arrived) return draw(pen, 1);
    const { x, y, w, h } = this.drawing.area;
    let since = 0;
    const frame: Frame = (_, elapsed) => {
      since += elapsed;
      pen.clearRect(x, y, w, h);
      draw(pen, Math.min(1, since / lasts));
      if (since >= lasts) this.endArrival();
    };
    this.arrival = frame;
    this.time.add(frame);
  }

  private endArrival() {
    if (!this.arrival) return;
    this.time.remove(this.arrival);
    this.arrival = null;
    this.arrived = true;
  }

  private clear() {
    this.endArrival();
    this.pause();
    this.frame = null;
    this.following?.disconnect();
    this.following = null;
    this.endTouch();
    this.canvases.forEach(discard);
    this.canvases = [];
    this.stillCanvas = null;
  }

  /** A reader points at the part, or stops. What lies on it moves, and comes back when they leave. */
  point(on: boolean) {
    this.pointed = on;
    const { touched, area } = this.drawing;
    if (!on || !touched || !this.moving || this.touch || !this.stillCanvas) return;
    const { canvas, pen } = canvasOver(touched.area);
    canvas.style.left = `${touched.area.x - area.x}px`;
    canvas.style.top = `${touched.area.y - area.y}px`;
    let away = 0;
    let since = 0;
    const frame: Frame = (_, elapsed) => {
      since += elapsed;
      away = Math.min(1, Math.max(0, away + (this.pointed ? elapsed / 0.8 : -elapsed / 1.4)));
      pen.clearRect(touched.area.x, touched.area.y, touched.area.w, touched.area.h);
      touched.draw(pen, away * away * (3 - 2 * away), since);
      if (!this.pointed && away === 0 && since > touched.lasts) this.endTouch();
    };
    this.touch = { canvas, frame };
    touched.draw(pen, 0, 0);
    this.element.append(canvas);
    this.stillCanvas.style.visibility = "hidden";
    this.time.add(frame);
  }

  private endTouch() {
    if (!this.touch) return;
    this.time.remove(this.touch.frame);
    discard(this.touch.canvas);
    this.touch = null;
    if (this.stillCanvas) this.stillCanvas.style.visibility = "";
  }

  remove() {
    this.watcher.unobserve(this.element);
    this.clear();
    this.element.remove();
  }
}
