// `:::explore` in a reader's browser. The server has parsed every formula into a tree (`backend/crates/render/src/explore`);
// this walks the tree as the sliders move. Nothing a post says is ever run as code.

import { percentOf, snapToStep, valueAtPointer, valueForKey } from "./slider";

/** A number, a slider's name, or an operation and what it takes. */
export type Tree = number | string | [string, ...Tree[]];

interface SliderSpec {
  name: string;
  min: Tree;
  max: Tree;
  step: number;
  start: Tree;
}

interface Marked {
  count: Tree;
  word: string;
}

export interface ExploreSpec {
  sliders: SliderSpec[];
  dots: { count: Tree; filled: Marked | null; ringed: Marked | null } | null;
  shows: Tree[];
  says: { when: Tree; yes: string; no: string | null }[];
}

export interface Position {
  name: string;
  min: number;
  max: number;
  step: number;
  value: number;
}

const MOST_DOTS = 40;

const holds = (value: number) => value !== 0 && !Number.isNaN(value);
const truth = (value: boolean) => (value ? 1 : 0);
/** Half goes away from zero, as the server rounds it. */
const round = (value: number) => Math.sign(value) * Math.round(Math.abs(value));

const OPERATIONS: ReadonlyMap<string, (a: number, b: number) => number> = new Map([
  ["+", (a, b) => a + b],
  ["-", (a, b) => a - b],
  ["*", (a, b) => a * b],
  ["/", (a, b) => a / b],
  ["%", (a, b) => a % b],
  [">", (a, b) => truth(a > b)],
  ["<", (a, b) => truth(a < b)],
  [">=", (a, b) => truth(a >= b)],
  ["<=", (a, b) => truth(a <= b)],
  ["==", (a, b) => truth(a === b)],
  ["!=", (a, b) => truth(a !== b)],
  ["&&", (a, b) => truth(holds(a) && holds(b))],
  ["||", (a, b) => truth(holds(a) || holds(b))],
  ["neg", (a) => -a],
  ["min", (a, b) => Math.min(a, b)],
  ["max", (a, b) => Math.max(a, b)],
  ["floor", (a) => Math.floor(a)],
  ["ceil", (a) => Math.ceil(a)],
  ["round", (a) => round(a)],
  ["sqrt", (a) => Math.sqrt(a)],
  ["log2", (a) => Math.log2(a)],
]);

export function evaluate(tree: Tree, values: ReadonlyMap<string, number>): number {
  if (typeof tree === "number") return tree;
  if (typeof tree === "string") return values.get(tree) ?? NaN;
  if (!Array.isArray(tree)) return NaN;
  const [name, ...given] = tree;
  const operation = OPERATIONS.get(name);
  const [a = NaN, b = NaN] = given.map((part) => evaluate(part, values));
  return operation ? operation(a, b) : NaN;
}

/** A value as a reader sees it: two decimals at most. */
export function shown(value: number): string {
  return Number.isFinite(value) ? String(round(value * 100) / 100) : "n/a";
}

/** Each slider inside its range, which may follow the sliders above it. `wanted` is where the reader last put each. */
export function positions(spec: ExploreSpec, wanted: ReadonlyMap<string, number>): { positions: Position[]; values: Map<string, number> } {
  const values = new Map<string, number>();
  const found = spec.sliders.map(({ name, min, max, step, start }) => {
    const low = evaluate(min, values);
    const high = Math.max(low, evaluate(max, values));
    const value = snapToStep(wanted.get(name) ?? evaluate(start, values), low, high, step);
    values.set(name, value);
    return { name, min: low, max: high, step, value };
  });
  return { positions: found, values };
}

const MOST_SAMPLES = 60;

/**
 * The stretches of a slider's track, in percent, where the first verdict holds while the others stay put. The server draws
 * the same strip at the starting values (`holds_along`).
 */
export function holdsAlong(spec: ExploreSpec, wanted: ReadonlyMap<string, number>, at: Position): [number, number][] {
  const when = spec.says[0]?.when;
  if (when === undefined || at.max <= at.min) return [];
  const stops = Math.min(MOST_SAMPLES, Math.max(1, Math.floor((at.max - at.min) / at.step)));
  const stretches: [number, number][] = [];
  let from: number | null = null;
  for (let stop = 0; stop <= stops; stop += 1) {
    const moved = new Map(wanted).set(at.name, at.min + (stop / stops) * (at.max - at.min));
    // A stop owns the half step on each side of it, so the strip changes where the thumb would snap.
    const edge = Math.max(0, ((stop - 0.5) / stops) * 100);
    if (holds(evaluate(when, positions(spec, moved).values))) from ??= edge;
    else if (from !== null) {
      stretches.push([from, edge]);
      from = null;
    }
  }
  if (from !== null) stretches.push([from, 100]);
  return stretches;
}

const stripOf = (stretches: [number, number][]) =>
  `linear-gradient(90deg, ${stretches.map(([a, b]) => `transparent ${a}%, var(--grn) ${a}% ${b}%, transparent ${b}%`).join(", ") || "transparent, transparent"})`;

/** A count of dots from a formula's answer. */
const whole = (value: number, most: number) => (Number.isNaN(value) ? 0 : Math.min(most, Math.max(0, Math.floor(value))));

