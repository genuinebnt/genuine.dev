/**
 * Grows a block into its popup: from where it sat on the page to where the popup is now. Time-based (the
 * browser's own animation clock), and only a fade for readers who ask for less motion.
 */
export function growFrom(popup: HTMLElement, from: DOMRect): void {
  const to = popup.getBoundingClientRect();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduce";
  const frames: Keyframe[] = reduced
    ? [{ opacity: 0 }, { opacity: 1 }]
    : [
        { transformOrigin: "0 0", transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` },
        { transformOrigin: "0 0", transform: "none" },
      ];
  popup.animate(frames, { duration: 300, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
}
