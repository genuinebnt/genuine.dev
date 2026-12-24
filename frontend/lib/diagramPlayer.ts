import { moveDot } from "./flowDot";
import { stepDrawing } from "./figures";
import { changedParts, partWeight, stopsAlong, type Part } from "./figureFollow";
import { motionIsReduced } from "./motion";
import { stepHoldMs } from "./stepPace";

/** The step a player is showing. */
export function playerStep(player: HTMLElement): number {
  return Number(player.querySelector<HTMLElement>(".pl-tick.now")?.dataset.index ?? 0);
}

/** Tells whoever follows a drawing's steps which parts are lit: none once it is no longer being told. */
export const DRAWING_TOLD = "drawing-told";
export type DrawingTold = { step: number | null };

/** Shows step `nextIndex` (clamped) of a player: the stage, the caption, the counter, the ticks and the Back/Next buttons all follow. */
export function showPlayerStep(player: HTMLElement, nextIndex: number) {
  const lines = Array.from(player.querySelectorAll<HTMLElement>(".pl-line"));
  if (lines.length === 0) return;
  const from = playerStep(player);
  const at = Math.max(0, Math.min(nextIndex, lines.length - 1));
  const drawings = Array.from(player.querySelectorAll<HTMLElement>(".pl-step"));
  for (const shown of [drawings, lines]) shown.forEach((step, i) => step.classList.toggle("on", i === at));
  player.querySelectorAll<HTMLElement>(".pl-tick").forEach((tick, i) => {
    tick.classList.toggle("past", i < at);
    tick.classList.toggle("now", i === at);
  });
  const counter = player.querySelector<HTMLElement>(".pl-foot .n");
  if (counter) counter.textContent = `step ${at + 1} of ${lines.length}`;
  player.querySelector<HTMLButtonElement>(".pl-back")!.disabled = at === 0;
  player.querySelector<HTMLButtonElement>(".pl-next")!.disabled = at === lines.length - 1;
  if (drawings.length > 0) followStep(drawings[from], drawings[at]);
  else tell(player, at);
}

/** Lights what step `at` is about in a player whose steps share one drawing, or the whole drawing again for `null`. */
function tell(player: HTMLElement, at: number | null) {
  const line = at === null ? undefined : player.querySelectorAll<HTMLElement>(".pl-line")[at];
  if (player.querySelector(".pl-step")) return;
  const lit = line?.dataset.lights?.split(" ") ?? null;
  lightParts(player, lit);
  moveDot(player, lit);
  player.dispatchEvent(new CustomEvent<DrawingTold>(DRAWING_TOLD, { bubbles: true, detail: { step: at } }));
}

/** Lights the parts of a drawing by their `data-part` and leaves the others in the background; `null` shows them all alike. */
export function lightParts(figure: HTMLElement, ids: readonly string[] | null) {
  for (const strip of figure.querySelectorAll<HTMLElement>(".fig-strip")) {
    strip.toggleAttribute("data-lighting", ids !== null);
    const lit = [...strip.querySelectorAll<SVGGElement>("[data-part]")].filter((part) => {
      const on = ids?.includes(part.dataset.part ?? "") ?? false;
      part.toggleAttribute("data-lit", on);
      return on;
    });
    if (lit.length === 0 || strip.scrollWidth <= strip.clientWidth) continue;
    const origin = strip.getBoundingClientRect().left - strip.scrollLeft;
    glide(strip, lit.map((part) => {
      const { left, right } = part.getBoundingClientRect();
      return { look: "", left: left - origin, right: right - origin, weight: 1, strength: 1 };
    }));
  }
}

/** How long the strip stands at one part of a step before it goes on to the next, its glide included. */
const LOOK_MS = 1500;
/** The look at the next part that each strip is waiting for. */
const looks = new WeakMap<HTMLElement, () => void>();

/** Glides a strip that is narrower than its drawing to what the step changed, part by part. A touch stops it, and the strip then stays put until the next step. */
function followStep(previous: HTMLElement, next: HTMLElement) {
  const strip = next.closest<HTMLElement>(".fig-strip");
  if (!strip || previous === next || strip.scrollWidth <= strip.clientWidth) return;
  const changed = changedParts(partsOf(previous, strip), partsOf(next, strip));
  glide(strip, changed);
}

function glide(strip: HTMLElement, parts: readonly Part[]) {
  looks.get(strip)?.();
  const isStill = motionIsReduced();
  const stops = stopsAlong(parts, { scroll: strip.scrollLeft, width: strip.clientWidth, content: strip.scrollWidth });
  const goTo = (left: number) => {
    if (left !== strip.scrollLeft) strip.scrollTo({ left, behavior: isStill ? "instant" : "smooth" });
  };
  goTo(stops[0]);
  if (stops.length === 1) return;
  const timers = stops.slice(1).map((left, at) => window.setTimeout(() => goTo(left), LOOK_MS * (at + 1)));
  const callOff = () => {
    timers.forEach((timer) => window.clearTimeout(timer));
    strip.removeEventListener("pointerdown", callOff);
    looks.delete(strip);
  };
  strip.addEventListener("pointerdown", callOff);
  looks.set(strip, callOff);
}

