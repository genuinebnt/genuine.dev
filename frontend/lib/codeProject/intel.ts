import { plural } from "../plural";
import { dropdownKey } from "../../components/ui/menuKeyboard";
import { lineIcon } from "../lineIcon";
import { el } from "./overlays";
import type { LineRange } from "./ranges";
import { outlineAt, SymbolIndex, wordAt, type CodeSymbol } from "./symbols";
import { writtenKeys } from "../keyNames";

/** What the reader gives the code helpers: the project's text and panels, and ways to move around in it. */
export interface IntelHost {
  readonly figure: HTMLElement;
  readonly files: readonly { path: string; text: string; panel: HTMLElement }[];
  readonly steps: readonly { file: string; ranges: readonly LineRange[] }[];
  /** Each step's colour, 1 to 10, for its margin badge. */
  readonly stepColor: readonly number[];
  active(): string | null;
  linesOf(path: string): HTMLElement[];
  /** `refocus`: a helper box that had the keyboard just closed, so the code takes it. */
  goTo(path: string, line: number, refocus?: boolean): void;
  goToStep(step: number): void;
}

export interface Intel {
  /** Puts the breadcrumb of the file now shown right, after a file or scroll change. */
  sync(): void;
  /** Opens the "go to line" box on the shown file. */
  gotoLine(): void;
  /** Closes the topmost helper that is open; says whether there was one. */
  close(): boolean;
  dispose(): void;
}

const KIND_LABEL: Record<CodeSymbol["kind"], string> = { fn: "fn", method: "fn", type: "type", impl: "impl", const: "const" };
const HOVER_DELAY_MS = 350;
const PEEK_LINES = 9;

interface Token {
  readonly file: string;
  readonly line: number;
  readonly word: string;
  readonly rect: DOMRect;
}

function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  if (typeof document.caretPositionFromPoint === "function") {
    const at = document.caretPositionFromPoint(x, y);
    return at ? { node: at.offsetNode, offset: at.offset } : null;
  }
  const range = (document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null }).caretRangeFromPoint?.(x, y);
  return range ? { node: range.startContainer, offset: range.startOffset } : null;
}

/** A DOM range over characters `start`..`end` of `root`'s text, across its token spans. */
function textRange(root: HTMLElement, start: number, end: number): Range | null {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let seen = 0;
  let began = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0;
    if (!began && start < seen + length) {
      range.setStart(node, start - seen);
      began = true;
    }
    if (began && end <= seen + length) {
      range.setEnd(node, end - seen);
      return range;
    }
    seen += length;
  }
  return null;
}

/** The identifier the pointer is on, in a code line, or `null`. */
function tokenAt(x: number, y: number): Token | null {
  const tx = document.elementFromPoint(x, y)?.closest<HTMLElement>(".cp-code .tx");
  const caret = caretAt(x, y);
  if (!tx || !caret || !tx.contains(caret.node)) return null;
  const before = document.createRange();
  before.setStart(tx, 0);
  before.setEnd(caret.node, caret.offset);
  const found = wordAt(tx.textContent ?? "", before.toString().length);
  if (!found) return null;
  const range = textRange(tx, found.start, found.start + found.word.length);
  const rect = range?.getBoundingClientRect();
  // The caret snaps to the nearest letter, so the pointer must really be over the word.
  if (!rect || x < rect.left - 1 || x > rect.right + 1 || y < rect.top - 1 || y > rect.bottom + 1) return null;
  const line = Number(tx.closest<HTMLElement>(".ln")?.dataset.line);
  const file = tx.closest<HTMLElement>(".cp-file")?.dataset.path;
  return file && line ? { file, line, word: found.word, rect } : null;
}

/**
 * Code helpers for the reader (board CodebaseWorkbench §5): hover on a name, go to its definition, peek, references,
 * the breadcrumb outline, go to line and the step margin. Names are matched as written, inside the project only.
 */
