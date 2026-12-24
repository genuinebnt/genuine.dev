import { pinchView, zoomAround, type CameraView, type Point } from "./graphCamera";
import { openLayer } from "./layerHistory";
import { leaveMotion } from "./leaveMotion";
import { MIN_ZOOM, clampPan, clampZoom, liesOnItsSide, pictureCaption, readableZoom, stepPicture, type Size } from "./lightboxMath";
import { lineIcon } from "./lineIcon";
import { motionIsReduced, motionScale } from "./motion";
import { DURATION_MS, EASING } from "./motionTokens";
import { PHONE_QUERY } from "./phone";
import type { MenuIconName } from "../components/ui/menuIcons";

const ZOOM_KEY_STEP = 0.5;
const DOUBLE_TAP_ZOOM = 2.5;
/** How far a finger must travel sideways before it asks for the next picture. */
const SWIPE_MIN_DISTANCE_PX = 72;
/** How far past its own size a drawing is enlarged to fill a big screen; beyond this its lettering looks like a poster. */
const DRAWING_MAX_SCALE = 2.5;

type Picture = {
  draw: () => HTMLImageElement | SVGSVGElement;
  caption: string;
  /** Set for a drawing, whose lettering has to be readable as it opens; a photo opens whole. */
  natural?: Size;
  /** How wide the page draws it. */
  onPage?: number;
  /** The class its styles are written against in the article. */
  dress?: string;
};

function pictureOf(img: HTMLImageElement): Picture {
  return {
    draw: () => {
      const picture = document.createElement("img");
      picture.src = img.currentSrc || img.src;
      picture.alt = img.alt;
      picture.draggable = false;
      return picture;
    },
    caption: pictureCaption(img.closest("figure")?.querySelector("figcaption")?.textContent, img.alt),
  };
}

function drawingOf(svg: SVGSVGElement, caption: string): Picture {
  const box = svg.viewBox.baseVal;
  const natural = box && box.width > 0 ? { width: box.width, height: box.height } : { width: svg.clientWidth, height: svg.clientHeight };
  return {
    draw: () => {
      const copy = svg.cloneNode(true) as SVGSVGElement;
      copy.removeAttribute("style");
      copy.setAttribute("width", String(natural.width));
      copy.setAttribute("height", String(natural.height));
      copy.style.setProperty("--draw-w", `${natural.width * DRAWING_MAX_SCALE}px`);
      copy.style.setProperty("--draw-ratio", String(natural.width / natural.height));
      return copy;
    },
    caption,
    natural,
    onPage: svg.getBoundingClientRect().width,
    dress: svg.closest(".mermaid-wrap") ? "mermaid-wrap" : undefined,
  };
}

export type Drawing = { svg: SVGSVGElement; caption: string };

/**
 * Opens a diagram large, starting at its top left corner where it has to be zoomed to be read. Several drawings are the steps of
 * one player: the viewer steps through them and `onShow` keeps the player on the page at the same step.
 */
export const openDrawings = (drawings: Drawing[], startAt: number, onShow?: (index: number) => void) =>
  openViewer(drawings.map(({ svg, caption }) => drawingOf(svg, caption)), startAt, { noun: "step", onShow });

export const openImageLightbox = (images: HTMLImageElement[], startAt: number) =>
  openViewer(images.map(pictureOf), startAt, { noun: "image", source: images[startAt] });

function button(label: string, icon: MenuIconName, className: string): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  el.className = `nav ${className}`;
  el.setAttribute("aria-label", label);
  el.append(lineIcon(icon, 20));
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
 * Shows pictures in a full-screen viewer: arrows or a sideways swipe move
 * between them, a pinch, the wheel, `+`/`-` or a double tap zoom, Esc closes and focus
 * returns to the picture that was opened. Built with DOM calls so a caption is never parsed as HTML.
 */
