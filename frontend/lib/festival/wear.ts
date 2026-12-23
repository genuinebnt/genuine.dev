import { SCENE } from "./backdrop";
import type { Costume, MakeCostume, Part } from "./costume";
import { lookOf, type Look } from "./look";
import { headerParts, headlineEnd, holderOf, measureAir, measureFooter, pageParts, pageScroll, placeOf, type Found } from "./page";
import { Piece, canvasOver, clock, sharpness } from "./stage";

/** Under this width the headline takes the whole row and nothing can stand beside it: neither Home's scene nor its other corner. */
const SCENE_FITS = 900;
/** The scene fades in by itself over its first stretch, so the headline may reach this far into it. */
const SCENE_FADE = 40;
/** How far outside the window a drawing is made ready, in pixels. */
const READY_WITHIN = "320px 0px";
/** How much of a frame may go into making canvases. */
const MAKE_MS = 6;
/** Longer than any lift on the site, so a drawing follows its card all the way. */
const LIFT_MS = 500;
/** Changes that can move or resize a part; a colour that fades cannot. */
const MOVES = /transform|translate|scale|opacity|height|width|margin|padding|grid|inset|top/;

type Worn = { piece: Piece; part: Found; signature: string };
export type Hosts = { back: HTMLElement; front: HTMLElement };
export type Dressing = { stop: () => void };

/** The page's colour as numbers, whatever notation the theme wrote it in. */
function groundColour(): number[] {
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const pen = probe.getContext("2d", { willReadFrequently: true })!;
  pen.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  pen.fillRect(0, 0, 1, 1);
  return [...pen.getImageData(0, 0, 1, 1).data.slice(0, 3)];
}

