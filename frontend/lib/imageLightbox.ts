import { openLayer } from "./layerHistory";
import { leaveMotion } from "./leaveMotion";
import { MIN_ZOOM, clampZoom, pictureCaption, pinchZoom, stepPicture } from "./lightboxMath";
import { motionIsReduced, motionScale } from "./motion";
import { DURATION_MS, EASING } from "./motionTokens";
import { SWIPE_MIN_DISTANCE_PX } from "./swipe";

const ZOOM_KEY_STEP = 0.5;
const DOUBLE_TAP_ZOOM = 2.5;

type Picture = { src: string; alt: string; caption: string };

function pictureOf(img: HTMLImageElement): Picture {
  return { src: img.currentSrc || img.src, alt: img.alt, caption: pictureCaption(img.closest("figure")?.querySelector("figcaption")?.textContent, img.alt) };
}

function button(label: string, glyph: string, className: string): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  el.className = `nav ${className}`;
  el.setAttribute("aria-label", label);
  el.textContent = glyph;
  return el;
}

/** The viewer's picture grows from where the pressed one sits on the page (M164). */
function growFrom(shown: HTMLImageElement, source: HTMLImageElement) {
  if (motionIsReduced() || typeof shown.animate !== "function") return;
  const from = source.getBoundingClientRect();
  shown
    .decode()
    .then(() => {
      const to = shown.getBoundingClientRect();
      if (!from.width || !to.width) return;
      const x = from.x + from.width / 2 - (to.x + to.width / 2);
      const y = from.y + from.height / 2 - (to.y + to.height / 2);
      shown.animate([{ transform: `translate(${x}px, ${y}px) scale(${from.width / to.width})` }, { transform: "none" }], {
        duration: DURATION_MS.slow * motionScale(),
        easing: EASING.standard,
      });
    })
    // A picture that can't be decoded is simply shown.
    .catch(() => {});
}

/**
 * Opens the article's pictures in a full-screen viewer: arrows or a sideways swipe move
 * between them, a pinch, the wheel, `+`/`-` or a double tap zoom, Esc closes and focus
 * returns to the picture that was opened. Built with DOM calls so a caption is never parsed as HTML.
 */
export function openImageLightbox(images: HTMLImageElement[], startAt: number) {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const pictures = images.map(pictureOf);
  let index = startAt;
  let zoom = MIN_ZOOM;
  let pan = { x: 0, y: 0 };

  const overlay = document.createElement("div");
  overlay.className = "lbx";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Image viewer");

  const stage = document.createElement("div");
  stage.className = "lb-stage";
  const image = document.createElement("img");
  image.draggable = false;
  image.className = "pic";
  stage.append(image);

  const caption = document.createElement("p");
  caption.className = "cap";
  const counter = document.createElement("span");
  counter.className = "n";
  const close = button("Close", "✕", "x");
  const previous = button("Previous image", "‹", "l");
  const next = button("Next image", "›", "r");
  const controls = pictures.length > 1 ? [close, previous, next] : [close];
  overlay.append(stage, caption, ...(pictures.length > 1 ? [counter] : []), ...controls);

  const paint = () => {
    image.style.transform = `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`;
    overlay.classList.toggle("zoomed", zoom > MIN_ZOOM);
  };
  const show = (to: number) => {
    index = to;
    zoom = MIN_ZOOM;
    pan = { x: 0, y: 0 };
    const picture = pictures[index];
    image.src = picture.src;
    image.alt = picture.alt;
    caption.textContent = picture.caption;
    caption.hidden = picture.caption === "";
    counter.textContent = `${index + 1} / ${pictures.length}`;
    paint();
  };
  const setZoom = (to: number) => {
    zoom = clampZoom(to);
    if (zoom === MIN_ZOOM) pan = { x: 0, y: 0 };
    paint();
  };
  const step = (by: 1 | -1) => show(stepPicture(index, by, pictures.length));
  const teardown = () => {
    // Closing releases the Back entry, which calls this again.
    if (!overlay.isConnected) return;
    const leave = leaveMotion(overlay);
    leave?.();
    overlay.remove();
    document.body.classList.remove("lightbox-open");
    document.removeEventListener("keydown", onKey, true);
    opener?.focus();
  };
  // Back closes the viewer (the layer calls `teardown`); the ✕, Esc and the backdrop pop the same entry.
  const layer = openLayer(teardown);
  const dismiss = () => {
    teardown();
    layer.release();
  };

  function onKey(e: KeyboardEvent) {
    if (e.key === "Escape") dismiss();
    else if (e.key === "ArrowRight" && pictures.length > 1) step(1);
    else if (e.key === "ArrowLeft" && pictures.length > 1) step(-1);
    else if (e.key === "+" || e.key === "=") setZoom(zoom + ZOOM_KEY_STEP);
    else if (e.key === "-") setZoom(zoom - ZOOM_KEY_STEP);
    else if (e.key === "Tab") {
      // Keep focus inside the viewer while it is open.
      const at = controls.indexOf(document.activeElement as HTMLButtonElement);
      const to = (at + (e.shiftKey ? -1 : 1) + controls.length) % controls.length;
      controls[to].focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  // Touch and mouse share pointer events: two pointers pinch, one drags (zoomed) or swipes (not zoomed).
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch: { gap: number; zoom: number } | null = null;
  let swipeFrom: { x: number; y: number } | null = null;
  const gap = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  stage.addEventListener("pointerdown", (e) => {
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) pinch = { gap: gap(), zoom };
    swipeFrom = pointers.size === 1 && zoom === MIN_ZOOM ? { x: e.clientX, y: e.clientY } : null;
  });
  stage.addEventListener("pointermove", (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinch) setZoom(pinchZoom(pinch.zoom, pinch.gap, gap()));
    else if (pointers.size === 1 && zoom > MIN_ZOOM) {
      pan = { x: pan.x + e.clientX - last.x, y: pan.y + e.clientY - last.y };
      paint();
    }
  });
  const release = (e: PointerEvent) => {
    const from = swipeFrom;
    pointers.delete(e.pointerId);
    pinch = null;
    swipeFrom = null;
    if (from && e.type === "pointerup" && pictures.length > 1) {
      const dx = e.clientX - from.x;
      if (Math.abs(dx) >= SWIPE_MIN_DISTANCE_PX && Math.abs(dx) > Math.abs(e.clientY - from.y) * 1.8) step(dx < 0 ? 1 : -1);
    }
  };
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);
  stage.addEventListener("dblclick", () => setZoom(zoom > MIN_ZOOM ? MIN_ZOOM : DOUBLE_TAP_ZOOM));
  stage.addEventListener("wheel", (e) => {
    e.preventDefault();
    setZoom(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
  }, { passive: false });
  // A click on the backdrop (not the picture or a control) closes.
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay || e.target === stage) dismiss();
  });
  close.addEventListener("click", dismiss);
  previous.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));

  document.body.append(overlay);
  document.body.classList.add("lightbox-open");
  document.addEventListener("keydown", onKey, true);
  show(index);
  growFrom(image, images[startAt]);
  close.focus();
}
