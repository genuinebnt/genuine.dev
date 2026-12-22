"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { applyPanels, choosePanel, findPanel, panelInPlace, REVEAL_PANEL_EVENT, withPanelTransition, type Side } from "../../lib/panels";
import { roomWidth } from "../../lib/room";

type State = "shown" | "hidden" | "absent";
type States = Record<Side, State>;

const NONE: States = { left: "absent", right: "absent" };
const SIDES: Side[] = ["left", "right"];
const SHORTCUT: Record<Side, string> = { left: "⌘\\", right: "⌥⌘\\" };

/** What a press outside a panel open over the page leaves alone: the panel stays until the reader is back on the page or closes it. */
const PAGE = "main, footer";

function read(side: Side): State {
  const panel = findPanel(side);
  if (!panel) return "absent";
  return panel.dataset.over || panelInPlace(panel) ? "shown" : "hidden";
}

/** Takes a panel back out of the top layer, into the page. */
function drop(panel: HTMLElement) {
  if (panel.matches(":popover-open")) panel.hidePopover();
  panel.removeAttribute("popover");
  delete panel.dataset.over;
  delete panel.dataset.leaving;
  delete panel.dataset.still;
}

function lift(panel: HTMLElement, side: Side, still = false) {
  panel.setAttribute("popover", "manual");
  panel.dataset.over = side;
  if (still) panel.dataset.still = "";
  panel.showPopover();
}

/**
 * The two panel toggles at the right end of the header's second row, the same place on every page with a side panel.
 * Each icon shows what is on the screen now. A panel the layout has no room for (a narrow window, the assistant docked
 * beside the page) opens over the page and stays until it is closed: the icon, its ×, Escape or a press on the page.
 */