/** Dresses the page that is showing, and keeps every drawing on its part while the page changes, until `stop`. */
export function wear(make: MakeCostume, { back, front }: Hosts, options: { light: boolean; home: boolean; moving: boolean; slowdown: number }): Dressing {
  const { home, moving } = options;
  const look: Look = lookOf(options.light, groundColour(), sharpness());
  const costume: Costume = make(look, moving);
  const time = clock(costume.period, options.slowdown);
  const root = document.documentElement;
  const worn = new Map<Element, Worn>();
  const pieces = new Map<Element, Piece>();
  /** Drawings waiting for their canvas. A few are made in each frame, so dressing a page never holds up a tap or a scroll. */
  const waiting = new Set<Piece>();
  let making = 0;
  const makeSome = () => {
    const until = performance.now() + MAKE_MS;
    for (const piece of waiting) {
      waiting.delete(piece);
      piece.setNear(true);
      if (performance.now() > until) break;
    }
    making = waiting.size ? requestAnimationFrame(makeSome) : 0;
  };
  const watcher = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const piece = pieces.get(entry.target);
        if (!piece) continue;
        if (entry.isIntersecting) waiting.add(piece);
        else {
          waiting.delete(piece);
          piece.setNear(false);
        }
      }
      making ||= requestAnimationFrame(makeSome);
    },
    { rootMargin: READY_WITHIN },
  );
  const put = (host: Element, drawing: ConstructorParameters<typeof Piece>[1]) => {
    const piece = new Piece(host, drawing, time, watcher, moving);
    pieces.set(piece.element, piece);
    return piece;
  };
  const drop = (piece: Piece) => {
    waiting.delete(piece);
    pieces.delete(piece.element);
    piece.remove();
  };

  if (costume.avatarMargin) root.style.setProperty("--fest-avatar", costume.avatarMargin);

  // ── Parts ──
  const holders = new WeakMap<Element, HTMLElement>();
  /** The layer inside a part of the page that does not scroll with it (a rail, the header). */
  const layerIn = (holder: HTMLElement) => {
    let layer = holders.get(holder);
    if (!layer?.isConnected) {
      layer = document.createElement("div");
      layer.className = "fest-layer";
      layer.ariaHidden = "true";
      holder.append(layer);
      holders.set(holder, layer);
      layers.add(layer);
    }
    return layer;
  };
  const layers = new Set<HTMLElement>();

  /** How far a card has been lifted, so its resting place can be told. */
  const liftOf = (element: Element) => {
    const { transform } = getComputedStyle(element);
    return transform === "none" ? { x: 0, y: 0 } : { x: new DOMMatrix(transform).m41, y: new DOMMatrix(transform).m42 };
  };

  const dressPart = (part: Found, sheetLeft: number, header: HTMLElement | null) => {
    const { element, box, place } = part;
    const signature = `${part.kind} ${box.w} ${box.h} ${box.r} ${part.share} ${element.textContent && part.kind === "numeral" ? element.textContent : ""}`;
    let wear = worn.get(element);
    if (wear && wear.signature !== signature) {
      drop(wear.piece);
      worn.delete(element);
      wear = undefined;
    }
    const holder = header ?? holderOf(element);
    if (holder === "leave") return;
    const layer = holder ? layerIn(holder) : front;
    if (!wear) {
      const drawing = costume.dress({ ...part, sheetX: place.left - sheetLeft } as Part);
      if (!drawing) return;
      wear = { piece: put(layer, drawing), part, signature };
      worn.set(element, wear);
    }
    const from = placeOf(layer);
    const lift = part.kind === "card" ? liftOf(element) : { x: 0, y: 0 };
    wear.piece.moveTo(place.left - from.left - lift.x, place.top - from.top - lift.y);
  };

  // ── The places of their own: Home's scene, the footer, the air ──
  let scene: { pieces: Piece[]; hung?: Piece; corner?: Piece; width: number } | null = null;
  const dressScene = (main: Element) => {
    const at = placeOf(main);
    const from = placeOf(back);
    if (scene && scene.width !== at.width) {
      [...scene.pieces, scene.hung, scene.corner].forEach((piece) => piece && drop(piece));
      scene = null;
    }
    if (!home || at.width < SCENE_FITS) return;
    if (!scene) {
      const area = { x: SCENE.left, y: 0, w: SCENE.width, h: SCENE.height };
      const made = costume.scene.map((layer) => put(back, { area, ...layer }));
      scene = { pieces: made, hung: costume.fromHeader && put(back, costume.fromHeader), corner: costume.corner && put(back, costume.corner), width: at.width };
    }
    const top = at.top - from.top;
    const sheetLeft = at.left - from.left + at.width - SCENE.sheet;
    // On a narrow window the scene reaches under the headline: there it begins where the words end.
    const covered = headlineEnd(main) - (at.left + at.width - SCENE.width);
    const mask = covered > SCENE_FADE ? `linear-gradient(to right, transparent ${Math.round(covered)}px, #000 ${Math.round(covered) + 160}px)` : "";
    scene.pieces.forEach((piece) => {
      piece.moveTo(sheetLeft, top);
      piece.element.style.maskImage = mask;
    });
    scene.hung?.moveTo(sheetLeft, top);
    scene.corner?.moveTo(at.left - from.left, top);
  };
  let foot: { pieces: Piece[]; signature: string } | null = null;
  const dressFooter = () => {
    const footer = document.querySelector("footer.ft2");
    const measured = footer && measureFooter(footer);
    const signature = JSON.stringify(measured, (_, v: unknown) => (typeof v === "number" ? Math.round(v) : v));
    if (foot && foot.signature !== signature) {
      foot.pieces.forEach(drop);
      foot = null;
    }
    if (!footer || !measured) return;
    foot ??= { pieces: costume.footer(measured).map((drawing) => put(front, drawing)), signature };
    const at = placeOf(footer);
    const from = placeOf(front);
    foot.pieces.forEach((piece) => piece.moveTo(at.left - from.left, at.top - from.top));
  };
  let air: { size: string; stop: () => void } | null = null;
  let airPlace: ReturnType<typeof measureAir> | null = null;
  const dressAir = (main: Element) => {
    // With the motion off nothing may hang in the air, so there is nothing to draw.
    if (!moving) return;
    airPlace = measureAir(main, home);
    const size = `${airPlace.w} ${airPlace.h}`;
    if (air?.size === size) return;
    air?.stop();
    const { canvas, pen } = canvasOver({ x: 0, y: 0, w: airPlace.w, h: airPlace.h }, 1);
    canvas.className = "fest-air";
    back.append(canvas);
    const frame = (t: number) => {
      if (!airPlace) return;
      pen.clearRect(0, 0, airPlace.w, airPlace.h);
      costume.air(pen, t, airPlace);
    };
    time.add(frame);
    air = {
      size,
      stop: () => {
        time.remove(frame);
        canvas.remove();
      },
    };
  };

  // ── Keeping up with the page ──
  let queued = 0;
  const dress = () => {
    queued = 0;
    const main = document.getElementById("main");
    if (!main) return;
    dressScene(main);
    dressFooter();
    dressAir(main);
    const at = placeOf(main);
    const sheetLeft = at.left + at.width - SCENE.sheet;
    const parts = pageParts();
    for (const part of parts) dressPart(part, sheetLeft, null);
    const header = document.querySelector<HTMLElement>(".hdr");
    const bars = header ? headerParts(header) : [];
    if (header) for (const part of bars) dressPart(part, sheetLeft, header);
    const present = new Set<Element>([...parts, ...bars].map((part) => part.element));
    for (const [element, { piece }] of worn)
      if (!present.has(element)) {
        drop(piece);
        worn.delete(element);
      }
    root.dataset.festivalReady = "";
  };
  const queue = () => {
    queued ||= requestAnimationFrame(dress);
  };
  const settled = (event: Event) => {
    if (event instanceof TransitionEvent && !MOVES.test(event.propertyName)) return;
    if ((event.target as Element).closest?.(".fest-layer, .fest-front, .fest-back")) return;
    queue();
  };

  const sizes = new ResizeObserver(queue);
  sizes.observe(document.body);
  const main = document.getElementById("main");
  if (main) sizes.observe(main);
  const content = new MutationObserver((changes) => {
    if (changes.some(({ target }) => !(target as Element).closest?.(".fest-layer"))) queue();
  });
  if (main) content.observe(main, { childList: true, subtree: true });
  const header = document.querySelector(".hdr");
  if (header) content.observe(header, { childList: true, subtree: true });
  document.addEventListener("animationend", settled, true);
  document.addEventListener("transitionend", settled, true);
  void document.fonts?.ready.then(queue);

  // ── Pointing at a card ──
  let pointed: Worn | null = null;
  const follow = (wear: Worn) => {
    const until = performance.now() + LIFT_MS;
    const step = () => {
      const { x, y } = liftOf(wear.part.element);
      wear.piece.element.style.transform = x || y ? `translate(${x}px, ${y}px)` : "";
      if (performance.now() < until) requestAnimationFrame(step);
    };
    step();
  };
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    let element = event.target as Element | null;
    while (element && worn.get(element)?.part.kind !== "card") element = element.parentElement;
    const next = element?.matches("a, button, :has(> a)") ? (worn.get(element) ?? null) : null;
    if (next === pointed) return;
    for (const [wear, on] of [[pointed, false], [next, true]] as const) {
      if (!wear) continue;
      wear.piece.point(on);
      follow(wear);
    }
    pointed = next;
  };
  document.addEventListener("pointerover", onPointer, { passive: true });
  dress();

  return {
    stop() {
      document.removeEventListener("pointerover", onPointer);
      document.removeEventListener("animationend", settled, true);
      document.removeEventListener("transitionend", settled, true);
      sizes.disconnect();
      content.disconnect();
      watcher.disconnect();
      cancelAnimationFrame(queued);
      cancelAnimationFrame(making);
      time.stop();
      air?.stop();
      [...pieces.values()].forEach(drop);
      layers.forEach((layer) => layer.remove());
      root.style.removeProperty("--fest-avatar");
      delete root.dataset.festivalReady;
    },
  };
}
