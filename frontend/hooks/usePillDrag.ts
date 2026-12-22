"use client";

import { useEffect, type RefObject } from "react";
import { HOLD_MS, isScroll, leftBar, startsDrag, tabAt } from "../lib/pillDrag";

/** The settle lasts `--dur` (180 ms); this is the longest the page waits for it. */
const SETTLE_MS = 260;
/** How long the bar tells its own thumb to stay put after a drop. */
const LANDED_MS = 700;

/**
 * Press-and-drag on a nav bar (M109), one behaviour for every bar that has a current tab. The tab under the press
 * lifts as a solid pill, follows the pointer, and letting go on a tab clicks it, so a drop and a tap go through the same
 * link and the same questions (unsaved changes); dragging off the bar or pressing Escape springs it back.
 *
 * `host` must be a positioned element; `itemSelector` matches its tabs. `skipWhen` is a media query under which the bar
 * scrolls sideways instead (a phone's sub-tabs), so a sideways press is left to the browser.
 */
export function usePillDrag(host: RefObject<HTMLElement | null>, itemSelector: string, skipWhen?: string) {
  useEffect(() => {
    const bar = host.current;
    if (!bar) return;

    let press: { id: number; x: number; y: number; at: number; item: HTMLElement } | null = null;
    let ghost: HTMLElement | null = null;
    let hold = 0;
    let moved = false;

    const items = () => Array.from(bar.querySelectorAll<HTMLElement>(itemSelector)).filter((item) => !item.classList.contains("ovf"));
    const rel = (rect: DOMRect) => ({ left: rect.left - bar.getBoundingClientRect().left + bar.scrollLeft, top: rect.top - bar.getBoundingClientRect().top, width: rect.width, height: rect.height });

    const place = (x: number, lifted: boolean) => {
      if (!ghost || !press) return;
      ghost.style.transition = "none";
      ghost.style.transform = `translateX(${x}px) scale(${lifted ? 1.08 : 1})`;
    };

    const begin = () => {
      if (!press || ghost) return;
      const at = rel(press.item.getBoundingClientRect());
      ghost = document.createElement("span");
      ghost.className = "pd-ghost";
      ghost.setAttribute("aria-hidden", "true");
      ghost.style.cssText = `top:${at.top}px;height:${at.height}px;width:${at.width}px;left:0;`;
      ghost.style.setProperty("--c", getComputedStyle(press.item).getPropertyValue("--c") || "var(--acc)");
      bar.append(ghost);
      bar.classList.add("pd-active");
      bar.setPointerCapture?.(press.id);
      place(at.left, true);
      moved = true;
    };

    const finish = (pick: boolean, x: number, y: number) => {
      window.clearTimeout(hold);
      const done = press;
      press = null;
      if (!ghost || !done) return;
      const spans = items().map((item) => rel(item.getBoundingClientRect())).map((box) => ({ left: box.left, right: box.left + box.width }));
      const list = items();
      const barBox = bar.getBoundingClientRect();
      const target = !pick || leftBar(y, barBox) ? done.item : list[tabAt(spans, x - barBox.left + bar.scrollLeft)];
      const box = rel(target.getBoundingClientRect());
      const settled = ghost;
      // The pill lands by transform alone (position and a horizontal stretch to the target's width), so the settle is
      // composited and never reflows. The page then changes once it has landed: navigating mid-flight made the main
      // thread drop frames from the very animation that was meant to carry the eye to the new page.
      const startWidth = settled.offsetWidth || box.width;
      settled.style.transition = "transform var(--dur) var(--ease)";
      settled.style.transform = `translateX(${box.left + box.width / 2 - startWidth / 2}px) scale(${box.width / startWidth}, 1)`;
      bar.classList.remove("pd-active");
      bar.querySelectorAll(".pd-hot").forEach((item) => item.classList.remove("pd-hot"));
      ghost = null;
      const arrive = target !== done.item || pick;
      let landed = false;
      const land = () => {
        if (landed) return;
        landed = true;
        settled.remove();
        if (!arrive) return;
        // The tabs' own thumb would otherwise slide again to the page it was just dropped on.
        bar.dataset.landed = "true";
        window.setTimeout(() => delete bar.dataset.landed, LANDED_MS);
        moved = false; // The browser may not have sent the drag's own click, and this one is meant.
        target.click();
      };
      settled.addEventListener("transitionend", land, { once: true });
      // A pill that doesn't move (dropped where it was lifted, or reduced motion) has no transition to end.
      window.setTimeout(land, SETTLE_MS);
    };

    const onDown = (event: PointerEvent) => {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      if (skipWhen && window.matchMedia(skipWhen).matches) return;
      const item = (event.target as HTMLElement).closest<HTMLElement>(itemSelector);
      if (!item || !bar.contains(item) || item.classList.contains("ovf")) return;
      press = { id: event.pointerId, x: event.clientX, y: event.clientY, at: performance.now(), item };
      moved = false;
      hold = window.setTimeout(begin, HOLD_MS);
    };

    const onMove = (event: PointerEvent) => {
      if (!press || event.pointerId !== press.id) return;
      const dx = event.clientX - press.x;
      const dy = event.clientY - press.y;
      if (!ghost) {
        if (isScroll({ dx, dy })) {
          window.clearTimeout(hold);
          press = null;
        } else if (startsDrag({ heldMs: performance.now() - press.at, dx, dy })) {
          window.clearTimeout(hold);
          begin();
        }
        return;
      }
      const barBox = bar.getBoundingClientRect();
      const list = items();
      const spans = list.map((item) => rel(item.getBoundingClientRect())).map((box) => ({ left: box.left, right: box.left + box.width }));
      const over = tabAt(spans, event.clientX - barBox.left + bar.scrollLeft);
      list.forEach((item, index) => item.classList.toggle("pd-hot", index === over && !leftBar(event.clientY, barBox)));
      const width = ghost.offsetWidth;
      place(Math.min(Math.max(0, event.clientX - barBox.left + bar.scrollLeft - width / 2), bar.scrollWidth - width), true);
    };

    const onUp = (event: PointerEvent) => {
      if (!press || event.pointerId !== press.id) return;
      if (ghost) finish(true, event.clientX, event.clientY);
      else {
        window.clearTimeout(hold);
        press = null;
      }
    };
    const onCancel = (event: PointerEvent) => {
      if (press && event.pointerId === press.id) finish(false, event.clientX, event.clientY);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && ghost && press) finish(false, 0, 0);
    };
    // The click that ends a drag belongs to the gesture, not to the link the finger lifted over.
    const onClick = (event: MouseEvent) => {
      if (moved) {
        event.preventDefault();
        event.stopPropagation();
        moved = false;
      }
    };

    // A link would start the browser's own drag-a-link gesture and cancel the pointer.
    const onNativeDrag = (event: DragEvent) => event.preventDefault();
    bar.addEventListener("dragstart", onNativeDrag);
    bar.addEventListener("pointerdown", onDown);
    bar.addEventListener("pointermove", onMove);
    bar.addEventListener("pointerup", onUp);
    bar.addEventListener("pointercancel", onCancel);
    bar.addEventListener("click", onClick, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(hold);
      ghost?.remove();
      bar.classList.remove("pd-active");
      bar.removeEventListener("dragstart", onNativeDrag);
      bar.removeEventListener("pointerdown", onDown);
      bar.removeEventListener("pointermove", onMove);
      bar.removeEventListener("pointerup", onUp);
      bar.removeEventListener("pointercancel", onCancel);
      bar.removeEventListener("click", onClick, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [host, itemSelector, skipWhen]);
}
