import { readerChromeIsAway } from "../readerChrome";
import type { Place } from "../themeChoices";
import { ANSWERS, sceneOf, sparks, type Along } from "./alive";
import { SCENE } from "./backdrop";
import { onBoxes } from "./boxes";
import { PRESSABLE, dressed, drawnFor, fadedBelow, scaled, shared, type Area, type Found as HowFound, type Part } from "./costume";
import type { Icon } from "./icon";
import { lookOf, type ReaderLook } from "./look";
import type { MakeForPage } from "./ownPage";
import { BESIDE_TITLE, headlineEnd, layerOf, measureAir, measureFooter, partsHere, sceneStrip, showsError, type Found, type PageAir } from "./page";
import { placeOf, type PagePlace } from "./measure";
import { withSign } from "./sign";
import { Piece, canvasOver, clock, discard, sharpness } from "./stage";

/** Under this width the headline takes the whole row and nothing can stand beside it: neither Home's scene nor its other corner. */
const SCENE_FITS = 900;
/** How much of the sheet a phone's strip shows, from its right edge: the ground with what stands on it, and some sky. */
const STRIP_SHOWS = 600;
/** Where the ground in the strip begins to fade and where it is gone, on the sheet. A desktop has its tiles standing there. */
const STRIP_ENDS = [172, 208] as const;
/** The scene fades in by itself over its first stretch, so the headline may reach this far into it. */
const SCENE_FADE = 40;
/** How far outside the window a drawing is made ready, in pixels. */
const READY_WITHIN = "320px 0px";
/** How much of a frame may go into making canvases. */
const MAKE_MS = 6;
/** Longer than any lift on the site, so a drawing follows its card all the way. */
const LIFT_MS = 500;
/** Seconds between two pictures of what drifts in the margins. It moves less than a pixel in that time, and a reader stays on an article for long. */
const DRIFT_STEP = 1 / 32;
/** Changes that can move or resize a part; a colour that fades cannot. */
const MOVES = /transform|translate|scale|opacity|height|width|margin|padding|grid|inset|top/;

type Worn = { piece: Piece; part: Found; signature: string };
export type Hosts = { back: HTMLElement; front: HTMLElement };
/** Room a hat on the avatar takes from what stands beside it. */
const AVATAR_MARGIN = "--fest-avatar";
export type Dressing = {
  /** What the browser's tab wears, if anything. */
  icon: Icon | null;
  stop: () => void;
  /** Draws Home's scene again for another hour of the reader's day. The rest of the page stays as it is. */
  redrawScene: (reader: SceneReader) => void;
};
/** How far the story in Home's scene has come, and whether the reader found what is hidden in it. */
export type SceneStory = { along: Along; found: HowFound };
export type SceneReader = ReaderLook & SceneStory;

/** The page's colour as numbers, whatever notation the theme wrote it in. */
function groundColour(): number[] {
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const pen = probe.getContext("2d", { willReadFrequently: true })!;
  pen.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  pen.fillRect(0, 0, 1, 1);
  return [...pen.getImageData(0, 0, 1, 1).data.slice(0, 3)];
}

/**
 * `motion` is what the reader wants; the admin keeps still in any case, but for a sign that something is going on. `days` are the dates of a
 * festival whose day moves. `atOnce` is for a page that was dressed already and only changes its colours: what is in sight is drawn before
 * the next frame, because the new look opens as a circle over the old one and would show the page bare.
 */
type Options = ReaderLook & {
  /** The parts the owner switched off. */
  off: ReadonlySet<Place>;
  days?: readonly string[];
  /** Home's scene, on Home. `onFound` is told when the reader presses what is hidden in it. */
  home: (SceneStory & { onFound: () => void }) | null;
  admin: boolean;
  motion: boolean;
  slowdown: number;
  atOnce: boolean;
};

