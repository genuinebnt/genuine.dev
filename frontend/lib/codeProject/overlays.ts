import type { MenuIconName } from "../../components/ui/menuIcons";
import { lineIcon } from "../lineIcon";
import { plural } from "../plural";
import { groupByFile, searchProject, DEFAULT_SEARCH, MAX_HITS, type Hit, type SearchOptions } from "./search";
import { parseQuickQuery, rankFiles } from "./quickOpen";
import { rangesLabel, type LineRange } from "./ranges";
import { TEXT_SIZES, stepTextSize, type ViewOptions } from "./viewOptions";

/** Builds an element with text only: nothing a post's author wrote ever goes through `innerHTML` here. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | boolean> = {},
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === false) continue;
    node.setAttribute(name, value === true ? "" : value);
  }
  node.append(...children);
  return node;
}

/** `text` with the characters at `indices` (relative to `offset` in the full string) marked. */
function marked(text: string, offset: number, indices: readonly number[]): Array<Node | string> {
  const out: Array<Node | string> = [];
  let run = "";
  let hit = false;
  const flush = () => {
    if (run !== "") out.push(hit ? el("mark", {}, run) : run);
    run = "";
  };
  [...text].forEach((ch, i) => {
    const isHit = indices.includes(offset + i);
    if (isHit !== hit) flush();
    hit = isHit;
    run += ch;
  });
  flush();
  return out;
}

function extensionOf(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1, dot + 5) : name.slice(0, 3);
}

/** Moves `row` into view inside `list` along the vertical axis, without scrolling the page. */
function keepRowInView(list: HTMLElement, row: HTMLElement) {
  const box = list.getBoundingClientRect();
  const at = row.getBoundingClientRect();
  if (at.top < box.top) list.scrollTop -= box.top - at.top;
  else if (at.bottom > box.bottom) list.scrollTop += at.bottom - box.bottom;
}

let nextId = 0;
const uniqueId = (prefix: string) => `${prefix}-${++nextId}`;

// ── quick open ───────────────────────────────────────────────────────────────

export interface QuickOpenHost {
  readonly paths: readonly string[];
  readonly stepFiles: ReadonlySet<string>;
  readonly stepCounts: ReadonlyMap<string, number>;
  readonly lineCounts: ReadonlyMap<string, number>;
  recent(): readonly string[];
  choose(path: string, ranges: LineRange[] | null): void;
}

export interface Overlay {
  readonly element: HTMLElement;
  /** Shows it and puts the keyboard in its field. */
  open(): void;
  /** Hides it; focus is the caller's to put back. */
  close(): void;
}