export function attachIntel(host: IntelHost): Intel {
  const { figure } = host;
  const index = new SymbolIndex(host.files.map((f) => ({ path: f.path, text: f.text })));
  const main = figure.querySelector<HTMLElement>(".cp-main");
  const cleanups: Array<() => void> = [];
  if (!main || host.files.every((f) => index.inFile(f.path).length === 0)) {
    return { sync() {}, gotoLine() {}, close: () => false, dispose() {} };
  }

  // ── hover card ────────────────────────────────────────────────────────────
  let hover: HTMLElement | null = null;
  let hoverTimer: number | null = null;
  let hoverToken: Token | null = null;
  /** The last name the reader pressed on, so F12 and Shift+F12 have something to act on. */
  let lastWord: string | null = null;

  function place(card: HTMLElement, rect: DOMRect) {
    const box = figure.getBoundingClientRect();
    card.style.left = `${Math.max(8, Math.min(rect.left - box.left, box.width - 340))}px`;
    card.style.top = `${rect.bottom - box.top + 6}px`;
  }

  function hideHover() {
    if (hoverTimer !== null) window.clearTimeout(hoverTimer);
    hoverTimer = null;
    hoverToken = null;
    hover?.remove();
    hover = null;
  }

  function showHover(token: Token) {
    const defs = index.definitions(token.word);
    if (defs.length === 0) return;
    const def = defs[0];
    const refs = index.references(token.word).length;
    const here = def.file === token.file && def.line === token.line;
    const card = el(
      "div",
      { class: "cp-hover", role: "tooltip" },
      el("div", { class: "hd" }, el("span", { class: "kd" }, KIND_LABEL[def.kind]), el("b", {}, def.container ? `${def.container}::${def.name}` : def.name), el("span", { class: "at" }, `${def.file}:${def.line}`)),
      el("pre", { class: "sig" }, def.signature),
      ...(def.doc ? [el("p", {}, def.doc)] : []),
      el(
        "div",
        { class: "ft" },
        ...(here ? [] : [el("button", { type: "button", "data-intel": "def" }, "Go to definition"), el("kbd", {}, writtenKeys("⌘ click"))]),
        el("button", { type: "button", "data-intel": "refs" }, plural(refs, "reference")),
      ),
    );
    hide();
    hover = card;
    hoverToken = token;
    figure.append(card);
    place(card, token.rect);
    card.addEventListener("click", (e) => {
      const what = (e.target as HTMLElement).closest<HTMLElement>("[data-intel]")?.dataset.intel;
      hideHover();
      if (what === "def") host.goTo(def.file, def.line);
      else if (what === "refs") showRefs(token.word);
    });
    function hide() {
      hover?.remove();
    }
  }

  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    if (hover?.contains(e.target as Node)) return;
    const over = tokenAt(e.clientX, e.clientY);
    if (over && hoverToken && over.word === hoverToken.word && over.line === hoverToken.line && over.file === hoverToken.file) return;
    hideHover();
    if (!over || index.definitions(over.word).length === 0) return;
    hoverTimer = window.setTimeout(() => showHover(over), HOVER_DELAY_MS);
  };
  const onLeave = (e: PointerEvent) => {
    if (!hover?.contains(e.relatedTarget as Node | null)) hideHover();
  };

  // ── go to definition (⌘/Ctrl click), remembering the last name pressed ───────
  const onClickCapture = (e: MouseEvent) => {
    const token = tokenAt(e.clientX, e.clientY);
    if (!token) return;
    lastWord = token.word;
    if (!(e.metaKey || e.ctrlKey)) return;
    const def = index.definitions(token.word)[0];
    if (!def) return;
    e.preventDefault();
    e.stopPropagation();
    hideHover();
    host.goTo(def.file, def.line);
  };

  // ── peek (F12) ────────────────────────────────────────────────────────────
  let peek: HTMLElement | null = null;
  function closePeek() {
    peek?.remove();
    peek = null;
  }
  function showPeek(word: string) {
    const def = index.definitions(word)[0];
    const at = host.active();
    const code = at ? host.files.find((f) => f.path === at)?.panel.querySelector<HTMLElement>(".cp-code") : null;
    if (!def || !code) return;
    closePeek();
    hideHover();
    // Under the line that mentions the name nearest the top of the view, so the peek opens where the reader is looking.
    const rows = host.linesOf(at!);
    const anchor = rows.find((r) => r.offsetTop + r.offsetHeight > code.scrollTop && r.textContent?.includes(word)) ?? rows[0];
    const last = Math.min(def.endLine, def.line + PEEK_LINES - 1);
    const body = el("div", { class: "pk-body" });
    host.linesOf(def.file).slice(def.line - 1, last).forEach((row) => {
      const copy = row.cloneNode(true) as HTMLElement;
      copy.classList.remove("foc", "pick", "fold", "hl", "add", "del", "flash");
      copy.hidden = false;
      copy.querySelectorAll(".fo, .fc, .bl").forEach((node) => node.remove());
      body.append(copy);
    });
    peek = el(
      "div",
      { class: "cp-peek", role: "dialog", "aria-label": `${def.name}, definition` },
      el("div", { class: "pk-h" }, el("b", {}, def.file), el("span", {}, `${def.line}–${last}`), el("span", { class: "sp" }), el("span", {}, "Esc closes · Enter opens")),
      body,
    );
    peek.tabIndex = -1;
    peek.style.top = `${anchor.offsetTop + anchor.offsetHeight}px`;
    peek.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      closePeek();
      host.goTo(def.file, def.line, true);
    });
    code.append(peek);
    peek.focus({ preventScroll: true });
  }

  // ── references ───────────────────────────────────────────────────────────
  let refs: HTMLElement | null = null;
  function closeRefs() {
    refs?.remove();
    refs = null;
  }
  function showRefs(word: string) {
    closeRefs();
    hideHover();
    const all = index.references(word);
    const byFile = new Map<string, typeof all>();
    for (const r of all) byFile.set(r.file, [...(byFile.get(r.file) ?? []), r]);
    const groups: HTMLElement[] = [];
    for (const [file, list] of byFile) {
      groups.push(el("div", { class: "rf-f" }, el("b", {}, file), el("span", {}, String(list.length))));
      for (const r of list) {
        const row = el("button", { type: "button", class: `rf-r${r.declaration ? " dec" : ""}`, "data-file": file, "data-line": String(r.line) });
        const text = r.text;
        row.append(el("i", {}, String(r.line)), el("span", {}, text.slice(Math.max(0, r.start - 24), r.start).trimStart(), el("mark", {}, text.slice(r.start, r.end)), text.slice(r.end, r.end + 60)));
        groups.push(row);
      }
    }
    refs = el(
      "div",
      { class: "cp-refs", role: "dialog", "aria-label": `References to ${word}` },
      el("div", { class: "rf-h" }, el("b", {}, `References · ${word}`), el("span", {}, `${all.length}`), el("button", { type: "button", class: "rf-x", "aria-label": "Close references" }, lineIcon("close", 14))),
      el("div", { class: "rf-b" }, ...(groups.length > 0 ? groups : [el("p", {}, "Not written anywhere in this project.")])),
    );
    refs.addEventListener("click", (e) => {
      const target = e.target as HTMLElement;
      if (target.closest(".rf-x")) return closeRefs();
      const row = target.closest<HTMLElement>(".rf-r");
      if (row) {
        closeRefs();
        host.goTo(row.dataset.file ?? "", Number(row.dataset.line), true);
      }
    });
    main!.append(refs);
    refs.querySelector<HTMLElement>(".rf-r")?.focus();
  }

  // ── breadcrumb outline ───────────────────────────────────────────────────
  const crumbs = new Map<string, HTMLButtonElement>();
  for (const file of host.files) {
    if (index.inFile(file.path).length === 0) continue;
    const crumb = el("button", { type: "button", class: "cp-crumb", "aria-haspopup": "menu", "aria-expanded": "false", hidden: true });
    file.panel.querySelector(".cp-path > .sp")?.before(crumb);
    crumbs.set(file.path, crumb);
  }
  let outline: HTMLElement | null = null;
  function closeOutline() {
    if (!outline) return;
    const held = outline.contains(document.activeElement);
    const opener = [...crumbs.values()].find((crumb) => crumb.getAttribute("aria-expanded") === "true");
    outline.remove();
    outline = null;
    if (held) opener?.focus({ preventScroll: true });
    crumbs.forEach((c) => c.setAttribute("aria-expanded", "false"));
  }
  function firstVisibleLine(code: HTMLElement): number {
    const rows = Array.from(code.querySelectorAll<HTMLElement>(".ln"));
    const row = rows.find((r) => !r.hidden && r.offsetTop + r.offsetHeight > code.scrollTop + 1);
    return Number(row?.dataset.line ?? 1);
  }
  function updateCrumb(path: string) {
    const crumb = crumbs.get(path);
    const code = host.files.find((f) => f.path === path)?.panel.querySelector<HTMLElement>(".cp-code");
    if (!crumb || !code) return;
    const chain = outlineAt(index.inFile(path) as CodeSymbol[], firstVisibleLine(code));
    // Above the first symbol the crumb still opens the outline, under the name "Symbols".
    crumb.hidden = false;
    crumb.textContent = chain.length === 0 ? "Symbols" : chain.map((s) => (s.kind === "impl" ? `impl ${s.name}` : s.kind === "type" ? s.name : `fn ${s.name}`)).join(" · ");
    crumb.append(el("span", { class: "cv" }, lineIcon("unfold", 12)));
  }
  function toggleOutline(path: string) {
    if (outline) return closeOutline();
    const crumb = crumbs.get(path);
    if (!crumb) return;
    const list = index.inFile(path);
    outline = el(
      "div",
      { class: "cp-outline", role: "menu", "aria-label": `Symbols in ${path}` },
      ...list.map((s) =>
        el("button", { type: "button", role: "menuitem", class: `ol ${s.kind === "method" ? "in" : ""}`, "data-line": String(s.line) }, el("i", {}, KIND_LABEL[s.kind]), el("span", {}, s.name), el("small", {}, String(s.line))),
      ),
    );
    outline.addEventListener("click", (e) => {
      const line = Number((e.target as HTMLElement).closest<HTMLElement>(".ol")?.dataset.line);
      if (!line) return;
      closeOutline();
      host.goTo(path, line, true);
    });
    outline.addEventListener("keydown", (event) => dropdownKey(event, outline, closeOutline));
    main!.append(outline);
    crumb.setAttribute("aria-expanded", "true");
    outline.querySelector<HTMLElement>(".ol")?.focus();
  }
  const onCrumbClick = (e: Event) => {
    const crumb = (e.target as HTMLElement).closest<HTMLButtonElement>(".cp-crumb");
    if (!crumb) return;
    const path = crumb.closest<HTMLElement>(".cp-file")?.dataset.path;
    if (path) toggleOutline(path);
  };
  let scrollFrame = 0;
  const onScroll = (e: Event) => {
    const code = (e.target as HTMLElement).closest?.(".cp-code");
    if (!code) return;
    hideHover();
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      const path = code.closest<HTMLElement>(".cp-file")?.dataset.path;
      if (path) updateCrumb(path);
    });
  };

  // ── go to line ────────────────────────────────────────────────────────────
  let goto: HTMLFormElement | null = null;
  function closeGoto() {
    goto?.remove();
    goto = null;
  }
  function openGoto() {
    const path = host.active();
    const count = host.files.find((f) => f.path === path)?.text.split("\n").length;
    if (!path || !count) return;
    if (goto) {
      goto.querySelector("input")?.focus();
      return;
    }
    const input = el("input", { type: "text", inputmode: "numeric", pattern: "[0-9]*", "aria-label": `Go to line, 1 to ${count}`, placeholder: `1–${count}`, autocomplete: "off" });
    goto = el("form", { class: "cp-goto" }, el("span", {}, "Go to line"), input);
    goto.addEventListener("submit", (e) => {
      e.preventDefault();
      const line = Math.min(count, Math.max(1, Number.parseInt(input.value, 10) || 0));
      closeGoto();
      if (line > 0) host.goTo(path, line, true);
    });
    main!.append(goto);
    input.focus();
  }

  // ── step margin ──────────────────────────────────────────────────────────
  // A badge on the first line each step points at, for the popup's margin; clicking one jumps to that step.
  const badges: HTMLElement[] = [];
  const badged = new Set<string>();
  host.steps.forEach((step, i) => {
    const line = step.ranges[0]?.[0];
    const key = `${step.file}:${line}`;
    if (!line || badged.has(key)) return;
    const row = host.linesOf(step.file)[line - 1];
    if (!row) return;
    badged.add(key);
    const badge = el("button", { type: "button", class: "bl", "data-step": String(i), "data-color": String(host.stepColor[i] ?? 1), "aria-label": `Step ${i + 1} starts here`, tabindex: "-1" }, String(i + 1));
    row.prepend(badge);
    badges.push(badge);
  });
  const onBadge = (e: Event) => {
    const badge = (e.target as HTMLElement).closest<HTMLElement>(".bl");
    if (!badge) return;
    e.stopPropagation();
    host.goToStep(Number(badge.dataset.step));
  };

  const onDocPointer = (e: PointerEvent) => {
    const t = e.target as Node;
    if (outline && !outline.contains(t) && !(t as HTMLElement).closest?.(".cp-crumb")) closeOutline();
    if (peek && !peek.contains(t)) closePeek();
    if (refs && !refs.contains(t)) closeRefs();
    if (goto && !goto.contains(t)) closeGoto();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "F12" && lastWord) {
      e.preventDefault();
      if (e.shiftKey) showRefs(lastWord);
      else showPeek(lastWord);
    }
  };

  figure.addEventListener("pointermove", onMove);
  figure.addEventListener("pointerleave", onLeave);
  figure.addEventListener("click", onClickCapture, true);
  figure.addEventListener("click", onCrumbClick);
  figure.addEventListener("click", onBadge, true);
  figure.addEventListener("scroll", onScroll, { capture: true, passive: true });
  figure.addEventListener("keydown", onKey);
  document.addEventListener("pointerdown", onDocPointer);
  cleanups.push(
    () => figure.removeEventListener("pointermove", onMove),
    () => figure.removeEventListener("pointerleave", onLeave),
    () => figure.removeEventListener("click", onClickCapture, true),
    () => figure.removeEventListener("click", onCrumbClick),
    () => figure.removeEventListener("click", onBadge, true),
    () => figure.removeEventListener("scroll", onScroll, { capture: true }),
    () => figure.removeEventListener("keydown", onKey),
    () => document.removeEventListener("pointerdown", onDocPointer),
  );

  return {
    sync() {
      crumbs.forEach((_, path) => updateCrumb(path));
    },
    gotoLine: openGoto,
    close() {
      const open = peek ?? refs ?? outline ?? goto ?? hover;
      if (!open) return false;
      if (peek) closePeek();
      else if (refs) closeRefs();
      else if (outline) closeOutline();
      else if (goto) closeGoto();
      else hideHover();
      return true;
    },
    dispose() {
      cleanups.forEach((undo) => undo());
      hideHover();
      closePeek();
      closeRefs();
      closeOutline();
      closeGoto();
      badges.forEach((b) => b.remove());
      crumbs.forEach((c) => c.remove());
    },
  };
}
