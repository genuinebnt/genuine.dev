import { atPageEnd, flowRate, progressTipColor } from "./scrollProgress";
import { createSmoother } from "./smoothScale";

/** The animation of the line's flowing colours (`_progress-line.scss`). */
const FLOW = "k-line-flow";

/** Runs the line's flowing colours at `rate` times their own pace. */
function setFlowRate(line: HTMLElement, rate: number) {
  for (const animation of line.getAnimations({ subtree: true })) {
    if (animation instanceof CSSAnimation && animation.animationName === FLOW) animation.updatePlaybackRate(rate);
  }
}

export interface LineDriver {
  /** Goes to `percent` (0–100), eased by elapsed time, or at once under a finger. */
  show(percent: number, atOnce?: boolean): void;
  /** How lively the colours are, 0–1. */
  rush(amount: number): void;
  stop(): void;
}

/**
 * Drives a progress line (`components/ui/ProgressLine.tsx`) without a render: it writes `--sp` (0–1), which the fill, its tip and a
 * theme's drawing all follow; `--tipc`, the glow's colour; `--rush`; `data-filled` once there is something to show; and
 * `data-full` at the end.
 */
export function driveLine(line: HTMLElement): LineDriver {
  let rate = 1;
  const position = createSmoother((value) => line.style.setProperty("--sp", String(value)));
  const rush = createSmoother((value) => {
    line.style.setProperty("--rush", String(value));
    const next = flowRate(value);
    if (next !== rate) setFlowRate(line, (rate = next));
  });
  return {
    show(percent, atOnce = false) {
      line.style.setProperty("--tipc", progressTipColor(percent));
      // Before the first scroll the tip has no line behind it and is a stray dot at the line's start.
      line.toggleAttribute("data-filled", percent > 0);
      line.toggleAttribute("data-full", atPageEnd(line.hasAttribute("data-full"), percent));
      if (atOnce) position.jump(percent / 100);
      else position.set(percent / 100);
    },
    rush: rush.set.bind(rush),
    stop() {
      position.stop();
      rush.stop();
    },
  };
}
