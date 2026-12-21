/**
 * Moves a block between its place on the page and its popup. `from` is where it was a moment ago and `popup` is
 * wherever it is now, so the same call grows the block into the popup and shrinks the popup back into the page.
 * Time-based (the browser's own animation clock), and only a fade for readers who ask for less motion. Resolves
 * when the motion has ended, so a caller can keep a scrim or a stacking order for exactly that long.
 */
export function moveFrom(popup: HTMLElement, from: DOMRect): Promise<unknown> {
  const to = popup.getBoundingClientRect();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduce";
  const frames: Keyframe[] = reduced
    ? [{ opacity: 0 }, { opacity: 1 }]
    : [
        { transformOrigin: "0 0", transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` },
        { transformOrigin: "0 0", transform: "none" },
      ];
  return popup.animate(frames, { duration: 300, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }).finished;
}