/** ⌘P: a typeahead over the project's paths. `name:23` and `name:23-28` open at those lines. */
export function createQuickOpen(host: QuickOpenHost): Overlay {
  const listId = uniqueId("cp-qo");
  const input = el("input", {
    type: "text",
    role: "combobox",
    "aria-label": "Go to file",
    "aria-expanded": "true",
    "aria-controls": listId,
    "aria-autocomplete": "list",
    autocomplete: "off",
    autocapitalize: "off",
    spellcheck: "false",
    placeholder: "File name, or name:23-28",
  });
  const list = el("div", { id: listId, role: "listbox", "aria-label": "Files", class: "list" });
  const element = el(
    "div",
    { class: "qo", role: "dialog", "aria-label": "Go to file", hidden: true },
    el("div", { class: "in" }, input),
    list,
    el(
      "div",
      { class: "ft" },
      el("span", {}, el("kbd", {}, "↑"), " ", el("kbd", {}, "↓"), " move"),
      el("span", {}, el("kbd", {}, "↵"), " open"),
      el("span", {}, el("kbd", {}, "Esc"), " close"),
    ),
  );

  let items: ReturnType<typeof rankFiles> = [];
  let ranges: LineRange[] | null = null;
  let active = 0;

  function sublabel(path: string): string {
    const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "";
    const parts = [dir];
    const steps = host.stepCounts.get(path) ?? 0;
    if (steps > 0) parts.push(plural(steps, "step"));
    if (ranges) {
      const lines = host.lineCounts.get(path) ?? 0;
      parts.push(ranges.every(([, to]) => to <= lines) ? `lines ${rangesLabel(ranges)}` : `${lines} lines only`);
    }
    return parts.filter(Boolean).join(" · ");
  }

  function render() {
    const query = parseQuickQuery(input.value);
    ranges = query.ranges;
    items = rankFiles(host.paths, query.name, { recent: host.recent(), stepFiles: host.stepFiles });
    active = Math.min(active, Math.max(0, items.length - 1));
    list.replaceChildren();
    let group = "";
    items.forEach((item, i) => {
      if (item.group !== group) {
        group = item.group;
        list.append(el("div", { class: "grp", role: "presentation" }, group));
      }
      const nameStart = item.path.lastIndexOf("/") + 1;
      const row = el(
        "div",
        { class: i === active ? "r on" : "r", role: "option", id: `${listId}-${i}`, "aria-selected": String(i === active), "data-i": String(i) },
        el("span", { class: "ext" }, extensionOf(item.path)),
        el("span", { class: "nm" }, ...marked(item.path.slice(nameStart), nameStart, item.indices)),
        el("small", {}, sublabel(item.path)),
      );
      list.append(row);
    });
    if (items.length === 0) list.append(el("div", { class: "none" }, `No file matches “${query.name}”`));
    if (items.length > 0) input.setAttribute("aria-activedescendant", `${listId}-${active}`);
    else input.removeAttribute("aria-activedescendant");
  }

  function move(to: number) {
    if (items.length === 0) return;
    active = (to + items.length) % items.length;
    list.querySelectorAll<HTMLElement>(".r").forEach((row, i) => {
      row.classList.toggle("on", i === active);
      row.setAttribute("aria-selected", String(i === active));
    });
    input.setAttribute("aria-activedescendant", `${listId}-${active}`);
    const row = list.querySelector<HTMLElement>(".r.on");
    if (row) keepRowInView(list, row);
  }

  function choose() {
    const item = items[active];
    if (!item) return;
    const lines = host.lineCounts.get(item.path) ?? 0;
    host.choose(item.path, ranges && ranges.every(([, to]) => to <= lines) ? ranges : null);
  }

  input.addEventListener("input", () => {
    active = 0;
    render();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") move(active + 1);
    else if (e.key === "ArrowUp") move(active - 1);
    else if (e.key === "Home" && e.ctrlKey) move(0);
    else if (e.key === "Enter") choose();
    // The typeahead is one stop: Tab would drop the keyboard behind it with the list still open.
    else if (e.key !== "Tab") return;
    e.preventDefault();
  });
  // Pressing a row must not take focus away from the field.
  list.addEventListener("pointerdown", (e) => e.preventDefault());
  list.addEventListener("click", (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".r");
    if (!row) return;
    active = Number(row.dataset.i);
    choose();
  });

  return {
    element,
    open() {
      input.value = "";
      active = 0;
      render();
      element.hidden = false;
      input.focus();
    },
    close() {
      element.hidden = true;
    },
  };
}

// ── find in project ─────────────────────────────────────────────────────────

export interface FindHost {
  files(): readonly { path: string; text: string }[];
  /** A result was chosen: show that line. */
  choose(hit: Hit): void;
  close(): void;
}

export interface FindPanel extends Overlay {
  /** The text typed, for marking the lines the reader lands on. */
  query(): { text: string; options: SearchOptions };
}

