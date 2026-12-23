import type { Costume } from "./costume";
import { windowSize } from "./page";
import { canvasOver, discard, type Clock } from "./stage";

/** Blows a festival's gust through the window behind ⌘K when a reader types one of its words: once each time ⌘K is opened. */
export function gusts({ words, lasts, draw }: NonNullable<Costume["gust"]>, time: Clock) {
  const blown = new WeakSet<Element>();
  const onInput = (event: Event) => {
    const field = event.target as HTMLInputElement;
    const behind = field.closest?.(".sp-veil")?.querySelector(":scope > .fest-behind");
    if (!behind || blown.has(behind) || !words.includes(field.value.trim().toLowerCase())) return;
    blown.add(behind);
    const { w, h } = windowSize();
    // Many small things on their way need no more than one pixel each.
    const { canvas, pen } = canvasOver({ x: 0, y: 0, w, h }, 1);
    behind.append(canvas);
    let since = 0;
    const frame = (_: number, elapsed: number) => {
      since += elapsed;
      pen.clearRect(0, 0, w, h);
      if (since < lasts && canvas.isConnected) return draw(pen, w, h, since / lasts);
      time.remove(frame);
      discard(canvas);
    };
    time.add(frame);
  };
  document.addEventListener("input", onInput);
  return () => document.removeEventListener("input", onInput);
}
