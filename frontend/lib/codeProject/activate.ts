import { parseRanges, rangesLabel, type LineRange } from "./ranges";
import {
  initialState,
  isHiddenByFolder,
  parseDeepLink,
  PLAY_STEP_MS,
  reduce,
  type ReaderAction,
  type ReaderState,
  type Step,
} from "./reader";
import { buildZip, copyAllText, zipFileName } from "./zip";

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

function activateOne(figure: HTMLElement): () => void {
  const project = readProject(figure);
  const byPath = new Map(project.files.map((f) => [f.path, f]));
  const tabs = figure.querySelector<HTMLElement>(".cp-tabs");
  const tabByPath = new Map(
    Array.from(figure.querySelectorAll<HTMLElement>(".cp-tab")).map((tab) => [tab.dataset.path ?? "", tab]),
  );
  const live = figure.querySelector<HTMLElement>(".cp-live");
  const title = figure.dataset.title ?? "project";
  const slug = figure.id;

  const openAtStart = Array.from(figure.querySelectorAll<HTMLElement>(".cp-tab:not([hidden])")).map((t) => t.dataset.path ?? "");
  let state: ReaderState = initialState({
    files: project.files.map((f) => f.path),
    steps: project.steps,
    open: openAtStart,
    active: figure.querySelector<HTMLElement>(".cp-tab.on")?.dataset.path ?? openAtStart[0] ?? null,
  });
  let timer: number | null = null;
  // Every file may carry stale marks the first time (a block re-activated after its markup was kept).
  let litPaths = new Set(project.files.map((f) => f.path));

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
    const top = first.offsetTop;
    const bottom = last.offsetTop + last.offsetHeight;
    if (top >= code.scrollTop && bottom <= code.scrollTop + code.clientHeight - 16) return;
    code.scrollTo({ top: Math.max(0, top - first.offsetHeight * 2), behavior: reducedMotion() ? "auto" : "smooth" });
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
    const play = narr.querySelector<HTMLButtonElement>('[data-act="play"]');
    if (play) {
      play.textContent = next.playing ? "Pause" : "Play";
      play.classList.toggle("on", next.playing);
    }
    const count = narr.querySelector<HTMLElement>("[data-cp-count]");
    if (count) count.textContent = at === null ? `${total} steps` : `step ${at + 1} of ${total}`;
    narr.querySelectorAll<HTMLElement>(".pl-tick").forEach((tick, i) => {
      tick.classList.toggle("past", at !== null && i < at);
      tick.classList.toggle("now", i === at);
    });
  }

  function apply(next: ReaderState) {
    // Tabs: open ones in the order they were opened, the active one marked. A tab is only moved when its
    // place changed, because moving the focused one in the DOM would drop the keyboard's place.
    if (tabs) {
      const visible = next.open.flatMap((path) => tabByPath.get(path) ?? []);
      const placed = Array.from(tabs.querySelectorAll<HTMLElement>(".cp-tab:not([hidden])"));
      if (visible.some((tab, i) => tab !== placed[i])) visible.forEach((tab) => tabs.appendChild(tab));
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
      const active = file.path === next.active;
      if (active) file.panel.removeAttribute("hidden");
      else file.panel.setAttribute("hidden", "until-found");
    }
    figure.querySelector<HTMLElement>(".cp-empty")!.hidden = next.active !== null;
    applyFocus(next);

    // The file list, in the block and in the phone sheet.
    figure.querySelectorAll<HTMLElement>(".tree .it").forEach((row) => {
      const path = row.dataset.path;
      const dir = row.dataset.dir;
      row.hidden = isHiddenByFolder(path ?? dir ?? "", next.collapsed);
      if (path) {
        row.classList.toggle("on", path === next.active);
        row.setAttribute("aria-selected", String(path === next.active));
      } else if (dir) {
        const open = !next.collapsed.includes(dir);
        row.setAttribute("aria-expanded", String(open));
        const caret = row.querySelector<HTMLElement>(".k");
        if (caret) caret.textContent = open ? "▾" : "▸";
      }
    });
    figure.querySelectorAll<HTMLElement>(".tree").forEach(rovingTabindex);
    const activeRow = figure.querySelector<HTMLElement>(".cp-tree .it.on");
    const treePane = figure.querySelector<HTMLElement>(".cp-tree");
    if (activeRow && treePane) keepInView(treePane, activeRow, "y");

    const current = next.active ? byPath.get(next.active) : undefined;
    const lang = figure.querySelector<HTMLElement>("[data-cp-lang]");
    const lines = figure.querySelector<HTMLElement>("[data-cp-lines]");
    if (lang) lang.textContent = current?.language ?? "";
    if (lines) lines.textContent = current ? `${current.lineCount} line${current.lineCount === 1 ? "" : "s"}` : "";
    // With no file open the status line has nothing to say about one.
    figure.querySelectorAll<HTMLElement>(".statusb [data-cp-file]").forEach((part) => {
      part.hidden = current === undefined;
    });

    applyNarration(next);
    figure.classList.toggle("sheet-open", next.sheet);

    // Play runs on a wall-clock timer, so it paces the same at 60, 120 and 144 Hz.
    if (next.playing && timer === null) {
      timer = window.setInterval(() => send({ type: "tick" }), PLAY_STEP_MS);
    } else if (!next.playing && timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
  }

  function send(action: ReaderAction, options: { announce?: boolean } = {}) {
    const before = state;
    state = reduce(state, action);
    if (state === before) return;
    apply(state);
    // The Files sheet is a dialog: focus goes in when it opens and back to its button when it closes.
    if (state.sheet !== before.sheet) {
      const target = state.sheet ? '.cp-sheet .it[tabindex="0"]' : ".cp-fb";
      figure.querySelector<HTMLElement>(target)?.focus();
    }
    const stepChanged = state.step !== before.step || state.focus !== before.focus;
    if (stepChanged && state.focus) {
      reveal(state.focus.file, state.focus.ranges);
      if (options.announce !== false && state.step !== null) {
        announce(
          `Step ${state.step + 1} of ${state.steps.length}, ${project.stepText[state.step].replace(/[.!?]+$/, "")}, ${project.stepWhere[state.step].replace(" · ", " ")}`,
        );
      }
    }
  }

  function copyAll() {
    const entries = project.files.map((f) => ({ path: f.path, content: f.text }));
    if (!navigator.clipboard) return announce("Could not copy");
    void navigator.clipboard.writeText(copyAllText(entries)).then(
      () => {
        announce(`Copied all ${entries.length} files`);
        const button = figure.querySelector<HTMLElement>(".cp-copyall");
        if (button) {
          const original = button.dataset.tip ?? "";
          button.dataset.tip = `Copied all ${entries.length} files`;
          window.setTimeout(() => {
            button.dataset.tip = original;
          }, 1600);
        }
      },
      () => announce("Could not copy"),
    );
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
    announce("Downloaded the project as a zip");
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
    if (target.closest(".cp-fb")) return send({ type: "openSheet" });
    if (target.closest(".scrim")) return send({ type: "closeSheet" });
    if (target.closest(".cp-copyall")) return copyAll();
    if (target.closest(".cp-zip")) return download();
    const tick = target.closest<HTMLElement>(".pl-tick[data-step]");
    if (tick) return send({ type: "goToStep", step: Number(tick.dataset.step) });
    const away = target.closest<HTMLElement>("[data-cp-where][data-away]");
    if (away) return returnToStep();
    const act = target.closest<HTMLElement>("[data-act]")?.dataset.act;
    if (act === "back" || act === "next" || act === "restart") send({ type: act });
    else if (act === "play") send({ type: state.playing ? "pause" : "play" });
  };

  const onKeydown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (e.key === "Escape" && state.sheet) {
      e.preventDefault();
      send({ type: "closeSheet" });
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

  figure.dataset.cp = "live";
  apply(state);
  figure.addEventListener("click", onClick);
  figure.addEventListener("keydown", onKeydown);
  // Find-in-page opens a file the browser matched inside a collapsed panel; its tab follows.
  const onBeforeMatch = (e: Event) => {
    const path = (e.target as HTMLElement | null)?.closest<HTMLElement>(".cp-file")?.dataset.path;
    if (path) send({ type: "openFile", path });
  };
  figure.addEventListener("beforematch", onBeforeMatch);
  window.addEventListener("hashchange", onHash);
  onHash();

  return () => {
    figure.removeEventListener("click", onClick);
    figure.removeEventListener("keydown", onKeydown);
    figure.removeEventListener("beforematch", onBeforeMatch);
    window.removeEventListener("hashchange", onHash);
    if (timer !== null) window.clearInterval(timer);
    figure.dataset.cp = "idle";
  };
}
