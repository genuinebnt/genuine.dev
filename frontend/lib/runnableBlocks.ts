import { OUTPUT_EVENT, type OutputChange } from "./codeProject/output";
import { deepLinkHash } from "./codeProject/reader";
import { splitOutputLinks } from "./codeProject/outputLinks";
import { describeFinish, RunRefused, streamRun } from "./runCode";
import { lineIcon } from "./lineIcon";
import { rememberRun } from "./runnerReport";

/** Cleanup returned to the caller, which re-runs this each time the HTML is replaced. */
type Cleanup = () => void;

/**
 * Wires every Run button in `root`. The button's `data-run` is the block's position among the
 * page's runnable blocks; the server runs the published source of that block, so `slug` is
 * all it needs. A code project is one runnable unit: its header button runs the entry with every file. Without a slug (a draft preview) pressing Run explains that it needs publishing.
 */
export function activateRunnableBlocks(root: HTMLElement, slug: string | undefined): Cleanup {
  const running = new Map<HTMLButtonElement, AbortController>();

  const onClick = (event: Event) => {
    const button = event.currentTarget as HTMLButtonElement;
    const live = running.get(button);
    if (live) return live.abort();
    const block = Number(button.dataset.run);
    const frame = button.closest<HTMLElement>(".cb, .cp");
    if (!frame || !Number.isInteger(block)) return;
    void run(button, frame, block);
  };

  async function run(button: HTMLButtonElement, frame: HTMLElement, block: number) {
    const panel = outputPanel(frame);
    announceOutput(frame, true);
    if (!slug) return say(panel, "Publish this page to run its code.", "meta");

    const isProject = frame.matches(".cp");
    // A project's pane keeps what it showed: its scroll place between runs, or the bottom, which it then follows.
    const before = panel.querySelector<HTMLElement>(":scope > .o");
    const follow = !before || before.scrollHeight - before.scrollTop - before.clientHeight < 24;
    const keptTop = before?.scrollTop ?? 0;
    const status = element("div", isProject ? "st run" : "st meta", "running…");
    const output = element("div", "o");
    if (isProject) {
      const close = element("button", "x");
      close.append(lineIcon("close", 14));
      close.setAttribute("type", "button");
      close.setAttribute("aria-label", "Close output");
      close.addEventListener("click", () => {
        panel.remove();
        announceOutput(frame, false);
      });
      panel.replaceChildren(element("div", "oh", ""), output);
      panel.firstElementChild?.append(element("b", "", "Output"), status, element("span", "sp"), close);
    } else {
      panel.replaceChildren(status, output);
    }
    const startedAt = performance.now();
    const ticker = isProject ? window.setInterval(() => { status.textContent = `running · ${((performance.now() - startedAt) / 1000).toFixed(1)} s`; }, 100) : null;
    const settle = () => {
      if (ticker !== null) window.clearInterval(ticker);
      if (follow) output.scrollTop = output.scrollHeight;
      else output.scrollTop = keptTop;
    };
    const projectFiles = frame.matches(".cp") ? new Set(Array.from(frame.querySelectorAll<HTMLElement>(".cp-file[data-path]"), (file) => file.dataset.path ?? "")) : null;
    const stop = new AbortController();
    // What the sandbox wrote to stderr, kept so the editor can offer "Fix this error" for this block.
    let stderr = "";
    running.set(button, stop);
    button.textContent = "■ Stop";
    try {
      await streamRun(
        slug,
        block,
        (event) => {
          if (event.event === "stdout" || event.event === "stderr") {
            output.append(outputSpan(event.event === "stderr" ? "err" : "", event.text, frame, projectFiles));
            if (event.event === "stderr") stderr += event.text;
            if (follow) output.scrollTop = output.scrollHeight;
            else output.scrollTop = keptTop;
          } else if (event.event === "finished") {
            const { ok, text } = describeFinish(event);
            rememberRun({ slug, block, code: codeOf(frame), ok, stderr });
            status.className = `st ${ok ? "ok" : "err"}`;
            status.textContent = isProject ? pillText(text) : text;
          } else {
            status.className = "st err";
            status.textContent = event.message;
          }
        },
        stop.signal,
      );
      if (/^running/.test(status.textContent ?? "")) {
        status.className = "st err";
        status.textContent = "The sandbox stopped answering.";
      }
    } catch (error) {
      if (stop.signal.aborted) {
        status.className = "st meta";
        status.textContent = "stopped";
      } else {
        status.className = "st err";
        status.textContent = error instanceof RunRefused ? error.message : "Couldn't reach the sandbox.";
      }
    } finally {
      settle();
      running.delete(button);
      button.textContent = "▶ Run";
    }
  }

  const buttons = root.querySelectorAll<HTMLButtonElement>("button[data-run]");
  buttons.forEach((button) => button.addEventListener("click", onClick));
  return () => {
    buttons.forEach((button) => button.removeEventListener("click", onClick));
    running.forEach((controller) => controller.abort());
  };
}

/** The block's code as written: its lines without the gutter numbers, one per line. */
function codeOf(frame: HTMLElement): string {
  const lines = frame.querySelectorAll("pre .ln");
  if (lines.length === 0) return frame.querySelector("pre")?.textContent ?? "";
  return Array.from(lines, (line) => {
    const copy = line.cloneNode(true) as HTMLElement;
    copy.querySelectorAll(".g").forEach((gutter) => gutter.remove());
    return copy.textContent ?? "";
  }).join("\n");
}

/** "✓ exited 0 · 0.3 s" as the pill says it: "exit 0 · 0.3 s". */
function pillText(text: string): string {
  return text.replace(/^[✓✗]\s+exited /, "exit ").replace(/^[✓✗]\s+/, "");
}

function outputPanel(frame: HTMLElement): HTMLElement {
  let panel = frame.querySelector<HTMLElement>(":scope > .out");
  if (!panel) {
    panel = element("div", "out");
    panel.setAttribute("role", "log");
    frame.append(panel);
  }
  return panel;
}

function announceOutput(frame: HTMLElement, shown: boolean) {
  frame.dispatchEvent(new CustomEvent<OutputChange>(OUTPUT_EVENT, { detail: { shown } }));
}

/** A chunk of program output; in a code project, the places it names in the project's files are links that open the file and light the line. */
function outputSpan(className: string, text: string, frame: HTMLElement, projectFiles: ReadonlySet<string> | null): HTMLElement {
  const span = element("span", className);
  for (const piece of projectFiles ? splitOutputLinks(text, projectFiles) : [text]) {
    if (typeof piece === "string") {
      span.append(piece);
      continue;
    }
    const link = element("a", "out-ref", piece.text) as HTMLAnchorElement;
    link.href = deepLinkHash(frame.id, piece.file, [[piece.line, piece.line]]);
    link.dataset.file = piece.file;
    link.dataset.lines = String(piece.line);
    span.append(link);
  }
  return span;
}

function say(panel: HTMLElement, text: string, className: string) {
  panel.replaceChildren(element("div", `st ${className}`, text));
}

function element(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
