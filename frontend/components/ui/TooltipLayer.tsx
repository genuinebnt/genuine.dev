"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { placeTip, type TipPlacement } from "@/lib/select";

const SHOW_AFTER_MS = 400;
const TIP_ID = "k-tip";

/**
 * The site's one tooltip, replacing the browser's `title` bubble. Any element with `data-tip="…"` gets it
 * on hover or keyboard focus. Delegated from the document, so nothing has to mount per element. Touch
 * has no hover, so it is skipped there.
 */
export function TooltipLayer() {
  const [shown, setShown] = useState<{ target: HTMLElement; text: string } | null>(null);
  const [placement, setPlacement] = useState<TipPlacement | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let timer = 0;
    let current: HTMLElement | null = null;
    const hide = () => {
      window.clearTimeout(timer);
      current?.removeAttribute("aria-describedby");
      current = null;
      setShown(null);
    };
    const show = (target: HTMLElement, delay: number) => {
      const text = target.dataset.tip;
      if (!text || target === current) return;
      hide();
      current = target;
      timer = window.setTimeout(() => {
        target.setAttribute("aria-describedby", TIP_ID);
        setShown({ target, text });
      }, delay);
    };
    const tipTarget = (event: Event) => (event.target instanceof Element ? event.target.closest<HTMLElement>("[data-tip]") : null);
    const onOver = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const target = tipTarget(event);
      if (target) show(target, SHOW_AFTER_MS);
      else hide();
    };
    const onFocus = (event: FocusEvent) => {
      const target = tipTarget(event);
      if (target && target.matches(":focus-visible")) show(target, 0);
    };
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerdown", hide);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", hide);
    document.addEventListener("keydown", hide);
    window.addEventListener("scroll", hide, true);
    return () => {
      hide();
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerdown", hide);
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
  return createPortal(
    <div
      ref={tipRef}
      id={TIP_ID}
      role="tooltip"
      className="k-tip"
      style={{ top: placement?.top ?? 0, left: placement?.left ?? 0, visibility: placement ? "visible" : "hidden" }}
    >
      {shown.text}
    </div>,
    document.body,
  );
}
