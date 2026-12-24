import { cloneElement, type ReactElement } from "react";
import { tipText, type ShortcutHint } from "../../lib/shortcuts";

type Tipped = { "data-tip"?: string; "data-tip-state"?: boolean; "aria-label"?: string };

/**
 * Gives the one control inside it the site's tooltip (shown by `TooltipLayer`): its label and,
 * when it has one, its shortcut, read from `lib/shortcuts` so the two cannot drift. An icon-only
 * control gets the label as its accessible name too. With `saysState` the tooltip comes back after a press, with the new label.
 */
export function Tip({ label, hint, saysState, children }: { label: string; hint?: ShortcutHint; saysState?: boolean; children: ReactElement<Tipped> }) {
  return cloneElement(children, {
    "data-tip": tipText(label, hint),
    ...(saysState && { "data-tip-state": true }),
    "aria-label": children.props["aria-label"] ?? label,
  });
}
