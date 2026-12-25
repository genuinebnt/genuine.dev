"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { writtenKeys } from "@/lib/keyNames";
import { placeTip, type TipPlacement } from "@/lib/select";

const SHOW_AFTER_MS = 400;
const TIP_ID = "k-tip";

/**
 * The site's one tooltip, replacing the browser's `title` bubble. Any element with `data-tip="…"` gets it
 * on hover or keyboard focus. Delegated from the document, so nothing has to mount per element. Touch
 * has no hover, so it is skipped there, except for a `data-tip-value`: a value to read (its first line), which a tap shows.
 * A `data-tip-state` says what its control is set to, so a press, by touch too, shows it again once its words have changed.
 */
export function TooltipLayer() {
  const [shown, setShown] = useState<{ target: HTMLElement; text: string; isValue: boolean } | null>(null);
  const [placement, setPlacement] = useState<TipPlacement | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let timer = 0;
    let current: HTMLElement | null = null;
    // Opened by a tap, it stays until the next one: some browsers move an imaginary mouse after a touch.
    let tapped = false;
    let byTouch = false;
    const changed = new MutationObserver(([change]) => {
      hide();
      show(change.target as HTMLElement, 0);
      tapped = byTouch;
    });
    const hide = () => {
      window.clearTimeout(timer);
      changed.disconnect();
      current?.removeAttribute("aria-describedby");
      current = null;
      tapped = false;
      setShown(null);
    };
    const show = (target: HTMLElement, delay: number) => {
      const words = target.dataset.tip;
      if (!words || target === current) return;
      const text = writtenKeys(words);
      hide();
      current = target;
      timer = window.setTimeout(() => {
        target.setAttribute("aria-describedby", TIP_ID);
        setShown({ target, text, isValue: target.dataset.tipValue !== undefined });
      }, delay);
    };
    const tipTarget = (event: Event) => (event.target instanceof Element ? event.target.closest<HTMLElement>("[data-tip]") : null);
    const onOver = (event: PointerEvent) => {
      if (event.pointerType === "touch" || tapped) return;
      const target = tipTarget(event);
      if (target) show(target, SHOW_AFTER_MS);
      else hide();
    };
    let pressed: HTMLElement | null = null;
    const onPress = () => {
      pressed = current;
      hide();
    };
    const onClick = (event: MouseEvent) => {
      const target = tipTarget(event);
      const touch = event instanceof PointerEvent && event.pointerType === "touch";
      if (target?.dataset.tipState !== undefined) {
        byTouch = touch;
        changed.observe(target, { attributes: true, attributeFilter: ["data-tip"] });
      }
      if (!touch) return;
      // A second tap on it puts the value away.
      if (target?.dataset.tipValue === undefined || target === pressed) return;
      show(target, 0);
      tapped = true;
    };
    const onFocus = (event: FocusEvent) => {
      const target = tipTarget(event);
      if (target && target.matches(":focus-visible")) show(target, 0);
    };
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerdown", onPress);
    document.addEventListener("click", onClick);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", hide);
    document.addEventListener("keydown", hide);
    window.addEventListener("scroll", hide, true);
    return () => {
      hide();
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerdown", onPress);
      document.removeEventListener("click", onClick);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("keydown", hide);
      window.removeEventListener("scroll", hide, true);
    };
  }, []);

  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (!shown || !tip) return setPlacement(null);
    const box = tip.getBoundingClientRect();
    setPlacement(
      placeTip({
        target: shown.target.getBoundingClientRect(),
        tip: { width: box.width, height: box.height },
        viewport: { width: window.innerWidth, height: window.innerHeight },
      }),
    );
  }, [shown]);

  if (!shown) return null;
  const [value, ...about] = shown.isValue ? shown.text.split("\n") : [];
  return createPortal(
    <div
      ref={tipRef}
      id={TIP_ID}
      role="tooltip"
      className="k-tip"
      style={{ top: placement?.top ?? 0, left: placement?.left ?? 0, visibility: placement ? "visible" : "hidden" }}
    >
      {shown.isValue ? (
        <>
          <b>{value}</b>
          {about.length > 0 && <span>{`\n${about.join("\n")}`}</span>}
        </>
      ) : (
        shown.text
      )}
    </div>,
    document.body,
  );
}