const DRAWN = "line, path, polyline, polygon, rect, circle, ellipse, text";

function partsOf(step: HTMLElement, strip: HTMLElement): Part[] {
  const origin = strip.getBoundingClientRect().left - strip.scrollLeft;
  return [...(stepDrawing(step)?.querySelectorAll<SVGGraphicsElement>(DRAWN) ?? [])]
    .filter((shape) => !shape.closest("defs, marker, clipPath, mask, pattern"))
    .map((shape) => {
      const { left, right } = shape.getBoundingClientRect();
      const opacity = opacityOf(shape);
      return {
        look: lookOf(shape),
        left: Math.round(left - origin),
        right: Math.round(right - origin),
        weight: partWeight({ words: shape.tagName === "text", ink: inkOf(shape), opacity }),
        strength: opacity * Number(shape.getAttribute("stroke-width") ?? 1),
      };
    });
}

function inkOf(shape: Element): string[] {
  return ["stroke", "fill"].flatMap((name) => shape.closest(`[${name}]`)?.getAttribute(name) ?? []);
}

/** How strongly a shape is drawn, with the groups it is in. */
function opacityOf(shape: Element): number {
  let opacity = 1;
  for (let at = shape.closest("[opacity]"); at; at = at.parentElement?.closest("[opacity]") ?? null) opacity *= Number(at.getAttribute("opacity"));
  return opacity;
}

/** What a shape looks like: its own attributes and those of the groups it is in, without the ids that differ from step to step. */
function lookOf(shape: Element): string {
  const said = [shape.tagName, shape.innerHTML];
  for (let at: Element | null = shape; at && !(at instanceof SVGSVGElement); at = at.parentElement) {
    for (const { name, value } of at.attributes) if (name !== "id" && !value.startsWith("url(#")) said.push(`${name}=${value}`);
  }
  return said.join("|");
}

/**
 * The controls of every player under `root`: its buttons, its ticks, and the arrow keys and Space while it has the focus. The figure
 * itself takes the keys (`tabindex` on the rendered markup), so a key pressed anywhere else never reaches it.
 */
export function attachPlayers(root: HTMLElement): () => void {
  const onClick = (event: MouseEvent) => {
    const control = event.target instanceof Element ? event.target.closest<HTMLElement>(".pl-back, .pl-next, .pl-play, .pl-restart, .pl-tick") : null;
    const player = control?.closest<HTMLElement>(".pl");
    if (!control || !player) return;
    if (control.matches(".pl-play")) return togglePlayer(player);
    stopPlayer(player);
    const at = playerStep(player);
    if (control.matches(".pl-back")) showPlayerStep(player, at - 1);
    else if (control.matches(".pl-next")) showPlayerStep(player, at + 1);
    else if (control.matches(".pl-tick")) showPlayerStep(player, Number(control.dataset.index));
    else {
      showPlayerStep(player, 0);
      tell(player, null);
    }
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const player = event.target instanceof HTMLElement && event.target.matches(".pl") ? event.target : null;
    if (!player) return;
    if (event.key === " ") {
      event.preventDefault();
      togglePlayer(player);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      stopPlayer(player);
      showPlayerStep(player, playerStep(player) + (event.key === "ArrowRight" ? 1 : -1));
    }
  };
  // Read now: by the time of the cleanup the figures may have been replaced.
  const players = root.querySelectorAll<HTMLElement>(".pl");
  root.addEventListener("click", onClick);
  root.addEventListener("keydown", onKeyDown);
  return () => {
    root.removeEventListener("click", onClick);
    root.removeEventListener("keydown", onKeyDown);
    players.forEach(stopPlayer);
  };
}

/** The timer of each player that is playing. */
const timers = new WeakMap<HTMLElement, number>();

function setPlayLabel(player: HTMLElement, playing: boolean) {
  const play = player.querySelector<HTMLButtonElement>(".pl-play");
  if (!play) return;
  play.textContent = playing ? "Pause" : "Play";
  play.classList.toggle("on", playing);
  player.toggleAttribute("data-playing", playing);
}

export function stopPlayer(player: HTMLElement) {
  window.clearTimeout(timers.get(player));
  timers.delete(player);
  setPlayLabel(player, false);
}

/** Holds the step on show for as long as its words take to read, then goes on. The tick fills over the same time (`--step-hold`). */
function hold(player: HTMLElement) {
  const ms = stepHoldMs(player.querySelector(".pl-line.on > span")?.textContent ?? "");
  player.style.setProperty("--step-hold", `${ms}ms`);
  timers.set(
    player,
    window.setTimeout(() => {
      const at = playerStep(player);
      if (at >= lastStep(player)) {
        stopPlayer(player);
        tell(player, null);
        return;
      }
      showPlayerStep(player, at + 1);
      hold(player);
    }, ms),
  );
}

const lastStep = (player: HTMLElement) => Number(player.dataset.count ?? 1) - 1;

function togglePlayer(player: HTMLElement) {
  if (timers.has(player)) return stopPlayer(player);
  const at = playerStep(player);
  showPlayerStep(player, at >= lastStep(player) ? 0 : at);
  setPlayLabel(player, true);
  hold(player);
}
