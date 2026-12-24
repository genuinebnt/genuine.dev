import { releaseVelocity, withSample, type DragSample } from "../flick";
import { shouldClose } from "../sheetPull";

export interface FilesSheet {
  show(open: boolean): void;
  dispose(): void;
}

/**
 * The list of files as a phone's sheet. It stays in its block's markup, where the block's own handlers and styles reach it, and is
 * shown in the browser's top layer: fixed to the screen whatever holds the block, over the bars.
 */
export function attachFilesSheet(figure: HTMLElement, onClose: () => void): FilesSheet {
  const layer = figure.querySelector<HTMLElement>(".cp-sheet");
  const sheet = layer?.querySelector<HTMLElement>(".sheet");
  const grip = sheet?.querySelector<HTMLElement>(".grab");
  if (!layer || !sheet || !grip) return { show: () => {}, dispose: () => {} };
  layer.setAttribute("popover", "manual");

  let pull: { pointer: number; from: number; samples: DragSample[] } | null = null;
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    grip.setPointerCapture(e.pointerId);
    pull = { pointer: e.pointerId, from: e.clientY, samples: [{ px: e.clientY, at: e.timeStamp }] };
    sheet.dataset.pulling = "";
  };
  const onMove = (e: PointerEvent) => {
    if (pull?.pointer !== e.pointerId) return;
    pull.samples = withSample(pull.samples, { px: e.clientY, at: e.timeStamp });
    sheet.style.transform = `translateY(${Math.max(0, e.clientY - pull.from)}px)`;
  };
  const onUp = (e: PointerEvent) => {
    if (pull?.pointer !== e.pointerId) return;
    const { from, samples } = pull;
    pull = null;
    // Back under the stylesheet, whose transition takes it to its place, or out if it closes.
    delete sheet.dataset.pulling;
    sheet.style.removeProperty("transform");
    if (e.type === "pointerup" && shouldClose(e.clientY - from, releaseVelocity(samples, e.timeStamp))) onClose();
  };
  grip.addEventListener("pointerdown", onDown);
  grip.addEventListener("pointermove", onMove);
  grip.addEventListener("pointerup", onUp);
  grip.addEventListener("pointercancel", onUp);

  return {
    show(open) {
      if (open === layer.matches(":popover-open")) return;
      if (open) layer.showPopover();
      else layer.hidePopover();
      // The page behind holds still.
      document.documentElement.classList.toggle("cp-files", open);
    },
    dispose() {
      if (layer.matches(":popover-open")) layer.hidePopover();
      layer.removeAttribute("popover");
      document.documentElement.classList.remove("cp-files");
      grip.removeEventListener("pointerdown", onDown);
      grip.removeEventListener("pointermove", onMove);
      grip.removeEventListener("pointerup", onUp);
      grip.removeEventListener("pointercancel", onUp);
    },
  };
}
