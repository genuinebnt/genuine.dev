/**
 * Where on screen each browser action lands, so it can be ringed before it runs. Controls carry `data-presence`; the first one
 * that is on screen wins, so a closed panel is rung on the button that opens it.
 */

type Target = {
  kind: "panel" | "move";
  /** `data-presence` names to look for, in order. */
  on: (args: Record<string, unknown>) => string[];
  /** The control's value changes, so it bumps once. */
  bumps?: boolean;
};

const panel = (id: unknown) => [`panel-${String(id)}`, "toggle-right"];

export const TARGETS: Record<string, Target> = {
  "editor.setView": { kind: "panel", on: (args) => [`view-${String(args.view)}`], bumps: true },
  "editor.openPanel": { kind: "panel", on: (args) => panel(args.panel) },
  "editor.closePanels": { kind: "panel", on: () => ["toggle-right", "toggle-left"] },
  "editor.setPreview": { kind: "panel", on: () => ["preview"] },
  "editor.find": { kind: "panel", on: () => panel("find") },
  "editor.setGrammar": { kind: "panel", on: () => ["grammar"], bumps: true },
  "editor.moveView": { kind: "move", on: (args) => panel(args.view), bumps: true },
};

/** The control an action lands on, when one is on screen. */
export function targetOf(action: string, args: unknown): HTMLElement | null {
  const names = TARGETS[action]?.on((args ?? {}) as Record<string, unknown>) ?? [];
  for (const name of names) {
    const found = [...document.querySelectorAll<HTMLElement>(`[data-presence="${CSS.escape(name)}"]`)].find((element) => element.getClientRects().length > 0 && !element.closest("[aria-hidden='true']"));
    if (found) return found;
  }
  return null;
}
