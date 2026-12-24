import { menuTarget } from "../../lib/menuKeys";

/** The words a menu item is known by: its name, without the icon before it or the hint after it. */
const labelOf = (item: HTMLElement) => (item.querySelector(":scope > span:not([aria-hidden]), :scope > b:not(.ic)")?.textContent || item.textContent || "").trim();

/**
 * Moves the focus among a menu's items for an arrow, Home, End or a typed letter, and says whether it used the key.
 * Keys typed into a field inside the menu are the field's own.
 */
export function moveMenuFocus(event: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; preventDefault: () => void }, menu: HTMLElement, selector = "button"): boolean {
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    const current = document.activeElement;
    if (current instanceof HTMLInputElement || current instanceof HTMLTextAreaElement) return false;
    const items = [...menu.querySelectorAll<HTMLElement>(selector)].filter((item) => !item.matches(":disabled") && item.getClientRects().length > 0);
    const at = menuTarget(event.key, items.indexOf(current as HTMLElement), items.map(labelOf));
    if (at === null) return false;
    event.preventDefault();
    items[at].focus();
    return true;
}

/** The keys of a menu that hangs from a button: those of `moveMenuFocus`, and Tab, which closes it. */
export function dropdownKey(event: Parameters<typeof moveMenuFocus>[0], menu: HTMLElement | null, close: () => void) {
    if (event.key === "Tab") {
        event.preventDefault();
        close();
    } else if (menu) moveMenuFocus(event, menu, "[role^=menuitem]");
}
