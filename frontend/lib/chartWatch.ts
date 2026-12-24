import { reportBrowserError } from "./errorBeacon";

/**
 * Where the drawing of charts has got to. Temporary (2026-12-24): on the owner's iPhone no chart is ever drawn and nothing fails either,
 * so a chart that is still not there after a while names in the site's error log what it was waiting for. Goes once that is known.
 */
export const chartStage = { now: "not started" };

const LATE_MS = 15_000;

export function watchCharts(root: ParentNode): () => void {
  if (!root.querySelector("pre.mermaid") || window.location.pathname.startsWith("/admin")) return () => {};
  const timer = window.setTimeout(() => {
    const late = root.querySelectorAll("pre.mermaid:not([data-processed], [data-as-written])").length;
    if (late === 0) return;
    const about = {
      moving: document.documentElement.matches(":active-view-transition"),
      idle: "requestIdleCallback" in window,
      kept: Boolean(navigator.serviceWorker?.controller),
      visible: document.visibilityState,
      agent: navigator.userAgent,
    };
    reportBrowserError(new Error(`${late} charts not drawn, waiting at: ${chartStage.now}. ${JSON.stringify(about)}`), "render");
  }, LATE_MS);
  return () => window.clearTimeout(timer);
}
