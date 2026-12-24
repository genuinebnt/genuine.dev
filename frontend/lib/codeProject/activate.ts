import { copyText } from "../copyCheck";
import { visibleForFilter } from "./filter";
import { foldRegions, foldTarget, hiddenLines } from "./fold";
import { fadeEdges } from "../edgeFade";
import { openLayer, type LayerHandle } from "../layerHistory";
import { lineIcon } from "../lineIcon";
import { plural } from "../plural";
import { stepHoldMs } from "../stepPace";
import { showToast } from "../toast";
import { attachIntel } from "./intel";
import { clampTreeWidth, hintSeen, loadMemory, markHintSeen, saveMemory } from "./memory";
import { clearMatch, markMatch } from "./highlights";
import { OUTPUT_EVENT, type OutputChange } from "./output";
import { attachFilesSheet } from "./filesSheet";
import { createFindPanel, createQuickOpen, createViewMenu, el } from "./overlays";
import { moveFrom } from "./popup";
import { parseRanges, rangesLabel, type LineRange } from "./ranges";
import {
  cursorLine,
  deepLinkHash,
  initialState,
  isHiddenByFolder,
  parseDeepLink,
  reduce,
  type ReaderAction,
  type ReaderState,
  type Step,
} from "./reader";
import { githubUrl } from "./github";
import { cssDurationMs, glideTo, stepAtFraction, stepChangesFile, stepTitle, thumbFraction } from "./scrub";
import { swipeDirection } from "./swipe";
import { loadViewOptions, saveViewOptions } from "./viewOptions";
import { buildZip, copyAllText, zipFileName } from "./zip";

/** A block wider than this has room for two readable panes (the same number as the stylesheet's container query). */
const SPLIT_MIN_WIDTH = 900;
/** In the popup the steps column takes 340px, so two readable panes (760px) need the whole popup this wide. */
const POPUP_SPLIT_MIN_WIDTH = 760 + 340;
/** At or below this the block is the phone layout (the stylesheet's `max-width: 640px` container query). */
const NARROW_WIDTH = 640;

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null; // blocked storage: options last for this visit
  }
}

const CHANGES_ICON =
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M8 2.5v7M4.5 6h7M4.5 13h7"/></svg>';

