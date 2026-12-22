import { changedParts, followTo, partWeight, type Part } from "./figureFollow";
import { motionIsReduced } from "./motion";
import { stepHoldMs } from "./stepPace";

/** The step a `:::diagram-sequence` player is showing. */
export function playerStep(player: HTMLElement): number {
  return Number(player.querySelector(".pl-step.on")?.getAttribute("data-index") ?? 0);
}

/** Shows step `nextIndex` (clamped) of a player: the stage, the caption, the counter, the ticks and the Back/Next buttons all follow. */
export function showPlayerStep(player: HTMLElement, nextIndex: number) {
  const steps = Array.from(player.querySelectorAll<HTMLElement>(".pl-step"));
  if (steps.length === 0) return;
  const from = playerStep(player);
  const at = Math.max(0, Math.min(nextIndex, steps.length - 1));
  steps.forEach((step, i) => step.classList.toggle("on", i === at));
  player.querySelectorAll<HTMLElement>(".pl-line").forEach((line, i) => line.classList.toggle("on", i === at));
  player.querySelectorAll<HTMLElement>(".pl-tick").forEach((tick, i) => {
    tick.classList.toggle("past", i < at);
    tick.classList.toggle("now", i === at);
  });
  const counter = player.querySelector<HTMLElement>(".pl-foot .n");
  if (counter) counter.textContent = `step ${at + 1} of ${steps.length}`;
  player.querySelector<HTMLButtonElement>(".pl-back")!.disabled = at === 0;
  player.querySelector<HTMLButtonElement>(".pl-next")!.disabled = at === steps.length - 1;
  followStep(steps[from], steps[at]);
}

/** Glides a strip that is narrower than its drawing to what the step changed. A touch stops the glide, and the strip then stays put until the next step. */
function followStep(previous: HTMLElement, next: HTMLElement) {
  const strip = next.closest<HTMLElement>(".fig-strip");
  if (!strip || previous === next || strip.scrollWidth <= strip.clientWidth) return;
  const changed = changedParts(partsOf(previous, strip), partsOf(next, strip));
  const left = followTo(changed, { scroll: strip.scrollLeft, width: strip.clientWidth, content: strip.scrollWidth });
  if (left !== strip.scrollLeft) strip.scrollTo({ left, behavior: motionIsReduced() ? "instant" : "smooth" });
}

const DRAWN = "line, path, polyline, polygon, rect, circle, ellipse, text";

function partsOf(step: HTMLElement, strip: HTMLElement): Part[] {
  const origin = strip.getBoundingClientRect().left - strip.scrollLeft;
  return [...step.querySelectorAll<SVGGraphicsElement>(DRAWN)]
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

/** Play and pause, per player; a running timer is kept so pausing or leaving stops it. */
export function playerControls() {
  const timers = new Map<HTMLElement, number>();

  function setPlayLabel(player: HTMLElement, playing: boolean) {
    const play = player.querySelector<HTMLButtonElement>(".pl-play");
    if (!play) return;
    play.textContent = playing ? "Pause" : "Play";
    play.classList.toggle("on", playing);
    player.toggleAttribute("data-playing", playing);
  }

  function stop(player: HTMLElement) {
    const timer = timers.get(player);
    if (timer !== undefined) window.clearTimeout(timer);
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
        if (at >= lastStep(player)) return stop(player);
        showPlayerStep(player, at + 1);
        hold(player);
      }, ms),
    );
  }

  const lastStep = (player: HTMLElement) => Number(player.dataset.count ?? 1) - 1;

  function play(player: HTMLElement) {
    if (playerStep(player) >= lastStep(player)) showPlayerStep(player, 0);
    setPlayLabel(player, true);
    hold(player);
  }

  return {
    toggle: (player: HTMLElement) => (timers.has(player) ? stop(player) : play(player)),
    stop,
    stopAll: () => [...timers.keys()].forEach(stop),
  };
}