function draw(figure: HTMLElement, spec: ExploreSpec, wanted: ReadonlyMap<string, number>) {
  const { positions: found, values } = positions(spec, wanted);

  for (const at of found) {
    const track = figure.querySelector<HTMLElement>(`.k-rng[data-name="${CSS.escape(at.name)}"]`);
    if (!track) continue;
    track.style.setProperty("--v", `${percentOf(at.value, at.min, at.max)}%`);
    track.style.setProperty("--holds", stripOf(holdsAlong(spec, wanted, at)));
    track.setAttribute("aria-valuemin", shown(at.min));
    track.setAttribute("aria-valuemax", shown(at.max));
    track.setAttribute("aria-valuenow", shown(at.value));
    const value = track.parentElement?.querySelector(".ex-value");
    if (value) value.textContent = shown(at.value);
  }

  const dots = figure.querySelector<HTMLElement>(".ex-dots");
  if (dots && spec.dots) {
    const { count, filled, ringed } = spec.dots;
    const all = whole(evaluate(count, values), MOST_DOTS);
    const on = filled ? whole(evaluate(filled.count, values), all) : 0;
    const ring = ringed ? whole(evaluate(ringed.count, values), all) : 0;
    // The same dots stay, so filling one is a change a reader sees happen.
    while (dots.childElementCount > all) dots.lastElementChild!.remove();
    while (dots.childElementCount < all) {
      const dot = document.createElement("span");
      dot.className = "ex-dot";
      dot.textContent = String(dots.childElementCount + 1);
      dots.append(dot);
    }
    [...dots.children].forEach((dot, i) => {
      dot.classList.toggle("filled", i < on);
      dot.classList.toggle("ringed", i >= all - ring);
    });
    const said = [`${all} in all`, filled && `${on} ${filled.word}`, ringed && `${ring} ${ringed.word}`];
    dots.setAttribute("aria-label", said.filter(Boolean).join(", "));
  }

  figure.querySelectorAll(".ex-show b").forEach((out, i) => {
    out.textContent = shown(evaluate(spec.shows[i], values));
  });
  figure.querySelectorAll<HTMLElement>(".ex-say").forEach((line, i) => {
    const { when, yes, no } = spec.says[i];
    const ok = holds(evaluate(when, values));
    const text = (ok ? yes : no) ?? "";
    // Only a change is written, so a screen reader is not told the same sentence at every step.
    if (line.textContent !== text) line.textContent = text;
    line.dataset.ok = String(ok);
    line.hidden = text === "";
  });
}

function specOf(figure: HTMLElement): ExploreSpec | null {
  try {
    return JSON.parse(figure.dataset.explore ?? "") as ExploreSpec;
  } catch {
    return null;
  }
}

/** Makes the sliders of every `:::explore` under `root` move, by drag, tap and keyboard. */
export function attachExplores(root: HTMLElement): () => void {
  const reader = new WeakMap<HTMLElement, Map<string, number>>();
  let dragging: HTMLElement | null = null;

  /** The slider an event is on, with what its figure knows. */
  function found(target: EventTarget | null) {
    const track = target instanceof Element ? target.closest<HTMLElement>(".explore .k-rng") : null;
    const figure = track?.closest<HTMLElement>(".explore");
    const spec = figure ? specOf(figure) : null;
    if (!track || !figure || !spec) return null;
    const wanted = reader.get(figure) ?? new Map<string, number>();
    reader.set(figure, wanted);
    const at = positions(spec, wanted).positions.find((p) => p.name === track.dataset.name);
    return at ? { track, figure, spec, wanted, at } : null;
  }

  function set({ figure, spec, wanted, at }: NonNullable<ReturnType<typeof found>>, next: number) {
    if (next === at.value) return;
    wanted.set(at.name, next);
    draw(figure, spec, wanted);
    figure.toggleAttribute("data-moved", true);
  }

  function pick(slider: NonNullable<ReturnType<typeof found>>, clientX: number) {
    const box = slider.track.getBoundingClientRect();
    set(slider, valueAtPointer(clientX, box.left, box.width, slider.at.min, slider.at.max, slider.at.step));
  }

  const onPointerDown = (e: PointerEvent) => {
    const slider = e.button === 0 ? found(e.target) : null;
    if (!slider) return;
    dragging = slider.track;
    slider.track.setPointerCapture(e.pointerId);
    slider.track.focus();
    pick(slider, e.clientX);
  };
  const onPointerMove = (e: PointerEvent) => {
    const slider = dragging ? found(dragging) : null;
    if (slider) pick(slider, e.clientX);
  };
  const onPointerEnd = () => {
    dragging = null;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const slider = found(e.target);
    if (!slider) return;
    const { value, min, max, step } = slider.at;
    const next = valueForKey(e.key, value, min, max, step);
    if (next === null) return;
    e.preventDefault();
    set(slider, next);
  };

  // Shown once something has moved (`[data-moved]`), in a place kept for it, so nothing shifts when it appears.
  const resets = [...root.querySelectorAll<HTMLElement>(".explore")].flatMap((figure) => {
    const spec = specOf(figure);
    if (!spec) return [];
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "k-btn xs ex-reset";
    reset.textContent = "Reset";
    reset.addEventListener("click", () => {
      const wanted = new Map<string, number>();
      reader.set(figure, wanted);
      draw(figure, spec, wanted);
      figure.querySelector<HTMLElement>(".k-rng")?.focus();
      figure.removeAttribute("data-moved");
    });
    figure.querySelector(".ex-foot")?.append(reset);
    return [reset];
  });

  root.addEventListener("pointerdown", onPointerDown);
  root.addEventListener("pointermove", onPointerMove);
  root.addEventListener("pointerup", onPointerEnd);
  root.addEventListener("pointercancel", onPointerEnd);
  root.addEventListener("keydown", onKeyDown);
  return () => {
    resets.forEach((reset) => reset.remove());
    root.removeEventListener("pointerdown", onPointerDown);
    root.removeEventListener("pointermove", onPointerMove);
    root.removeEventListener("pointerup", onPointerEnd);
    root.removeEventListener("pointercancel", onPointerEnd);
    root.removeEventListener("keydown", onKeyDown);
  };
}
