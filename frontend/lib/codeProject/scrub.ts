import { easeOutCubic } from "../motion";

/** The step under a pointer on the scrubber: `fraction` is how far along the track it is, 0 to 1. */
export function stepAtFraction(fraction: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(total - 1, Math.floor(fraction * total)));
}

/** Where the scrubber's thumb sits for a step: the middle of its segment, as a fraction of the track. */
export function thumbFraction(step: number, total: number): number {
  return total <= 0 ? 0 : (Math.max(0, Math.min(total - 1, step)) + 0.5) / total;
}

/** The first sentence of a step's text, short enough for a flag in the code or a tooltip on the scrubber. */
export function stepTitle(text: string, limit = 44): string {
  const plain = text.replace(/\s+/g, " ").trim();
  const sentence = /^.*?[.!?:](?=\s|$)/.exec(plain)?.[0] ?? plain;
  const bare = sentence.replace(/[.!?:]+$/, "");
  return bare.length <= limit ? bare : `${bare.slice(0, limit - 1).trimEnd()}…`;
}

/**
 * A step "changes" its file when the step before it also points at that file: only then is there a before and an
 * after to compare. The first step of a file never does.
 */
export function stepChangesFile(steps: readonly { file: string }[], step: number | null): boolean {
  return step !== null && step > 0 && steps[step]?.file === steps[step - 1]?.file;
}

/** A CSS time such as `280ms` or `0.28s`, in milliseconds; 0 when it cannot be read (and so: no animation). */
export function cssDurationMs(value: string): number {
  const match = /^\s*(-?[\d.]+)(ms|s)\s*$/.exec(value);
  if (!match) return 0;
  const number = Number(match[1]) * (match[2] === "s" ? 1000 : 1);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

const gliding = new WeakMap<HTMLElement, number>();

/**
 * Scrolls `box` to `top` over `ms` with the site's ease, by time rather than by frame count so 60, 120 and 144 Hz
 * take the same 280 ms. A new glide replaces one still running; no time means a jump.
 */
export function glideTo(box: HTMLElement, top: number, ms: number): void {
  const running = gliding.get(box);
  if (running !== undefined) cancelAnimationFrame(running);
  const from = box.scrollTop;
  if (ms <= 0 || Math.abs(top - from) < 1) {
    box.scrollTop = top;
    return;
  }
  const started = performance.now();
  const frame = (now: number) => {
    const progress = Math.min(1, (now - started) / ms);
    box.scrollTop = from + (top - from) * easeOutCubic(progress);
    if (progress < 1) gliding.set(box, requestAnimationFrame(frame));
    else gliding.delete(box);
  };
  gliding.set(box, requestAnimationFrame(frame));
}
