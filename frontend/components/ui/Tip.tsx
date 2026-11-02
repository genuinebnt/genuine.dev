import { cloneElement, type ReactElement } from "react";
import { tipText, type ShortcutHint } from "../../lib/shortcuts";

type Tipped = { "data-tip"?: string; "aria-label"?: string };

/**
 * Gives the one control inside it the site's tooltip (shown by `TooltipLayer`): its label and,
 * when it has one, its shortcut, read from `lib/shortcuts` so the two cannot drift. An icon-only
 * control gets the label as its accessible name too.
 */
export function Tip({ label, hint, children }: { label: string; hint?: ShortcutHint; children: ReactElement<Tipped> }) {
  return cloneElement(children, {
    "data-tip": tipText(label, hint),
    "aria-label": children.props["aria-label"] ?? label,
  });
}