export function PanelToggles() {
  const pathname = usePathname();
  const [states, setStates] = useState<States>(NONE);
  const [over, setOver] = useState<{ side: Side; panel: HTMLElement } | null>(null);
  // The same value for the listeners, written wherever the state is.
  const open = useRef(over);

  const measure = useCallback(() => {
    setStates((was) => {
      const next = { left: read("left"), right: read("right") };
      return next.left === was.left && next.right === was.right ? was : next;
    });
  }, []);

  useLayoutEffect(() => {
    applyPanels(pathname);
    measure();
  }, [pathname, measure]);

  const close = useCallback(
    (at = open.current) => {
      if (!at) return;
      const { panel } = at;
      const done = () => {
        panel.removeEventListener("animationend", done);
        drop(panel);
        measure();
      };
      setOver(null);
      open.current = null;
      if (getComputedStyle(panel).animationName === "none") return done();
      panel.addEventListener("animationend", done);
      panel.dataset.leaving = "";
    },
    [measure],
  );

  // `soft` cross-fades the change; a key that goes on to use the panel needs it there at once.
  const show = useCallback(
    (side: Side, panel: HTMLElement, soft = true) => {
      if (open.current) close();
      // Try the choice before making it: where the layout can give the panel a column, it goes there.
      const root = document.documentElement;
      const name = side === "left" ? "panelLeft" : "panelRight";
      const was = root.dataset[name];
      root.dataset[name] = "on";
      const fits = panelInPlace(panel);
      if (was) root.dataset[name] = was;
      else delete root.dataset[name];
      if (fits) {
        const beside = () => {
          choosePanel(pathname, side, "on");
          measure();
        };
        if (soft) withPanelTransition(beside);
        else beside();
        return;
      }
      choosePanel(pathname, side, "on");
      lift(panel, side);
      setOver({ side, panel });
      open.current = { side, panel };
      measure();
    },
    [pathname, close, measure],
  );

  const toggle = useCallback(
    (side: Side) => {
      const panel = findPanel(side);
      if (!panel || document.documentElement.classList.contains("focus-mode")) return;
      if (open.current?.panel === panel) close();
      else if (panelInPlace(panel)) {
        withPanelTransition(() => {
          choosePanel(pathname, side, "off");
          measure();
        });
      } else show(side, panel);
    },
    [pathname, close, show, measure],
  );

  // Pages load their panels after the header, and the room for them changes with the window and the docked assistant.
  useEffect(() => {
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    // The room, not the body's box: a docked panel takes its column as padding inside it.
    let width = roomWidth();
    const resize = new ResizeObserver(() => {
      if (roomWidth() !== width) {
        width = roomWidth();
        const at = open.current;
        if (at) {
          drop(at.panel);
          // Still no column for it at the new width: it stays open over the page.
          if (panelInPlace(at.panel)) {
            setOver(null);
            open.current = null;
          } else lift(at.panel, at.side, true);
        }
      }
      later();
    });
    resize.observe(document.body);
    const content = new MutationObserver(later);
    content.observe(document.body, { childList: true, subtree: true });
    content.observe(document.documentElement, { attributes: true, attributeFilter: ["data-ag-dock", "data-panel-left", "data-panel-right", "class"] });
    // A panel that slides (the graph's drawer) is only where it will be once it has arrived.
    const arrived = (event: TransitionEvent) => {
      if ((event.target as Element).hasAttribute("data-panel")) later();
    };
    document.addEventListener("transitionend", arrived);
    later();
    return () => {
      document.removeEventListener("transitionend", arrived);
      cancelAnimationFrame(frame);
      resize.disconnect();
      content.disconnect();
    };
  }, [measure]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && open.current) {
        event.preventDefault();
        event.stopPropagation();
        close();
      } else if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.code === "Backslash") {
        event.preventDefault();
        toggle(event.altKey ? "right" : "left");
      }
    };
    const onPress = (event: PointerEvent) => {
      const at = open.current;
      const target = event.target as Element;
      if (at && !at.panel.contains(target) && target.closest(PAGE)) close();
    };
    // Following a link in the panel is leaving it.
    const onClick = (event: MouseEvent) => {
      const at = open.current;
      if (at && at.panel.contains(event.target as Node) && (event.target as Element).closest("a[href]")) close();
    };
    const onReveal = (event: Event) => {
      const panel = (event as CustomEvent<HTMLElement>).detail;
      show(panel.dataset.panel as Side, panel, false);
    };
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPress);
    document.addEventListener("click", onClick);
    window.addEventListener(REVEAL_PANEL_EVENT, onReveal);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPress);
      document.removeEventListener("click", onClick);
      window.removeEventListener(REVEAL_PANEL_EVENT, onReveal);
    };
  }, [close, toggle, show]);

  // Another page takes the panel with it.
  useEffect(
    () => () => {
      const at = open.current;
      if (at) drop(at.panel);
      open.current = null;
      setOver(null);
    },
    [pathname],
  );

  if (states.left === "absent" && states.right === "absent") return null;
  return (
    <div className="hd-panels k-lay" role="group" aria-label="Side panels">
      {SIDES.map((side) => {
        const state = states[side];
        const label = state === "absent" ? `No ${side} panel on this page` : `${state === "shown" ? "Hide" : "Show"} the ${side} panel`;
        return (
          <button
            key={side}
            type="button"
            className={state === "shown" ? "on" : ""}
            aria-label={label}
            aria-pressed={state === "shown"}
            aria-disabled={state === "absent" || undefined}
            data-tip={state === "absent" ? label : `${label} ${SHORTCUT[side]}`}
            onClick={() => toggle(side)}
          >
            <PanelGlyph side={side} />
          </button>
        );
      })}
      {over &&
        createPortal(
          <button type="button" className="panel-close" aria-label="Close the panel" onClick={() => close()}>
            ×
          </button>,
          over.panel,
        )}
    </div>
  );
}

/** A window with the named side marked; the fill shows while that panel is on the screen. */
function PanelGlyph({ side }: { side: Side }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <rect x="1.5" y="2.5" width="13" height="11" rx="2" />
      <rect className="fillp" x={side === "left" ? 2.5 : 9.5} y="3.5" width="4" height="9" rx="1" fill="currentColor" stroke="none" />
      <path d={side === "left" ? "M6.5 2.5v11" : "M9.5 2.5v11"} />
    </svg>
  );
}
