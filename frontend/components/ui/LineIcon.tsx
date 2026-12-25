import { MENU_ICONS, type MenuIconName } from "./menuIcons";

/** One of the site's line drawings as the whole of a small button. What it does is the button's label, never the drawing's. */
export default function LineIcon({ name, size = 16 }: { name: MenuIconName; size?: number }) {
  return (
    <svg className="k-ico" viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={DOTTED.has(name) ? 2.2 : 1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={MENU_ICONS[name]} />
    </svg>
  );
}

/** Drawn as dots, which a line's width leaves too faint to see. */
const DOTTED: ReadonlySet<MenuIconName> = new Set(["more", "moreDown", "grip"]);