/** ⌘⇧F: case, whole word and regular expression, results grouped by file, capped at 200. */
export function createFindPanel(host: FindHost): FindPanel {
  const listId = uniqueId("cp-find");
  const input = el("input", {
    type: "text",
    role: "combobox",
    "aria-label": "Find in project",
    "aria-expanded": "true",
    "aria-controls": listId,
    "aria-autocomplete": "list",
    autocomplete: "off",
    autocapitalize: "off",
    spellcheck: "false",
    placeholder: "Find in project",
  });
  const toggle = (label: string, text: string) => el("button", { type: "button", "aria-pressed": "false", title: label, "aria-label": label }, text);
  const caseButton = toggle("Match case", "Aa");
  const wordButton = toggle("Whole word", "ab");
  const regexButton = toggle("Regular expression", ".*");
  const globInput = el("input", { type: "text", "aria-label": "Only in files matching", autocomplete: "off", autocapitalize: "off", spellcheck: "false", placeholder: "Files: src/**, *.rs" });
  const count = el("span", { class: "n", role: "status", "aria-live": "polite" });
  const close = el("button", { type: "button", class: "ib on", "aria-label": "Close find", "data-tip": "Close find" });
  close.innerHTML =
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.25"/><path d="m10.25 10.25 3.25 3.25"/></svg>';
  const list = el("div", { id: listId, class: "res", role: "listbox", "aria-label": "Results" });
  const element = el(
    "div",
    { class: "cp-findp", role: "search", "aria-label": "Find in project", hidden: true },
    el("div", { class: "fbar" }, el("b", {}, "Find"), count, el("span", { class: "sp" }), close),
    el("div", { class: "sin" }, input, el("span", { class: "tg" }, caseButton, wordButton, regexButton)),
    el("div", { class: "sin sg" }, globInput),
    list,
  );

  let options: SearchOptions = DEFAULT_SEARCH;
  let hits: readonly Hit[] = [];
  let active = 0;

  function snippet(hit: Hit): Array<Node | string> {
    const lead = hit.text.length - hit.text.trimStart().length;
    const from = Math.max(lead, hit.start - 24);
    const text = hit.text.slice(from, hit.end + 80);
    return [from > lead ? "…" : "", ...marked(text, from, Array.from({ length: hit.end - hit.start }, (_, i) => hit.start + i))];
  }

  function render() {
    const result = searchProject(host.files(), input.value, { ...options, glob: globInput.value });
    hits = result.hits;
    active = 0;
    list.replaceChildren();
    if (result.error) {
      count.textContent = "";
      list.append(el("div", { class: "none" }, `Not a valid expression: ${result.error}`));
      return;
    }
    if (input.value === "") {
      count.textContent = "";
      return;
    }
    const n = hits.length;
    count.textContent =
      n === 0
        ? "no results"
        : `${result.truncated ? `first ${MAX_HITS}` : n} result${n === 1 ? "" : "s"} in ${plural(result.fileCount, "file")}`;
    if (n === 0) list.append(el("div", { class: "none" }, `Nothing matches “${input.value}”`));
    let index = 0;
    for (const group of groupByFile(hits)) {
      list.append(
        el("div", { class: "f", role: "presentation" }, el("span", { class: "ext" }, extensionOf(group.file)), el("span", { class: "nm" }, group.file), el("small", {}, String(group.hits.length))),
      );
      for (const hit of group.hits) {
        const i = index++;
        list.append(
          el(
            "div",
            { class: i === 0 ? "m on" : "m", role: "option", id: `${listId}-${i}`, "aria-selected": String(i === 0), "data-i": String(i) },
            el("i", {}, String(hit.line)),
            el("span", { class: "nm" }, ...snippet(hit)),
          ),
        );
      }
    }
    if (result.truncated) list.append(el("div", { class: "none" }, `Showing the first ${MAX_HITS}. Narrow the search to see the rest.`));
    if (hits.length > 0) input.setAttribute("aria-activedescendant", `${listId}-0`);
    else input.removeAttribute("aria-activedescendant");
  }

  function move(to: number) {
    if (hits.length === 0) return;
    active = (to + hits.length) % hits.length;
    list.querySelectorAll<HTMLElement>(".m").forEach((row, i) => {
      row.classList.toggle("on", i === active);
      row.setAttribute("aria-selected", String(i === active));
    });
    input.setAttribute("aria-activedescendant", `${listId}-${active}`);
    const row = list.querySelector<HTMLElement>(".m.on");
    if (row) keepRowInView(list, row);
  }

  function chooseActive() {
    const hit = hits[active];
    if (hit) host.choose(hit);
  }

  function flip(button: HTMLElement, key: "caseSensitive" | "wholeWord" | "regex") {
    options = { ...options, [key]: !options[key] };
    button.setAttribute("aria-pressed", String(options[key]));
    button.classList.toggle("on", options[key]);
    render();
    input.focus();
  }

  caseButton.addEventListener("click", () => flip(caseButton, "caseSensitive"));
  wordButton.addEventListener("click", () => flip(wordButton, "wholeWord"));
  regexButton.addEventListener("click", () => flip(regexButton, "regex"));
  close.addEventListener("click", () => host.close());
  input.addEventListener("input", render);
  globInput.addEventListener("input", render);
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") move(active + 1);
    else if (e.key === "ArrowUp") move(active - 1);
    else if (e.key === "Enter") chooseActive();
    else return;
    e.preventDefault();
  });
  list.addEventListener("pointerdown", (e) => e.preventDefault());
  list.addEventListener("click", (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".m");
    if (!row) return;
    move(Number(row.dataset.i));
    chooseActive();
    input.focus();
  });

  return {
    element,
    query: () => ({ text: input.value, options }),
    open() {
      element.hidden = false;
      input.focus();
      input.select();
      render();
    },
    close() {
      element.hidden = true;
    },
  };
}

