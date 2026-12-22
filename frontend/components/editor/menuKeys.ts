import { useCallback, useRef, type KeyboardEvent, type MouseEvent } from "react";

/** A menu's keys (the WAI-ARIA menu pattern): Up and Down go round its enabled items, Home and End jump to its ends. */
export function moveInMenu(event: KeyboardEvent<HTMLElement>) {
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]:not(:disabled)')];
  if (items.length === 0) return;
  const at = items.indexOf(document.activeElement as HTMLElement);
  const last = items.length - 1;
  let next: number;
  if (event.key === "ArrowDown") next = at < last ? at + 1 : 0;
  else if (event.key === "ArrowUp") next = at > 0 ? at - 1 : last;
  else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = last;
  else return;
  event.preventDefault();
  event.stopPropagation();
  items[next].focus();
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
