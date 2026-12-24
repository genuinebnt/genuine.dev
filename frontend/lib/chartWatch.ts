import { reportBrowserError } from "./errorBeacon";

/**
 * Where the drawing of charts has got to. Temporary (2026-12-24): on the owner's iPhone no chart is ever drawn and nothing fails either,
 * so a chart that is still not there after a while names in the site's error log what it was waiting for. Goes once that is known.
 */
export const chartStage = { now: "not started" };

const LATE_MS = 15_000;

/** The build's files that were asked for and have not come, or came empty, and how many were asked for. */
function filesOnTheWay(): string {
  const came = new Map(performance.getEntriesByType("resource").map((entry) => [entry.name, entry as PerformanceResourceTiming]));
  const files = [...document.scripts].filter((script) => script.src.includes("/_next/static/"));
  const missing = files.flatMap(({ src }) => {
    const entry = came.get(src);
    if (entry && entry.decodedBodySize > 0) return [];
    return [`${src.split("/").pop()?.slice(0, 8)}:${entry ? `${entry.responseStatus}/${entry.encodedBodySize}/${entry.workerStart > 0 ? "w" : "n"}` : "none"}`];
  });
  return `${missing.length} of ${files.length} (${missing.slice(0, 5).join(" ")})`;
}

export function watchCharts(root: ParentNode): () => void {
  if (!root.querySelector("pre.mermaid") || window.location.pathname.startsWith("/admin")) return () => {};
  const timer = window.setTimeout(() => {
    const late = root.querySelectorAll("pre.mermaid:not([data-processed], [data-as-written])").length;
    if (late === 0) return;
    const helper = navigator.serviceWorker?.controller ? "on" : "off";
    const browser = navigator.userAgent.match(/(?:Version|CriOS|Chrome|Firefox)\/[\d.]+/)?.[0] ?? "unknown";
    reportBrowserError(new Error(`${late} charts not drawn after 15 s, at: ${chartStage.now}. Files missing ${filesOnTheWay()}. Offline helper ${helper}, ${browser}`), "render");
  }, LATE_MS);
  return () => window.clearTimeout(timer);
}