// ── view options ─────────────────────────────────────────────────────────────

export interface ViewMenuHost {
  view(): ViewOptions;
  set(patch: Partial<ViewOptions>): void;
  /** Whether any file has added or removed lines; "Changes" is only offered then. */
  hasChanges: boolean;
  /** Whether the project names a repository; "Open in GitHub" is only offered then. */
  hasRepo: boolean;
}

export interface ViewMenu extends Overlay {
  /** Redraws the switches from the current options. */
  sync(): void;
}

/** The popover behind the header's View button: wrap, numbers, dimming, size and diff or result. */
export function createViewMenu(host: ViewMenuHost): ViewMenu {
  const sw = (icon: MenuIconName, label: string, key: "wrap" | "lineNumbers" | "dim") => {
    const button = el("button", { type: "button", role: "switch", class: "o", "aria-checked": "false" }, lineIcon(icon), el("b", {}, label), el("span", { class: "sw", "aria-hidden": "true" }));
    button.addEventListener("click", () => host.set({ [key]: !host.view()[key] }));
    return { button, key };
  };
  const switches = [sw("wrapLines", "Wrap long lines", "wrap"), sw("numbers", "Line numbers", "lineNumbers"), sw("focus", "Dim unlit lines", "dim")];

  const smaller = el("button", { type: "button", "aria-label": "Smaller text" }, "A-");
  const larger = el("button", { type: "button", "aria-label": "Larger text" }, "A+");
  const percent = el("span", { "aria-live": "polite" });
  smaller.addEventListener("click", () => host.set({ textSize: stepTextSize(host.view().textSize, -1) }));
  larger.addEventListener("click", () => host.set({ textSize: stepTextSize(host.view().textSize, 1) }));
  const size = el("div", { class: "o" }, lineIcon("text"), el("b", {}, "Text size"), el("span", { class: "sz" }, smaller, percent, larger));

  const diff = el("button", { type: "button", "aria-pressed": "true" }, "Diff");
  const result = el("button", { type: "button", "aria-pressed": "false" }, "Result");
  diff.addEventListener("click", () => host.set({ changes: "diff" }));
  result.addEventListener("click", () => host.set({ changes: "result" }));
  const changes = el("div", { class: "o", hidden: !host.hasChanges }, lineIcon("changes"), el("b", {}, "Changes"), el("span", { class: "seg" }, diff, result));

  // On a phone the header keeps only what is pressed most, and what else it does is said in words here.
  const errand = (name: string, icon: MenuIconName, label: string) => el("button", { type: "button", class: "o", "data-errand": name }, lineIcon(icon), el("b", {}, label));
  const errands = el(
    "div",
    { class: "cp-errands" },
    errand("find", "search", "Find in project"),
    errand("copy", "duplicate", "Copy all files"),
    errand("zip", "download", "Download .zip"),
    ...(host.hasRepo ? [el("a", { class: "o cp-gh", target: "_blank", rel: "noopener noreferrer" }, lineIcon("out"), el("b", {}, "Open in GitHub"))] : []),
    el("div", { class: "sep" }),
  );

  const element = el(
    "div",
    { class: "cp-menu", role: "dialog", "aria-label": "View options", hidden: true },
    errands,
    ...switches.map((s) => s.button),
    el("div", { class: "sep" }),
    size,
    changes,
  );

  function sync() {
    const view = host.view();
    for (const { button, key } of switches) {
      button.setAttribute("aria-checked", String(view[key]));
      button.querySelector(".sw")?.classList.toggle("on", view[key]);
    }
    percent.textContent = `${view.textSize}%`;
    (smaller as HTMLButtonElement).disabled = view.textSize <= TEXT_SIZES[0];
    (larger as HTMLButtonElement).disabled = view.textSize >= TEXT_SIZES[TEXT_SIZES.length - 1];
    diff.setAttribute("aria-pressed", String(view.changes === "diff"));
    result.setAttribute("aria-pressed", String(view.changes === "result"));
    diff.classList.toggle("on", view.changes === "diff");
    result.classList.toggle("on", view.changes === "result");
  }

  return {
    element,
    sync,
    open() {
      sync();
      element.hidden = false;
      Array.from(element.querySelectorAll<HTMLElement>("button:not(:disabled)")).find((button) => button.offsetParent !== null)?.focus({ preventScroll: true });
    },
    close() {
      element.hidden = true;
    },
  };
}
