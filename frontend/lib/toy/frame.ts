import { motionIsReduced } from "../motion";
import { lookOf, toyDocument, type Around } from "./inside";
import { SEALED_PATH, SEALED_RIGHTS, WAITING } from "./sealed";

/** What a toy tells the page around it. It is written by the toy's own page, so it is only ever read as a number or as words. */
export type Said =
  | { toy: "open" }
  | { toy: "size"; height: number }
  | { toy: "error"; message: string }
  | { toy: "asked"; address: string }
  | { toy: "tried"; wide: { by: number; what: string } | null; moves: boolean; reach: string | null };

/** A sealed frame that runs `source` once it is in the page. `hear` gets what it says until the returned way to stop is called. */
export function openSealed(frame: HTMLIFrameElement, source: string, around: Around, hear: (said: Said) => void): () => void {
  const onMessage = (event: MessageEvent) => {
    if (event.source !== frame.contentWindow || typeof event.data?.toy !== "string") return;
    if (event.data.toy === WAITING) frame.contentWindow?.postMessage({ toy: toyDocument(source, around) }, "*");
    else hear(event.data as Said);
  };
  window.addEventListener("message", onMessage);
  frame.setAttribute("sandbox", SEALED_RIGHTS);
  frame.referrerPolicy = "no-referrer";
  frame.src = SEALED_PATH;
  return () => window.removeEventListener("message", onMessage);
}

/** A toy taller than this is cut: no post has room for more, and a number from the frame is not to be trusted with the page's height. */
const TALLEST = 2_000;

/** What on the page changes how a toy looks or moves. */
const LOOK_ATTRIBUTES = ["data-theme", "data-accent", "data-topic", "data-font-family", "data-contrast", "data-motion"];

/**
 * Opens the toys of a post, each when the reader comes near it. Until a toy runs, and when it never does, its place holds the words that say what
 * it shows. Returns the way to stop.
 */
export function attachToys(root: HTMLElement): () => void {
  const toys = [...root.querySelectorAll<HTMLElement>("figure.toy[data-toy]")];
  if (toys.length === 0) return () => undefined;
  const stops: (() => void)[] = [];
  let stopped = false;
  const running = new Map<HTMLElement, HTMLIFrameElement>();

  const start = async (toy: HTMLElement) => {
    const written = toy.dataset.toy ?? "";
    // Where a toy is still being written or judged, a loop without an end must not hold the page with the owner's work in it.
    const source = toy.closest(".nv-render") ? await import("./loops").then(({ withEndingLoops }) => withEndingLoops(written)) : written;
    if (stopped) return;
    const frame = document.createElement("iframe");
    frame.title = toy.querySelector(".toy-t")?.textContent?.trim() || "A small working toy";
    const stop = openSealed(frame, source, { look: lookOf(toy), still: motionIsReduced() }, (said) => {
      if (said.toy === "open") toy.classList.add("on");
      if (said.toy === "size" && Number.isFinite(said.height)) frame.style.height = `${Math.min(TALLEST, Math.max(44, said.height))}px`;
    });
    toy.append(frame);
    running.set(toy, frame);
    stops.push(() => {
      stop();
      frame.remove();
      toy.classList.remove("on");
    });
  };

  const near = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        near.unobserve(target);
        void start(target as HTMLElement);
      }
    },
    { rootMargin: "100% 0px" },
  );
  toys.forEach((toy) => near.observe(toy));

  const dress = () => running.forEach((frame, toy) => frame.contentWindow?.postMessage({ look: lookOf(toy), still: motionIsReduced() }, "*"));
  const looks = new MutationObserver(dress);
  looks.observe(document.documentElement, { attributes: true, attributeFilter: LOOK_ATTRIBUTES });
  const device = matchMedia("(prefers-reduced-motion: reduce)");
  device.addEventListener("change", dress);

  return () => {
    stopped = true;
    near.disconnect();
    looks.disconnect();
    device.removeEventListener("change", dress);
    stops.forEach((stop) => stop());
  };
}
