import { canMove, playMove } from "./memoryFollow";
import { motionIsReduced } from "./motion";

/**
 * Charts grow and struct fields slide into place the first time a reader scrolls to them. Only figures still below the
 * screen wait: one already in view is left as the server drew it, and nothing waits when motion is reduced.
 */
export function playFigureEntrances(root: HTMLElement): () => void {
  if (motionIsReduced()) return () => undefined;
  const waiting = [...root.querySelectorAll<HTMLElement>("figure.chart, figure.memory")].filter(
    (figure) => figure.getBoundingClientRect().top > window.innerHeight,
  );
  const show = (figure: HTMLElement) => {
    figure.removeAttribute("data-waiting");
    if (canMove(figure)) playMove(figure);
  };
  const observer = new IntersectionObserver(
    (entries) =>
      entries.forEach(({ isIntersecting, target }) => {
        if (!isIntersecting) return;
        observer.unobserve(target);
        show(target as HTMLElement);
      }),
    // A figure taller than a phone's screen never shows half of itself, so the line it must cross is on the screen.
    { rootMargin: "0px 0px -35% 0px" },
  );
  waiting.forEach((figure) => {
    figure.setAttribute("data-waiting", "");
    observer.observe(figure);
  });
  return () => {
    observer.disconnect();
    waiting.forEach((figure) => figure.removeAttribute("data-waiting"));
  };
}
