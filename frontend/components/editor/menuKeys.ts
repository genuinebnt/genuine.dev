import type { KeyboardEvent } from "react";
import { moveMenuFocus } from "../ui/menuKeyboard";

/** A menu's keys (the WAI-ARIA menu pattern): Up and Down go round its enabled items, Home and End jump to its ends, a letter to the next item starting with it. */
export function moveInMenu(event: KeyboardEvent<HTMLElement>) {
  if (moveMenuFocus(event, event.currentTarget, '[role^="menuitem"]')) event.stopPropagation();
}