/** Whether the reader asked for less motion, by the OS or by the site's own switch. */
function reducedMotion(): boolean {
  return (
    document.documentElement.dataset.motion === "reduce" ||
    (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  );
}

/** Scrolls `container` just enough to show `item` along one axis, without moving the page the way `scrollIntoView` would. */
function keepInView(container: HTMLElement, item: HTMLElement, axis: "x" | "y") {
  const box = container.getBoundingClientRect();
  const at = item.getBoundingClientRect();
  const [start, end] = axis === "x" ? [at.left - box.left, at.right - box.right] : [at.top - box.top, at.bottom - box.bottom];
  const move = start < 0 ? start : end > 0 ? end : 0;
  if (axis === "x") container.scrollLeft += move;
  else container.scrollTop += move;
}

interface FileView {
  readonly path: string;
  readonly lineCount: number;
  readonly language: string;
  readonly panel: HTMLElement;
  readonly text: string;
}

/** Reads the project out of the server's markup, so the document stays the only source of truth. */
function readProject(figure: HTMLElement): {
  files: FileView[];
  steps: Step[];
  stepHtml: string[];
  stepText: string[];
  stepWhere: string[];
  stepColor: number[];
} {
  const files = Array.from(figure.querySelectorAll<HTMLElement>(".cp-file")).map((panel) => ({
    path: panel.dataset.path ?? "",
    lineCount: Number(panel.dataset.lines ?? 0),
    language: panel.dataset.lang ?? "",
    panel,
    text: panel.querySelector<HTMLElement>(".cb-cp[data-copy]")?.getAttribute("data-copy") ?? "",
  }));
  const items = Array.from(figure.querySelectorAll<HTMLElement>(".cp-steps > li"));
  return {
    files,
    steps: items.map((li) => ({
      file: li.dataset.file ?? "",
      ranges: li.dataset.lines ? (parseRanges(li.dataset.lines) ?? []) : [],
    })),
    stepHtml: items.map((li) => li.innerHTML),
    stepText: items.map((li) => li.textContent ?? ""),
    stepWhere: items.map((li) => li.dataset.where ?? ""),
    stepColor: items.map((li) => Number(li.dataset.color) || 1),
  };
}

/**
 * Wires every `:::codebase` block under `root`. The server already drew the default view, so this
 * only adds behaviour: a pure state machine (`reader.ts`) decides, `apply` mirrors it into the
 * markup. Without script the files stay stacked and the steps stay a list.
 */
export function activateCodeProjects(root: ParentNode): () => void {
  const cleanups: Array<() => void> = [];
  root.querySelectorAll<HTMLElement>("figure.cp[data-cp]").forEach((figure) => {
    cleanups.push(activateOne(figure));
  });
  return () => cleanups.forEach((cleanup) => cleanup());
}

/**
 * Makes `target` as big as the biggest thing it will ever show, so swapping its text from step to step
 * never moves what is below it. Every variant is laid over the visible text in the same grid cell,
 * hidden: the cell takes the tallest, and the browser re-measures it whenever the width changes.
 * Returns the undo that puts the server's markup back.
 */
function reserveSpaceFor(target: HTMLElement, variants: Array<(ghost: HTMLElement) => void>): () => void {
  const stack = el("span", { class: "cp-say-stack" });
  target.replaceWith(stack);
  stack.append(target);
  for (const fill of variants) {
    const ghost = el("span", { class: target.className, "aria-hidden": "true" });
    ghost.classList.add("cp-say-ghost");
    ghost.setAttribute("inert", "");
    fill(ghost);
    stack.append(ghost);
  }
  return () => stack.replaceWith(target);
}

function activateOne(figure: HTMLElement): () => void {
  const project = readProject(figure);
  const byPath = new Map(project.files.map((f) => [f.path, f]));
  const tabs = figure.querySelector<HTMLElement>(".cp-tabs");
  const tabList = figure.querySelector<HTMLElement>(".cp-tl");
  const tabByPath = new Map(
    Array.from(figure.querySelectorAll<HTMLElement>(".cp-tab")).map((tab) => [tab.dataset.path ?? "", tab]),
  );
  const live = figure.querySelector<HTMLElement>(".cp-live");
  const title = figure.dataset.title ?? "project";
  const slug = figure.id;
  const releaseNarrationSpace: Array<() => void> = [];
  const sayTarget = figure.querySelector<HTMLElement>("[data-cp-say]");
  const whereTarget = figure.querySelector<HTMLElement>("[data-cp-where]");
  if (sayTarget) {
    releaseNarrationSpace.push(reserveSpaceFor(sayTarget, project.stepHtml.map((html) => (ghost) => (ghost.innerHTML = html))));
  }
  if (whereTarget) {
    // A step in another file than the open one shows "↩ file · lines", so both forms are reserved.
    const variants = project.stepWhere.flatMap((where) => [where, `↩ ${where}`]);
    releaseNarrationSpace.push(reserveSpaceFor(whereTarget, variants.map((text) => (ghost) => (ghost.textContent = text))));
  }

  const openAtStart = Array.from(figure.querySelectorAll<HTMLElement>(".cp-tab:not([hidden])")).map((t) => t.dataset.path ?? "");
  let state: ReaderState = initialState({
    files: project.files.map((f) => f.path),
    steps: project.steps,
    open: openAtStart,
    active: figure.querySelector<HTMLElement>(".cp-tab.on")?.dataset.path ?? openAtStart[0] ?? null,
    regions: Object.fromEntries(project.files.map((f) => [f.path, foldRegions(f.text)])),
    view: loadViewOptions(browserStorage()),
  });
  let previous: ReaderState | null = null;
  const main = figure.querySelector<HTMLElement>(".cp-main")!;
  const body = figure.querySelector<HTMLElement>(".cp-body")!;
  const lineCache = new Map<string, HTMLElement[]>();
  /** The `.ln` rows of a file, by line number minus one. */
  function linesOf(path: string): HTMLElement[] {
    let rows = lineCache.get(path);
    if (!rows) {
      rows = Array.from(byPath.get(path)?.panel.querySelectorAll<HTMLElement>(".cp-code .ln") ?? []);
      lineCache.set(path, rows);
    }
    return rows;
  }
  const storage = browserStorage();
  const page = window.location.pathname;
  const filterField = figure.querySelector<HTMLInputElement>("[data-cp-filter]");
  // "No file matches", shown under the field only when the filter hides everything.
  const filterNone = filterField ? el("div", { class: "cp-flt-none", hidden: true }, "No file matches") : null;
  if (filterField && filterNone) figure.querySelector('.cp-tree [role="tree"]')?.after(filterNone);
  const grip = figure.querySelector<HTMLElement>(".cp-grip");
  // On a phone the step's text is one line with a handle; the handle opens all of it (the stylesheet decides where it shows).
  const sayHandle = sayTarget ? el("button", { type: "button", class: "cp-sayh", "aria-expanded": "false", "aria-label": "Show the whole step" }, lineIcon("unfold")) : null;
  if (sayHandle) figure.querySelector(".cp-narr .pl-say")?.append(sayHandle);
  /** Where the keyboard was before an overlay or the expanded popup took it, so closing gives it back. */
  let returnFocus: HTMLElement | null = null;
  /** Where the keyboard was when the popup opened; the overlays opened inside it keep their own. */
  let expandReturn: HTMLElement | null = null;
  let menuOpen = false;

  const stepCounts = new Map<string, number>();
  project.steps.forEach((s) => stepCounts.set(s.file, (stepCounts.get(s.file) ?? 0) + 1));
  const quickOpen = createQuickOpen({
    paths: project.files.map((f) => f.path),
    stepFiles: new Set(stepCounts.keys()),
    stepCounts,
    lineCounts: new Map(project.files.map((f) => [f.path, f.lineCount])),
    recent: () => state.recent,
    choose: (path, ranges) => {
      send({ type: "closeOverlay" });
      send(ranges ? { type: "showLines", file: path, ranges } : { type: "openFile", path });
      byPath.get(path)?.panel.querySelector<HTMLElement>(".cp-code")?.focus({ preventScroll: true });
    },
  });
  const find = createFindPanel({
    files: () => project.files.map((f) => ({ path: f.path, text: f.text })),
    choose: (hit) => {
      send({ type: "showLines", file: hit.file, ranges: [[hit.line, hit.line]] });
      // On a phone the results take the whole block, so the line is shown by putting them away.
      if (figure.clientWidth <= NARROW_WIDTH) send({ type: "closeOverlay" });
      const row = linesOf(hit.file)[hit.line - 1];
      if (row) markMatch(row, hit.start, hit.end);
    },
    close: () => send({ type: "closeOverlay" }),
  });
  const filesSheet = attachFilesSheet(figure, () => send({ type: "closeSheet" }));
  const viewMenu = createViewMenu({
    hasRepo: figure.dataset.repo !== undefined,
    view: () => state.view,
    set: (patch) => send({ type: "setView", patch }),
    hasChanges: project.files.some((f) => f.panel.querySelector(".ln.add, .ln.del") !== null),
  });
  const chip = el(
    "div",
    { class: "cp-chip", role: "toolbar", "aria-label": "Selected lines", hidden: true },
    el("button", { type: "button", "data-chip": "link" }, "Copy link"),
    el("button", { type: "button", "data-chip": "lines" }, "Copy lines"),
    ...(figure.dataset.repo
      ? [el("a", { class: "chip-gh", "data-chip": "github", target: "_blank", rel: "noopener noreferrer" }, "Open on GitHub")]
      : []),
  );
  // The board's two small icons, drawn once; the labels stay the buttons' names.
  const chipIcons: Record<string, string> = {
    link: '<path d="M6.5 9.5a2.5 2.5 0 0 0 3.5 0l2-2a2.5 2.5 0 0 0-3.5-3.5l-.7.7M9.5 6.5a2.5 2.5 0 0 0-3.5 0l-2 2a2.5 2.5 0 0 0 3.5 3.5l.7-.7"/>',
    github: '<path d="M6 3.5H3.5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V10M9 2.5h4.5V7M13.5 2.5 7.5 8.5"/>',
    lines: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/>',
  };
  chip.querySelectorAll<HTMLElement>("[data-chip]").forEach((button) => {
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 16 16");
    icon.setAttribute("fill", "none");
    icon.setAttribute("stroke", "currentColor");
    icon.setAttribute("stroke-width", "1.5");
    icon.setAttribute("stroke-linecap", "round");
    icon.setAttribute("stroke-linejoin", "round");
    icon.setAttribute("aria-hidden", "true");
    icon.innerHTML = chipIcons[button.dataset.chip ?? ""] ?? "";
    button.prepend(icon);
  });
  const intel = attachIntel({
    figure,
    files: project.files,
    steps: project.steps,
    stepColor: project.stepColor,
    active: () => state.active,
    linesOf,
    goTo: goToLine,
    goToStep: (step) => send({ type: "goToStep", step }),
  });
  body.prepend(find.element);
  figure.append(quickOpen.element, viewMenu.element);
  // The side pane's own way out, drawn only on the pane that is on the side.
  for (const file of project.files) {
    const close = el("button", { type: "button", class: "cp-sidex", "aria-label": `Close ${file.path} on the side` }, lineIcon("close", 14));
    file.panel.querySelector(".cp-path")?.append(close);
  }
  /** While it plays: the step being held, and the timer that moves on from it. */
  let held: number | null = null;
  let timer: number | undefined;
  // Every file may carry stale marks the first time (a block re-activated after its markup was kept).
  let litPaths = new Set(project.files.map((f) => f.path));

  /** Opens `path` if it is not the shown file, scrolls `line` to a third of the way down and flashes it; `refocus` hands the keyboard to the code, for a helper box that just closed. */
  function goToLine(path: string, line: number, refocus = false) {
    if (state.active !== path) send({ type: "openFile", path });
    requestAnimationFrame(() => {
      const row = linesOf(path)[line - 1];
      const code = byPath.get(path)?.panel.querySelector<HTMLElement>(".cp-code");
      if (!row || !code) return;
      code.scrollTo({ top: Math.max(0, row.offsetTop - code.clientHeight / 3), behavior: reducedMotion() ? "auto" : "smooth" });
      row.classList.remove("flash");
      void row.offsetWidth; // restart the animation when the same line is asked for twice
      row.classList.add("flash");
      row.addEventListener("animationend", () => row.classList.remove("flash"), { once: true });
      if (refocus) code.focus({ preventScroll: true });
    });
  }

  function announce(text: string) {
    if (live) live.textContent = text;
  }

  /** Brings the lit lines into view with the browser's own time-based smooth scroll, only if they are not already visible. */
  function reveal(file: string, ranges: readonly LineRange[]) {
    const code = byPath.get(file)?.panel.querySelector<HTMLElement>(".cp-code");
    if (!code || ranges.length === 0) return;
    const first = code.querySelector<HTMLElement>(`.ln[data-line="${ranges[0][0]}"]`);
    const last = code.querySelector<HTMLElement>(`.ln[data-line="${ranges[ranges.length - 1][1]}"]`);
    if (!first || !last) return;
    const flagRow = first.previousElementSibling?.classList.contains("cp-flag") ? (first.previousElementSibling as HTMLElement) : first;
    const top = flagRow.offsetTop;
    const bottom = last.offsetTop + last.offsetHeight;
    if (top >= code.scrollTop && bottom <= code.scrollTop + code.clientHeight - 16) return;
    // A third of the way down, so the lines before them stay in sight; time-based, and a jump under reduced motion.
    glideTo(code, Math.max(0, top - code.clientHeight / 3), slowMs());
  }

  /** The site's slow duration in milliseconds, resolved through a transition (a custom property alone would be unresolved text). */
  let slowProbe: HTMLElement | null = null;
  function slowMs(): number {
    if (reducedMotion()) return 0;
    if (!slowProbe) {
      slowProbe = el("span", { "aria-hidden": "true" });
      slowProbe.style.cssText = "position:absolute;visibility:hidden;transition-duration:var(--dur-slow)";
      figure.append(slowProbe);
    }
    return cssDurationMs(getComputedStyle(slowProbe).transitionDuration.split(",")[0]);
  }

  function applyFocus(next: ReaderState) {
    const focusPath = next.focus?.file ?? null;
    const ranges = next.focus?.ranges ?? [];
    for (const path of new Set([...litPaths, focusPath])) {
      if (!path) continue;
      const code = byPath.get(path)?.panel.querySelector<HTMLElement>(".cp-code");
      if (!code) continue;
      const lit = path === focusPath && ranges.length > 0;
      code.classList.toggle("lit", lit);
      code.querySelectorAll<HTMLElement>(".ln").forEach((line) => {
        const n = Number(line.dataset.line);
        line.classList.toggle("foc", lit && ranges.some(([from, to]) => n >= from && n <= to));
      });
    }
    litPaths = new Set(focusPath ? [focusPath] : []);
    applyStepMarks(next);
  }

  /**
   * The step's colour (lit lines, scrubber, flag) and the flag that names the step, so the lit block is never anonymous. The flag is a
   * row of its own above the first lit line: on the line itself it covered the end of any line longer than the room left of it.
   */
  let flag: HTMLElement | null = null;
  function applyStepMarks(next: ReaderState) {
    const at = next.step;
    if (at === null) delete figure.dataset.sc;
    else figure.dataset.sc = String(project.stepColor[at] ?? 1);
    flag?.remove();
    flag = null;
    const focus = next.focus;
    if (at === null || !focus || focus.ranges.length === 0) return;
    const row = linesOf(focus.file)[focus.ranges[0][0] - 1];
    if (!row) return;
    flag = el("div", { class: "cp-flag", "aria-hidden": "true" }, el("span", {}, `▸ step ${at + 1} · ${stepTitle(project.stepText[at])}`));
    row.before(flag);
  }

  // The scrubber: the ticks are a 22px track with a thumb. Dragging previews the step under the pointer in a small tip,
  // and letting go moves the code there; a tap on a segment, the arrows, Home and End do the same one step at a time.
  const ticksBar = figure.querySelector<HTMLElement>(".cp-narr .pl-ticks");
  const track = ticksBar?.querySelector<HTMLElement>(".pl-track") ?? null;
  const thumb = track && project.steps.length > 1 ? el("span", { class: "pl-thumb", "aria-hidden": "true" }) : null;
  const peek = thumb ? el("span", { class: "pl-peek", "aria-hidden": "true", hidden: true }) : null;
  if (track && thumb && peek) track.append(thumb, peek);
  let scrubbing: { pointer: number; step: number } | null = null;

  /** Puts the thumb and its tip at `fraction` of the track (a percentage, so a resize or a popup opening needs no re-measure). */
  function placeThumb(fraction: number, step: number) {
    if (!thumb || !peek) return;
    thumb.style.setProperty("--f", String(fraction));
    peek.style.setProperty("--f", String(fraction));
    peek.textContent = `Step ${step + 1} · ${stepTitle(project.stepText[step] ?? "")}`;
  }
  function syncThumb(next: ReaderState) {
    if (!thumb || scrubbing) return;
    thumb.hidden = next.step === null;
    if (next.step !== null) placeThumb(thumbFraction(next.step, next.steps.length), next.step);
  }
  function scrubTo(clientX: number): number {
    const box = track?.getBoundingClientRect();
    if (!box || box.width === 0) return 0;
    const fraction = Math.max(0, Math.min(1, (clientX - box.left) / box.width));
    const step = stepAtFraction(fraction, project.steps.length);
    placeThumb(fraction, step);
    return step;
  }
  const onScrubDown = (e: PointerEvent) => {
    if (e.button !== 0 || !ticksBar || !thumb || !(e.target as HTMLElement).closest(".pl-track")) return;
    ticksBar.setPointerCapture(e.pointerId);
    ticksBar.classList.add("scrubbing");
    scrubbing = { pointer: e.pointerId, step: scrubTo(e.clientX) };
    if (peek) peek.hidden = false;
  };
  const onScrubMove = (e: PointerEvent) => {
    if (scrubbing?.pointer === e.pointerId) scrubbing.step = scrubTo(e.clientX);
  };
  const onScrubEnd = (e: PointerEvent) => {
    if (scrubbing?.pointer !== e.pointerId) return;
    const { step } = scrubbing;
    scrubbing = null;
    ticksBar?.classList.remove("scrubbing");
    if (peek) peek.hidden = true;
    send({ type: "goToStep", step });
    syncThumb(state);
    // The tap that ended the drag would otherwise be a click on a tick and go to the step a second time.
    ticksBar?.addEventListener("click", (c) => c.stopPropagation(), { capture: true, once: true });
  };
  ticksBar?.addEventListener("pointerdown", onScrubDown);
  ticksBar?.addEventListener("pointermove", onScrubMove);
  ticksBar?.addEventListener("pointerup", onScrubEnd);
  ticksBar?.addEventListener("pointercancel", onScrubEnd);

  // "Changes": for a step whose file the step before it also pointed at, show that file's added and removed lines or only its result.
  const changesButton =
    project.files.some((f) => f.panel.querySelector(".ln.add, .ln.del") !== null) && project.steps.length > 1
      ? el("button", { type: "button", "data-act": "changes", "aria-pressed": "false", "data-idle": "" })
      : null;
  if (changesButton) changesButton.innerHTML = `${CHANGES_ICON}<span>Changes</span>`;
  const controls = figure.querySelector<HTMLElement>(".cp-narr .pl-ctl");
  if (changesButton) {
    controls?.querySelector('[data-act="restart"]')?.after(changesButton);
    // Said on the row, for the narrowest phones: there "Back" and "Next" are their icons when "Changes" stands beside them.
    controls?.toggleAttribute("data-full", true);
  }

  function applyNarration(next: ReaderState) {
    const narr = figure.querySelector<HTMLElement>(".cp-narr");
    if (!narr) return;
    const n = figure.querySelector<HTMLElement>("[data-cp-n]");
    const say = figure.querySelector<HTMLElement>("[data-cp-say]");
    const where = figure.querySelector<HTMLElement>("[data-cp-where]");
    const at = next.step;
    const total = next.steps.length;
    if (n && say && where) {
      if (at === null) {
        const focus = next.focus;
        n.textContent = "LINES";
        say.textContent = focus ? `Lines ${rangesLabel(focus.ranges)} of ${focus.file}` : "";
        where.textContent = "";
      } else {
        n.textContent = `STEP ${at + 1}`;
        say.innerHTML = project.stepHtml[at];
        where.textContent = project.stepWhere[at];
      }
      // The line says where the step is; away from that file it becomes the way back.
      const away = next.focus !== null && next.active !== next.focus.file;
      if (away && at !== null) {
        where.dataset.away = "";
        where.setAttribute("role", "button");
        where.tabIndex = 0;
        where.textContent = `↩ ${project.stepWhere[at]}`;
      } else {
        delete where.dataset.away;
        where.removeAttribute("role");
        where.removeAttribute("tabindex");
      }
    }
    narr.setAttribute("aria-label", at === null ? "Walkthrough" : `Walkthrough, step ${at + 1} of ${total}`);
    const back = narr.querySelector<HTMLButtonElement>('[data-act="back"]');
    const forward = narr.querySelector<HTMLButtonElement>('[data-act="next"]');
    if (back) back.disabled = at === null || at === 0;
    if (forward) forward.disabled = at !== null && at >= total - 1;
    const hold = holdOf(at ?? 0);
    const pace = narr.querySelector<HTMLElement>(".spd");
    if (pace) pace.textContent = `${Math.round(hold / 1000)} s`;
    narr.style.setProperty("--step-hold", `${hold}ms`);
    narr.toggleAttribute("data-playing", next.playing);
    const play = narr.querySelector<HTMLButtonElement>('[data-act="play"]');
    if (play) {
      play.textContent = next.playing ? "Pause" : "Play";
      play.classList.toggle("on", next.playing);
    }
    if (changesButton) {
      changesButton.toggleAttribute("data-idle", !stepChangesFile(next.steps, at));
      changesButton.setAttribute("aria-pressed", String(next.view.changes === "diff"));
    }
    syncThumb(next);
    const count = narr.querySelector<HTMLElement>("[data-cp-count]");
    if (count) count.textContent = at === null ? `${total} steps` : `step ${at + 1} of ${total}`;
    narr.querySelectorAll<HTMLElement>(".pl-tick").forEach((tick, i) => {
      tick.classList.toggle("past", at !== null && i < at);
      tick.classList.toggle("now", i === at);
    });
    // The popup lists every step; the one being read is open and kept in view.
    narr.querySelectorAll<HTMLElement>(".cp-steps > li").forEach((item, i) => {
      item.classList.toggle("on", i === at);
      if (i === at) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
    if (next.expanded) narr.querySelector<HTMLElement>(".cp-steps > li.on")?.scrollIntoView({ block: "nearest" });
  }

  /** The popup grows out of the block's place on the page, which keeps its room so the page does not jump. */
  let spacer: HTMLElement | null = null;
  function openPopup() {
    const from = figure.getBoundingClientRect();
    spacer = document.createElement("div");
    spacer.className = "cp-spacer";
    spacer.style.blockSize = `${from.height}px`;
    figure.before(spacer);
    requestAnimationFrame(() => void moveFrom(figure, from));
  }
  /** The popup shrinks back into the block's place; until it lands it stays above the dimmed page, and the dim fades out. */
  function removeSpacer() {
    spacer?.remove();
    spacer = null;
  }
  function closePopup(from: DOMRect) {
    removeSpacer();
    const page = document.documentElement;
    figure.classList.add("closing");
    page.classList.add("cp-closing");
    const settle = () => {
      figure.classList.remove("closing");
      page.classList.remove("cp-closing");
    };
    moveFrom(figure, from).then(settle, settle);
  }

  function applyView(next: ReaderState) {
    if (previous?.view === next.view) return;
    const view = next.view;
    figure.classList.toggle("wrap", view.wrap);
    figure.classList.toggle("no-ln", !view.lineNumbers);
    figure.classList.toggle("no-dim", !view.dim);
    figure.classList.toggle("result", view.changes === "result");
    figure.style.setProperty("--cp-zoom", String(view.textSize / 100));
    viewMenu.sync();
  }

  /** Gutter chevrons are added once, on the lines that open a block. */
  const handled = new Set<string>();
  function addFoldHandles(path: string) {
    if (handled.has(path)) return;
    handled.add(path);
    const rows = linesOf(path);
    for (const region of state.regions[path] ?? []) {
      const gutter = rows[region.start - 1]?.querySelector<HTMLElement>(".g");
      if (!gutter) continue;
      const handle = el("button", { type: "button", class: "fo", tabindex: "-1", "aria-hidden": "true", "data-start": String(region.start) }, lineIcon("unfold", 11));
      gutter.prepend(handle);
    }
  }

  function applyFolds(next: ReaderState) {
    for (const file of project.files) {
      addFoldHandles(file.path);
      const closed = next.folded[file.path];
      if (closed === previous?.folded[file.path] || (!closed && !previous)) continue;
      const regions = next.regions[file.path] ?? [];
      const hidden = hiddenLines(regions, closed ?? []);
      const rows = linesOf(file.path);
      rows.forEach((row, i) => {
        row.hidden = hidden.has(i + 1);
      });
      for (const region of regions) {
        const row = rows[region.start - 1];
        const isClosed = closed?.includes(region.start) ?? false;
        const handle = row?.querySelector<HTMLElement>(".fo");
        if (handle) {
          handle.replaceChildren(lineIcon(isClosed ? "next" : "unfold", 11));
          handle.classList.toggle("shown", isClosed);
        }
        row?.classList.toggle("fold", isClosed);
        row?.querySelector(".fc")?.remove();
        if (isClosed) {
          const count = region.end - region.start;
          row?.querySelector(".tx")?.append(el("button", { type: "button", class: "fc", tabindex: "-1", "aria-hidden": "true" }, `⋯ ${plural(count, "line")}`));
        }
      }
    }
  }

  function applySelection(next: ReaderState) {
    const old = previous?.selection ?? null;
    const now = next.selection;
    if (old && (!now || old.file !== now.file || old.from !== now.from || old.to !== now.to)) {
      linesOf(old.file).slice(old.from - 1, old.to).forEach((row) => row.classList.remove("pick"));
    }
    if (now) {
      linesOf(now.file).slice(now.from - 1, now.to).forEach((row) => row.classList.add("pick"));
      const panel = byPath.get(now.file)?.panel;
      if (panel && chip.parentElement !== panel) panel.append(chip);
      chip.hidden = false;
      syncRepoLinks();
      placeChip();
    } else {
      chip.hidden = true;
    }
  }

  /** Points the header's "Open in GitHub" and the chip's "Open on GitHub" at the file and lines in view. */
  function syncRepoLinks() {
    const repo = figure.dataset.repo;
    if (!repo) return;
    const folder = figure.dataset.repoPath;
    const selection = state.selection;
    if (state.active) {
      const link = githubUrl(repo, folder, state.active);
      figure.querySelectorAll<HTMLAnchorElement>("a.cp-gh").forEach((a) => link && (a.href = link));
    }
    const chipLink = chip.querySelector<HTMLAnchorElement>("a.chip-gh");
    if (chipLink && selection) {
      const url = githubUrl(repo, folder, selection.file, [selection.from, selection.to]);
      if (url) chipLink.href = url;
    }
  }

  /** The chip sits just above the first selected line, or below the last when there is no room above. */
  function placeChip() {
    const selection = state.selection;
    if (!selection || chip.hidden) return;
    const panel = byPath.get(selection.file)?.panel;
    const code = panel?.querySelector<HTMLElement>(".cp-code");
    const first = linesOf(selection.file)[selection.from - 1];
    if (!panel || !code || !first) return;
    const box = panel.getBoundingClientRect();
    const codeBox = code.getBoundingClientRect();
    const line = first.getBoundingClientRect();
    if (line.bottom < codeBox.top || line.top > codeBox.bottom) {
      chip.style.visibility = "hidden";
      return;
    }
    chip.style.visibility = "";
    const gutter = first.querySelector<HTMLElement>(".g")?.getBoundingClientRect().width ?? 46;
    const above = line.top - box.top - chip.offsetHeight - 6;
    chip.style.top = `${above < codeBox.top - box.top ? line.bottom - box.top + 6 : above}px`;
    chip.style.left = `${Math.min(Math.max(codeBox.left - box.left + gutter, 8), box.width - chip.offsetWidth - 8)}px`;
  }

  function applyLayout(next: ReaderState) {
    main.classList.toggle("split", next.split !== null);
    figure.classList.toggle("finding", next.overlay === "find");
    // Measured before the class moves the block, so the popup can grow out of where it was.
    const popupBox = figure.getBoundingClientRect();
    const changed = next.expanded !== figure.classList.contains("expanded");
    if (changed && next.expanded) openPopup();
    figure.classList.toggle("expanded", next.expanded);
    document.documentElement.classList.toggle("cp-expanded", next.expanded);
    if (changed && !next.expanded) closePopup(popupBox);
    if (next.expanded) {
      figure.setAttribute("role", "dialog");
      figure.setAttribute("aria-modal", "true");
    } else {
      figure.removeAttribute("role");
      figure.removeAttribute("aria-modal");
    }
    figure.dataset.pane = next.pane;
    figure.querySelectorAll<HTMLElement>(".cp-pseg [data-pane]").forEach((tab) => tab.setAttribute("aria-selected", String(tab.dataset.pane === next.pane)));
    figure.querySelector<HTMLElement>(".cp-split")?.setAttribute("aria-pressed", String(next.split !== null));
    figure.querySelector<HTMLElement>(".cp-expand")?.setAttribute("aria-pressed", String(next.expanded));
    figure.querySelector<HTMLElement>(".cp-find")?.setAttribute("aria-pressed", String(next.overlay === "find"));
  }

  /** The file list, in the block and in the phone sheet; the filter, when typed in, replaces folding. */
  function applyTree(next: ReaderState) {
    const shown = visibleForFilter(project.files.map((f) => f.path), filterField?.value ?? "");
    figure.querySelectorAll<HTMLElement>(".tree .it").forEach((row) => {
      const path = row.dataset.path;
      const dir = row.dataset.dir;
      const key = path ?? dir ?? "";
      const inSheet = row.closest(".cp-sheet") !== null;
      row.hidden = shown && !inSheet ? !shown.has(key) : isHiddenByFolder(key, next.collapsed);
      if (path) {
        row.classList.toggle("on", path === next.active);
        row.setAttribute("aria-selected", String(path === next.active));
      } else if (dir) {
        const open = shown && !inSheet ? true : !next.collapsed.includes(dir);
        row.setAttribute("aria-expanded", String(open));
      }
    });
    if (filterNone) filterNone.hidden = shown === null || shown.size > 0;
    figure.querySelectorAll<HTMLElement>(".tree").forEach(rovingTabindex);
  }

  function apply(next: ReaderState) {
    // Tabs: open ones in the order they were opened, the active one marked. A tab is only moved when its
    // place changed, because moving the focused one in the DOM would drop the keyboard's place.
    if (tabs && tabList) {
      const visible = next.open.flatMap((path) => tabByPath.get(path) ?? []);
      const placed = Array.from(tabList.querySelectorAll<HTMLElement>(".cp-tab:not([hidden])"));
      if (visible.some((tab, i) => tab !== placed[i])) visible.forEach((tab) => tabList.appendChild(tab));
      tabByPath.forEach((tab, path) => {
        tab.hidden = !next.open.includes(path);
        tab.classList.toggle("on", path === next.active);
        const button = tab.querySelector<HTMLElement>('[role="tab"]');
        button?.setAttribute("aria-selected", String(path === next.active));
        if (button) button.tabIndex = path === next.active ? 0 : -1;
      });
      const activeTab = next.active ? tabByPath.get(next.active) : undefined;
      if (activeTab) keepInView(tabs, activeTab, "x");
    }
    // Files: only the active panel is shown; the others stay in the page for find-in-page.
    for (const file of project.files) {
      const shown = file.path === next.active || file.path === next.split;
      if (shown) file.panel.removeAttribute("hidden");
      else file.panel.setAttribute("hidden", "until-found");
      file.panel.toggleAttribute("data-side", file.path === next.split);
    }
    figure.querySelector<HTMLElement>(".cp-empty")!.hidden = next.active !== null;
    applyFocus(next);

    applyTree(next);
    const activeRow = figure.querySelector<HTMLElement>(".cp-tree .it.on");
    const treePane = figure.querySelector<HTMLElement>(".cp-tree");
    if (activeRow && treePane) keepInView(treePane, activeRow, "y");

    syncRepoLinks();
    const current = next.active ? byPath.get(next.active) : undefined;
    const lang = figure.querySelector<HTMLElement>("[data-cp-lang]");
    const lines = figure.querySelector<HTMLElement>("[data-cp-lines]");
    if (lang) lang.textContent = current?.language ?? "";
    if (lines) lines.textContent = current ? plural(current.lineCount, "line") : "";
    // With no file open the status line has nothing to say about one.
    figure.querySelectorAll<HTMLElement>(".statusb [data-cp-file]").forEach((part) => {
      part.hidden = current === undefined;
    });

    applyNarration(next);
    intel.sync();
    filesSheet.show(next.sheet);

    applyView(next);
    applyFolds(next);
    applySelection(next);
    applyLayout(next);
    previous = next;

    if (!next.playing || next.step !== held) {
      window.clearTimeout(timer);
      held = next.playing ? next.step : null;
      if (held !== null) timer = window.setTimeout(() => send({ type: "tick" }), holdOf(held));
    }
  }

  const holdOf = (step: number) => stepHoldMs(project.stepText[step]);

  /** The popup covers the page and the Files sheet covers the code, so the phone's Back closes them, as it does every other overlay. */
  let layer: LayerHandle | null = null;
  function syncLayer() {
    const covering = state.expanded || state.sheet;
    if (covering && !layer) {
      layer = openLayer(() => {
        layer = null;
        send(state.expanded ? { type: "setExpanded", on: false } : { type: "closeSheet" });
      });
    } else if (!covering) {
      layer?.release();
      layer = null;
    }
  }

  function send(action: ReaderAction, options: { announce?: boolean } = {}) {
    const before = state;
    state = reduce(state, action);
    if (state === before) return;
    apply(state);
    syncLayer();
    // The Files sheet is a dialog: focus goes in when it opens and back to its button when it closes.
    if (state.sheet !== before.sheet) {
      const target = state.sheet ? '.cp-sheet .it[tabindex="0"]' : ".cp-fb";
      figure.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
    }
    if (state.focus !== before.focus) clearMatch();
    if (state.view !== before.view) saveViewOptions(browserStorage(), state.view);
    if (state.overlay === before.overlay && (action.type === "openQuickOpen" || action.type === "openFind")) {
      // Asking again for the overlay that is open puts the keyboard back in its field.
      (action.type === "openQuickOpen" ? quickOpen : find).open();
    }
    if (state.overlay !== before.overlay) {
      if (before.overlay === null) returnFocus = document.activeElement as HTMLElement | null;
      closeMenu();
      (state.overlay === "quickOpen" ? find : quickOpen).close();
      if (state.overlay === "quickOpen") quickOpen.open();
      else if (state.overlay === "find") find.open();
      else {
        quickOpen.close();
        find.close();
        clearMatch();
        giveFocusBack();
      }
    }
    if (state.expanded !== before.expanded) {
      if (state.expanded) {
        expandReturn = document.activeElement as HTMLElement | null;
        closeMenu();
        figure.querySelector<HTMLElement>(".cp-leave")?.focus();
      } else {
        giveFocusBack(expandReturn);
        expandReturn = null;
      }
    }
    const stepChanged = state.step !== before.step || state.focus !== before.focus;
    afterSend(before);
    if (stepChanged && state.focus) {
      reveal(state.focus.file, state.focus.ranges);
      if (options.announce !== false && state.step !== null) {
        announce(
          `Step ${state.step + 1} of ${state.steps.length}, ${project.stepText[state.step].replace(/[.!?]+$/, "")}, ${project.stepWhere[state.step].replace(" · ", " ")}`,
        );
      }
    }
  }

  /** The popup picks up where this browser left it, and tells a first-time reader how to move through it. */
  let restored = false;
  function afterSend(before: ReaderState) {
    if (state.expanded && !before.expanded) {
      showHint();
      if (!restored && !parseDeepLink(window.location.hash, slug, state.files)) restoreMemory();
      restored = true;
      const width = loadMemory(storage, page, slug).treeWidth;
      if (width !== undefined) setTreeWidth(width);
    }
    if (state.expanded && (state.active !== before.active || state.step !== before.step || state.split !== before.split)) {
      saveMemory(storage, page, slug, { ...(state.active ? { file: state.active } : {}), step: state.step, split: state.split });
    }
    if (!state.expanded && before.expanded) hint?.setAttribute("hidden", "");
  }
  function restoreMemory() {
    const memory = loadMemory(storage, page, slug);
    // Deferred: this runs inside a send, and the reducer must see the popup as already open.
    queueMicrotask(() => {
      if (memory.step !== undefined && memory.step !== null && memory.step < state.steps.length) send({ type: "goToStep", step: memory.step }, { announce: false });
      if (memory.file && byPath.has(memory.file) && memory.file !== state.active) send({ type: "openFile", path: memory.file });
      if (memory.split && byPath.has(memory.split) && memory.split !== state.active && canSplit() && state.split === null) send({ type: "openToSide", path: memory.split });
    });
  }

  // First use: one hint, once per browser, dismissed by the button or any key.
  let hint: HTMLElement | null = null;
  function showHint() {
    if (hintSeen(storage) || project.steps.length === 0) return;
    if (!hint) {
      const words = window.matchMedia("(hover: hover)").matches
        ? `Use ← and →${reducedMotion() ? "" : " or swipe"} to move between steps; the code follows. Press Esc to close.`
        : `${reducedMotion() ? "Tap Next" : "Swipe or tap Next"} to move between steps; the code follows. Tap a file to read it on its own.`;
      const done = el("button", { type: "button", class: "k-btn xs" }, "Got it");
      hint = el("div", { class: "cp-hint", role: "status" }, el("b", {}, "Step through this project"), el("span", {}, words), done);
      done.addEventListener("click", dismissHint);
      figure.append(hint);
    }
    hint.removeAttribute("hidden");
  }
  function dismissHint() {
    if (!hint) return;
    hint.remove();
    hint = null;
    markHintSeen(storage);
  }

  /** Sets the explorer's width for this popup; the stylesheet's own width is the fallback. */
  function setTreeWidth(width: number) {
    body.style.setProperty("--tw", `${clampTreeWidth(width, body.clientWidth)}px`);
  }

  function giveFocusBack(target: HTMLElement | null = returnFocus) {
    if (target === returnFocus) returnFocus = null;
    if (target && figure.contains(target) && target.isConnected && target.offsetParent !== null) target.focus({ preventScroll: true });
  }

  function closeMenu() {
    if (!menuOpen) return;
    menuOpen = false;
    viewMenu.close();
    figure.querySelector<HTMLElement>(".cp-view")?.setAttribute("aria-expanded", "false");
  }

  function toggleMenu() {
    if (menuOpen) {
      closeMenu();
      figure.querySelector<HTMLElement>(".cp-view")?.focus();
      return;
    }
    menuOpen = true;
    viewMenu.open();
    figure.querySelector<HTMLElement>(".cp-view")?.setAttribute("aria-expanded", "true");
  }

  /** A confirmation is the site's toast (bottom centre, announced), so nothing flashes inside the block. */
  function notice(text: string, tone: "ok" | "error" = "ok") {
    announce(text);
    showToast({ text, tone });
  }

  async function copyAndSay(text: string, done: string) {
    if (await copyText(text)) notice(done);
    else notice("Could not copy", "error");
  }

  function copySelection(what: "link" | "lines") {
    const selection = state.selection;
    if (!selection) return;
    const range: LineRange = [selection.from, selection.to];
    if (what === "link") {
      void copyAndSay(`${window.location.href.split("#")[0]}${deepLinkHash(slug, selection.file, [range])}`, `Copied a link to ${selection.file}, ${rangesLabel([range])}`);
    } else {
      const lines = (byPath.get(selection.file)?.text ?? "").split("\n").slice(selection.from - 1, selection.to);
      void copyAndSay(lines.join("\n"), `Copied ${plural(lines.length, "line")}`);
    }
  }

  /** Folds or unfolds at the line the keyboard is on: the selection, else the first lit line. */
  function foldAtCursor(mode: "fold" | "unfold") {
    const file = state.active;
    if (!file) return;
    const start = foldTarget(state.regions[file] ?? [], state.folded[file] ?? [], cursorLine(state, file), mode);
    if (start !== null) send({ type: "toggleFold", file, start });
  }

  /** Shift with an arrow key grows a selection a line at a time from the first line on screen. */
  function growSelection(code: HTMLElement, file: string, direction: 1 | -1) {
    const rows = linesOf(file).filter((row) => !row.hidden);
    if (rows.length === 0) return;
    const current = state.selection?.file === file ? state.selection : null;
    const head = current ? (current.anchor === current.from ? current.to : current.from) : null;
    const headRow = head === null ? null : rows.findIndex((row) => Number(row.dataset.line) === head);
    const start =
      headRow !== null && headRow !== -1
        ? headRow
        : Math.max(0, rows.findIndex((row) => row.offsetTop + row.offsetHeight > code.scrollTop));
    const target = rows[Math.max(0, Math.min(rows.length - 1, start + (current ? direction : 0)))];
    const line = Number(target.dataset.line);
    if (!current) send({ type: "selectLine", file, line, extend: false });
    else send({ type: "selectRange", file, from: current.anchor, to: line });
    keepInView(code, target, "y");
    placeChip();
  }

  function copyAll() {
    const entries = project.files.map((f) => ({ path: f.path, content: f.text }));
    void copyAndSay(copyAllText(entries), `Copied ${plural(entries.length, "file")}`);
  }

  function download() {
    const zip = buildZip(
      zipFileName(title).replace(/\.zip$/, ""),
      // The page keeps each file without its final newline; a file on disk should end with one.
      project.files.map((f) => ({ path: f.path, content: `${f.text}\n` })),
    );
    const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: "application/zip" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = zipFileName(title);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notice(`Downloaded ${zipFileName(title)}`);
  }

  /** Closes a tab; if the keyboard was in the tab strip, it moves to the tab that took over (or the file list). */
  function closeTab(path: string) {
    const hadFocus = tabs?.contains(document.activeElement) ?? false;
    send({ type: "closeTab", path });
    if (!hadFocus) return;
    const heir = state.active ? tabByPath.get(state.active)?.querySelector<HTMLElement>('[role="tab"]') : null;
    const candidates = [heir, figure.querySelector<HTMLElement>('.cp-tree .it[tabindex="0"]'), figure.querySelector<HTMLElement>(".cp-fb")];
    candidates.find((el) => el && el.offsetParent !== null)?.focus();
  }

  /** The "↩" link: shows the step's file again. It turns back into plain text, so the keyboard stays in the strip. */
  function returnToStep() {
    if (state.step === null) return;
    send({ type: "goToStep", step: state.step });
    figure.querySelector<HTMLElement>(".cp-narr")?.focus();
  }

  const onClick = (e: Event) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const fold = target.closest<HTMLElement>(".fo, .fc");
    if (fold) {
      const path = fold.closest<HTMLElement>(".cp-file")?.dataset.path;
      const start = Number(fold.closest<HTMLElement>(".ln")?.dataset.line);
      if (path && start) send({ type: "toggleFold", file: path, start });
      return;
    }
    const chipButton = target.closest<HTMLElement>("[data-chip]");
    if (chipButton?.dataset.chip === "github") return;
    if (chipButton) return copySelection(chipButton.dataset.chip === "link" ? "link" : "lines");
    const reference = target.closest<HTMLAnchorElement>("a.refchip, a.out-ref");
    if (reference) {
      e.preventDefault();
      const file = reference.dataset.file ?? "";
      const ranges = reference.dataset.lines ? parseRanges(reference.dataset.lines) : null;
      send(ranges ? { type: "showLines", file, ranges } : { type: "openFile", path: file });
      return;
    }
    const errand = target.closest<HTMLElement>("[data-errand]")?.dataset.errand;
    if (errand) {
      closeMenu();
      if (errand === "find") send({ type: "openFind" });
      else if (errand === "copy") copyAll();
      else if (errand === "zip") download();
      return;
    }
    if (target.closest(".cp-find")) return send({ type: state.overlay === "find" ? "closeOverlay" : "openFind" });
    if (target.closest(".cp-view")) return toggleMenu();
    if (target.closest(".cp-split")) return send({ type: "toggleSplit" });
    if (target.closest(".cp-expand")) return send({ type: "setExpanded", on: true });
    if (target.closest(".cp-leave")) return send({ type: "setExpanded", on: false });
    if (target.closest(".cp-sidex")) return send({ type: "toggleSplit" });
    const sideTarget = (e as MouseEvent).altKey && canSplit() ? (target.closest<HTMLElement>(".cp-tab, .tree .it[data-path]")?.dataset.path ?? null) : null;
    if (sideTarget) return send({ type: "openToSide", path: sideTarget });
    const row = target.closest<HTMLElement>(".tree .it");
    if (row) {
      if (row.dataset.path) send({ type: "openFile", path: row.dataset.path });
      else if (row.dataset.dir) send({ type: "toggleFolder", dir: row.dataset.dir });
      return;
    }
    const closeButton = target.closest<HTMLElement>(".cp-tab .x");
    if (closeButton) {
      closeTab(closeButton.closest<HTMLElement>(".cp-tab")?.dataset.path ?? "");
      return;
    }
    const tab = target.closest<HTMLElement>('.cp-tab [role="tab"]');
    if (tab) {
      send({ type: "openFile", path: tab.closest<HTMLElement>(".cp-tab")?.dataset.path ?? "" });
      return;
    }
    if (target.closest(".cp-sayh")) {
      const open = figure.classList.toggle("say-open");
      sayHandle?.setAttribute("aria-expanded", String(open));
      return;
    }
    const openFirst = target.closest<HTMLElement>("[data-open]")?.dataset.open;
    if (openFirst) return send({ type: "openFile", path: openFirst });
    if (target.closest(".cp-fb")) return send({ type: "openSheet" });
    if (target.closest(".scrim")) return send({ type: "closeSheet" });
    if (target.closest(".cp-copyall")) return copyAll();
    if (target.closest(".cp-zip")) return download();
    const pane = target.closest<HTMLElement>(".cp-pseg [data-pane]")?.dataset.pane;
    if (pane === "code" || pane === "files" || pane === "steps" || pane === "output") return send({ type: "setPane", pane });
    const tick = target.closest<HTMLElement>(".pl-tick[data-step], .cp-steps > li[data-step]");
    if (tick) {
      send({ type: "goToStep", step: Number(tick.dataset.step) });
      // Picking a step from the list is asking to see its lines.
      if (tick.matches("li")) send({ type: "setPane", pane: "code" });
      return;
    }
    const away = target.closest<HTMLElement>("[data-cp-where][data-away]");
    if (away) return returnToStep();
    const act = target.closest<HTMLElement>("[data-act]")?.dataset.act;
    if (act === "back" || act === "next" || act === "restart") send({ type: act });
    else if (act === "play") send({ type: state.playing ? "pause" : "play" });
    else if (act === "changes") send({ type: "setView", patch: { changes: state.view.changes === "diff" ? "result" : "diff" } });
  };

  /** Two readable panes need room: only a block wider than this offers a second one. */
  function canSplit(): boolean {
    return project.files.length > 1 && figure.clientWidth > (state.expanded ? POPUP_SPLIT_MIN_WIDTH : SPLIT_MIN_WIDTH);
  }

  let sideMenu: HTMLElement | null = null;
  function closeSideMenu() {
    sideMenu?.remove();
    sideMenu = null;
  }

  const onContextMenu = (e: MouseEvent) => {
    const path = (e.target as HTMLElement).closest<HTMLElement>(".cp-tab, .tree .it[data-path]")?.dataset.path;
    if (!path || !canSplit() || path === state.active) return;
    e.preventDefault();
    closeSideMenu();
    const open = el("button", { type: "button", class: "o", role: "menuitem" }, lineIcon("sideBySide"), el("b", {}, "Open to the side"));
    sideMenu = el("div", { class: "cp-menu cp-ctx", role: "menu", "aria-label": path }, open);
    open.addEventListener("click", () => {
      closeSideMenu();
      send({ type: "openToSide", path });
    });
    const box = figure.getBoundingClientRect();
    figure.append(sideMenu);
    sideMenu.style.left = `${Math.min(e.clientX - box.left, box.width - 220)}px`;
    sideMenu.style.top = `${e.clientY - box.top}px`;
    sideMenu.style.right = "auto";
    open.focus();
  };

  const onKeydown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (hint && !hint.hidden && e.key !== "Tab" && e.key !== "Shift") dismissHint();
    const mod = e.metaKey || e.ctrlKey;
    if (filterField && target === filterField) {
      if (e.key === "Escape" && filterField.value) {
        e.preventDefault();
        e.stopPropagation();
        filterField.value = "";
        applyTree(state);
      } else if (e.key === "Enter") {
        const first = figure.querySelector<HTMLElement>(".cp-tree .it[data-path]:not([hidden])");
        if (first?.dataset.path) send({ type: "openFile", path: first.dataset.path });
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        figure.querySelector<HTMLElement>(".cp-tree .it:not([hidden])")?.focus();
      }
      return;
    }
    if (e.key === "/" && !mod && filterField && state.expanded && !target.closest("input, textarea")) {
      e.preventDefault();
      filterField.focus();
      return;
    }
    if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "p") {
      e.preventDefault();
      send({ type: "openQuickOpen" });
      return;
    }
    if (mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === "e") {
      e.preventDefault();
      send({ type: "setExpanded", on: !state.expanded });
      return;
    }
    if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "g") {
      e.preventDefault();
      intel.gotoLine();
      return;
    }
    if (mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === "f") {
      e.preventDefault();
      send({ type: "openFind" });
      return;
    }
    if (mod && (e.altKey || e.shiftKey) && (e.code === "BracketLeft" || e.code === "BracketRight")) {
      e.preventDefault();
      foldAtCursor(e.code === "BracketLeft" ? "fold" : "unfold");
      return;
    }
    if (e.key === "Escape") {
      // One layer at a time, the innermost first.
      if (intel.close()) {
        // closed a code helper
      } else if (sideMenu) closeSideMenu();
      else if (menuOpen) {
        closeMenu();
        figure.querySelector<HTMLElement>(".cp-view")?.focus();
      } else if (state.overlay) send({ type: "closeOverlay" });
      else if (state.selection) send({ type: "clearSelection" });
      else if (state.expanded) send({ type: "setExpanded", on: false });
      else if (state.sheet) send({ type: "closeSheet" });
      else return;
      e.preventDefault();
      return;
    }
    if (e.key === "Tab" && menuOpen && viewMenu.element.contains(target)) trapFocus(e, viewMenu.element);
    else if (e.key === "Tab" && state.expanded) trapFocus(e, figure);
    if (e.shiftKey && !mod && !e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp") && target.matches(".cp-code")) {
      const file = target.closest<HTMLElement>(".cp-file")?.dataset.path;
      if (file) {
        e.preventDefault();
        growSelection(target, file, e.key === "ArrowDown" ? 1 : -1);
      }
      return;
    }
    if (target.matches("[data-cp-where][data-away]") && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      returnToStep();
      return;
    }
    if (target.closest(".cp-narr")) {
      // Arrows step from anywhere in the walkthrough; Space plays only from the strip itself, where it is not a button's click.
      if (e.key === "ArrowRight") send({ type: "next" });
      else if (e.key === "ArrowLeft") send({ type: "back" });
      else if (e.key === "Home" && state.steps.length > 0) send({ type: "goToStep", step: 0 });
      else if (e.key === "End" && state.steps.length > 0) send({ type: "goToStep", step: state.steps.length - 1 });
      else if (e.key === " " && target.matches(".cp-narr") && !reducedMotion()) send({ type: state.playing ? "pause" : "play" });
      else return;
      e.preventDefault();
      return;
    }
    if (target.matches('.cp-tab [role="tab"]')) {
      const path = target.closest<HTMLElement>(".cp-tab")?.dataset.path ?? "";
      const at = state.open.indexOf(path);
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const next = state.open[(at + (e.key === "ArrowRight" ? 1 : -1) + state.open.length) % state.open.length];
        e.preventDefault();
        send({ type: "openFile", path: next });
        tabByPath.get(next)?.querySelector<HTMLElement>('[role="tab"]')?.focus();
      } else if (e.key === "Delete") {
        e.preventDefault();
        closeTab(path);
      }
      return;
    }
    const row = target.closest<HTMLElement>(".tree .it");
    if (row) treeKey(e, row);
  };

  /** In the expanded popup, and in the View options popover, the keyboard stays inside `within`. */
  function trapFocus(e: KeyboardEvent, within: HTMLElement) {
    const stops = Array.from(
      within.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input, [tabindex="0"]'),
    ).filter((node) => node.offsetParent !== null && node.tabIndex >= 0);
    if (stops.length === 0) return;
    const at = stops.indexOf(document.activeElement as HTMLElement);
    const next = e.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : at === stops.length - 1 ? 0 : at + 1;
    e.preventDefault();
    stops[next].focus();
  }

  /** The file list is one tab stop; arrows move through it, left and right fold and unfold folders. */
  function treeKey(e: KeyboardEvent, row: HTMLElement) {
    const rows = Array.from(row.closest(".tree")!.querySelectorAll<HTMLElement>(".it")).filter((r) => !r.hidden);
    const at = rows.indexOf(row);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = rows[Math.max(0, Math.min(rows.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))];
      next.focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      rows[e.key === "Home" ? 0 : rows.length - 1].focus();
    } else if (row.dataset.dir && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      const open = !state.collapsed.includes(row.dataset.dir);
      if (open === (e.key === "ArrowLeft")) {
        e.preventDefault();
        send({ type: "toggleFolder", dir: row.dataset.dir });
      }
    }
  }

  function rovingTabindex(tree: HTMLElement) {
    const rows = Array.from(tree.querySelectorAll<HTMLElement>(".it")).filter((r) => !r.hidden);
    const stop = rows.find((r) => r.classList.contains("on")) ?? rows[0];
    tree.querySelectorAll<HTMLElement>(".it").forEach((r) => {
      r.tabIndex = r === stop ? 0 : -1;
    });
  }

  const onHash = () => {
    const link = parseDeepLink(window.location.hash, slug, state.files);
    const file = link && byPath.get(link.file);
    if (!link || !file || link.ranges.some(([, to]) => to > file.lineCount)) return;
    send({ type: "showLines", file: link.file, ranges: link.ranges }, { announce: false });
    figure.scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" });
  };

  // Picking lines: press a line number, drag down the gutter, or Shift-press to extend.
  let dragging: { file: string } | null = null;
  const lineAt = (x: number, y: number, file: string): number | null => {
    const row = document.elementFromPoint(x, y)?.closest<HTMLElement>(".cp-code .ln");
    return row && row.closest<HTMLElement>(".cp-file")?.dataset.path === file ? Number(row.dataset.line) : null;
  };
  const onPointerDown = (e: PointerEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const inFigure = figure.contains(target);
    if (state.expanded && !inFigure && e.button === 0) send({ type: "setExpanded", on: false });
    if (menuOpen && !viewMenu.element.contains(target) && !target.closest(".cp-view")) closeMenu();
    if (sideMenu && !sideMenu.contains(target)) closeSideMenu();
    if (state.overlay === "quickOpen" && !quickOpen.element.contains(target)) send({ type: "closeOverlay" });
    const gutter = inFigure && e.button === 0 ? target.closest<HTMLElement>(".cp-code .g") : null;
    if (gutter && !target.closest(".fo")) {
      const file = gutter.closest<HTMLElement>(".cp-file")?.dataset.path;
      const line = Number(gutter.closest<HTMLElement>(".ln")?.dataset.line);
      if (file && line) {
        e.preventDefault(); // no text selection while picking lines
        dragging = { file };
        send({ type: "selectLine", file, line, extend: e.shiftKey });
      }
      return;
    }
    if (state.selection && !target.closest(".cp-chip")) send({ type: "clearSelection" });
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    const line = lineAt(e.clientX, e.clientY, dragging.file);
    if (line !== null) send({ type: "selectRange", file: dragging.file, from: line, to: line });
  };
  const endDrag = () => {
    dragging = null;
  };
  const stopTabFade = tabs ? fadeEdges(tabs, "x") : null;

  const onFilterInput = () => applyTree(state);
  filterField?.addEventListener("input", onFilterInput);

  // The explorer's edge: drag it, or use the arrow keys when it has the keyboard; the width is remembered per block.
  let gripFrom: { x: number; width: number } | null = null;
  const onGripDown = (e: PointerEvent) => {
    const tree = figure.querySelector<HTMLElement>(".cp-tree");
    if (!tree) return;
    gripFrom = { x: e.clientX, width: tree.getBoundingClientRect().width };
    body.classList.add("sizing");
    grip?.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const onGripMove = (e: PointerEvent) => {
    if (gripFrom) setTreeWidth(gripFrom.width + (e.clientX - gripFrom.x) * (document.dir === "rtl" ? -1 : 1));
  };
  const onGripUp = () => {
    if (!gripFrom) return;
    gripFrom = null;
    body.classList.remove("sizing");
    const width = figure.querySelector<HTMLElement>(".cp-tree")?.getBoundingClientRect().width;
    if (width) saveMemory(storage, page, slug, { treeWidth: Math.round(width) });
  };
  const onGripKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const width = figure.querySelector<HTMLElement>(".cp-tree")?.getBoundingClientRect().width ?? 224;
    const step = (e.key === "ArrowRight" ? 16 : -16) * (document.dir === "rtl" ? -1 : 1);
    setTreeWidth(width + step);
    saveMemory(storage, page, slug, { treeWidth: Math.round(width + step) });
  };
  grip?.addEventListener("pointerdown", onGripDown);
  grip?.addEventListener("pointermove", onGripMove);
  grip?.addEventListener("pointerup", onGripUp);
  grip?.addEventListener("pointercancel", onGripUp);
  grip?.addEventListener("keydown", onGripKey);

  // On a touch screen a swipe along the code turns the steps. Code that scrolls sideways keeps its own gesture.
  let touchFrom: { x: number; y: number; at: number } | null = null;
  const onTouchStart = (e: TouchEvent) => {
    const touch = e.touches[0];
    const code = (e.target as HTMLElement).closest<HTMLElement>(".cp-code");
    const sideways = code ? code.scrollWidth > code.clientWidth + 1 : false;
    touchFrom = e.touches.length === 1 && project.steps.length > 0 && !sideways ? { x: touch.clientX, y: touch.clientY, at: e.timeStamp } : null;
  };
  const onTouchEnd = (e: TouchEvent) => {
    const from = touchFrom;
    touchFrom = null;
    if (!from || state.pane !== "code" || state.overlay) return;
    const touch = e.changedTouches[0];
    const direction = swipeDirection(touch.clientX - from.x, touch.clientY - from.y, e.timeStamp - from.at);
    if (direction) send({ type: direction === "next" ? "next" : "back" });
  };
  main.addEventListener("touchstart", onTouchStart, { passive: true });
  main.addEventListener("touchend", onTouchEnd, { passive: true });

  // What the project printed is one of the popup's parts on a phone. `runnableBlocks` says when there is something, and when it was put away.
  const outputTab = el("button", { type: "button", role: "tab", "data-pane": "output", "aria-selected": "false" }, "Output");
  const onOutput = (e: Event) => {
    const { shown } = (e as CustomEvent<OutputChange>).detail;
    if (shown) figure.querySelector(".cp-pseg")?.append(outputTab);
    else outputTab.remove();
    if (state.expanded) send({ type: "setPane", pane: shown ? "output" : "code" });
  };

  figure.dataset.cp = "live";
  apply(state);
  figure.addEventListener(OUTPUT_EVENT, onOutput);
  figure.addEventListener("click", onClick);
  figure.addEventListener("keydown", onKeydown);
  figure.addEventListener("contextmenu", onContextMenu);
  figure.addEventListener("scroll", placeChip, { capture: true, passive: true });
  document.addEventListener("pointerdown", onPointerDown);
  document.addEventListener("pointermove", onPointerMove);
  document.addEventListener("pointerup", endDrag);
  document.addEventListener("pointercancel", endDrag);
  // Find-in-page opens a file the browser matched inside a collapsed panel; its tab follows.
  const onBeforeMatch = (e: Event) => {
    const path = (e.target as HTMLElement | null)?.closest<HTMLElement>(".cp-file")?.dataset.path;
    if (path) send({ type: "openFile", path });
  };
  figure.addEventListener("beforematch", onBeforeMatch);
  window.addEventListener("hashchange", onHash);
  onHash();

  return () => {
    figure.removeEventListener(OUTPUT_EVENT, onOutput);
    outputTab.remove();
    filesSheet.dispose();
    figure.removeEventListener("click", onClick);
    figure.removeEventListener("keydown", onKeydown);
    figure.removeEventListener("contextmenu", onContextMenu);
    figure.removeEventListener("scroll", placeChip, { capture: true });
    document.removeEventListener("pointerdown", onPointerDown);
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerup", endDrag);
    document.removeEventListener("pointercancel", endDrag);
    filterField?.removeEventListener("input", onFilterInput);
    grip?.removeEventListener("pointerdown", onGripDown);
    grip?.removeEventListener("pointermove", onGripMove);
    grip?.removeEventListener("pointerup", onGripUp);
    grip?.removeEventListener("pointercancel", onGripUp);
    grip?.removeEventListener("keydown", onGripKey);
    main.removeEventListener("touchstart", onTouchStart);
    main.removeEventListener("touchend", onTouchEnd);
    intel.dispose();
    layer?.release();
    stopTabFade?.();
    ticksBar?.removeEventListener("pointerdown", onScrubDown);
    ticksBar?.removeEventListener("pointermove", onScrubMove);
    ticksBar?.removeEventListener("pointerup", onScrubEnd);
    ticksBar?.removeEventListener("pointercancel", onScrubEnd);
    for (const added of [thumb, peek, changesButton, flag, slowProbe]) added?.remove();
    controls?.removeAttribute("data-full");
    delete figure.dataset.sc;
    filterNone?.remove();
    sayHandle?.remove();
    figure.classList.remove("say-open");
    hint?.remove();
    body.style.removeProperty("--tw");
    document.documentElement.classList.remove("cp-expanded", "cp-closing");
    removeSpacer();
    closeSideMenu();
    clearMatch();
    // Hand back the server's markup as it was, so a block activated again starts clean.
    releaseNarrationSpace.forEach((release) => release());
    for (const added of [quickOpen.element, find.element, viewMenu.element, chip]) added.remove();
    figure.querySelectorAll(".fo, .fc, .cp-sidex").forEach((node) => node.remove());
    figure.querySelectorAll<HTMLElement>(".ln[hidden]").forEach((row) => (row.hidden = false));
    figure.querySelectorAll(".ln.pick, .ln.fold").forEach((row) => row.classList.remove("pick", "fold"));
    figure.classList.remove("wrap", "no-ln", "no-dim", "result", "finding", "expanded");
    figure.style.removeProperty("--cp-zoom");
    main.classList.remove("split");
    figure.removeEventListener("beforematch", onBeforeMatch);
    window.removeEventListener("hashchange", onHash);
    window.clearTimeout(timer);
    figure.dataset.cp = "idle";
  };
}