/** Dresses the page that is showing, and keeps every drawing on its part while the page changes, until `stop`. */
export function wear(make: MakeForPage, { back, front }: Hosts, options: Options): Dressing {
  const { admin, motion, off } = options;
  const home = off.has("home") ? null : options.home;
  const moving = motion && !admin;
  const ground = groundColour();
  const lookFor = (reader: ReaderLook) => lookOf(ground, sharpness(), reader);
  const costume = make(lookFor(options), moving);
  const drawingOn = (part: Part) => {
    const drawing = dressed(costume.parts, part);
    return part.kind === "lost" ? withSign(drawing, part, costume.sign) : drawing;
  };
  /** Home's scene for a reader. The hour may have changed since the rest of the page was dressed, so it is a costume of its own. */
  const sceneFor = (reader: SceneReader) => {
    const look = lookFor(reader);
    const own = make(look, moving);
    return { layers: sceneOf(own, look, reader, off), corner: drawnFor(own.corner), spot: own.secret.spot };
  };
  const ownDay = drawnFor(costume.day);
  const days = options.days ?? (ownDay ? [ownDay] : []);
  const time = clock(costume.period, options.slowdown);
  const root = document.documentElement;
  const worn = new Map<Element, Worn>();
  const pieces = new Map<Element, Piece>();
  /**
   * Drawings waiting for their canvas. A few are made in each frame, so dressing a page never holds up a tap or a scroll. What came into
   * sight last goes first: ⌘K opened over a page that is still being dressed is what the reader looks at.
   */
  let waiting = new Set<Piece>();
  let making = 0;
  /** The footer's, drawn when nothing else waits and kept: at the end of a fast scroll it would be seen bare before its canvas is there. */
  const ahead = new Set<Piece>();
  const makeSome = () => {
    const until = performance.now() + MAKE_MS;
    try {
      for (const piece of waiting) {
        waiting.delete(piece);
        piece.setNear(true);
        if (performance.now() > until) return;
      }
      for (const piece of ahead) {
        ahead.delete(piece);
        piece.keep();
        if (performance.now() > until) return;
      }
    } finally {
      // A drawing that fails is reported like any error, and the others still come.
      making = waiting.size || ahead.size ? requestAnimationFrame(makeSome) : 0;
    }
  };
  const watcher = new IntersectionObserver(
    (entries) => {
      const came: Piece[] = [];
      for (const entry of entries) {
        const piece = pieces.get(entry.target);
        if (!piece) continue;
        if (entry.isIntersecting) came.push(piece);
        else {
          waiting.delete(piece);
          piece.setNear(false);
        }
      }
      waiting = new Set([...came, ...waiting]);
      making ||= requestAnimationFrame(makeSome);
    },
    { rootMargin: READY_WITHIN },
  );
  const put = (host: Element, drawing: ConstructorParameters<typeof Piece>[1]) => {
    const piece = new Piece(host, drawing, time, watcher, moving || (motion && drawing.isSign === true));
    pieces.set(piece.element, piece);
    return piece;
  };
  const drop = (piece: Piece) => {
    waiting.delete(piece);
    ahead.delete(piece);
    pieces.delete(piece.element);
    piece.remove();
  };

  // ── Parts ──
  const undress = (element: Element, { piece }: Worn) => {
    drop(piece);
    worn.delete(element);
    element.removeAttribute("data-worn");
  };
  /**
   * Whether a part is only out of sight with the header or the bar at the bottom, which leave while a reader scrolls down. It keeps its
   * drawing, which the stylesheet fades with the bar: drawn afresh when the bar is back, it would come a moment after it at every page's end.
   */
  const isAway = (element: Element) => readerChromeIsAway() && element.closest(".hdr, .dock, .rdr-bar") !== null && element.checkVisibility();
  /** How far a card has been lifted, so its resting place can be told. */
  const liftOf = (element: Element) => {
    const { transform } = getComputedStyle(element);
    return transform === "none" ? { x: 0, y: 0 } : { x: new DOMMatrix(transform).m41, y: new DOMMatrix(transform).m42 };
  };

  /**
   * Puts every drawing on its part. All measuring comes before all placing: each measurement after a change makes the browser lay the
   * page out again, which on a long article with a drawing on every card held the page still for a second.
   */
  const dressParts = (found: Found[], sheetLeft: number) => {
    const layered = found.flatMap((part) => {
      const layer = layerOf(part) ?? front;
      return layer === "leave" ? [] : [{ part, layer, lift: part.kind === "card" ? liftOf(part.element) : { x: 0, y: 0 } }];
    });
    const origins = new Map([...new Set(layered.map(({ layer }) => layer))].map((layer) => [layer, placeOf(layer)]));
    const drawn = layered.map((at) => {
      const { element, box, share, rows, room, row, kind, place, over } = at.part;
      const signature = `${kind} ${box.w} ${box.h} ${box.r} ${share} ${rows.map(({ y, read }) => `${y}${read ? "+" : ""}`)} ${room?.x} ${room?.w} ${room?.floor} ${row?.x} ${row?.w} ${row?.after} ${element.textContent && kind === "numeral" ? element.textContent : ""} ${over}`;
      const wear = worn.get(element);
      const kept = wear?.signature === signature ? wear : undefined;
      return { ...at, signature, old: kept ? undefined : wear, kept, drawing: kept ? null : drawingOn({ ...at.part, sheetX: place.left - sheetLeft } as Part) };
    });
    for (const { part, layer, lift, signature, old, kept, drawing } of drawn) {
      if (old) undress(part.element, old);
      const wear = kept ?? (drawing && { piece: put(layer, drawing), part, signature });
      if (!wear) continue;
      worn.set(part.element, wear);
      if (drawing?.replaces) part.element.setAttribute("data-worn", "");
      const from = origins.get(layer)!;
      wear.piece.moveTo(part.place.left - from.left - lift.x, part.place.top - from.top - lift.y);
    }
  };

  // ── The places of their own: Home's scene, the footer, the air ──
  let scene: { pieces: Piece[]; corner: Piece | null; width: number } | null = null;
  let ofScene = home && sceneFor({ ...options, ...home });
  const piecesOfScene = () => (scene ? [...scene.pieces, scene.corner].filter((piece) => piece !== null) : []);
  const dressScene = (main: Element) => {
    const at = placeOf(main);
    const from = placeOf(back);
    const isLost = showsError(main);
    if (scene && (scene.width !== at.width || isLost)) {
      piecesOfScene().forEach(drop);
      scene = null;
    }
    if (!ofScene || isLost) return hideSpot();
    const strip = sceneStrip(main);
    if (strip) return dressStrip(strip, at.width, from);
    if (at.width < SCENE_FITS) return hideSpot();
    if (!scene) {
      const area = { x: SCENE.left, y: 0, w: SCENE.width, h: SCENE.height };
      const made = ofScene.layers.map((layer) => put(back, { area, ...layer }));
      scene = { pieces: made, corner: ofScene.corner && put(back, ofScene.corner), width: at.width };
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
    scene.corner?.moveTo(at.left - from.left, top);
    if (ofScene.spot.x - SCENE.left < covered) hideSpot();
    else placeSpot(ofScene.spot, { left: sheetLeft + from.left, top: at.top, scale: 1 });
  };
  /** A phone's scene: the same drawing, smaller, in a strip of its own over the headline. */
  const dressStrip = (strip: PagePlace, width: number, from: PagePlace) => {
    const scale = strip.width / STRIP_SHOWS;
    const area = { x: SCENE.sheet - STRIP_SHOWS, y: 0, w: STRIP_SHOWS, h: SCENE.height };
    if (!ofScene) return;
    const { corner, spot } = ofScene;
    scene ??= {
      pieces: ofScene.layers.map((layer) => put(back, scaled(fadedBelow({ ...layer, area, movesIn: layer.movesIn && shared(layer.movesIn, area) }, ...STRIP_ENDS), scale))),
      corner: corner && put(back, scaled(corner, scale)),
      width,
    };
    const left = strip.left - from.left;
    const top = strip.top - from.top;
    scene.pieces.forEach((piece) => piece.moveTo(left - area.x * scale, top));
    scene.corner?.moveTo(left, top);
    placeSpot(spot, { left: strip.left - area.x * scale, top: strip.top, scale });
  };
  /**
   * What is hidden in the scene is pressed here: the one thing of a festival that takes a press. The scene lies behind the page and gets
   * none, so this lies over it, where the page has nothing.
   */
  let spot: HTMLElement | null = null;
  const hideSpot = () => {
    spot?.remove();
    spot = null;
  };
  const placeSpot = (at: Area, { left, top, scale }: { left: number; top: number; scale: number }) => {
    if (off.has("hidden")) return;
    const from = placeOf(front);
    const [w, h] = [Math.max(PRESSABLE, at.w * scale), Math.max(PRESSABLE, at.h * scale)];
    if (!spot) {
      spot = document.createElement("i");
      spot.className = "fest-spot";
      spot.addEventListener("click", onSpot);
      front.append(spot);
    }
    const [x, y] = [left - from.left + (at.x + at.w / 2) * scale, top - from.top + (at.y + at.h / 2) * scale];
    spot.style.cssText = `width:${w}px;height:${h}px;translate:${x - w / 2}px ${y - h / 2}px`;
  };
  let answer: Piece | null = null;
  const onSpot = () => {
    home?.onFound();
    if (!moving || !spot) return;
    if (answer) drop(answer);
    const [w, h] = [spot.offsetWidth, spot.offsetHeight];
    const reach = 40;
    answer = put(spot, {
      area: { x: w / 2 - reach, y: h / 2 - reach, w: reach * 2, h: reach * 2 },
      arrives: { lasts: ANSWERS, plays: true, draw: (g, p) => sparks(g, w / 2, h / 2, p, options.light) },
    });
    answer.moveTo(0, 0);
    answer.setNear(true);
  };
  let foot: { pieces: Piece[]; signature: string } | null = null;
  const dressFooter = () => {
    if (off.has("footer")) return;
    const footer = document.querySelector("footer.ft2");
    const measured = footer && measureFooter(footer);
    const signature = JSON.stringify(measured, (_, v: unknown) => (typeof v === "number" ? Math.round(v) : v));
    if (foot && foot.signature !== signature) {
      foot.pieces.forEach(drop);
      foot = null;
    }
    if (!footer || !measured) return;
    const at = placeOf(footer);
    const from = placeOf(front);
    if (!foot) {
      foot = { pieces: costume.footer(measured).map((drawing) => put(front, drawing)), signature };
      // The watcher tells of each new drawing, wherever it is, and the making begins with that.
      foot.pieces.forEach((piece) => ahead.add(piece));
    }
    foot.pieces.forEach((piece) => piece.moveTo(at.left - from.left, at.top - from.top));
  };
  let air: { size: string; stop: () => void } | null = null;
  let airPlace: PageAir | null = null;
  /**
   * What drifts. Over the scene it needs the whole window; everywhere else only the margins are free, and a canvas for each of them is a
   * small part of a window for the browser to put together in every frame.
   */
  const drift = () => {
    if (!airPlace) return;
    const { w, h, overScene, columns } = airPlace;
    const over = overScene ? [{ x: 0, w }] : columns;
    const size = `${h} ${over.map((column) => `${column.x} ${column.w}`)}`;
    if (air?.size === size) return;
    air?.stop();
    const made = over.map((column) => {
      const { canvas, pen } = canvasOver({ x: column.x, y: 0, w: column.w, h }, 1);
      canvas.className = "fest-air";
      // In front of Home's scene, and behind what reaches into a margin on every other page, such as a phone's strip over the title.
      if (overScene) back.append(canvas);
      else back.prepend(canvas);
      return { canvas, pen, ...column };
    });
    let waited = DRIFT_STEP;
    const frame = (t: number, elapsed: number) => {
      waited += elapsed;
      if (!airPlace || (!overScene && waited < DRIFT_STEP)) return;
      waited = 0;
      for (const { pen, x, w } of made) {
        pen.clearRect(x, 0, w, h);
        costume.air(pen, t % costume.period, airPlace);
      }
    };
    time.add(frame);
    air = {
      size,
      stop: () => {
        time.remove(frame);
        made.forEach(({ canvas }) => discard(canvas));
      },
    };
  };
  const dressAir = (main: Element) => {
    // With the motion off nothing may hang in the air, so there is nothing to draw.
    if (!moving || off.has("air")) return;
    airPlace = measureAir(main, home !== null && !showsError(main));
    drift();
  };
  const onScroll = () => {
    airPlace?.follow();
    drift();
  };
  window.addEventListener("scroll", onScroll, { passive: true });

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
    const found = partsHere(admin, days, off);
    dressParts(found, sheetLeft);
    // What a reader has finished is known a moment after the page is, and shows in the names of a list's rows, not in its shape.
    for (const { kind, element } of found) {
      if (kind === "parts") reading.observe(element, { subtree: true, attributes: true, attributeFilter: ["class", "data-state"] });
      if (kind === "panel") watchSize(element);
      // A number that grows takes room from the scene without the page changing its size.
      if (BESIDE_TITLE.has(kind)) Array.from(element.children).forEach(watchSize);
    }
    const present = new Set<Element>(found.map(({ element }) => element));
    for (const [element, wear] of worn) if (!present.has(element) && !isAway(element)) undress(element, wear);
    // Rules hang on it, so writing it again would restyle the whole page.
    if (root.dataset.festivalReady === undefined) root.dataset.festivalReady = "";
  };
  const queue = () => {
    queued ||= requestAnimationFrame(dress);
  };
  const settled = (event: Event) => {
    if (event instanceof TransitionEvent && !MOVES.test(event.propertyName)) return;
    if ((event.target as Element).closest?.(".fest-layer, .fest-behind, .fest-front, .fest-back")) return;
    queue();
  };

  const forgetBoxes = onBoxes(queue);
  const reading = new MutationObserver(queue);
  /** Whose size is watched already: watching one again would report it again. */
  const watched = new WeakSet<Element>();
  const watchSize = (element: Element) => {
    if (watched.has(element)) return;
    watched.add(element);
    sizes.observe(element);
  };
  const sizes = new ResizeObserver(queue);
  sizes.observe(document.body);
  const main = document.getElementById("main");
  if (main) sizes.observe(main);
  // Nothing lies on the text being written, and measuring the page at every letter would be felt.
  const content = new MutationObserver((changes) => {
    if (changes.some(({ target }) => !(target as Element).closest?.(".fest-layer, .fest-behind, .ProseMirror, .cm-editor"))) queue();
  });
  if (main) content.observe(main, { childList: true, subtree: true });
  const header = document.querySelector<HTMLElement>(".hdr");
  if (header) content.observe(header, { childList: true, subtree: true });
  // On the header and not on the page: every element inherits from the page, so a value set there restyles all of them. It stays when the
  // page changes, or the buttons beside the avatar would step aside and back.
  if (costume.avatarMargin && !off.has("logo")) header?.style.setProperty(AVATAR_MARGIN, costume.avatarMargin);
  else header?.style.removeProperty(AVATAR_MARGIN);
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
  /** Draws what is in sight before the next frame. */
  const drawAtOnce = (these: Iterable<Piece>) => {
    const inSight = [...these].filter(({ element }) => {
      const { top, bottom, left, right } = element.getBoundingClientRect();
      return bottom > 0 && top < window.innerHeight && right > 0 && left < window.innerWidth;
    });
    inSight.forEach((piece) => piece.setNear(true));
  };
  dress();
  if (options.atOnce) drawAtOnce(pieces.values());

  return {
    icon: off.has("logo") ? null : costume.icon,
    redrawScene(reader) {
      if (!main || !scene) return;
      ofScene = sceneFor(reader);
      const old = piecesOfScene();
      scene = null;
      dressScene(main);
      drawAtOnce(piecesOfScene());
      old.forEach(drop);
    },
    stop() {
      document.removeEventListener("pointerover", onPointer);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("animationend", settled, true);
      document.removeEventListener("transitionend", settled, true);
      forgetBoxes();
      sizes.disconnect();
      content.disconnect();
      reading.disconnect();
      watcher.disconnect();
      cancelAnimationFrame(queued);
      cancelAnimationFrame(making);
      time.stop();
      hideSpot();
      air?.stop();
      for (const [element, wear] of worn) undress(element, wear);
      [...pieces.values()].forEach(drop);
    },
  };
}
