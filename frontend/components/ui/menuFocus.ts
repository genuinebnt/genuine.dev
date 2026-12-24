import { useCallback, useRef, type KeyboardEvent, type MouseEvent } from "react";
import { moveMenuFocus } from "./menuKeyboard";

/** A menu's keys (the WAI-ARIA menu pattern): Up and Down go round its enabled items, Home and End jump to its ends, a letter to the next item starting with it. */
export function moveInMenu(event: KeyboardEvent<HTMLElement>) {
  if (moveMenuFocus(event, event.currentTarget, '[role^="menuitem"]')) event.stopPropagation();
}

/**
 * For menus under their own buttons. Opened from the keyboard, the new menu takes the focus on its first item; opened
 * with a pointer, the focus (and the text's selection) stays where it was. `Escape` puts it back on the button.
 */
export function useMenuFocus() {
  const byKeyboard = useRef(false);
  const button = useRef<HTMLElement | null>(null);
  /** Call from the button's click. */
  const opening = useCallback((event: MouseEvent<HTMLElement>) => {
    // A click made by Enter or Space counts no pointer presses.
    byKeyboard.current = event.detail === 0;
    button.current = event.currentTarget;
  }, []);
  /** The `ref` of the menu. */
  const takeFocus = useCallback((menu: HTMLElement | null) => {
    if (!menu || !byKeyboard.current) return;
    byKeyboard.current = false;
    menu.querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled)')?.focus();
  }, []);
  /** The menu's `onKeyDown`; Escape still bubbles to whatever closes the menu. */
  const onKeyDown = useCallback((event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") button.current?.focus();
    else moveInMenu(event);
  }, []);
  return { opening, takeFocus, onKeyDown };
}

/**
 * The `ref` of a menu that takes the place of the one its row was in. A row chosen with the keys goes and leaves the focus on nothing, so
 * the first row here has it; a pointer never took it from the text.
 */
export function takeLostFocus(menu: HTMLElement | null) {
  if (menu && document.activeElement === document.body) menu.querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled)')?.focus();
}
