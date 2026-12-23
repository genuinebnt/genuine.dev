import { leaveRestoringToUs } from "./lib/scrollMemory";
import { startWaiting } from "./lib/navMotion";
import { leavesPage, noteTransition } from "./lib/visitTrail";

/** Next calls this as each route change starts, before anything renders; a `popstate` listener of ours would run only after the new page is in place. */
export function onRouterTransitionStart(url: string, kind: "push" | "replace" | "traverse"): void {
  noteTransition(url, kind);
  if (!leavesPage(url)) return;
  startWaiting(new URL(url, window.location.href).pathname);
  if (kind !== "traverse") leaveRestoringToUs();
}
