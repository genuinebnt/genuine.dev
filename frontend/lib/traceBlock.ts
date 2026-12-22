import { API } from "./apiBase";

/** One step of a recorded run, as `GET /api/agent/snapshots/{hash}` serves it (backend `run_snapshots`). */
export type TraceStep =
  | { kind: "asked"; text: string }
  | { kind: "model"; text: string; calls: string[]; tokens: number; cost_micros: number; at_ms: number }
  | { kind: "tool"; tool: string; ok: boolean; source: "owner" | "model" | "outside"; at_ms: number };

export type TraceSnapshot = { version: number; steps: TraceStep[]; cut: boolean };

export type TraceSource = "owner" | "model" | "outside";

/** Where a step's words came from, for the colour-by-source view. */
export function sourceOf(step: TraceStep): TraceSource {
  if (step.kind === "asked") return "owner";
  if (step.kind === "tool") return step.source;
  return "model";
}

/** The word shown beside a source, so the colour is never the only signal. */
export const SOURCE_WORDS: Record<TraceSource, string> = { owner: "you", model: "the model", outside: "outside text" };

/** "$0.004" from millionths of a dollar; under a hundredth of a cent it is "<$0.0001". */
export function costText(micros: number): string {
  if (micros <= 0) return "$0";
  if (micros < 100) return "<$0.0001";
  return `$${(micros / 1_000_000).toFixed(micros < 10_000 ? 4 : 3).replace(/0+$/, "").replace(/\.$/, "")}`;
}

/** One line for a step in the list. */
export function stepTitle(step: TraceStep): string {
  if (step.kind === "asked") return "Asked";
  if (step.kind === "tool") return `${step.tool} ${step.ok ? "worked" : "failed"}`;
  return step.calls.length > 0 ? `Model step · asked for ${step.calls.join(", ")}` : "Model step · answered";
}

/** The step's own detail line: tokens and cost for a model step, nothing else is recorded for the others. */
export function stepDetail(step: TraceStep): string {
  if (step.kind === "model") return `${step.tokens.toLocaleString("en")} tokens · ${costText(step.cost_micros)}`;
  if (step.kind === "tool") return step.source === "outside" ? "What it returned carried text people outside wrote. The result itself is not part of the recording." : "The result is not part of the recording.";
  return "";
}

/** The fragment that opens step `n` (counted from 1) of the run named `hash`; short, so a link stays readable. */
export function stepAnchor(hash: string, n: number): string {
  return `trace-${hash.slice(0, 8)}-${n}`;
}

/** The step (counted from 1) a fragment names for this run, if it names one in range. */
export function stepFromFragment(fragment: string, hash: string, count: number): number | null {
  const match = /^#?trace-([0-9a-f]{8})-(\d+)$/.exec(fragment);
  if (!match || match[1] !== hash.slice(0, 8)) return null;
  const n = Number(match[2]);
  return n >= 1 && n <= count ? n : null;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Builds the player for one recorded run into `body`. Everything the run says goes in as text, never as markup. */
export function mountTrace(body: HTMLElement, hash: string, snapshot: TraceSnapshot): () => void {
  const steps = snapshot.steps;
  body.replaceChildren();
  if (steps.length === 0) {
    body.append(el("p", "trace-note", "This recording has no steps."));
    return () => undefined;
  }
  const controls = el("div", "trace-ctl");
  const back = el("button", "trace-back", "◀ Back");
  const next = el("button", "trace-next", "Next ▶");
  back.type = next.type = "button";
  const slider = el("input", "trace-slider");
  slider.type = "range";
  slider.min = "1";
  slider.max = String(steps.length);
  slider.setAttribute("aria-label", "Step of the recorded run");
  const counter = el("span", "trace-n");
  const colour = el("button", "trace-src", "Colour by source");
  colour.type = "button";
  colour.setAttribute("aria-pressed", "false");
  controls.append(back, slider, next, counter, colour);

  const list = el("ol", "trace-steps");
  const items = steps.map((step, index) => {
    const source = sourceOf(step);
    const item = el("li", "trace-step");
    item.id = stepAnchor(hash, index + 1);
    item.dataset.source = source;
    const head = el("button", "trace-head");
    head.type = "button";
    head.append(el("span", "trace-i", String(index + 1)), el("span", "trace-t", stepTitle(step)), el("span", "trace-who", SOURCE_WORDS[source]));
    head.addEventListener("click", () => show(index + 1));
    const detail = el("div", "trace-detail");
    if (step.kind !== "tool" && step.text) detail.append(el("p", "trace-text", step.text));
    const extra = stepDetail(step);
    if (extra) detail.append(el("p", "trace-extra", extra));
    item.append(head, detail);
    return item;
  });
  list.append(...items);
  body.append(controls, list);
  if (snapshot.cut) body.append(el("p", "trace-note", "The recording stops here; the run went on."));

  function show(n: number, announce = true) {
    const at = Math.max(1, Math.min(n, steps.length));
    items.forEach((item, index) => {
      item.classList.toggle("on", index + 1 === at);
      if (index + 1 === at) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
    slider.value = String(at);
    counter.textContent = `step ${at} of ${steps.length}`;
    back.disabled = at === 1;
    next.disabled = at === steps.length;
    if (announce) history.replaceState(null, "", `#${stepAnchor(hash, at)}`);
  }
  back.addEventListener("click", () => show(Number(slider.value) - 1));
  next.addEventListener("click", () => show(Number(slider.value) + 1));
  slider.addEventListener("input", () => show(Number(slider.value)));
  colour.addEventListener("click", () => {
    const on = colour.getAttribute("aria-pressed") !== "true";
    colour.setAttribute("aria-pressed", String(on));
    body.classList.toggle("by-source", on);
  });

  const linked = stepFromFragment(window.location.hash, hash, steps.length);
  show(linked ?? 1, false);
  if (linked) items[linked - 1].scrollIntoView({ block: "center" });
  return () => body.replaceChildren();
}

/** Loads each recorded run in `root` when it scrolls near the screen, so a post with none costs nothing. */
export function activateTraceBlocks(root: ParentNode): () => void {
  const blocks = Array.from(root.querySelectorAll<HTMLElement>("figure.trace[data-trace]"));
  if (blocks.length === 0) return () => undefined;
  const undo: Array<() => void> = [];
  let cancelled = false;
  const load = async (block: HTMLElement) => {
    const hash = block.dataset.trace ?? "";
    const body = block.querySelector<HTMLElement>(".trace-body");
    if (!body || block.dataset.traceLoaded) return;
    block.dataset.traceLoaded = "1";
    try {
      const res = await fetch(`${API}/api/agent/snapshots/${hash}`);
      if (res.status === 404) {
        body.replaceChildren(el("p", "trace-note", "No recording has this name. In the assistant, choose Export for a post on an answer, then insert the run it gives."));
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const snapshot = (await res.json()) as TraceSnapshot;
      if (!cancelled) undo.push(mountTrace(body, hash, snapshot));
    } catch {
      body.replaceChildren(el("p", "trace-note", "This recording could not be loaded."));
    }
  };
  const observer = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        void load(entry.target as HTMLElement);
      }),
    { rootMargin: "300px" },
  );
  blocks.forEach((block) => observer.observe(block));
  return () => {
    cancelled = true;
    observer.disconnect();
    undo.forEach((fn) => fn());
  };
}