function openViewer(
  pictures: Picture[],
  startAt: number,
  { noun, source, onShow }: { noun: "image" | "step"; source?: HTMLImageElement; onShow?: (index: number) => void },
) {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  let index = startAt;
  let zoom = MIN_ZOOM;
  let pan = { x: 0, y: 0 };

  const overlay = document.createElement("div");
  overlay.className = "lbx";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", noun === "image" ? "Image viewer" : "Diagram viewer");

  const stage = document.createElement("div");
  stage.className = "lb-stage";
  let view = pictures[startAt].draw();

  const caption = document.createElement("p");
  caption.className = "cap";
  const counter = document.createElement("span");
  counter.className = "n";
  const close = button("Close", "close", "x");
  const previous = button(`Previous ${noun}`, "previous", "l");
  const next = button(`Next ${noun}`, "next", "r");
  const controls = pictures.length > 1 ? [close, previous, next] : [close];
  overlay.append(stage, caption, ...(pictures.length > 1 ? [counter] : []), ...controls);

  let fitted: Size = { width: 0, height: 0 };
  // The steps of a player are drawn at one size, and only the one on show has a size on the page.
  const onPage = Math.max(0, ...pictures.map((picture) => picture.onPage ?? 0));

  /** Set while the viewer lies on its side (`.turned`): its left is then the screen's top. */
  let turned = false;
  const lay = () => {
    const { natural } = pictures[index];
    turned = natural !== undefined && window.matchMedia(PHONE_QUERY).matches && liesOnItsSide(natural, { width: window.innerWidth, height: window.innerHeight });
    overlay.classList.toggle("turned", turned);
  };
  /** A point and a box of the screen, as the viewer sees them. */
  const seen = ({ x, y }: Point): Point => (turned ? { x: y, y: window.innerWidth - x } : { x, y });
  const boxOf = (element: Element) => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    return turned
      ? { left: top, right: bottom, top: window.innerWidth - right, bottom: window.innerWidth - left }
      : { left, top, right, bottom };
  };

  const paint = () => {
    pan = clampPan(pan, zoom, fitted, { width: stage.clientWidth, height: stage.clientHeight });
    view.style.transform = `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`;
    overlay.classList.toggle("zoomed", zoom > MIN_ZOOM);
  };
  /** The picture's size on screen before any zoom; `getBoundingClientRect` would include it. */
  const measure = () => {
    const style = getComputedStyle(view);
    fitted = { width: Number.parseFloat(style.width) || 0, height: Number.parseFloat(style.height) || 0 };
  };
  const show = (to: number) => {
    index = to;
    // Before drawing: a step's arrowheads are looked up in the page's own copy, which only draws them while that step is on show.
    onShow?.(index);
    const picture = pictures[index];
    view = picture.draw();
    view.classList.add("pic");
    stage.className = `lb-stage${picture.natural ? " drawing" : ""}${picture.dress ? ` ${picture.dress}` : ""}`;
    stage.replaceChildren(view);
    caption.textContent = picture.caption;
    caption.hidden = picture.caption === "";
    lay();
    counter.textContent = `${index + 1} / ${pictures.length}`;
    zoom = MIN_ZOOM;
    pan = { x: 0, y: 0 };
    measure();
    if (picture.natural) {
      zoom = readableZoom(picture.natural, fitted, onPage);
      // Reading starts at the top left: `clampPan` stops this at the drawing's corner.
      pan = { x: Infinity, y: Infinity };
    }
    paint();
    if (view instanceof HTMLImageElement) view.addEventListener("load", measure, { once: true });
  };
  const camera = (): CameraView => ({ k: zoom, ...pan });
  const look = ({ k, x, y }: CameraView) => {
    zoom = k;
    // `clampPan` brings a picture that is all in view back to the middle.
    pan = { x, y };
    paint();
  };
  /** A point of the screen as the camera has it: from where the middle of the picture is when nothing has moved it. */
  const fromMiddle = (at: Point): Point => {
    const { left, top, right, bottom } = boxOf(stage);
    const { x, y } = seen(at);
    return { x: x - (left + right) / 2, y: y - (top + bottom) / 2 };
  };
  /** Zooms around a point of the screen, or around the middle for the keys, which point at nothing. */
  const zoomTo = (to: number, at?: Point) => look(zoomAround(camera(), to / zoom, at ? fromMiddle(at) : { x: 0, y: 0 }, clampZoom));
  const step = (by: 1 | -1) => show(stepPicture(index, by, pictures.length));
  const teardown = () => {
    // Closing releases the Back entry, which calls this again.
    if (!overlay.isConnected) return;
    const leave = leaveMotion(overlay);
    leave?.();
    overlay.remove();
    document.body.classList.remove("lightbox-open");
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("resize", refit);
    opener?.focus({ preventScroll: true });
  };
  // Back closes the viewer (the layer calls `teardown`); the ✕, Esc and the backdrop pop the same entry.
  const layer = openLayer(teardown);
  const dismiss = () => {
    teardown();
    layer.release();
  };

  // Turning the phone changes how the picture fits: its zoom stays, and its edges are found again. A drawing that lay on its side is
  // upright now, and starts over at the size it is read at.
  function refit() {
    const wasTurned = turned;
    lay();
    if (turned !== wasTurned) return show(index);
    measure();
    paint();
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === "Escape") dismiss();
    else if (e.key === "ArrowRight" && pictures.length > 1) step(1);
    else if (e.key === "ArrowLeft" && pictures.length > 1) step(-1);
    else if (e.key === "+" || e.key === "=") zoomTo(zoom + ZOOM_KEY_STEP);
    else if (e.key === "-") zoomTo(zoom - ZOOM_KEY_STEP);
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
  const pointers = new Map<number, Point>();
  let pinch: { view: CameraView; from: readonly [Point, Point] } | null = null;
  let swipeFrom: Point | null = null;
  let dragged = false;
  const twoFingers = (): readonly [Point, Point] | null => {
    if (pointers.size !== 2) return null;
    const [a, b] = [...pointers.values()].map(fromMiddle);
    return [a, b];
  };
  /** Two fingers hold the picture from where it is now. Also when one of three was lifted. */
  const hold = () => {
    const held = twoFingers();
    pinch = held && { view: camera(), from: held };
  };
  stage.addEventListener("pointerdown", (e) => {
    stage.setPointerCapture(e.pointerId);
    if (pointers.size === 0) dragged = false;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    hold();
    swipeFrom = pointers.size === 1 && zoom === MIN_ZOOM ? { x: e.clientX, y: e.clientY } : null;
  });
  stage.addEventListener("pointermove", (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const fingers = twoFingers();
    if (pinch && fingers) {
      dragged = true;
      look(pinchView(pinch.view, pinch.from, fingers, clampZoom));
    } else if (pointers.size === 1 && zoom > MIN_ZOOM) {
      dragged = true;
      const [from, to] = [seen(last), seen({ x: e.clientX, y: e.clientY })];
      pan = { x: pan.x + to.x - from.x, y: pan.y + to.y - from.y };
      paint();
    }
  });
  const release = (e: PointerEvent) => {
    const from = swipeFrom;
    pointers.delete(e.pointerId);
    hold();
    swipeFrom = null;
    if (from && e.type === "pointerup" && pictures.length > 1) {
      const [began, ended] = [seen(from), seen({ x: e.clientX, y: e.clientY })];
      const dx = ended.x - began.x;
      if (Math.abs(dx) >= SWIPE_MIN_DISTANCE_PX && Math.abs(dx) > Math.abs(ended.y - began.y) * 1.8) step(dx < 0 ? 1 : -1);
    }
  };
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);
  stage.addEventListener("dblclick", (e) => zoomTo(zoom > MIN_ZOOM ? MIN_ZOOM : DOUBLE_TAP_ZOOM, { x: e.clientX, y: e.clientY }));
  stage.addEventListener("wheel", (e) => {
    e.preventDefault();
    zoomTo(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), { x: e.clientX, y: e.clientY });
  }, { passive: false });
  // A click on the backdrop (not the picture or a control) closes. The stage captures the pointer, so the click names the stage
  // wherever it lands, and the picture is told apart by where it is.
  overlay.addEventListener("click", (e) => {
    if (dragged || (e.target !== overlay && e.target !== stage)) return;
    // Only what the stage shows of a zoomed picture counts; the rest of it lies unseen under the caption and the bars.
    const [at, room, press] = [boxOf(view), boxOf(stage), seen({ x: e.clientX, y: e.clientY })];
    const onPicture =
      press.x >= Math.max(at.left, room.left) && press.x <= Math.min(at.right, room.right) &&
      press.y >= Math.max(at.top, room.top) && press.y <= Math.min(at.bottom, room.bottom);
    if (onPicture) return;
    dismiss();
  });
  close.addEventListener("click", dismiss);
  previous.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));

  document.body.append(overlay);
  document.body.classList.add("lightbox-open");
  document.addEventListener("keydown", onKey, true);
  window.addEventListener("resize", refit);
  show(index);
  // A drawing opens at its reading size, from its top left corner, so it has no single picture to grow out of.
  if (source && view instanceof HTMLImageElement) growFrom(view, source);
  close.focus();
}
