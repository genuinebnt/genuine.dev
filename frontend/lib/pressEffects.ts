import { motionIsReduced } from "./motion";

/** Elements that spread a ripple from the pointer when pressed (anneal's `installPressEffects`). */
export const RIPPLE_HOSTS = ".k-btn, .k-cta, .k-shine, [data-ripple]";

const RIPPLE_LIFETIME_MS = 650;

/** Where a ripple starts and how big it must be to cover the whole control from any press point. */
export function rippleGeometry(host: { left: number; top: number; width: number; height: number }, pointer: { x: number; y: number }) {
  const diameter = Math.max(host.width, host.height) * 2;
  return { diameter, left: pointer.x - host.left - diameter / 2, top: pointer.y - host.top - diameter / 2 };
}

/** Installs the press ripple for the whole document; returns the function that removes it. */
export function installPressEffects(): () => void {
  const onPointerDown = (event: PointerEvent) => {
    if (motionIsReduced()) return;
    const host = (event.target as HTMLElement | null)?.closest<HTMLElement>(RIPPLE_HOSTS);
    if (!host || (host as HTMLButtonElement).disabled) return;
    const { diameter, left, top } = rippleGeometry(host.getBoundingClientRect(), { x: event.clientX, y: event.clientY });
    const ripple = document.createElement("span");
    ripple.className = "fx-rip";
    ripple.style.cssText = `width:${diameter}px;height:${diameter}px;left:${left}px;top:${top}px`;
    host.classList.add("fx-host");
    host.appendChild(ripple);
    ripple.addEventListener("animationend", () => ripple.remove(), { once: true });
    setTimeout(() => ripple.remove(), RIPPLE_LIFETIME_MS);
  };
  document.addEventListener("pointerdown", onPointerDown);
  return () => document.removeEventListener("pointerdown", onPointerDown);
}
