"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { onOutsidePress } from "../../lib/outsidePress";
import { MenuRow } from "./MenuRow";
import type { MenuIconName } from "./menuIcons";
import { arrangeActions, type SelectionAction } from "../../lib/selectionMenu";

/** What a button in the menu does. `glyph` is the board's one-character mark. */
export type SelectionMenuAction = {
  id: SelectionAction;
  label: string;
  glyph: string;
  /** Lit while the thing it opens is showing (Ask while the companion has the passage). */
  on?: boolean;
  disabled?: boolean;
  /** Why it is disabled; shown as the tooltip. */
  reason?: string;
  onSelect: () => void;
};

/** A row only the "⋯" list carries: the other highlight colours, Define. */
export type SelectionMenuExtra = { id: string; label: string; icon?: MenuIconName; glyph?: string; swatch?: string; onSelect: () => void; expanded?: boolean };

interface SelectionMenuProps {
  actions: SelectionMenuAction[];
  extras?: SelectionMenuExtra[];
  ariaLabel: string;
  /** Which side of the selection the menu sits on, so "⋯" opens away from the text. */
  side?: "above" | "below";
  /** Shown under the menu's own rows, e.g. a definition card. */
  children?: ReactNode;
}

/**
 * The selection menu of Refresh board 33 (M346): Highlight · Note · Ask ✦ · Quote, and "⋯" for the rest (Link, the other
 * colours, Define). The reader and the editor use this one component so the order is the same in both.
 * The caller floats it and keeps the selection alive: pressing a button must not clear what it acts on.
 */
export function SelectionMenu({ actions, extras = [], ariaLabel, side = "above", children }: SelectionMenuProps) {
  const [more, setMore] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!more) return;
    return onOutsidePress((target) => Boolean(moreRef.current?.contains(target)), () => setMore(false));
  }, [more]);
  const { bar, overflow } = arrangeActions(actions);
  const hasMore = overflow.length > 0 || extras.length > 0;
  /** A choice from "⋯" closes the list, so what it opens (a card, a submenu) is not covered by it. */
  const choose = (select: () => void) => {
    setMore(false);
    select();
  };

  return (
    <div className="sel-menu" role="toolbar" aria-label={ariaLabel} data-side={side} data-tile="selection-menu">
      {bar.map((action) => (
        <button
          key={action.id}
          type="button"
          className={action.on ? "on" : undefined}
          disabled={action.disabled}
          data-tip={action.disabled ? action.reason : undefined}
          onClick={action.onSelect}
        >
          {action.glyph} {action.label}
        </button>
      ))}
      {hasMore && (
        <div ref={moreRef} className="sel-more-wrap">
          <button type="button" className="more" aria-label="More" aria-haspopup="menu" aria-expanded={more} onClick={() => setMore((open) => !open)}>
            ⋯
          </button>
          {more && (
            <div ref={leaveMotion} className="sel-more" role="menu" aria-label="More for the selection">
              {overflow.map((action) => (
                <MenuRow key={action.id} glyph={action.glyph} onClick={() => choose(action.onSelect)}>
                  {action.label}
                </MenuRow>
              ))}
              {extras.map((extra) => (
                <MenuRow key={extra.id} icon={extra.icon} glyph={extra.glyph} swatch={extra.swatch} note={extra.expanded === undefined || extra.glyph ? undefined : "▸"} aria-expanded={extra.expanded} onClick={() => choose(extra.onSelect)}>
                  {extra.label}
                </MenuRow>
              ))}
            </div>
          )}
        </div>
      )}
      {children}
    </div>
  );
}
