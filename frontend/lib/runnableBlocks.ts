import { describeFinish, RunRefused, streamRun } from "./runCode";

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
    if (!slug) return say(panel, "Publish this page to run its code.", "meta");

    const status = element("div", "st meta", "running…");
    const output = element("div", "o");
    panel.replaceChildren(status, output);
    const stop = new AbortController();
    running.set(button, stop);
    button.textContent = "■ Stop";
    try {
      await streamRun(
        slug,
        block,
        (event) => {
          if (event.event === "stdout" || event.event === "stderr") {
            output.append(element("span", event.event === "stderr" ? "err" : "", event.text));
          } else if (event.event === "finished") {
            const { ok, text } = describeFinish(event);
            status.className = `st ${ok ? "ok" : "err"}`;
            status.textContent = text;
          } else {
            status.className = "st err";
            status.textContent = event.message;
          }
        },
        stop.signal,
      );
      if (status.textContent === "running…") status.textContent = "The sandbox stopped answering.";
    } catch (error) {
      if (stop.signal.aborted) {
        status.className = "st meta";
        status.textContent = "stopped";
      } else {
        status.className = "st err";
        status.textContent = error instanceof RunRefused ? error.message : "Couldn't reach the sandbox.";
      }
    } finally {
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

function outputPanel(frame: HTMLElement): HTMLElement {
  let panel = frame.querySelector<HTMLElement>(":scope > .out");
  if (!panel) {
    panel = element("div", "out");
    panel.setAttribute("role", "status");
    frame.append(panel);
  }
  return panel;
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
