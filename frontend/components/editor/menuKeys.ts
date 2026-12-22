import type { KeyboardEvent } from "react";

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
